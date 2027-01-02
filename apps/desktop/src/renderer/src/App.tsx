import { ProgramUpdates, openProgramUpdates } from './components/ProgramUpdates'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Actions, Layout, Model, TabNode, type Action, type ILayoutApi } from 'flexlayout-react'
import 'flexlayout-react/style/dark.css'
import { AgentFloat } from './components/AgentFloat'
import { FruitBuddyLayer } from './components/FruitBuddyLayer'
import { AgentPanel } from './components/AgentPanel'
import { CanvasFloat } from './components/CanvasFloat'
import { InfiniteCanvas } from './components/InfiniteCanvas'
import { MusicFloat } from './components/MusicFloat'
import { MusicPanel } from './components/MusicPanel'
import { MotionDesignFloat } from './components/MotionDesignFloat'
import { MotionDesignPanel } from './components/MotionDesignPanel'
import { AnimStudioFloat } from './components/anim/AnimStudioFloat'
import { AnimStudioPanel } from './components/anim/AnimStudioPanel'
import { HardwareCheckDialog } from './components/HardwareCheckDialog'
import { DouyinReferenceDialog } from './components/DouyinReferenceDialog'
import { SettingsDialog } from './components/SettingsDialog'
import { useSettings } from './store/settingsStore'
import { ApiSettingsDialog } from './components/ApiSettingsDialog'
import { videoCodecInfo, type ExportSettings } from '@kb/export-ffmpeg'
import type { ExportCopy } from '../../shared/accountDesk'
import { ExportDialog } from './components/ExportDialog'
import { MattingConfirmDialog } from './components/MattingConfirmDialog'
import { CoverMatteDialog } from './components/CoverMatteDialog'
import { StartupDialog } from './components/StartupDialog'
import { ProjectPanel, createTimelineInWindow } from './components/ProjectPanel'
import { MotionPanel } from './components/MotionPanel'
import { SfxPanel } from './components/SfxPanel'
import { EffectPanel } from './components/EffectPanel'
import { StickerPanel } from './components/StickerPanel'
import { CoverPanel } from './components/CoverPanel'
import { SubtitlePanel } from './components/SubtitlePanel'
import { TtsPanel } from './components/TtsPanel'
import { ExternalAssetsPanel } from './components/ExternalAssetsPanel'
import { Inspector } from './components/Inspector'
import { KeyframeCurvePanel } from './components/KeyframeCurvePanel'
import { KeyframePanel } from './components/KeyframePanel'
import { ScopePanel } from './components/ScopePanel'
import { MenuBar, menuDivider, type Menu } from './components/MenuBar'
import { Preview } from './components/Preview'
import { SourcePreview } from './components/SourcePreview'
import { Timeline } from './components/Timeline'
import {
  PANELS,
  PANEL_TITLES,
  attachLayoutModel,
  attachLayoutRedraw,
  attachTimelineTabSettled,
  bindUnboundTimelineTabs,
  restoreProjectTimelineTab,
  buildModel,
  clearLayout,
  closeCanvasPanel,
  closeChatPanel,
  closeHandAnimPanel,
  closeMotionDesignPanel,
  closeMusicPanel,
  closeRemovedTimelineTabs,
  dockCanvasPanel,
  dockChatPanel,
  dockHandAnimPanel,
  dockMotionDesignPanel,
  dockMusicPanel,
  dropRetiredTabs,
  hasRestoreTab,
  isRetargetingTimelineTab,
  loadModel,
  quarterDockRect,
  removeTab,
  revealCoverTab,
  saveModel,
  scheduleSaveModel,
  selectPanelTab,
  splitPreviewMonitors,
  syncTimelineTabNames,
  tabTimelineId,
  togglePanel,
  PLUGIN_PANEL_COMPONENT,
  type PluginPanelTabConfig
} from './layout/flexLayout'
import { fitPreviewDock } from './layout/fitPreviewDock'
import { isCodexSurface, installSurfaceInput } from './lib/codexSurface'
import { watchAsrProgress } from './lib/asrQueue'
import { installStorageSync } from './lib/storageSync'
import { installProxySettingsWatch } from './lib/proxyQueue'
import { installFaceMeshWatch } from './lib/cv/faceMeshJobs'
import { registerWindowOpener } from './lib/windowOpeners'
import { syncInstalledFonts } from './lib/fontInstall'
import { setEffectFontsLoading, setPlanetTextureDir, setTalkCardTextureDir, setXiaojuModelResolver } from '@kb/preview-engine'
import { captureImportTarget, ingestImported } from './lib/ingestMedia'
import { homeTimeline } from './lib/timelineNav'
import { useEditor } from './store'
import { CursorFleetDialog } from './components/CursorFleetDialog'
import { useAgent } from './store/agentStore'
import { useCanvas } from './store/canvasStore'
import { useMotionDesign } from './store/motionDesignStore'
import { useAnimStudio } from './store/animStudioStore'
import { useMusic } from './store/musicStore'
import { isUserInputNow, useHistory } from './lib/history'
import { isPreEditSwapping } from './lib/preEdit/preEditFlag'
import { runCompositeExport, useExportRender } from './lib/exportRender'
import { exportCoverSidecars } from './lib/coverExport'
import type { CoverFormat } from '../../shared/coverFile'
import { installProjectFileWatch, relinkMissingAssets, syncDirtyToMain, useProjectFile } from './lib/projectFile'
import { installMcpBridge } from './lib/mcpBridge'
import { installPreEditBridge } from './lib/preEdit/preEditBridge'
import { installQuickFlowBridge, openQuickFlowWindow } from './lib/quickFlow/bridge'
import { installDouyinBridge, openDouyinAssistantWindow } from './lib/douyinBridge'
import { QuickFlowBanner } from './components/QuickFlowBanner'
import { installPluginAutoload } from './lib/plugins'
import { installPluginRuntime } from './lib/pluginTools'
import { usePluginExtensions } from './lib/pluginMenu'
import { PluginPanel } from './components/PluginPanel'
import { PluginWindows } from './components/PluginWindows'
import { floatPluginPanel } from './lib/pluginHost'
import { installMotionSoundWatch } from './lib/motionSound'
import { installSfxChannelWatch } from './lib/sfxChannel'
import { installClapAutoIndex } from './lib/sfxClap'
import { installSaasMg } from './lib/saasMg'
import { installProjectSessionParts } from './lib/projectSessionParts'
import { ensureGpuStatus } from './lib/gpuStatus'
import { copyDiagnostics, desktopCall, uiAction, uiFail } from './lib/uiLog'
import { bindCommands, installShortcutDispatcher, runCommand, shortcutLabel, type CommandHandler } from './lib/shortcuts/dispatcher'
import { installEditorCommands } from './lib/shortcuts/editorCommands'
import { useShortcuts } from './store/shortcutStore'
import { ShortcutsDialog } from './components/ShortcutsDialog'
import { CommunityDialog, publicLinks } from './components/CommunityDialog'
import { AboutDialog } from './components/AboutDialog'
import { TutorialRecorderDialog } from './components/TutorialRecorderDialog'
import { openAiLive, stopAiLive } from './live/editorFeed'
import { AiEvalProgressPanel } from './components/AiEvalProgressPanel'
import { AiEvalSetupDialog } from './components/AiEvalSetupDialog'
import { NarrationPanel } from './components/NarrationPanel'
import { Scene3dPage } from './components/scene3d/Scene3dPage'
import { WorkspaceTabs } from './components/scene3d/WorkspaceTabs'
import { useScene3d } from './store/scene3dStore'
import { showEditPage } from './lib/scene3dActions'
import { experimentalOffMessage, isExperimentalOn, useExperimental } from './lib/experimental'

/**
 * 自带按键的窗口（AI 对话 / 画布 / 音乐 / 故事板 / 动效设计 / 手绘动画 / 封面）的停靠页签外层。
 * 标了 data-shortcuts="local"：焦点在里面时剪辑类快捷键让开（浮窗统一是 .agent-float，分发器也认），
 * 在 AI 画布里按 Delete 不该删掉时间线上的片段。见 lib/shortcuts/dispatcher.ts。
 */
function LocalKeysPanel({ children, station }: { children: ReactNode; station?: string }) {
  return (
    <div className="panel-fill" data-shortcuts="local" data-fruit-station={station}>
      {children}
    </div>
  )
}

function renderPanel(
  node: TabNode,
  agent: { onFloat: () => void; onClose: () => void },
  canvas: { onFloat: () => void; onClose: () => void },
  music: { onFloat: () => void; onClose: () => void },
  motionDesign: { onFloat: () => void; onClose: () => void },
  handAnim: { onFloat: () => void; onClose: () => void }
): ReactNode {
  switch (node.getComponent()) {
    case PANELS.assets:
      return (
        <div className="panel-fill" data-fruit-station="assets">
          <ProjectPanel />
        </div>
      )
    case PANELS.motion:
      return (
        <div className="panel-fill">
          <MotionPanel />
        </div>
      )
    case PANELS.sfx:
      return (
        <div className="panel-fill">
          <SfxPanel />
        </div>
      )
    case PANELS.effects:
      return (
        <div className="panel-fill">
          <EffectPanel />
        </div>
      )
    case PANELS.stickers:
      return (
        <div className="panel-fill">
          <StickerPanel />
        </div>
      )
    case PANELS.subtitles:
      return (
        <div className="panel-fill">
          <SubtitlePanel />
        </div>
      )
    case PANELS.cover:
      return (
        <LocalKeysPanel>
          <CoverPanel />
        </LocalKeysPanel>
      )
    case PANELS.tts:
      return (
        <div className="panel-fill">
          <TtsPanel />
        </div>
      )
    case PANELS.externalAssets:
      return (
        <div className="panel-fill">
          <ExternalAssetsPanel />
        </div>
      )
    case PANELS.source:
      return (
        <div className="panel-fill" data-fruit-station="preview">
          <SourcePreview />
        </div>
      )
    case PANELS.preview:
      return (
        <div className="panel-fill" data-fruit-station="preview">
          <Preview />
        </div>
      )
    case PANELS.inspector:
      return (
        <div className="panel-scroll" data-fruit-station="inspector">
          <Inspector />
        </div>
      )
    case PANELS.keyframes:
      return (
        <div className="panel-fill">
          <KeyframePanel />
        </div>
      )
    case PANELS.keyframeCurve:
      return (
        <div className="panel-fill">
          <KeyframeCurvePanel />
        </div>
      )
    case PANELS.scope:
      return (
        <div className="panel-fill">
          <ScopePanel />
        </div>
      )
    case PANELS.timeline:
      return (
        <div className="panel-fill" data-fruit-station="timeline">
          <Timeline timelineId={tabTimelineId(node)} />
        </div>
      )
    case PANELS.chat:
      return (
        <LocalKeysPanel station="chat">
          <AgentPanel mode="docked" onFloat={agent.onFloat} onClose={agent.onClose} />
        </LocalKeysPanel>
      )
    case PANELS.canvas:
      return (
        <LocalKeysPanel>
          <InfiniteCanvas mode="docked" onFloat={canvas.onFloat} onClose={canvas.onClose} />
        </LocalKeysPanel>
      )
    case PANELS.music:
      return (
        <LocalKeysPanel>
          <MusicPanel mode="docked" onFloat={music.onFloat} onClose={music.onClose} />
        </LocalKeysPanel>
      )
    case PANELS.motionDesign:
      return (
        <LocalKeysPanel>
          <MotionDesignPanel mode="docked" onFloat={motionDesign.onFloat} onClose={motionDesign.onClose} />
        </LocalKeysPanel>
      )
    case PANELS.handAnim:
      return (
        <LocalKeysPanel>
          <AnimStudioPanel mode="docked" onFloat={handAnim.onFloat} onClose={handAnim.onClose} />
        </LocalKeysPanel>
      )
    case PLUGIN_PANEL_COMPONENT: {
      // 第三方插件的面板（沙箱 iframe，见 components/PluginPanel.tsx）
      const config = (node.getConfig() ?? {}) as Partial<PluginPanelTabConfig>
      return (
        <LocalKeysPanel>
          <PluginPanel
            pluginId={String(config.pluginId ?? '')}
            panelId={String(config.panelId ?? '')}
            onFloat={() => floatPluginPanel(String(config.pluginId ?? ''), String(config.panelId ?? ''), node.getName())}
          />
        </LocalKeysPanel>
      )
    }
    default:
      return null
  }
}

setXiaojuModelResolver(async () => (await window.desktop.bundledTextures()).xiaoju ?? null)

export function App() {
  const [panelLive, setPanelLive] = useState(false)
  useEffect(() => window.desktop.onEditorPanel(setPanelLive), [])
  const [model, setModel] = useState<Model>(() => loadModel() ?? buildModel())
  // 「设置 → 扩展」的插件列表（插件装卸 / 开关后跟着变）
  const pluginExtensions = usePluginExtensions()
  // 导出弹窗开关放在 store 里：时间线工具栏上的导出按钮也要能开它
  const exportOpen = useEditor((s) => s.exportOpen)
  const setExportOpen = useEditor((s) => s.setExportOpen)
  const [apiOpen, setApiOpen] = useState(false)
  const [hardwareCheckOpen, setHardwareCheckOpen] = useState(false)
  const [communityOpen, setCommunityOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [tutorialOpen, setTutorialOpen] = useState(false)
  const [referenceOpen, setReferenceOpen] = useState(false)
  const dockRef = useRef<HTMLDivElement>(null)
  /**
   * flexlayout 的命令式句柄。只用它的 `redraw()`：改了页签绑的时间线之后，
   * 必须让 flexlayout 重画**页签内容**，否则 `<Timeline>` 会被 memo 挡住、
   * 一直攥着旧的 timelineId（见 flexLayout.ts 里 `attachLayoutRedraw` 的说明）。
   */
  const layoutRef = useRef<ILayoutApi | null>(null)
  const modelRef = useRef(model)
  modelRef.current = model
  attachLayoutModel(model)
  // 读 ref 而不是传当前值：注册发生在挂载前，句柄要等挂载后才有
  attachLayoutRedraw(() => layoutRef.current?.redraw())
  const agentMode = useAgent((state) => state.mode)
  /** 顶部页签：剪辑 / 3D合成。3D合成页盖在停靠区上面，剪辑页只藏不卸（时间线、预览、撤销都还在） */
  const workspacePage = useScene3d((state) => state.page)
  const canvasMode = useCanvas((state) => state.mode)
  const musicMode = useMusic((state) => state.mode)
  const motionDesignMode = useMotionDesign((state) => state.mode)
  const handAnimMode = useAnimStudio((state) => state.mode)
  /** 实验功能（设置 → 实验功能）：关着时菜单栏上不显示，其他入口灰掉；正在用的时候被关掉就收起来 */
  const scene3dOn = useExperimental('scene3d')
  const handAnimOn = useExperimental('handAnim')
  const tutorialOn = useExperimental('tutorial')
  const aiLiveOn = useExperimental('aiLive')
  useEffect(() => { if (!aiLiveOn) stopAiLive() }, [aiLiveOn])
  const accountDeskOn = useExperimental('accountDesk')
  useEffect(() => { void window.desktop.accountDesk.enable(accountDeskOn) }, [accountDeskOn])
  const autoPublishOn = useExperimental('autoPublish')
  useEffect(() => { void window.desktop.autoPublishEnable(autoPublishOn) }, [autoPublishOn])
  const fruitBuddyOn = useExperimental('fruitBuddy')
  const quickFlowOn = useExperimental('quickFlow')
  const douyinAssistantOn = useExperimental('douyinAssistant')
  const referenceOn = useExperimental('douyinDownload')
  const fleetOn = useExperimental('cursorFleet')
  const [fleetOpen, setFleetOpen] = useState(false)

  const floatChat = useCallback((): void => {
    const host = dockRef.current
    // 每次都按 3/4 界面打开（不沿用上次拖出来的旧尺寸），保证与画布/弹窗一致
    const rect = quarterDockRect(host)
    closeChatPanel(modelRef.current)
    useAgent.getState().openFloat(rect)
  }, [])

  const dockChat = useCallback((): void => {
    useAgent.getState().dock()
    dockChatPanel(modelRef.current)
  }, [])

  const hideChat = useCallback((): void => {
    closeChatPanel(modelRef.current)
    useAgent.getState().hide()
  }, [])

  const openChat = useCallback((): void => {
    const mode = useAgent.getState().mode
    if (mode === 'hidden') {
      floatChat()
      return
    }
    if (mode === 'docked') {
      const node = modelRef.current.getNodeById(PANELS.chat)
      if (node) modelRef.current.doAction(Actions.selectTab(PANELS.chat))
      else dockChat()
    }
  }, [dockChat, floatChat])

  const floatCanvas = useCallback((): void => {
    const host = dockRef.current
    // 同一个 3/4 界面尺寸，与对话浮窗、AI 弹窗保持一致
    const rect = quarterDockRect(host)
    closeCanvasPanel(modelRef.current)
    useCanvas.getState().openFloat(rect)
  }, [])

  const dockCanvas = useCallback((): void => {
    useCanvas.getState().dock()
    dockCanvasPanel(modelRef.current)
  }, [])

  const hideCanvas = useCallback((): void => {
    closeCanvasPanel(modelRef.current)
    useCanvas.getState().hide()
  }, [])

  const openCanvas = useCallback((): void => {
    const mode = useCanvas.getState().mode
    if (mode === 'hidden') {
      floatCanvas()
      return
    }
    if (mode === 'docked') {
      const node = modelRef.current.getNodeById(PANELS.canvas)
      if (node) modelRef.current.doAction(Actions.selectTab(PANELS.canvas))
      else dockCanvas()
    }
  }, [dockCanvas, floatCanvas])

  const floatMusic = useCallback((): void => {
    const host = dockRef.current
    // 同一个 3/4 界面尺寸，与对话浮窗、AI 画布保持一致
    const rect = quarterDockRect(host)
    closeMusicPanel(modelRef.current)
    useMusic.getState().openFloat(rect)
  }, [])

  const dockMusic = useCallback((): void => {
    useMusic.getState().dock()
    dockMusicPanel(modelRef.current)
  }, [])

  const hideMusic = useCallback((): void => {
    closeMusicPanel(modelRef.current)
    useMusic.getState().hide()
  }, [])

  const openMusic = useCallback((): void => {
    const mode = useMusic.getState().mode
    if (mode === 'hidden') {
      floatMusic()
      return
    }
    if (mode === 'docked') {
      const node = modelRef.current.getNodeById(PANELS.music)
      if (node) modelRef.current.doAction(Actions.selectTab(PANELS.music))
      else dockMusic()
    }
  }, [dockMusic, floatMusic])

  const floatMotionDesign = useCallback((): void => {
    const host = dockRef.current
    // 同一个 3/4 界面尺寸，与对话浮窗、AI 画布、AI 音乐、AI 故事板保持一致
    const rect = quarterDockRect(host)
    closeMotionDesignPanel(modelRef.current)
    useMotionDesign.getState().openFloat(rect)
  }, [])

  const dockMotionDesign = useCallback((): void => {
    useMotionDesign.getState().dock()
    dockMotionDesignPanel(modelRef.current)
  }, [])

  const hideMotionDesign = useCallback((): void => {
    closeMotionDesignPanel(modelRef.current)
    useMotionDesign.getState().hide()
  }, [])

  const openMotionDesign = useCallback((): void => {
    const mode = useMotionDesign.getState().mode
    if (mode === 'hidden') {
      floatMotionDesign()
      return
    }
    if (mode === 'docked') {
      const node = modelRef.current.getNodeById(PANELS.motionDesign)
      if (node) modelRef.current.doAction(Actions.selectTab(PANELS.motionDesign))
      else dockMotionDesign()
    }
  }, [dockMotionDesign, floatMotionDesign])

  /**
   * 手绘动画窗口：和动效设计同一套三态（隐藏 / 浮窗 / 停靠）。
   * 它是实验功能：没在「设置 → 实验功能」里打开时，菜单、快捷键、AI 工具（openWindow）走到这里一律拦住。
   */
  const handAnimBlocked = useCallback((): boolean => {
    if (isExperimentalOn('handAnim')) return false
    useEditor.getState().setStatus(experimentalOffMessage('handAnim'))
    return true
  }, [])

  const floatHandAnim = useCallback((): void => {
    if (handAnimBlocked()) return
    const rect = quarterDockRect(dockRef.current)
    closeHandAnimPanel(modelRef.current)
    useAnimStudio.getState().openFloat(rect)
  }, [handAnimBlocked])

  const dockHandAnim = useCallback((): void => {
    if (handAnimBlocked()) return
    useAnimStudio.getState().dock()
    dockHandAnimPanel(modelRef.current)
  }, [handAnimBlocked])

  const hideHandAnim = useCallback((): void => {
    closeHandAnimPanel(modelRef.current)
    useAnimStudio.getState().hide()
  }, [])

  const openHandAnim = useCallback((): void => {
    if (handAnimBlocked()) return
    const mode = useAnimStudio.getState().mode
    if (mode === 'hidden') {
      floatHandAnim()
      return
    }
    if (mode === 'docked') {
      if (modelRef.current.getNodeById(PANELS.handAnim)) modelRef.current.doAction(Actions.selectTab(PANELS.handAnim))
      else dockHandAnim()
    }
  }, [dockHandAnim, floatHandAnim, handAnimBlocked])

  /**
   * 实验功能被关掉时，正在用的收起来：3D合成页回到剪辑页，手绘动画窗口关掉。
   * 启动时也走一遍：上次停靠着的手绘动画页签恢复出来之后，功能没开就摘掉。
   */
  useEffect(() => {
    if (!scene3dOn && useScene3d.getState().page === 'scene3d') showEditPage()
  }, [scene3dOn])
  useEffect(() => {
    if (handAnimOn) return
    if (useAnimStudio.getState().mode !== 'hidden' || modelRef.current.getNodeById(PANELS.handAnim)) {
      closeHandAnimPanel(modelRef.current)
      useAnimStudio.getState().hide()
    }
  }, [handAnimOn, handAnimMode])

  /**
   * 把各窗口的「打开」登记出去：时间线右键「提取合成帧到对话」、面板里「在动效设计里编辑」
   * 这类入口在别的组件里，要和菜单栏走同一套打开逻辑（见 lib/windowOpeners.ts）。
   */
  useEffect(() => {
    const offs = [
      registerWindowOpener('chat', openChat),
      registerWindowOpener('canvas', openCanvas),
      registerWindowOpener('music', openMusic),
      registerWindowOpener('motionDesign', openMotionDesign),
      registerWindowOpener('handAnim', openHandAnim),
      // 封面是固定贴着节目预览的页签，没有浮窗形态：打开 = 挂回并切过去
      registerWindowOpener('cover', () => void revealCoverTab())
    ]
    return () => offs.forEach((off) => off())
  }, [openCanvas, openChat, openHandAnim, openMotionDesign, openMusic])

  const factory = useCallback(
    (node: TabNode): ReactNode =>
      renderPanel(
        node,
        { onFloat: floatChat, onClose: hideChat },
        { onFloat: floatCanvas, onClose: hideCanvas },
        { onFloat: floatMusic, onClose: hideMusic },
        { onFloat: floatMotionDesign, onClose: hideMotionDesign },
        { onFloat: floatHandAnim, onClose: hideHandAnim }
      ),
    [
      floatChat,
      hideChat,
      floatCanvas,
      hideCanvas,
      floatMusic,
      hideMusic,
      floatMotionDesign,
      hideMotionDesign,
      floatHandAnim,
      hideHandAnim
    ]
  )
  const status = useEditor((s) => s.status)
  const busy = useEditor((s) => s.busy)
  const gpu = useEditor((s) => s.gpu)
  /**
   * App 不订阅整份 `project`（和下面 playheads 同一个道理）：每次改工程（拖取色、拖滑杆每一下）App 都重渲染，
   * flexlayout 的 Layout 跟着递增 revision，所有可见面板整体重渲染一遍。App 自己只关心时间线的 id 和名字
   * （同步时间线页签），用字符串 selector 订阅，内容不变就不重渲染；导入、导出在点下去那一刻现读工程。
   */
  const timelineEpoch = useEditor(s => s.projectEpoch)
  const lastTimelineEpoch = useRef<number | null>(null)
  const timelineSyncKey = useEditor((s) => s.project.timelines.map((item) => `${item.id}:${item.name}`).join('|'))
  const setStatus = useEditor((s) => s.setStatus)
  const setBusy = useEditor((s) => s.setBusy)
  const addAssets = useEditor((s) => s.addAssets)
  /**
   * App 不订阅 `playheads`：原来为了 ←/→ 快捷键订阅过，于是播放中每 250ms 的 store 同步、
   * 拖动时每一次 pointermove 都让 App 重渲染 —— 而 flexlayout 的 Layout 每次渲染都会
   * 递增 revision，把**所有可见面板**（时间线、预览、属性、AI 对话…）整体重渲染一遍。
   * 快捷键在按下那一刻现读总线（见 lib/shortcuts/editorCommands.ts）。
   * 订阅改过的键位只在改键时触发重渲染（菜单右侧的键位提示要跟着变）。
   */
  const keyOverrides = useShortcuts((s) => s.overrides)
  const dirty = useProjectFile((s) => s.dirty)
  const saving = useProjectFile((s) => s.saving)
  const missingAssets = useProjectFile((s) => s.missingAssets)
  const canUndo = useHistory((s) => s.canUndo)
  const canRedo = useHistory((s) => s.canRedo)
  const undoLabel = useHistory((s) => s.undoLabel)
  const redoLabel = useHistory((s) => s.redoLabel)

  useEffect(() => {
    // 老布局里停着的「AI 视频」「AI 故事板」页签：这两个窗口并进了 AI 画布，摘掉免得留下空白页签
    dropRetiredTabs(model)
    if (model.getNodeById(PANELS.chat) && useAgent.getState().mode !== 'float') {
      useAgent.getState().dock()
    }
    if (model.getNodeById(PANELS.canvas) && useCanvas.getState().mode !== 'float') {
      useCanvas.getState().dock()
    }
    if (model.getNodeById(PANELS.music) && useMusic.getState().mode !== 'float') {
      useMusic.getState().dock()
    }
    if (model.getNodeById(PANELS.motionDesign) && useMotionDesign.getState().mode !== 'float') {
      useMotionDesign.getState().dock()
    }
    if (model.getNodeById(PANELS.handAnim) && useAnimStudio.getState().mode !== 'float') {
      useAnimStudio.getState().dock()
    }
  }, [model])

  useEffect(() => watchAsrProgress(), [])

  /**
   * 装载用户自制的动效 / 贴纸。
   *
   * 放在启动时跑一次：注册表是内存里的，不装载的话动效和贴纸面板的「自定义」
   * 分类会是空的，而工程里引用过的自制资产也画不出来。
   * 失败不拦启动 —— 内置资产照常可用，只在状态栏提一句。
   */
  useEffect(() => {
    /**
     * 自定义资产的装载交给 storageSync：它先把当前工程目录推给主进程
     * （生成物落在哪个工程缓存由它决定），再装资产 + 当前工程缓存里的自制文档。
     * 之后每次换工程（打开 / 新建 / 另存为）都会自动重来一遍。
     */
    let first = true
    const stop = installStorageSync((result) => {
      if (!first) return
      first = false
      const total = result.motions + result.stickers + result.effects
      if (result.failed.length) {
        setStatus(`自制资产装载了 ${total} 个，${result.failed.length} 个有问题（详情见日志）`)
      } else if (total) {
        setStatus(`已装载 ${total} 个自制资产（其中 ${result.assets} 个是资产）`)
      }
    })
    return stop
  }, [setStatus])

  /**
   * 注册下载好的开源字体。
   *
   * 必须在启动时、并且在第一次画字之前跑：不注册的话磁盘上的字体文件对画面
   * 完全没有作用，而设置里却显示「已下载」—— 看起来就是「下了没用」。
   */
  useEffect(() => {
    const task = syncInstalledFonts()
    // 文字遮罩一类用的随包字体也在这一批里：导出 / 录效果缩略视频前等它注册完（effectFonts.ts）
    setEffectFontsLoading(task)
    void task.then((result) => {
      if (result.registered) setStatus(`已启用 ${result.registered} 个内置字体`)
    })
  }, [setStatus])

  // 随包实拍纹理的目录（卡片式口播的纹理底）：问一次就够，效果面板手动加的效果条、换了安装位置的老工程都按它找图
  useEffect(() => {
    void window.desktop
      .bundledTextures()
      .then((r) => {
        setTalkCardTextureDir(r.dir)
        // 三维动效 三维天体 / 3D 合成内置天体的贴图目录
        setPlanetTextureDir(r.planets ?? null)
      })
      .catch(() => undefined)
  }, [])

  // 随工程保存的工作区状态（对话、计划、查过的资料、看过的素材、时间线视图）：先注册，脏标记那边才数得到它们
  useEffect(() => installProjectSessionParts(), [])
  // 脏标记订阅 + 关窗口前的保存握手 + 自动保存定时器，全在这里装上
  useEffect(() => installProjectFileWatch(), [])
  // 剪辑前先出效果图：效果预览窗口发回的意见 / 确认
  useEffect(() => installPreEditBridge(), [])
  // 快捷工作流（实验功能）：和工作流窗口来回传状态 / 动作，跑的时候锁住编辑（见 lib/quickFlow/bridge.ts）
  useEffect(() => installQuickFlowBridge(), [])
  // 抖音助手（实验功能）：抖音助手窗口要调剪辑工具 / 转交任务给 AI 剪辑时在这里执行（见 lib/douyinBridge.ts）
  useEffect(() => installDouyinBridge(), [])
  // MCP 接口：外部 IDE 的 Agent 发来的工具调用在这里排队执行（lib/mcpBridge.ts），装好后通知主进程
  useEffect(() => installMcpBridge(), [])
  // 第三方插件：先接上脚本插件宿主 / AI 工具 / 插件技能（lib/pluginTools.ts），再加载（lib/plugins.ts）
  useEffect(() => installPluginRuntime(), [])
  useEffect(() => installPluginAutoload(), [])
  // 音效渠道（设置 → AI 剪辑 → 音效）：启动时读当前渠道的清单，换渠道时重读并通知（lib/sfxChannel.ts）
  useEffect(() => installSfxChannelWatch(), [])
  // 听音模型（CLAP）装好时后台给音效补声音索引、外部资产按声音归类（lib/sfxClap.ts）
  useEffect(() => installClapAutoIndex(), [])
  // 动效 / 贴纸自带的声音：时间线上用到了声明 sounds 的动效，就合成一段挂到片段上（lib/motionSound.ts）
  useEffect(() => installMotionSoundWatch(), [])
  // 三维动效 风格6 的 3D 产品镜头（动效 / 视频效果窗口 eb7p-mg-*）：登记预览图，双击 / 拖放时渲染 MG 场景再放上时间线（lib/saasMg.ts）
  useEffect(() => installSaasMg(), [])
  // 设置里开启代理 / 换档位：当前工程马上在后台补生成，不用关掉工程再打开（lib/proxyQueue.ts）
  useEffect(() => installProxySettingsWatch(), [])
  // 人脸效果（美颜 / 变形）一上时间线就在后台识别五官，不用先选中效果条（lib/cv/faceMeshJobs.ts）
  useEffect(() => installFaceMeshWatch(), [])

  /**
   * 启动时弹开始页。
   *
   * 刻意做成「弹窗盖在一个已经可用的空工程上」而不是接管启动流程：
   * 哪怕最近项目列表读失败、或者这个弹窗自己出问题，用户也只是多点一下「直接开始」，
   * 不会被挡在软件外面。
   */
  useEffect(() => {
    if (isCodexSurface) {
      selectPanelTab(PANELS.preview)
      return installSurfaceInput(async () => {
        if (useExportRender.getState().running) return '正在导出，请等待导出完成或先取消导出。'
        if (useProjectFile.getState().saving) return '正在保存工程，请稍后再退出。'
        if (!(await syncDirtyToMain())) return '无法确认工程的保存状态，请先保存再退出。'
        return ''
      })
    }
    if (!useSettings.getState().project.showStartupDialog) return
    useEditor.getState().setStartupOpen(true)
  }, [])

  useEffect(() => {
    void ensureGpuStatus()
      .catch((error: unknown) => {
        // GPU 探测失败意味着后面拿不到 ffmpeg 路径与编码能力，导入导出都会跟着失败
        setStatus(uiFail('boot', 'GPU 探测失败，导入/导出可能不可用', error))
      })
  }, [setStatus])

  useEffect(() => {
    const current = useEditor.getState().project
    // 兜底绑定只用顶层时间线：复合片段的子时间线不该被空页签抢走
    const home = homeTimeline(current)
    const changed = lastTimelineEpoch.current !== timelineEpoch
    lastTimelineEpoch.current = timelineEpoch
    if (changed && !isPreEditSwapping()) {
      const target = current.timelines.find(t => t.id === current.activeTimelineId) ?? home
      restoreProjectTimelineTab(target)
    }
    bindUnboundTimelineTabs(home)
    syncTimelineTabNames(current.timelines)
    closeRemovedTimelineTabs(new Set(current.timelines.map((item) => item.id)), home)
  }, [timelineSyncKey, timelineEpoch])

  /**
   * 快捷键：window 上唯一的全局 keydown（lib/shortcuts/dispatcher.ts）+ 内置命令（editorCommands.ts）。
   *
   * 原来这里是一个两百行的 if/else：菜单上的快捷键文字是手抄的、和真正的按键对不上好几处；
   * 焦点停在下拉框上按 Delete 会删掉时间线片段；长按 S 会一路切下去；弹窗开着也照样响应。
   * 现在键位来自命令目录（可在「帮助 → 快捷键」里改），菜单项和按键走同一个 runCommand。
   */
  useEffect(() => installShortcutDispatcher(), [])
  useEffect(() => installEditorCommands(), [])
  /** 要用布局句柄 / 弹窗状态的命令：在下面每次渲染时填（处理函数是这次渲染的闭包），登记时从 ref 现取 */
  const appCommandsRef = useRef<Record<string, CommandHandler>>({})
  useEffect(() => {
    const forward: Record<string, CommandHandler> = {}
    for (const id of Object.keys(appCommandsRef.current)) forward[id] = (ctx) => appCommandsRef.current[id]?.(ctx)
    return bindCommands(forward)
  }, [])

  useEffect(() => {
    const el = dockRef.current
    if (!el) return
    /**
     * 一帧只贴合一次。最大化 / 还原时 ResizeObserver 一帧会来好几次，原来每次各排一个 rAF，
     * 同一帧里连着改好几遍顶行比例（每遍都是一次整棵布局重排 + 一次存盘）。
     */
    let raf = 0
    const run = (): void => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        fitPreviewDock(modelRef.current)
      })
    }
    run()
    const observer = new ResizeObserver(run)
    observer.observe(el)
    return () => {
      if (raf) cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [])

  /**
   * 从「当前选中的时间线页签」把 store 的 activeTimelineId 拨过去。
   *
   * 页签绑的 id 存在 flexlayout 布局里（localStorage），和工程文件分开持久化；
   * 而预览、播放头总线、所有不带 timelineId 的编辑 action 都只认 `activeTimelineId`。
   * 两边不一致的表现是「界面画的是这条，播放和预览却在另一条上」，所以必须有这条同步。
   */
  const syncActiveTimelineFromTabs = useCallback((next: Model) => {
    // 剪辑前先出效果图的试剪调用期间，程序自己动布局（AI 工具开面板 / 选页签）时不反推：
    // 那时 store 里是试剪工程，反推会把 AI 刚切到的时间线拨回页签上那条（用户自己点页签照常）
    if (isPreEditSwapping() && !isUserInputNow()) return
    const selected = next.getActiveTabset()?.getSelectedNode()
    if (selected instanceof TabNode && selected.getComponent() === PANELS.timeline) {
      const id = tabTimelineId(selected)
      if (id) useEditor.getState().setActiveTimeline(id)
    }
  }, [])

  // 程序化切换全部做完之后补一次同步（中间态在 onModelChange 里被压住了）
  attachTimelineTabSettled(() => syncActiveTimelineFromTabs(modelRef.current))

  const onModelChange = useCallback((next: Model, action: Action) => {
    /**
     * 存盘攒一下再写：拖分隔条、最大化时的贴合预览一秒能改几十次比例，
     * 每次都整份布局 toJson + JSON.stringify + 同步写 localStorage。关窗口前会补写（见 scheduleSaveModel）。
     */
    scheduleSaveModel(next)
    /**
     * 取消面板最大化之后补一次贴合预览。
     *
     * 最大化期间 fitPreviewDock 一律不动（那时量不到三块的真实尺寸），要是这期间窗口
     * 变过大小，取消最大化的这一刻就得重新算。等两帧：先让 flexlayout 把三块重新摆出来。
     */
    if (action.type === Actions.MAXIMIZE_TOGGLE && !next.getMaximizedTabset()) {
      requestAnimationFrame(() => requestAnimationFrame(() => fitPreviewDock(modelRef.current)))
    }
    if (useAgent.getState().mode === 'docked' && !next.getNodeById(PANELS.chat)) {
      useAgent.getState().hide()
    }
    if (useCanvas.getState().mode === 'docked' && !next.getNodeById(PANELS.canvas)) {
      useCanvas.getState().hide()
    }
    // 用户直接点页签上的 × 关掉，store 也要跟着回到 hidden，
    // 否则下次点菜单「AI 音乐」会以为还停靠着而什么都不做
    if (useMusic.getState().mode === 'docked' && !next.getNodeById(PANELS.music)) {
      useMusic.getState().hide()
    }
    if (useMotionDesign.getState().mode === 'docked' && !next.getNodeById(PANELS.motionDesign)) {
      useMotionDesign.getState().hide()
    }
    if (useAnimStudio.getState().mode === 'docked' && !next.getNodeById(PANELS.handAnim)) {
      useAnimStudio.getState().hide()
    }
    /**
     * 用户自己点页签 → 把 store 的当前时间线拨过去。
     *
     * `isRetargetingTimelineTab()` 期间要跳过：`revealTimeline` /
     * `retargetTimelineTab` 是「先改绑定、再选中」两段式，每段都会同步回调到这里。
     * 第一段之后新 config 已就位但**选中的还是旧页签**，这时反推出来的是旧时间线，
     * 会把调用方刚做的切换覆盖回去（第二段才纠正回来）。一次切换里
     * `setActiveTimeline` 被打两次，每次都清空选中、停播、重发播放头广播 ——
     * 表现就是切换瞬间选中丢失、播放头闪回。程序化切换的目标是调用方定的，
     * 压根不需要从界面反推。
     */
    if (isRetargetingTimelineTab()) return
    syncActiveTimelineFromTabs(next)
  }, [syncActiveTimelineFromTabs])

  /**
   * 页签上的 × 也走「关掉后切回停靠前的页签」：停靠进来的 AI 面板直接点 × 关掉时，
   * flexlayout 自己的删除会改选最后一个页签（TTS）。只拦这一种，其余动作原样放行。
   * 菜单 / 弹出 / 关闭按钮那几条路径不经过这里，它们自己调 removeTab。
   */
  const onLayoutAction = useCallback((action: Action): Action | undefined => {
    if (action.type === Actions.DELETE_TAB) {
      const id = String((action.data as { node?: unknown }).node ?? '')
      if (id && hasRestoreTab(modelRef.current, id)) {
        removeTab(modelRef.current, id)
        return undefined
      }
    }
    return action
  }, [])

  const resetLayout = (): void => {
    uiAction('layout', '用户重置布局')
    hideChat()
    // setModel(fresh) 是直接换模型，不一定走 onModelChange 那条兜底，
    // 所以这里要显式把 store 拨回 hidden；否则重置后菜单里点「动效设计」
    // 会以为它还停靠着而什么都不做
    hideMotionDesign()
    hideHandAnim()
    clearLayout()
    const fresh = buildModel()
    setModel(fresh)
    attachLayoutModel(fresh)
    bindUnboundTimelineTabs(homeTimeline(useEditor.getState().project))
    saveModel(fresh)
    requestAnimationFrame(() => fitPreviewDock(fresh))
  }

  const importMedia = async (): Promise<void> => {
    const { projectEpoch, project: { fps } } = useEditor.getState()
    const current = captureImportTarget()
    uiAction('import', '用户点了导入素材', { fps })
    try {
      setBusy(true)
      const raw = await desktopCall('import', 'importMedia', () => window.desktop.importMedia(fps))
      await ingestImported(raw, fps, addAssets, setStatus, undefined, current)
    } catch (error) {
      if (current()) setStatus(uiFail('import', '导入失败', error, { fps }))
    } finally {
      if (useEditor.getState().projectEpoch === projectEpoch) setBusy(false)
    }
  }

  appCommandsRef.current = {
    'file.import': () => {
      // 和菜单一致：忙的时候（导入 / 导出进行中）不再开一次导入
      if (useEditor.getState().busy) {
        setStatus('正在导入 / 导出，等它做完再导入')
        return
      }
      void importMedia()
    },
    'view.chat': openChat,
    'view.canvas': openCanvas,
    'view.music': openMusic,
    'view.motionDesign': openMotionDesign,
    'view.handAnim': openHandAnim,
    'view.apiSettings': () => setApiOpen(true),
    'view.resetLayout': resetLayout
  }

  /** 菜单项右侧的键位提示：现取命令目录（改键后跟着变）；没绑键不显示 */
  const keyOf = (id: string): string | undefined => shortcutLabel(id, keyOverrides) || undefined
  /** 菜单项点击 = 执行同一条命令（和按快捷键走同一段代码） */
  const run =
    (id: string) =>
      (): void => {
        runCommand(id)
      }



  /**
   * 完整合成导出：画面逐帧由预览引擎渲出来，音频走 ffmpeg 的完整混音图。
   *
   * 成品直接写进导出窗口里设的导出目录，文件名 = 时间线名。路径由主进程一次定好（exportTargets）：
   * 目录里有同名文件时那边会问一次覆盖还是自动改名，批量也只问一次。
   */
  const sendExports = async (paths: string[], copy?: ExportCopy): Promise<string> => {
    if (!paths.length) return ''
    let note = ''
    if (copy && paths.length === 1) {
      try {
        const local = await window.desktop.prepareManualUpload({ ...copy, videoPath: paths[0], cover: 'existing' })
        note = local.warning ? ' · ' + local.warning : ' · 已保存发布资料'
      } catch (e) { note = ' · 视频已导出，发布文案保存失败 ' + String(e) }
    }
    if (isExperimentalOn('accountDesk')) {
      try { await window.desktop.accountDesk.exports(paths) }
      catch (e) { note += ' · 账号管理未收录 ' + String(e) }
    }
    return note
  }
  const exportComposite = async (
    timelineIds: string[],
    settings: ExportSettings,
    cover: CoverFormat | null,
    trimAudioTail: boolean,
    copy?: ExportCopy
  ): Promise<void> => {
    // 点「导出」那一刻的工程（之后选目录、等确认期间的改动不算进这次导出，和原来一样）
    const project = useEditor.getState().project
    try {
      setBusy(true)
      const targets = await desktopCall('export', 'exportTargets', () =>
        window.desktop.exportTargets({
          names: timelineIds.map((id) => project.timelines.find((item) => item.id === id)?.name ?? id),
          container: settings.container
        })
      )
      if (targets.canceled) {
        uiAction('export', '合成导出被取消', { 原因: targets.message })
        setStatus(targets.message)
        return
      }
      const result = await runCompositeExport({
        project,
        settings,
        timelineIds,
        outputPaths: targets.paths,
        trimAudioTail
      })
      // 单条的 message 里已经带着文件路径；批量只有条数，补上导出到了哪个目录
      let message = result.outputs.length > 1 ? `${result.message}（${targets.dir}）` : result.message
      if (result.outputs.length && targets.renamed) message = `${message}；${targets.renamed} 条和目录里已有的文件同名，已自动加序号`
      if (targets.note) message = `${message}；${targets.note}`
      // 视频写好了才写同名封面。outputs 只含真正写完的文件：中途停止 / 部分失败时，给已经完成的那几条配封面
      if (result.outputs.length && cover) {
        const note = await exportCoverSidecars(result.outputs, cover)
        if (note) message = `${message}；${note}`
      }
      message += await sendExports(result.outputs, copy)
      setStatus(message)
      if (!result.canceled && result.outputs.length) setExportOpen(false)
    } catch (error) {
      setStatus(uiFail('export', '合成导出失败', error, { 时间线数: timelineIds.length }))
    } finally {
      setBusy(false)
    }
  }

  const exportVideo = async (
    timelineIds: string[],
    settings: ExportSettings,
    cover: CoverFormat | null,
    copy?: ExportCopy
  ): Promise<void> => {
    const project = useEditor.getState().project
    // 导出是最长的一条链路；这里记下界面侧的入参（编码器/码率由弹窗里的导出设置决定），
    // 主进程的 export 日志会接着往下记计划与每个分段
    uiAction('export', '用户发起导出', {
      时间线数: timelineIds.length,
      时间线: timelineIds,
      格式: settings.container,
      尺寸: settings.width && settings.height ? `${settings.width}x${settings.height}` : '跟工程',
      适配: settings.scaleMode,
      帧率: settings.fps ?? '跟工程',
      视频编码: settings.videoCodec,
      码率模式: settings.rateMode,
      码率或质量: settings.rateMode === 'constqp' ? `QP${settings.quality}` : settings.rateMode === 'quality' ? `q${settings.quality}` : settings.videoBitrate,
      音频: `${settings.audioCodec} ${settings.audioBitrate}`,
      GPU探测结论: gpu?.encoder ?? '(无)'
    })
    try {
      setBusy(true)
      const result = await desktopCall(
        'export',
        'exportProject',
        () =>
          window.desktop.exportProject({
            project,
            // encoder/videoBitrate 仍然传：主进程的导出计划用它决定快路径分支，
            // 真正生效的编码参数来自 settings
            encoder: videoCodecInfo(settings.videoCodec).hardware ? 'nvenc' : 'software',
            videoBitrate: settings.videoBitrate,
            timelineIds,
            settings
          }),
        { slowMs: 3_600_000 }
      )
      if (!result.canceled && result.outputPath) {
        uiAction('export', '导出完成', { outputPath: result.outputPath, count: result.count ?? 1 })
        let message =
          result.count && result.count > 1
            ? `已导出 ${result.count} 条时间线到 ${result.outputPath}`
            : `已导出 ${result.outputPath}`
        if (result.renamed) message = `${message}；${result.renamed} 条和目录里已有的文件同名，已自动加序号`
        if (result.note) message = `${message}；${result.note}`
        if (cover) {
          // 批量时 outputPath 是文件夹，每条的文件路径只能从 outputs 拿（文件名是主进程拼的）
          const videos = result.outputs ?? (result.count && result.count > 1 ? [] : [result.outputPath])
          const note = await exportCoverSidecars(videos, cover)
          if (note) message = `${message}；${note}`
        }
        message += await sendExports(result.outputs ?? ((result.count ?? 1) === 1 ? [result.outputPath] : []), copy)
        setStatus(message)
        setExportOpen(false)
      } else {
        uiAction('export', '导出被取消', { canceled: result.canceled })
      }
    } catch (error) {
      setStatus(uiFail('export', '导出失败', error, { 时间线数: timelineIds.length }))
    } finally {
      setBusy(false)
    }
  }

  function viewPublicLink(url: string) {
    void window.desktop.openExternal(url).catch(() => setStatus('浏览器无法打开链接，请访问 ' + url))
  }
  const menus: Menu[] = [
    {
      title: '文件',
      items: [
        { label: '开始页…', action: run('file.startPage'), shortcut: keyOf('file.startPage') },
        { label: '新建', action: run('file.new'), shortcut: keyOf('file.new') },
        { label: '打开…', action: run('file.open'), shortcut: keyOf('file.open') },
        menuDivider,
        {
          // 有路径时静默写回，标题里带上「*」提示有未保存的修改
          label: dirty ? '保存 *' : '保存',
          action: run('file.save'),
          shortcut: keyOf('file.save'),
          disabled: saving
        },
        { label: '另存为…', action: run('file.saveAs'), shortcut: keyOf('file.saveAs'), disabled: saving },
        { label: '立即自动保存草稿', action: run('file.autosave'), shortcut: keyOf('file.autosave') },
        menuDivider,
        { label: '导入素材…', action: run('file.import'), shortcut: keyOf('file.import'), disabled: busy },
        {
          /**
           * 失链素材的出口。
           *
           * 工程里的素材是绝对路径，素材或工程一搬家就全部打不开，而在这之前
           * 界面上完全没有提示 —— 用户只看到预览一片黑。打开工程时主进程已经
           * 自动试过一轮（工程目录 + 历史导入目录），这个入口是给「搬到了程序
           * 猜不到的地方」用的：换机器、从别人那里拷来的工程。
           */
          label: missingAssets.length ? `定位素材…（${missingAssets.length} 个找不到）` : '定位素材…',
          action: () => void relinkMissingAssets(),
          disabled: busy
        },
        { label: '导出…', action: run('file.export'), disabled: busy, shortcut: keyOf('file.export') }
      ]
    },
    {
      title: '编辑',
      items: [
        {
          // 菜单里带上「撤销什么」：没有这一句，用户不敢按（不知道会丢掉哪一步）
          label: canUndo ? `撤销 ${undoLabel}` : '撤销',
          shortcut: keyOf('edit.undo'),
          disabled: !canUndo,
          action: run('edit.undo')
        },
        {
          label: canRedo ? `重做 ${redoLabel}` : '重做',
          shortcut: keyOf('edit.redo'),
          disabled: !canRedo,
          action: run('edit.redo')
        },
        menuDivider,
        { label: '剪切片段', action: run('edit.cut'), shortcut: keyOf('edit.cut') },
        { label: '复制片段', action: run('edit.copy'), shortcut: keyOf('edit.copy') },
        { label: '在播放头粘贴', action: run('edit.paste'), shortcut: keyOf('edit.paste') },
        { label: '删除', action: run('edit.delete'), shortcut: keyOf('edit.delete') },
        { label: '全选片段', action: run('edit.selectAll'), shortcut: keyOf('edit.selectAll') },
        { label: '取消选择', action: run('edit.deselect'), shortcut: keyOf('edit.deselect') },
        menuDivider,
        { label: '分割', action: run('edit.split'), shortcut: keyOf('edit.split') },
        { label: '全轨分割', action: run('edit.splitAll'), shortcut: keyOf('edit.splitAll') },
        { label: '画面定格', action: run('edit.freeze'), shortcut: keyOf('edit.freeze') },
        { label: '添加标记', action: run('edit.addMarker'), shortcut: keyOf('edit.addMarker') },
        { label: '分离音频', action: run('edit.unlinkAudio'), shortcut: keyOf('edit.unlinkAudio') },
        { label: '恢复音频', action: run('edit.relinkAudio'), shortcut: keyOf('edit.relinkAudio') },
        { label: '隐藏/显示效果', action: run('edit.toggleHidden'), shortcut: keyOf('edit.toggleHidden') },
        menuDivider,
        { label: '建立复合片段', action: run('compound.create'), shortcut: keyOf('compound.create') },
        { label: '进入复合片段', action: run('compound.enter'), shortcut: keyOf('compound.enter') },
        { label: '返回上级时间线', action: run('compound.exit'), shortcut: keyOf('compound.exit') },
        { label: '解散复合片段', action: run('compound.dissolve'), shortcut: keyOf('compound.dissolve') }
      ]
    },
    {
      // 播放定位、时间线工具、缩放：都是快捷键用得最多的，菜单上列出来，键位一眼能查到
      title: '时间线',
      items: [
        { label: '播放 / 暂停', action: run('play.toggle'), shortcut: keyOf('play.toggle') },
        { label: '跳到开头', action: run('play.start'), shortcut: keyOf('play.start') },
        { label: '跳到结尾', action: run('play.end'), shortcut: keyOf('play.end') },
        { label: '上一个剪辑点', action: run('play.prevEdit'), shortcut: keyOf('play.prevEdit') },
        { label: '下一个剪辑点', action: run('play.nextEdit'), shortcut: keyOf('play.nextEdit') },
        menuDivider,
        { label: '选择工具', action: run('tool.select'), shortcut: keyOf('tool.select') },
        { label: '剃刀工具', action: run('tool.razor'), shortcut: keyOf('tool.razor') },
        { label: '涟漪剪辑工具', action: run('tool.ripple'), shortcut: keyOf('tool.ripple') },
        { label: '滚动剪辑工具', action: run('tool.roll'), shortcut: keyOf('tool.roll') },
        { label: '滑移工具', action: run('tool.slip'), shortcut: keyOf('tool.slip') },
        { label: '滑动工具', action: run('tool.slide'), shortcut: keyOf('tool.slide') },
        { label: '整体推动工具', action: run('tool.spacer'), shortcut: keyOf('tool.spacer') },
        menuDivider,
        { label: '放大时间线', action: run('timeline.zoomIn'), shortcut: keyOf('timeline.zoomIn') },
        { label: '缩小时间线', action: run('timeline.zoomOut'), shortcut: keyOf('timeline.zoomOut') },
        { label: '适应时间线', action: run('timeline.zoomFit'), shortcut: keyOf('timeline.zoomFit') },
        { label: '吸附 开 / 关', action: run('timeline.snap'), shortcut: keyOf('timeline.snap') }
      ]
    },
    {
      title: '视图',
      items: [
        /**
         * 面板项是勾选项：勾 = 正显示着，不勾 = 没显示；点一下显示 / 隐藏。
         * 勾用函数现算：flexlayout 的布局是原地改的，关掉一个页签 App 不会重渲染，存布尔值的话勾会停在旧状态。
         *
         * 带窗口的那几个（对话、画布、音乐、动效设计、手绘动画）下面有专用的「打开 / 停靠」两条，
         * 走 togglePanel 会绕过 store 里的三态，导致浮窗和页签同时存在，所以不在这一组里。
         */
        ...Object.values(PANELS)
          .filter(
            (id) =>
              id !== PANELS.chat &&
              id !== PANELS.canvas &&
              id !== PANELS.music &&
              id !== PANELS.motionDesign &&
              id !== PANELS.handAnim
          )
          .map((id) => ({
            label: PANEL_TITLES[id],
            checked: () => Boolean(modelRef.current.getNodeById(id)),
            action: () => togglePanel(model, id)
          })),
        menuDivider,
        // 窗口：勾 = 开着（浮窗或停靠都算），点一下开 / 关；「停靠」那条把它收进页签
        {
          label: '对话窗口',
          checked: agentMode !== 'hidden',
          action: () => (useAgent.getState().mode === 'hidden' ? openChat() : hideChat()),
          shortcut: keyOf('view.chat')
        },
        { label: '停靠对话', action: dockChat },
        {
          label: 'AI 画布',
          checked: canvasMode !== 'hidden',
          action: () => (useCanvas.getState().mode === 'hidden' ? openCanvas() : hideCanvas()),
          shortcut: keyOf('view.canvas')
        },
        { label: '停靠画布', action: dockCanvas },
        {
          label: 'AI 音乐',
          checked: musicMode !== 'hidden',
          action: () => (useMusic.getState().mode === 'hidden' ? openMusic() : hideMusic()),
          shortcut: keyOf('view.music')
        },
        { label: '停靠音乐', action: dockMusic },
        {
          label: '动效设计',
          checked: motionDesignMode !== 'hidden',
          action: () => (useMotionDesign.getState().mode === 'hidden' ? openMotionDesign() : hideMotionDesign()),
          shortcut: keyOf('view.motionDesign')
        },
        { label: '停靠动效设计', action: dockMotionDesign },
        // 手绘动画是实验功能：没开启时灰掉、不勾，悬停说明去哪打开
        {
          label: '手绘动画',
          badge: '实验',
          checked: handAnimOn && handAnimMode !== 'hidden',
          disabled: !handAnimOn,
          title: handAnimOn ? undefined : experimentalOffMessage('handAnim'),
          action: () => (useAnimStudio.getState().mode === 'hidden' ? openHandAnim() : hideHandAnim()),
          shortcut: keyOf('view.handAnim')
        },
        {
          label: '停靠手绘动画',
          disabled: !handAnimOn,
          title: handAnimOn ? undefined : experimentalOffMessage('handAnim'),
          action: dockHandAnim
        },
        menuDivider,
        { label: '并列预览', action: splitPreviewMonitors },
        { label: '添加时间线', action: createTimelineInWindow },
        menuDivider,
        { label: '设置…', action: run('view.settings'), shortcut: keyOf('view.settings') },
        { label: '重置布局', action: run('view.resetLayout'), shortcut: keyOf('view.resetLayout') }
      ]
    },
    {
      title: '对话',
      action: openChat
    },
    ...(fleetOn ? [{
      title: '鼠标片头',
      badge: '实验',
      tooltip: '从当前工程可见的真实片段和缩略图生成独立片头',
      action: () => {
        useEditor.getState().setPlaying(false)
        setFleetOpen(true)
      }
    }] : []),
    ...(referenceOn ? [{
      title: '参考视频',
      action: () => setReferenceOpen(true),
      badge: '实验',
      tooltip: '下载并回看抖音参考视频，可附到学习复刻输入框'
    }] : []),
    {
      title: 'AI画布',
      action: openCanvas
    },
    {
      title: 'AI音乐',
      action: openMusic
    },
    {
      title: '动效设计',
      action: openMotionDesign
    },
    // 实验功能：没在「设置 → 实验功能」里打开时，菜单栏上不显示这个按钮
    ...(handAnimOn
      ? [
        {
          title: '手绘动画',
          action: openHandAnim,
          badge: '实验',
          tooltip: '手绘动画（实验功能）'
        }
      ]
      : []),
    // 实验功能：录软件界面做教程（跟随鼠标放大），点开是录制控制面板
    ...(tutorialOn
      ? [
        {
          title: '教程',
          action: () => setTutorialOpen(true),
          badge: '实验',
          tooltip: '教程录屏（实验功能）：录软件界面，画面跟着鼠标放大，录完进素材库'
        }
      ]
      : []),
    ...(aiLiveOn
      ? [
        {
          title: 'AI 剪辑直播',
          action: () => { void openAiLive() },
          badge: '实验',
          tooltip: 'AI 剪辑直播（实验功能）：独立预览、时间线跟拍、对话框选及自动导播'
        }
      ]
      : []),
    // 实验功能：自动发布（单独的发布窗口：勾平台、写标题和话题、定时，模拟鼠标键盘在各平台网页上发）
    ...(accountDeskOn ? [{
      title: '账号管理',
      action: () => void window.desktop.accountDesk.open(),
      badge: '实验',
      tooltip: '按账号和合集预览 AI 成片，审批投稿与登记发布结果'
    }] : []),
    ...(autoPublishOn
      ? [
        {
          title: '自动发布',
          action: () => void window.desktop.autoPublishOpen(),
          badge: '实验',
          tooltip: '自动发布（实验功能）：抖音 / B站 / YouTube / IG / X / 快手 / 公众号，可定时，自动填标题、#话题、传封面'
        }
      ]
      : []),
    // 实验功能：抖音助手（单独的窗口：抖音官方接口的发布 / 作品复盘 / 评论 / 搜索 + 自己的 AI 对话框）
    ...(douyinAssistantOn
      ? [
        {
          title: '抖音助手',
          action: () => openDouyinAssistantWindow(),
          badge: '实验',
          tooltip: '抖音助手（实验功能）：抖音官方接口发布、复盘作品、回评论、搜同题材；窗口里的 AI 对话框能和 AI 剪辑互相调用'
        }
      ]
      : []),
    // 实验功能：快捷工作流（单独的窗口：按场景做好的一条龙出片流程，一批任务按顺序跑）
    ...(quickFlowOn
      ? [
        {
          title: '快捷工作流',
          action: openQuickFlowWindow,
          badge: '实验',
          tooltip: '快捷工作流（实验功能）：真人口播 / 无声口播对口型 / 无真人口播 / 角色主播 / 视频翻新 / 视频转文章，选好风格和音色，一批素材一键出片'
        }
      ]
      : []),
    {
      title: '设置',
      items: [
        { label: '设置…', action: run('view.settings') },
        { label: '软件更新…', action: openProgramUpdates },
        { label: '硬件自检…', action: () => setHardwareCheckOpen(true) },
        menuDivider,
        // 插件列表：悬停在「扩展」上右边展开，点一个插件打开它的窗口（见 lib/pluginMenu.ts）
        pluginExtensions
      ]
    },
    {
      title: 'API配置',
      action: run('view.apiSettings')
    },
    {
      title: '帮助',
      items: [
        { label: '软件更新…', action: openProgramUpdates },
        { label: '支持与关注…', action: () => setCommunityOpen(true) },
        { label: '剪辑技能样片 ↗', action: () => viewPublicLink(publicLinks.skills) },
        { label: '原生 MCP 接入指南 ↗', action: () => viewPublicLink(publicLinks.mcp) },
        { label: 'GitHub 开源仓库 ↗', action: () => viewPublicLink(publicLinks.project) },
        menuDivider,
        {
          // 弹窗：全部快捷键分类列出，可搜索、可改键（原来这里只是往状态栏塞一行，一半看不到）
          label: '快捷键…',
          action: () => useShortcuts.getState().setOpen(true),
          shortcut: keyOf('help.shortcuts')
        },
        {
          label: '打开预览日志',
          action: () => void window.desktop.openLogFolder()
        },
        {
          // 报障入口：预览面板里的 HUD 可能被收起或看不到，菜单里必须也有一个
          label: '复制诊断报告',
          action: () => {
            uiAction('menu', '复制诊断报告')
            setStatus('正在汇总诊断…')
            void copyDiagnostics(400).then((ok) => {
              setStatus(ok ? '诊断报告已复制到剪贴板，可直接粘贴给开发者' : '剪贴板不可用，诊断已输出到控制台')
            })
          }
        },
        {
          label: '刷新日志到文件',
          action: () => {
            void desktopCall('log', 'flushLog', () => window.desktop.flushLog())
              .then((path) => setStatus(`日志已落盘：${path}`))
              .catch((error: unknown) => setStatus(uiFail('log', '刷新日志失败', error)))
          }
        },
        menuDivider,
        {
          // 软件说明、版本、权限与开源致谢
          label: '关于 剪辑高手9527 开源版…',
          action: () => setAboutOpen(true)
        }
      ]
    },
    {
      title: '支持与关注',
      tooltip: '哔哩哔哩、抖音、微信公众号、赞赏、YouTube、Instagram、X 与版本对比',
      action: () => setCommunityOpen(true)
    }
  ]

  /**
   * 停靠区单独 memo：App 每次重渲染（状态栏文字、忙碌、未保存标记、撤销菜单文字……几乎每次操作都会变）
   * 都会让 `<Layout>` 重渲染，而 flexlayout 每次外层重渲染都把 parentRedrawRevision 加一，
   * 所有**看得见的页签内容**（时间线、预览、属性、素材面板）跟着整棵重渲染一遍 —— 跟它们的数据变没变无关。
   * 启动后那几秒状态栏连着报「已启用字体」「已装载资产」，这时最大化就和这几遍整树重渲染撞在一起。
   *
   * 页签内容该刷新的情形都不靠这个：各面板订阅自己的 store；改了页签绑定（时间线 id）的地方
   * 统一走 flexLayout.ts 的 redrawTabContent()（见那里的说明）。
   */
  const dockLayout = useMemo(
    () => (
      <Layout
        ref={layoutRef}
        model={model}
        factory={factory}
        onModelChange={onModelChange}
        onAction={onLayoutAction}
        realtimeResize
      />
    ),
    [model, factory, onModelChange, onLayoutAction]
  )

  return (
    <div className="app">
      {panelLive && (
        <button type="button" title="断开本机工作台，保留工程"
          onClick={() => window.desktop.stopEditorPanel()}
          style={{position:'fixed',top:2,right:2,zIndex:2147483647,padding:'3px 10px',border:'1px solid #99d9f6',color:'#fff',background:'#1044a8',borderRadius:5,cursor:'pointer',fontSize:12}}>
          工作台已连接 · 断开
        </button>
      )}
      <MenuBar
        menus={menus}
        status={status}
        brand="剪辑高手9527 · 开源版"
        accessory={<WorkspaceTabs />}
      />
      <div className={workspacePage === 'scene3d' ? 'dock-root dock-root--covered' : 'dock-root'} ref={dockRef}>
        {dockLayout}
        {workspacePage === 'scene3d' && scene3dOn ? <Scene3dPage /> : null}
        {agentMode === 'float' ? (
          <AgentFloat host={dockRef.current} onDock={dockChat} onClose={hideChat} />
        ) : null}
        {canvasMode === 'float' ? (
          <CanvasFloat host={dockRef.current} onDock={dockCanvas} onClose={hideCanvas} />
        ) : null}
        {musicMode === 'float' ? (
          <MusicFloat host={dockRef.current} onDock={dockMusic} onClose={hideMusic} />
        ) : null}
        {motionDesignMode === 'float' ? (
          <MotionDesignFloat host={dockRef.current} onDock={dockMotionDesign} onClose={hideMotionDesign} />
        ) : null}
        {handAnimMode === 'float' ? <AnimStudioFloat host={dockRef.current} onDock={dockHandAnim} onClose={hideHandAnim} /> : null}
        {/* 插件窗口：从「设置 → 扩展」点开的插件面板 */}
        <PluginWindows host={dockRef.current} />
      </div>
      {/* 水果助手（实验功能）：AI 剪辑执行操作时，各窗口角落里的水果角色做出看得见的动作 */}
      {fruitBuddyOn && workspacePage !== 'scene3d' ? <FruitBuddyLayer /> : null}
      <ExportDialog
        open={exportOpen}
        busy={busy}
        hardwareAvailable={gpu?.hasNvenc === true}
        hardwareNote={gpu && !gpu.hasNvenc ? gpu.message : ''}
        onClose={() => setExportOpen(false)}
        onExport={(ids, settings, mode, cover, options) =>
          void (mode === 'composite'
            ? exportComposite(ids, settings, cover, options.trimAudioTail, options.copy)
            : exportVideo(ids, settings, cover, options.copy))
        }
      />
      <ApiSettingsDialog open={apiOpen} onClose={() => setApiOpen(false)} onSaved={setStatus} />
      <SettingsDialog />
      <ProgramUpdates />
      {fleetOn && fleetOpen && <CursorFleetDialog onClose={() => setFleetOpen(false)} />}
      {referenceOn && <DouyinReferenceDialog open={referenceOpen} onClose={() => setReferenceOpen(false)} onLearn={openChat} />}
      {hardwareCheckOpen && <HardwareCheckDialog onClose={() => setHardwareCheckOpen(false)} />}
      <MattingConfirmDialog />
      {/* 封面编辑器的 AI 抠像窗口（图片属性、画布右键、编辑工具栏、模板填空都能打开） */}
      <CoverMatteDialog />
      <StartupDialog />
      <ShortcutsDialog />
      <AboutDialog
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onCommunity={() => { setAboutOpen(false); setCommunityOpen(true) }}
      />
      {communityOpen && <CommunityDialog onClose={() => setCommunityOpen(false)} />}
      {tutorialOn ? <TutorialRecorderDialog open={tutorialOpen} onClose={() => setTutorialOpen(false)} /> : null}
      {/* 快捷工作流（实验功能）：正在跑 / 暂停 / 等确认时的横幅，跑的时候锁住编辑 */}
      <QuickFlowBanner />
      {/* 时间线工具栏「旁白」的录音面板（开关在 lib/narration.ts 的 store 里） */}
      <NarrationPanel />
      {/* AI 剪辑大测评：一键任务的设置窗口 + 右下角的进度面板（停止键、进度、日志） */}
      <AiEvalSetupDialog />
      <AiEvalProgressPanel />
    </div>
  )
}
