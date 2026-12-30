import {
  Actions,
  DockLocation,
  Model,
  TabNode,
  TabSetNode,
  type IJsonModel,
  type IJsonTabNode
} from 'flexlayout-react'
import { persistWrite } from '../lib/storeLog'
import { uiAction, uiFail, uiWarn } from '../lib/uiLog'

export const PANELS = {
  assets: 'assets',
  motion: 'motion',
  sfx: 'sfx',
  effects: 'effects',
  stickers: 'stickers',
  subtitles: 'subtitles',
  tts: 'tts',
  externalAssets: 'externalAssets',
  source: 'source',
  preview: 'preview',
  cover: 'cover',
  inspector: 'inspector',
  keyframes: 'keyframes',
  keyframeCurve: 'keyframeCurve',
  scope: 'scope',
  timeline: 'timeline',
  chat: 'chat',
  canvas: 'canvas',
  music: 'music',
  motionDesign: 'motionDesign',
  handAnim: 'handAnim'
} as const

/**
 * 已经撤掉的页签：「AI 视频」「AI 故事板」两个窗口并进了 AI 画布（视频节点、故事板节点）。
 * 老版本存下来的布局里可能还停着这两个页签，打开时会是空白页签 —— 启动时用 {@link dropRetiredTabs} 摘掉。
 */
export const RETIRED_PANELS: readonly string[] = ['videoGen', 'storyboard']

export const PANEL_TITLES: Record<string, string> = {
  [PANELS.assets]: '项目',
  [PANELS.motion]: '动效',
  [PANELS.sfx]: '音效',
  [PANELS.effects]: '视频效果',
  [PANELS.stickers]: '贴纸动画',
  [PANELS.subtitles]: '字幕',
  [PANELS.tts]: 'TTS',
  [PANELS.externalAssets]: '外部资产',
  [PANELS.source]: '源预览',
  [PANELS.preview]: '节目预览',
  [PANELS.cover]: '封面',
  [PANELS.inspector]: '属性',
  [PANELS.keyframes]: '关键帧',
  [PANELS.keyframeCurve]: '关键帧曲线',
  [PANELS.scope]: '示波器',
  [PANELS.timeline]: '时间轴',
  [PANELS.chat]: '对话',
  [PANELS.canvas]: 'AI 画布',
  [PANELS.music]: 'AI 音乐',
  [PANELS.motionDesign]: '动效设计',
  [PANELS.handAnim]: '手绘动画'
}

/**
 * v18：从 v17 迁移时把顶行三块的宽度复原一次（见 `repairLegacyLayout`）。
 * 旧版本存下来的顶行宽度可能已经被「贴合预览」在面板最大化时压坏了，光修代码不会自己好。
 */
const STORAGE_KEY = 'kb.flex.layout.v18'

export const DOCK = {
  top: 'dock-top',
  assets: 'dock-assets',
  preview: 'dock-preview',
  inspector: 'dock-inspector',
  bottom: 'dock-bottom',
  timeline: 'dock-timeline'
} as const

/** 顶行三块的默认宽度比例：项目 / 预览 / 属性 */
const TOP_WEIGHTS: Record<string, number> = {
  [DOCK.assets]: 32,
  [DOCK.preview]: 46,
  [DOCK.inspector]: 22
}

export type TimelineTabConfig = {
  timelineId?: string
}

let layoutModel: Model | null = null

export function attachLayoutModel(model: Model): void {
  layoutModel = model
}

/**
 * 强制 flexlayout 重画**页签内容**（不只是页签条）。由 `<Layout>` 的 ref 注入。
 *
 * ## 为什么非要有这个
 *
 * flexlayout 的 `TabContentRenderer` 是 `React.memo`，它的比较函数只看
 * `windowId` / `fullRedrawRevision` / `parentRedrawRevision` 三个值，**完全不看
 * `tabNode` 的属性**。而 `Actions.updateNodeAttributes` 是**原地改** TabNode
 * （对象引用不变），改完只触发 `redrawLayout()` —— 那个只加 `layoutRedrawRevision`，
 * 正好不在比较函数里。
 *
 * 后果就是「改页签绑的时间线」这件事只有一半会生效：
 * 页签条（名字）由另一个组件渲染，跟着 `layoutRedrawRevision` 更新了；
 * 而页签内容里的 `<Timeline timelineId={...}>` 压根没被重新创建，
 * 手上还攥着**旧的** timelineId。
 *
 * 这就是「名称已经是那条时间线了，但内容没切过来」的确切成因。
 * 它时好时坏，是因为 `parentRedrawRevision` 会在外层 `<Layout>` 每次重渲染时 +1 ——
 * 如果同一次操作顺带改了 App 订阅的 store 字段（比如 `activeTimelineId` 真的变了），
 * App 重渲染就把内容捎带着刷新了；而当 `setActiveTimeline` 因为「已经是这条」提前返回、
 * 或者重绑发生在 `useEffect` 里（打开工程后的兜底同步）时，就没人来刷这一下。
 *
 * 所以：凡是改了页签 `config.timelineId` 的地方，都必须显式调一次这个。
 */
let layoutRedraw: (() => void) | null = null

export function attachLayoutRedraw(redraw: (() => void) | null): void {
  layoutRedraw = redraw
}

function redrawTabContent(): void {
  if (!layoutRedraw) {
    // 没注入就意味着上面那个 bug 还在：宁可留一条日志，也不要静默地半生效
    uiWarn('layout', '页签内容重画钩子未注入，切换时间线可能只改到名字')
    return
  }
  layoutRedraw()
}

/**
 * 「正在程序化重绑时间线页签」。
 *
 * `revealTimeline` / `retargetTimelineTab` 都是两段式：先 `updateNodeAttributes`
 * 改绑定，再 `selectTab` 选中。每个 `doAction` 都会同步触发一次 `onModelChange`，
 * 而 App 的 `onModelChange` 会**反向**从「当前选中页签」回灌 `setActiveTimeline` ——
 * 于是第一段之后（新 config 已就位、但选中的还是旧页签）会先把 `activeTimelineId`
 * 拨回旧值，第二段才纠正回来。一次切换里 `setActiveTimeline` 被打两次，
 * 每次都清空选中、停播、重发播放头广播，表现为切换瞬间选中丢失、播放头闪回。
 *
 * 置上这个标志，让反向回灌在程序化切换期间闭嘴 —— 程序化切换的目标本来就是
 * 调用方自己定的，不需要从界面反推。
 */
let retargeting = 0

export function isRetargetingTimelineTab(): boolean {
  return retargeting > 0
}

/**
 * 程序化切换**全部做完之后**调一次。
 *
 * 光「压住中间态」是不够的：有些重绑没有配套的 `setActiveTimeline`
 * （比如换工程后 `closeRemovedTimelineTabs` 删掉了当前选中的陈旧页签，
 * flexlayout 会自动选中同组里的另一个），这时还是得从最终选中的页签
 * 反推一次 store，否则 `activeTimelineId` 和界面显示的就是两条线。
 * 区别只在于：只反推**最终状态**这一次，不再被中间态打断。
 */
let retargetSettled: (() => void) | null = null

export function attachTimelineTabSettled(fn: (() => void) | null): void {
  retargetSettled = fn
}

function duringRetarget(run: () => void): void {
  retargeting += 1
  try {
    run()
  } finally {
    retargeting -= 1
    if (retargeting === 0) retargetSettled?.()
  }
}

export function tabTimelineId(node: TabNode): string | undefined {
  return (node.getConfig() as TimelineTabConfig | undefined)?.timelineId
}

/**
 * 把一个时间线页签重绑到另一条时间线（config + 名字一起改），并让内容跟着重画。
 *
 * 所有重绑都必须走这里，不要各处自己拼 `updateNodeAttributes` ——
 * 漏掉 `redrawTabContent()` 的那一处就会复现「名字变了内容没变」。
 */
function bindTimelineTab(model: Model, nodeId: string, timeline: { id: string; name: string }): void {
  model.doAction(
    Actions.updateNodeAttributes(nodeId, {
      config: { timelineId: timeline.id },
      name: timeline.name
    })
  )
}

export const defaultJson: IJsonModel = {
  global: {
    tabEnableClose: true,
    tabEnableRename: false,
    tabSetEnableMaximize: true,
    tabSetEnableDivide: true,
    tabSetEnableDrop: true,
    tabSetMinWidth: 120,
    tabSetMinHeight: 80,
    tabEnablePopout: false
  },
  borders: [],
  layout: {
    type: 'row',
    children: [
      {
        type: 'row',
        weight: 100,
        children: [
          {
            type: 'row',
            id: DOCK.top,
            weight: 50,
            children: [
              {
                type: 'tabset',
                id: DOCK.assets,
                weight: TOP_WEIGHTS[DOCK.assets],
                children: [
                  { type: 'tab', id: PANELS.assets, name: PANEL_TITLES.assets, component: PANELS.assets },
                  { type: 'tab', id: PANELS.motion, name: PANEL_TITLES.motion, component: PANELS.motion },
                  { type: 'tab', id: PANELS.sfx, name: PANEL_TITLES.sfx, component: PANELS.sfx },
                  { type: 'tab', id: PANELS.effects, name: PANEL_TITLES.effects, component: PANELS.effects },
                  { type: 'tab', id: PANELS.stickers, name: PANEL_TITLES.stickers, component: PANELS.stickers },
                  { type: 'tab', id: PANELS.subtitles, name: PANEL_TITLES.subtitles, component: PANELS.subtitles },
                  { type: 'tab', id: PANELS.tts, name: PANEL_TITLES.tts, component: PANELS.tts },
                  { type: 'tab', id: PANELS.externalAssets, name: PANEL_TITLES.externalAssets, component: PANELS.externalAssets }
                ]
              },
              {
                type: 'tabset',
                id: DOCK.preview,
                weight: TOP_WEIGHTS[DOCK.preview],
                children: [
                  { type: 'tab', id: PANELS.source, name: PANEL_TITLES.source, component: PANELS.source },
                  { type: 'tab', id: PANELS.preview, name: PANEL_TITLES.preview, component: PANELS.preview },
                  // 封面画布默认就在「节目预览」右边（同一个标签组，不是独立区域）
                  { type: 'tab', id: PANELS.cover, name: PANEL_TITLES.cover, component: PANELS.cover }
                ]
              },
              {
                type: 'tabset',
                id: DOCK.inspector,
                weight: TOP_WEIGHTS[DOCK.inspector],
                children: [
                  {
                    type: 'tab',
                    id: PANELS.inspector,
                    name: PANEL_TITLES.inspector,
                    component: PANELS.inspector
                  },
                  // 关键帧面板停在「属性」标题右边，关键帧曲线再停在关键帧右边（同一个标签组）
                  {
                    type: 'tab',
                    id: PANELS.keyframes,
                    name: PANEL_TITLES.keyframes,
                    component: PANELS.keyframes
                  },
                  {
                    type: 'tab',
                    id: PANELS.keyframeCurve,
                    name: PANEL_TITLES.keyframeCurve,
                    component: PANELS.keyframeCurve
                  },
                  // 示波器（直方图 / RGB 分量 / 亮度波形 / 矢量）停在关键帧曲线右边
                  {
                    type: 'tab',
                    id: PANELS.scope,
                    name: PANEL_TITLES.scope,
                    component: PANELS.scope
                  }
                ]
              }
            ]
          },
          {
            type: 'row',
            id: DOCK.bottom,
            weight: 50,
            children: [
              {
                type: 'tabset',
                id: DOCK.timeline,
                weight: 100,
                children: [
                  { type: 'tab', id: PANELS.timeline, name: '时间线 1', component: PANELS.timeline }
                ]
              }
            ]
          }
        ]
      }
    ]
  }
}

export function buildModel(): Model {
  return Model.fromJson(defaultJson)
}

/** 布局 JSON 里的行 / 标签组 / 页签，只取这里要改的几个字段 */
type LayoutJsonNode = {
  type?: string
  id?: string
  weight?: number
  maximized?: boolean
  children?: LayoutJsonNode[]
}

function visitLayoutJson(json: IJsonModel, visit: (node: LayoutJsonNode) => void): void {
  const walk = (node: LayoutJsonNode | undefined): void => {
    if (!node) return
    visit(node)
    for (const child of node.children ?? []) walk(child)
  }
  walk(json.layout as LayoutJsonNode)
  // 弹出 / 浮动的子布局（本程序关掉了弹出，这里只是不漏）
  for (const sub of [...Object.values(json.subLayouts ?? {}), ...Object.values(json.popouts ?? {})]) {
    walk((sub as { layout?: LayoutJsonNode }).layout)
  }
}

/**
 * 「面板最大化」不存盘。
 *
 * 双击页签 / 点标签组右上角的 □ 都会把这一组铺满整个界面，这是临时看一眼用的；
 * 原来它跟着布局一起存，下次启动一打开就是某个面板占满全屏 —— 而且在那个状态下
 * 「贴合预览」会把顶行的宽度量坏。存盘和读盘两头都去掉，旧存档里已有的也一并清掉。
 */
function dropMaximized(json: IJsonModel): void {
  visitLayoutJson(json, (node) => {
    if (node.type === 'tabset' && 'maximized' in node) delete node.maximized
  })
}

/**
 * 从旧版本键迁移时，顶行三块（项目 / 预览 / 属性）的宽度回到默认比例，只做这一次。
 *
 * 旧版本的「贴合预览」在面板最大化时会把项目栏压到 180、属性栏压到 160 并存盘，
 * 已经存坏的布局光修代码不会自己好。结构、页签、选中、上下比例都不动 ——
 * 预览栏的宽度本来就由贴合预览按 16:9 自动算，真正被重置的只有属性栏的宽度占比。
 */
function repairLegacyLayout(json: IJsonModel): boolean {
  let repaired = false
  visitLayoutJson(json, (node) => {
    if (node.type !== 'row' || node.id !== DOCK.top) return
    const children = node.children ?? []
    if (children.length !== 3 || !children.every((child) => child.id && child.id in TOP_WEIGHTS)) return
    for (const child of children) child.weight = TOP_WEIGHTS[child.id as string]
    repaired = true
  })
  return repaired
}

export function saveModel(model: Model): void {
  // 立刻存的这一份最新：还没写的那份旧的作废（否则它晚到会把新布局盖回去，比如重置布局之后）
  cancelScheduledSave()
  const json = model.toJson()
  dropMaximized(json)
  // 布局每次拖动面板都会存，失败会让「下次打开布局又变回去」——原来是空 catch
  persistWrite('layout', STORAGE_KEY, JSON.stringify(json))
}

/**
 * 布局变化的存盘攒一下再写。
 *
 * 拖分隔条、窗口最大化时的贴合预览一秒能改几十次比例，每次都整份 toJson + JSON.stringify +
 * 同步写 localStorage，全压在拖动 / 最大化的那几帧里。停下来 400ms 再存最后一份；
 * 关窗口 / 刷新前（pagehide、beforeunload）把没写的补写掉。
 */
const SAVE_DELAY_MS = 400
let pendingSave: { model: Model; timer: number } | null = null

function cancelScheduledSave(): void {
  if (!pendingSave) return
  window.clearTimeout(pendingSave.timer)
  pendingSave = null
}

export function scheduleSaveModel(model: Model): void {
  if (pendingSave) window.clearTimeout(pendingSave.timer)
  pendingSave = { model, timer: window.setTimeout(flushScheduledSave, SAVE_DELAY_MS) }
}

export function flushScheduledSave(): void {
  const pending = pendingSave
  if (!pending) return
  saveModel(pending.model)
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushScheduledSave)
  window.addEventListener('beforeunload', flushScheduledSave)
}

/** 老版本布局的键，按新到旧依次尝试迁移。 */
const LEGACY_KEYS = [
  'kb.flex.layout.v17',
  'kb.flex.layout.v16',
  'kb.flex.layout.v15',
  'kb.flex.layout.v14',
  'kb.flex.layout.v12',
  'kb.flex.layout.v11',
  'kb.flex.layout.v10'
]

export function loadModel(): Model | null {
  let raw: string | null = null
  let usedKey = STORAGE_KEY
  try {
    raw = localStorage.getItem(STORAGE_KEY)
    if (raw === null) {
      for (const key of LEGACY_KEYS) {
        const legacy = localStorage.getItem(key)
        if (legacy !== null) {
          raw = legacy
          usedKey = key
          // 从旧版本键迁移过来：值得记一条，布局若有异常好定位到迁移
          uiAction('layout', '从旧版本布局键迁移', { key })
          break
        }
      }
    }
  } catch (error) {
    uiFail('layout', 'localStorage 不可用，布局将使用默认值', error)
    return null
  }
  if (raw === null) {
    uiAction('layout', '没有已保存的布局，使用默认布局')
    return null
  }
  try {
    const json = JSON.parse(raw) as IJsonModel
    dropMaximized(json)
    if (usedKey !== STORAGE_KEY && repairLegacyLayout(json)) {
      uiAction('layout', '迁移旧布局：顶行三块宽度复原为默认比例', { key: usedKey })
    }
    const model = Model.fromJson(json)
    ensureMotionTab(model)
    ensureSfxTab(model)
    ensureEffectsTab(model)
    ensureStickersTab(model)
    ensureSubtitlesTab(model)
    ensureTtsTab(model)
    ensureExternalAssetsTab(model)
    ensureCoverTab(model)
    ensureKeyframesTab(model)
    ensureKeyframeCurveTab(model)
    ensureScopeTab(model)
    uiAction('layout', '已恢复保存的布局', { key: usedKey, 字节: raw.length })
    return model
  } catch (error) {
    // 布局 JSON 坏了 / flexlayout 版本不兼容 → 界面静默回到默认布局，
    // 用户会觉得「我摆好的面板怎么全没了」。
    uiFail('layout', '保存的布局无法解析，已回退默认布局（面板摆位会丢）', error, {
      key: usedKey,
      字节: raw.length,
      开头: raw.slice(0, 100)
    })
    return null
  }
}

function ensureMotionTab(model: Model): void {
  if (model.getNodeById(PANELS.motion)) return
  const target = model.getNodeById(DOCK.assets) ?? model.getRootRow()
  model.doAction(
    Actions.addNode(
      { type: 'tab', id: PANELS.motion, name: PANEL_TITLES.motion, component: PANELS.motion },
      target.getId(),
      DockLocation.CENTER,
      -1,
      false
    )
  )
}

function ensureSfxTab(model: Model): void {
  if (model.getNodeById(PANELS.sfx)) return
  const motion = model.getNodeById(PANELS.motion)
  const parent = motion?.getParent()
  const target = parent ?? model.getNodeById(DOCK.assets) ?? model.getRootRow()
  let index = -1
  if (parent instanceof TabSetNode && motion) {
    const i = parent.getChildren().findIndex((child) => child.getId() === PANELS.motion)
    if (i >= 0) index = i + 1
  }
  model.doAction(
    Actions.addNode(
      { type: 'tab', id: PANELS.sfx, name: PANEL_TITLES.sfx, component: PANELS.sfx },
      target.getId(),
      DockLocation.CENTER,
      index,
      false
    )
  )
}

function ensureEffectsTab(model: Model): void {
  if (model.getNodeById(PANELS.effects)) return
  const sfx = model.getNodeById(PANELS.sfx)
  const parent = sfx?.getParent()
  const target = parent ?? model.getNodeById(DOCK.assets) ?? model.getRootRow()
  let index = -1
  if (parent instanceof TabSetNode && sfx) {
    const i = parent.getChildren().findIndex((child) => child.getId() === PANELS.sfx)
    if (i >= 0) index = i + 1
  }
  model.doAction(
    Actions.addNode(
      { type: 'tab', id: PANELS.effects, name: PANEL_TITLES.effects, component: PANELS.effects },
      target.getId(),
      DockLocation.CENTER,
      index,
      false
    )
  )
}

function ensureStickersTab(model: Model): void {
  if (model.getNodeById(PANELS.stickers)) return
  const effects = model.getNodeById(PANELS.effects)
  const parent = effects?.getParent()
  const target = parent ?? model.getNodeById(DOCK.assets) ?? model.getRootRow()
  let index = -1
  if (parent instanceof TabSetNode && effects) {
    const i = parent.getChildren().findIndex((child) => child.getId() === PANELS.effects)
    if (i >= 0) index = i + 1
  }
  model.doAction(
    Actions.addNode(
      { type: 'tab', id: PANELS.stickers, name: PANEL_TITLES.stickers, component: PANELS.stickers },
      target.getId(),
      DockLocation.CENTER,
      index,
      false
    )
  )
}

function ensureSubtitlesTab(model: Model): void {
  if (model.getNodeById(PANELS.subtitles)) return
  const stickers = model.getNodeById(PANELS.stickers)
  const parent = stickers?.getParent()
  const target = parent ?? model.getNodeById(DOCK.assets) ?? model.getRootRow()
  let index = -1
  if (parent instanceof TabSetNode && stickers) {
    const i = parent.getChildren().findIndex((child) => child.getId() === PANELS.stickers)
    if (i >= 0) index = i + 1
  }
  model.doAction(
    Actions.addNode(
      { type: 'tab', id: PANELS.subtitles, name: PANEL_TITLES.subtitles, component: PANELS.subtitles },
      target.getId(),
      DockLocation.CENTER,
      index,
      false
    )
  )
}

/**
 * 封面画布：**和「节目预览」在同一个标签组里，紧挨在它右边**（不是独立区域）。
 * 如果之前被放到了别处（比如独立成一列），这里会把它搬回来。
 */
function ensureCoverTab(model: Model): void {
  const preview = model.getNodeById(PANELS.preview)
  const previewParent = preview?.getParent()
  if (!preview || !(previewParent instanceof TabSetNode)) return
  const children = previewParent.getChildren()
  const previewIndex = children.findIndex((child) => child.getId() === PANELS.preview)
  const wanted = previewIndex >= 0 ? previewIndex + 1 : children.length
  const existing = model.getNodeById(PANELS.cover)
  if (existing) {
    const current = children.findIndex((child) => child.getId() === PANELS.cover)
    if (existing.getParent()?.getId() === previewParent.getId() && current === wanted) return
    model.doAction(Actions.moveNode(PANELS.cover, previewParent.getId(), DockLocation.CENTER, wanted, false))
    return
  }
  model.doAction(
    Actions.addNode(
      { type: 'tab', id: PANELS.cover, name: PANEL_TITLES.cover, component: PANELS.cover },
      previewParent.getId(),
      DockLocation.CENTER,
      wanted,
      false
    )
  )
}

/**
 * 关键帧面板：**和「属性」在同一个标签组里，紧挨在它右边**（不是独立区域）。
 * 之前被拖到别处（或独立成一列）时会被搬回来。
 */
function ensureKeyframesTab(model: Model): void {
  const inspector = model.getNodeById(PANELS.inspector)
  const parent = inspector?.getParent()
  if (!(parent instanceof TabSetNode) || !inspector) return
  const children = parent.getChildren()
  const inspectorIndex = children.findIndex((child) => child.getId() === PANELS.inspector)
  const wanted = inspectorIndex >= 0 ? inspectorIndex + 1 : children.length
  const existing = model.getNodeById(PANELS.keyframes)
  if (existing) {
    const current = children.findIndex((child) => child.getId() === PANELS.keyframes)
    if (existing.getParent()?.getId() === parent.getId() && current === wanted) return
    model.doAction(Actions.moveNode(PANELS.keyframes, parent.getId(), DockLocation.CENTER, wanted, false))
    return
  }
  model.doAction(
    Actions.addNode(
      { type: 'tab', id: PANELS.keyframes, name: PANEL_TITLES.keyframes, component: PANELS.keyframes },
      parent.getId(),
      DockLocation.CENTER,
      wanted,
      false
    )
  )
}

/**
 * 关键帧曲线面板：**和「关键帧」在同一个标签组里，紧挨在它右边**（不是独立区域）。
 */
function ensureKeyframeCurveTab(model: Model): void {
  const keyframes = model.getNodeById(PANELS.keyframes)
  const parent = keyframes?.getParent()
  if (!(parent instanceof TabSetNode) || !keyframes) return
  const children = parent.getChildren()
  const keyIndex = children.findIndex((child) => child.getId() === PANELS.keyframes)
  const wanted = keyIndex >= 0 ? keyIndex + 1 : children.length
  const existing = model.getNodeById(PANELS.keyframeCurve)
  if (existing) {
    const current = children.findIndex((child) => child.getId() === PANELS.keyframeCurve)
    if (existing.getParent()?.getId() === parent.getId() && current === wanted) return
    model.doAction(Actions.moveNode(PANELS.keyframeCurve, parent.getId(), DockLocation.CENTER, wanted, false))
    return
  }
  model.doAction(
    Actions.addNode(
      {
        type: 'tab',
        id: PANELS.keyframeCurve,
        name: PANEL_TITLES.keyframeCurve,
        component: PANELS.keyframeCurve
      },
      parent.getId(),
      DockLocation.CENTER,
      wanted,
      false
    )
  )
}

/**
 * 示波器：老布局里没有这个页签时补到「关键帧曲线」右边（没有曲线就挨着关键帧 / 属性），不抢当前选中的页签。
 * 已经有了就不动：调色时常把它拖出来和属性并排看，不像关键帧那样每次启动都搬回去。
 */
function ensureScopeTab(model: Model): void {
  if (model.getNodeById(PANELS.scope)) return
  const anchor = [PANELS.keyframeCurve, PANELS.keyframes, PANELS.inspector]
    .map((id) => model.getNodeById(id))
    .find((node) => node?.getParent() instanceof TabSetNode)
  const parent = anchor?.getParent()
  const target = parent ?? model.getNodeById(DOCK.inspector) ?? model.getRootRow()
  let index = -1
  if (parent instanceof TabSetNode && anchor) {
    const i = parent.getChildren().findIndex((child) => child.getId() === anchor.getId())
    if (i >= 0) index = i + 1
  }
  model.doAction(
    Actions.addNode(
      { type: 'tab', id: PANELS.scope, name: PANEL_TITLES.scope, component: PANELS.scope },
      target.getId(),
      DockLocation.CENTER,
      index,
      false
    )
  )
}

function ensureTtsTab(model: Model): void {
  if (model.getNodeById(PANELS.tts)) return
  const subtitles = model.getNodeById(PANELS.subtitles)
  const parent = subtitles?.getParent()
  const target = parent ?? model.getNodeById(DOCK.assets) ?? model.getRootRow()
  let index = -1
  if (parent instanceof TabSetNode && subtitles) {
    const i = parent.getChildren().findIndex((child) => child.getId() === PANELS.subtitles)
    if (i >= 0) index = i + 1
  }
  model.doAction(
    Actions.addNode(
      { type: 'tab', id: PANELS.tts, name: PANEL_TITLES.tts, component: PANELS.tts },
      target.getId(),
      DockLocation.CENTER,
      index,
      false
    )
  )
}

/** 外部资产：紧挨 TTS 右边（老布局里没有这个页签时补上，不抢当前选中的页签） */
function ensureExternalAssetsTab(model: Model): void {
  if (model.getNodeById(PANELS.externalAssets)) return
  const tts = model.getNodeById(PANELS.tts)
  const parent = tts?.getParent()
  const target = parent ?? model.getNodeById(DOCK.assets) ?? model.getRootRow()
  let index = -1
  if (parent instanceof TabSetNode && tts) {
    const i = parent.getChildren().findIndex((child) => child.getId() === PANELS.tts)
    if (i >= 0) index = i + 1
  }
  model.doAction(
    Actions.addNode(
      { type: 'tab', id: PANELS.externalAssets, name: PANEL_TITLES.externalAssets, component: PANELS.externalAssets },
      target.getId(),
      DockLocation.CENTER,
      index,
      false
    )
  )
}

export function clearLayout(): void {
  uiAction('layout', '重置布局（清除已保存的面板摆位）')
  try {
    localStorage.removeItem(STORAGE_KEY)
    for (const key of LEGACY_KEYS) localStorage.removeItem(key)
  } catch (error) {
    // 清不掉的话「重置布局」按下去也没用，下次启动还是旧布局
    uiFail('layout', '清除布局失败，重置可能不生效', error)
  }
}

function eachTimelineTab(model: Model, visit: (node: TabNode) => void): void {
  model.visitNodes((node) => {
    if (node instanceof TabNode && node.getComponent() === PANELS.timeline) visit(node)
  })
}

/** Restore the saved timeline even if another tab id happens to exist in
 * both projects. Never create a hidden timeline panel on project load. */
export function restoreProjectTimelineTab(timeline: { id: string; name: string }): void {
  const model = layoutModel
  if (!model) return
  let matching: string | undefined
  let visible: string | undefined
  let replacement: string | undefined
  eachTimelineTab(model, node => {
    const id = node.getId()
    const parent = node.getParent()
    if (tabTimelineId(node) === timeline.id) matching ??= id
    if (parent instanceof TabSetNode && parent.getSelectedNode() === node) {
      if (!visible || parent === model.getActiveTabset()) visible = id
    }
    replacement ??= id
  })
  const target = matching ?? visible ?? replacement
  if (!target || (matching && visible === matching)) return
  duringRetarget(() => {
    if (!matching) bindTimelineTab(model, target, timeline)
    if (visible && visible !== target) model.doAction(Actions.selectTab(target))
  })
  redrawTabContent()
}

export function bindUnboundTimelineTabs(timeline: { id: string; name: string }): void {
  const model = layoutModel
  if (!model) {
    uiWarn('layout', '布局模型还没挂上，空时间线页签无法绑定', { timelineId: timeline.id })
    return
  }
  const unbound: string[] = []
  eachTimelineTab(model, (node) => {
    if (!tabTimelineId(node)) unbound.push(node.getId())
  })
  if (!unbound.length) return
  duringRetarget(() => {
    for (const id of unbound) bindTimelineTab(model, id, timeline)
  })
  redrawTabContent()
}

function newTabId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

function lastTabOf(model: Model, component: string): TabNode | undefined {
  let last: TabNode | undefined
  model.visitNodes((node) => {
    if (node instanceof TabNode && node.getComponent() === component) last = node
  })
  return last
}

function dockTarget(model: Model, component: string) {
  const last = lastTabOf(model, component)
  const tabset = last?.getParent()
  const fallback = model.getNodeById(
    component === PANELS.timeline
      ? DOCK.timeline
      : component === PANELS.preview || component === PANELS.source
        ? DOCK.preview
        : component === PANELS.assets ||
          component === PANELS.motion ||
          component === PANELS.sfx ||
          component === PANELS.effects ||
          component === PANELS.stickers ||
          component === PANELS.subtitles ||
          component === PANELS.tts ||
          component === PANELS.externalAssets
          ? DOCK.assets
          : component === PANELS.inspector
            ? DOCK.inspector
            : model.getRootRow().getId()
  )
  return tabset ?? fallback ?? model.getRootRow()
}

function findTimelineTabset(model: Model): TabSetNode | undefined {
  const named = model.getNodeById(DOCK.timeline)
  if (named instanceof TabSetNode) return named
  let found: TabSetNode | undefined
  model.visitNodes((node) => {
    if (node instanceof TabNode && node.getComponent() === PANELS.timeline) {
      const parent = node.getParent()
      if (parent instanceof TabSetNode) found = parent
    }
  })
  return found
}

function dockBeside(model: Model, json: IJsonTabNode, component: string): void {
  model.doAction(Actions.addNode(json, dockTarget(model, component).getId(), DockLocation.RIGHT, -1, true))
}

/**
 * 让时间线面板显示这条时间线：有对应页签就选中，有空页签就绑上去，都没有就新开一个。
 *
 * 返回**是否真的做到了**。调用方（尤其是 AI 工具）需要这个信号：
 * 原来它固定 `void`，于是 `ensure_timeline` 只能无条件回报「已切到该时间线」——
 * 布局模型还没挂上、或者找不到时间线标签组时，模型和用户都被骗过去了。
 */
export function revealTimeline(timeline: { id: string; name: string }): boolean {
  const model = layoutModel
  if (!model) {
    uiWarn('layout', '布局模型还没挂上，时间线页签无法切换', { timelineId: timeline.id, 名称: timeline.name })
    return false
  }
  let matchId: string | undefined
  let unboundId: string | undefined
  eachTimelineTab(model, (node) => {
    if (tabTimelineId(node) === timeline.id) matchId = node.getId()
    if (!tabTimelineId(node) && !unboundId) unboundId = node.getId()
  })
  if (matchId) {
    duringRetarget(() => {
      model.doAction(Actions.selectTab(matchId as string))
    })
    // 已绑对的页签也要重画一次内容：它可能因为 memo 还停在上一次的 timelineId 上
    redrawTabContent()
    return true
  }
  if (unboundId) {
    duringRetarget(() => {
      bindTimelineTab(model, unboundId as string, timeline)
      model.doAction(Actions.selectTab(unboundId as string))
    })
    redrawTabContent()
    return true
  }
  return addTimelineTab(timeline)
}

/**
 * 复合片段进入/返回：让原来那个时间线页签直接切到目标时间线（原地下钻），
 * 而不是新开一个页签 —— 这样工具栏里的「← 返回上级」才有意义。
 * 目标时间线已经有页签时直接选中它。
 */
export function retargetTimelineTab(
  fromTimelineId: string | undefined,
  timeline: { id: string; name: string }
): void {
  const model = layoutModel
  if (!model) {
    uiWarn('layout', '布局模型还没挂上，时间线页签无法原地切换', {
      timelineId: timeline.id,
      来源: fromTimelineId ?? '(未指定)'
    })
    return
  }
  let matchId: string | undefined
  let fromId: string | undefined
  let unboundId: string | undefined
  eachTimelineTab(model, (node) => {
    const bound = tabTimelineId(node)
    if (bound === timeline.id && !matchId) matchId = node.getId()
    if (fromTimelineId && bound === fromTimelineId && !fromId) fromId = node.getId()
    if (!bound && !unboundId) unboundId = node.getId()
  })
  if (matchId) {
    duringRetarget(() => {
      model.doAction(Actions.selectTab(matchId as string))
    })
    redrawTabContent()
    return
  }
  const reuse = fromId ?? unboundId
  if (reuse) {
    duringRetarget(() => {
      bindTimelineTab(model, reuse, timeline)
      model.doAction(Actions.selectTab(reuse))
    })
    redrawTabContent()
    return
  }
  void addTimelineTab(timeline)
}

function timelineTabJson(timeline: { id: string; name: string }): IJsonTabNode {
  return {
    type: 'tab',
    id: newTabId('tl-view'),
    name: timeline.name,
    component: PANELS.timeline,
    config: { timelineId: timeline.id }
  }
}

/**
 * 新开一个时间线页签。
 *
 * 找不到时间线标签组时**不能静默返回** —— 那正是「AI 建了时间线，页签区里没出现」
 * 的一条路径：用户把时间线页签全关掉、或者 localStorage 里的旧布局已经没有
 * `DOCK.timeline` 这个节点时，`findTimelineTabset` 就是 undefined，
 * 而上层（`activateTimeline`）拿不到任何失败信号，还会向模型回报「已切到该时间线」。
 *
 * 所以这里退到底部区 / 根行上新建一个标签组，实在不行才记警告。
 */
export function addTimelineTab(timeline: { id: string; name: string }): boolean {
  const model = layoutModel
  if (!model) {
    uiWarn('layout', '布局模型还没挂上，时间线页签无法新建', { timelineId: timeline.id, 名称: timeline.name })
    return false
  }
  const tabset = findTimelineTabset(model)
  if (tabset) {
    duringRetarget(() => {
      model.doAction(Actions.addTab(timelineTabJson(timeline), tabset.getId(), DockLocation.CENTER, -1, true))
    })
    redrawTabContent()
    return true
  }
  const host = model.getNodeById(DOCK.bottom) ?? model.getRootRow()
  uiWarn('layout', '找不到时间线标签组，在底部区新建一个', {
    timelineId: timeline.id,
    名称: timeline.name,
    落点: host.getId()
  })
  duringRetarget(() => {
    model.doAction(Actions.addNode(timelineTabJson(timeline), host.getId(), DockLocation.BOTTOM, -1, true))
  })
  redrawTabContent()
  return true
}

export function splitTimelineTab(timeline: { id: string; name: string }): void {
  const model = layoutModel
  if (!model) return
  dockBeside(model, timelineTabJson(timeline), PANELS.timeline)
}

/**
 * 打开并切到「封面」页签（被关掉了就按固定归属重新挂回节目预览旁边）。
 *
 * 给 AI 设计封面、时间线菜单用：它们不持有布局模型，拿 attachLayoutModel 登记的那一份。
 */
export function revealCoverTab(): boolean {
  const model = layoutModel
  if (!model) return false
  ensureCoverTab(model)
  if (!model.getNodeById(PANELS.cover)) return false
  model.doAction(Actions.selectTab(PANELS.cover))
  return true
}

/**
 * 切到某个已经开着的页签（不开新的、不关）。自动化测速台用：节目预览和源预览在同一个标签组里，
 * 点选片段会把组切到源预览，节目预览不在前台时预览引擎不工作，播放测出来是空的。
 */
export function selectPanelTab(id: string): boolean {
  const model = layoutModel
  if (!model || !model.getNodeById(id)) return false
  model.doAction(Actions.selectTab(id))
  return true
}

/** 教程要能恢复用户已经关闭的页签，不能重复调用切换命令把已开的页签关掉。 */
export function revealTutorialPanel(id: string): boolean {
  const model = layoutModel
  if (!model || !Object.hasOwn(PANEL_TITLES, id)) return false
  if (!model.getNodeById(id)) togglePanel(model, id)
  return selectPanelTab(id)
}

/** 选中的内容节点与页签直接关联。窄窗口下页签可能收在溢出菜单中。 */
export function activePanelElement(id: string): HTMLElement | null {
  const node = layoutModel?.getNodeById(id)
  const parent = node?.getParent()
  if (!(node instanceof TabNode) || !(parent instanceof TabSetNode) || parent.getSelectedNode() !== node) return null
  return document.querySelector<HTMLElement>('.flexlayout__tab[data-layout-path="' + CSS.escape(node.getPath()) + '"]')
}

/** Open another instance of a panel to the right of the existing one. */
export function openPanelBeside(component: string, name?: string, config?: TimelineTabConfig): void {
  const model = layoutModel
  if (!model) return
  dockBeside(
    model,
    {
      type: 'tab',
      id: newTabId(component),
      name: name ?? PANEL_TITLES[component] ?? component,
      component,
      config
    },
    component
  )
}

/** Put 源预览 and 节目预览 side by side in the preview dock. */
export function splitPreviewMonitors(): void {
  const model = layoutModel
  if (!model) return
  const source = model.getNodeById(PANELS.source)
  const preview = model.getNodeById(PANELS.preview)
  if (source instanceof TabNode && preview instanceof TabNode) {
    const parent = source.getParent()
    if (parent && parent.getId() === preview.getParent()?.getId()) {
      model.doAction(Actions.moveNode(PANELS.preview, parent.getId(), DockLocation.RIGHT, -1, true))
    }
    return
  }
  if (!preview) {
    openPanelBeside(PANELS.preview, PANEL_TITLES.preview)
  }
  if (!source) {
    const previewNode = model.getNodeById(PANELS.preview) ?? lastTabOf(model, PANELS.preview)
    const target = previewNode?.getParent() ?? model.getNodeById(DOCK.preview) ?? model.getRootRow()
    model.doAction(
      Actions.addNode(
        { type: 'tab', id: PANELS.source, name: PANEL_TITLES.source, component: PANELS.source },
        target.getId(),
        DockLocation.LEFT,
        -1,
        true
      )
    )
  }
}

export function syncTimelineTabNames(timelines: Array<{ id: string; name: string }>): void {
  const model = layoutModel
  if (!model) return
  const names = new Map(timelines.map((timeline) => [timeline.id, timeline.name]))
  eachTimelineTab(model, (node) => {
    const id = tabTimelineId(node)
    const name = id ? names.get(id) : undefined
    if (name && node.getName() !== name) {
      model.doAction(Actions.renameTab(node.getId(), name))
    }
  })
}

export function closeRemovedTimelineTabs(
  validIds: Set<string>,
  fallback: { id: string; name: string }
): void {
  const model = layoutModel
  if (!model) return
  const stale: string[] = []
  let total = 0
  eachTimelineTab(model, (node) => {
    total += 1
    const id = tabTimelineId(node)
    if (id && !validIds.has(id)) stale.push(node.getId())
  })
  if (!stale.length) return
  /**
   * 至少留一个时间线页签，重绑到兜底时间线上。
   *
   * 「全删光」是个陷阱：删空之后 `findTimelineTabset` 就再也找不到标签组，
   * 之后每次 `revealTimeline` 都要走「新建标签组」那条兜底路径，
   * 页签区的排布每换一次工程就变一次。而换工程时**所有**页签的绑定都会失效，
   * 正是这个分支最常走到的时候。
   */
  const keepId = stale.includes(PANELS.timeline)
    ? PANELS.timeline
    : stale.length >= total
      ? stale[0]
      : undefined
  duringRetarget(() => {
    for (const id of stale) {
      if (id === keepId) {
        bindTimelineTab(model, id, fallback)
        continue
      }
      if (model.getNodeById(id)) model.doAction(Actions.deleteTab(id))
    }
  })
  redrawTabContent()
}

/**
 * 所有可停靠面板的统一落点：**素材区标签组里紧挨「外部资产」的右侧**（外部资产关掉了就挨着 TTS）。
 * 之前 chat/canvas/music/storyboard 是按「贴纸」定位（index = 贴纸+1），
 * 于是插在字幕、TTS 左边，看起来像夹在窗口中间。
 * 重新打开外部资产本身也走这里：那时它还不在，正好落到 TTS 右边。
 */
function dockAfterAssetTabs(model: Model, json: IJsonTabNode): void {
  const anchor = model.getNodeById(PANELS.externalAssets) ?? model.getNodeById(PANELS.tts)
  const parent = anchor?.getParent()
  if (parent instanceof TabSetNode && anchor) {
    const index = parent.getChildren().findIndex((child) => child.getId() === anchor.getId())
    model.doAction(Actions.addNode(withRestoreTab(json, parent), parent.getId(), DockLocation.CENTER, index + 1, true))
    return
  }
  const assets = model.getNodeById(DOCK.assets) ?? model.getRootRow()
  model.doAction(Actions.addNode(withRestoreTab(json, assets), assets.getId(), DockLocation.CENTER, -1, true))
}

/**
 * 停靠进来的面板记下「停靠前这一组选中的是哪个页签」，关掉 / 弹出时切回去。
 *
 * 不记的话，flexlayout 删掉选中的页签之后会改选**最后一个**页签：AI 面板都插在 TTS 右边，
 * 于是对话停靠再弹出一次，左上角就从「项目」变成了「TTS」，这个选中还会存盘 ——
 * 下次启动看到的也不是原来的样子。
 * 记在页签的 config 里，跟着布局一起存盘：重启之后再关掉也一样切得回去。
 */
const RESTORE_TAB = 'restoreTab'

function withRestoreTab(json: IJsonTabNode, target: unknown): IJsonTabNode {
  const previous = target instanceof TabSetNode ? target.getSelectedNode()?.getId() : undefined
  if (!previous) return json
  return { ...json, config: { ...((json.config as Record<string, unknown> | undefined) ?? {}), [RESTORE_TAB]: previous } }
}

function restoreTabOf(node: TabNode): string | undefined {
  const value = (node.getConfig() as Record<string, unknown> | undefined)?.[RESTORE_TAB]
  return typeof value === 'string' ? value : undefined
}

/** 这个页签是不是停靠进来、关掉时要切回原页签的那种（App 拦页签上的 × 用）。 */
export function hasRestoreTab(model: Model, id: string): boolean {
  const node = model.getNodeById(id)
  return node instanceof TabNode && Boolean(restoreTabOf(node))
}

/**
 * 删掉一个页签；它正被选中、而且记着停靠前的页签时，删完切回那个页签。
 * 页签已经被挪到别的标签组（用户拖走了），记下的页签不在同一组里，就不切。
 */
export function removeTab(model: Model, id: string): void {
  const node = model.getNodeById(id)
  if (!(node instanceof TabNode)) return
  const parent = node.getParent()
  const back = parent instanceof TabSetNode && parent.getSelectedNode() === node ? restoreTabOf(node) : undefined
  model.doAction(Actions.deleteTab(id))
  if (!back || !parent) return
  const target = model.getNodeById(back)
  if (target instanceof TabNode && target.getParent()?.getId() === parent.getId()) {
    model.doAction(Actions.selectTab(back))
  }
}

function chatTabJson(): IJsonTabNode {
  return {
    type: 'tab',
    id: PANELS.chat,
    name: PANEL_TITLES.chat,
    component: PANELS.chat,
    enableClose: true
  }
}

export function quarterDockRect(host?: HTMLElement | null): { x: number; y: number; width: number; height: number } {
  // 统一的 AI 浮窗尺寸：3/4 界面、居中；host 拿不到就用窗口尺寸
  const width = host?.clientWidth || window.innerWidth
  const height = host?.clientHeight || window.innerHeight
  return {
    x: Math.round(width * 0.125),
    y: Math.round(height * 0.125),
    width: Math.round(width * 0.75),
    height: Math.round(height * 0.75)
  }
}

export function dockChatPanel(model: Model): void {
  if (model.getNodeById(PANELS.chat)) {
    model.doAction(Actions.selectTab(PANELS.chat))
    return
  }
  dockAfterAssetTabs(model, chatTabJson())
}

export function closeChatPanel(model: Model): void {
  removeTab(model, PANELS.chat)
}

/** 不经过 App 的回调把 AI 对话停靠成页签并选中（软件教程演示用；布局模型还没挂上时返回 false） */
export function showChatTab(): boolean {
  if (!layoutModel) return false
  dockChatPanel(layoutModel)
  return true
}

/** 收起 AI 对话页签（{@link showChatTab} 的反操作） */
export function hideChatTab(): void {
  if (layoutModel) closeChatPanel(layoutModel)
}

function canvasTabJson(): IJsonTabNode {
  return {
    type: 'tab',
    id: PANELS.canvas,
    name: PANEL_TITLES.canvas,
    component: PANELS.canvas,
    enableClose: true
  }
}

export function dockCanvasPanel(model: Model): void {
  if (model.getNodeById(PANELS.canvas)) {
    model.doAction(Actions.selectTab(PANELS.canvas))
    return
  }
  dockAfterAssetTabs(model, canvasTabJson())
}

export function closeCanvasPanel(model: Model): void {
  removeTab(model, PANELS.canvas)
}

function musicTabJson(): IJsonTabNode {
  return {
    type: 'tab',
    id: PANELS.music,
    name: PANEL_TITLES.music,
    component: PANELS.music,
    enableClose: true
  }
}

export function dockMusicPanel(model: Model): void {
  if (model.getNodeById(PANELS.music)) {
    model.doAction(Actions.selectTab(PANELS.music))
    return
  }
  dockAfterAssetTabs(model, musicTabJson())
}

export function closeMusicPanel(model: Model): void {
  removeTab(model, PANELS.music)
}

/**
 * 摘掉已经撤掉的页签（见 {@link RETIRED_PANELS}）。返回摘掉了几个。
 * 走 removeTab：页签停在别的标签组前面时，删掉后选中回到原来那个页签。
 */
export function dropRetiredTabs(model: Model): number {
  let dropped = 0
  for (const id of RETIRED_PANELS) {
    if (!model.getNodeById(id)) continue
    removeTab(model, id)
    dropped += 1
  }
  if (dropped) uiAction('layout', '摘掉已撤掉的页签（AI 视频 / AI 故事板已并进 AI 画布）', { 个数: dropped })
  return dropped
}

function motionDesignTabJson(): IJsonTabNode {
  return {
    type: 'tab',
    id: PANELS.motionDesign,
    name: PANEL_TITLES.motionDesign,
    component: PANELS.motionDesign,
    enableClose: true
  }
}

export function dockMotionDesignPanel(model: Model): void {
  if (model.getNodeById(PANELS.motionDesign)) {
    model.doAction(Actions.selectTab(PANELS.motionDesign))
    return
  }
  dockAfterAssetTabs(model, motionDesignTabJson())
}

export function closeMotionDesignPanel(model: Model): void {
  removeTab(model, PANELS.motionDesign)
}

function handAnimTabJson(): IJsonTabNode {
  return {
    type: 'tab',
    id: PANELS.handAnim,
    name: PANEL_TITLES.handAnim,
    component: PANELS.handAnim,
    enableClose: true
  }
}

export function dockHandAnimPanel(model: Model): void {
  if (model.getNodeById(PANELS.handAnim)) {
    model.doAction(Actions.selectTab(PANELS.handAnim))
    return
  }
  dockAfterAssetTabs(model, handAnimTabJson())
}

export function closeHandAnimPanel(model: Model): void {
  removeTab(model, PANELS.handAnim)
}

export function togglePanel(model: Model, id: string): void {
  const node = model.getNodeById(id)
  if (node) {
    removeTab(model, id)
    return
  }
  if (id === PANELS.chat) {
    dockChatPanel(model)
    return
  }
  if (id === PANELS.canvas) {
    dockCanvasPanel(model)
    return
  }
  if (id === PANELS.music) {
    dockMusicPanel(model)
    return
  }
  if (id === PANELS.motionDesign) {
    dockMotionDesignPanel(model)
    return
  }
  if (id === PANELS.handAnim) {
    dockHandAnimPanel(model)
    return
  }
  // 这两块有固定归属：封面贴着「节目预览」、关键帧贴着「属性」，不能各自开一块新区域
  if (id === PANELS.cover) {
    ensureCoverTab(model)
    if (model.getNodeById(PANELS.cover)) model.doAction(Actions.selectTab(PANELS.cover))
    return
  }
  if (id === PANELS.keyframes) {
    ensureKeyframesTab(model)
    if (model.getNodeById(PANELS.keyframes)) model.doAction(Actions.selectTab(PANELS.keyframes))
    return
  }
  if (id === PANELS.keyframeCurve) {
    ensureKeyframeCurveTab(model)
    if (model.getNodeById(PANELS.keyframeCurve)) model.doAction(Actions.selectTab(PANELS.keyframeCurve))
    return
  }
  // 示波器关掉后再打开：回到关键帧曲线旁边（右侧那一组），不单独开一块区域
  if (id === PANELS.scope) {
    ensureScopeTab(model)
    if (model.getNodeById(PANELS.scope)) model.doAction(Actions.selectTab(PANELS.scope))
    return
  }
  const home =
    id === PANELS.assets ||
      id === PANELS.motion ||
      id === PANELS.sfx ||
      id === PANELS.effects ||
      id === PANELS.stickers ||
      id === PANELS.subtitles ||
      id === PANELS.tts ||
      id === PANELS.externalAssets
      ? DOCK.assets
      : id === PANELS.source || id === PANELS.preview
        ? DOCK.preview
        : id === PANELS.inspector
          ? DOCK.inspector
          : id === PANELS.timeline
            ? DOCK.timeline
            : model.getRootRow().getId()
  const json = { type: 'tab', id, name: PANEL_TITLES[id] ?? id, component: id } as IJsonTabNode
  // 素材区这一组（素材/动效/音效/效果/贴纸/字幕/TTS/外部资产）：统一插在外部资产（没有就 TTS）右侧，位置才可预期
  if (home === DOCK.assets) {
    dockAfterAssetTabs(model, json)
    return
  }
  const target = model.getNodeById(home) ?? model.getRootRow()
  model.doAction(
    Actions.addNode(
      { type: 'tab', id, name: PANEL_TITLES[id] ?? id, component: id },
      target.getId(),
      DockLocation.CENTER,
      -1,
      true
    )
  )
}

/** 脚本插件的面板标签（config 里是 { pluginId, panelId }，见 components/PluginPanel.tsx） */
export const PLUGIN_PANEL_COMPONENT = 'plugin-panel'

export type PluginPanelTabConfig = { pluginId: string; panelId: string }

/**
 * 打开（或切到）一个插件面板：同一个插件的同一个面板只开一个标签，
 * 默认放进左上的素材区标签组（和项目、动效、效果同一排），已经开过插件面板就放在它旁边。
 */
/** 布局里停靠着的这个插件面板的标签（没有返回 undefined） */
function findPluginPanelTab(model: Model, config: PluginPanelTabConfig): TabNode | undefined {
  let existing: TabNode | undefined
  model.visitNodes((node) => {
    if (!(node instanceof TabNode) || node.getComponent() !== PLUGIN_PANEL_COMPONENT) return
    const current = node.getConfig() as Partial<PluginPanelTabConfig> | undefined
    if (current?.pluginId === config.pluginId && current.panelId === config.panelId) existing = node
  })
  return existing
}

/** 这个插件面板停靠在界面里没有 */
export function hasPluginPanelTab(config: PluginPanelTabConfig): boolean {
  return Boolean(layoutModel && findPluginPanelTab(layoutModel, config))
}

/** 这个插件面板已经停靠在界面里：切到它，返回 true；没停靠返回 false（调用方改开插件窗口） */
export function selectPluginPanelTab(config: PluginPanelTabConfig): boolean {
  const model = layoutModel
  const existing = model ? findPluginPanelTab(model, config) : undefined
  if (!model || !existing) return false
  model.doAction(Actions.selectTab(existing.getId()))
  return true
}

/** 关掉停靠着的插件面板标签（「弹出为窗口」用）。没停靠返回 false */
export function closePluginPanelTab(config: PluginPanelTabConfig): boolean {
  const model = layoutModel
  const existing = model ? findPluginPanelTab(model, config) : undefined
  if (!model || !existing) return false
  model.doAction(Actions.deleteTab(existing.getId()))
  uiAction('layout', '插件面板弹出为窗口', { 插件: config.pluginId, 面板: config.panelId })
  return true
}

export function openPluginPanelTab(name: string, config: PluginPanelTabConfig): boolean {
  const model = layoutModel
  if (!model) return false
  const existing = findPluginPanelTab(model, config)
  if (existing) {
    model.doAction(Actions.selectTab(existing.getId()))
    return true
  }
  const target = lastTabOf(model, PLUGIN_PANEL_COMPONENT)?.getParent() ?? model.getNodeById(DOCK.assets) ?? model.getRootRow()
  const json: IJsonTabNode = { type: 'tab', id: newTabId(PLUGIN_PANEL_COMPONENT), name, component: PLUGIN_PANEL_COMPONENT, config }
  model.doAction(Actions.addNode(json, target.getId(), target instanceof TabSetNode ? DockLocation.CENTER : DockLocation.RIGHT, -1, true))
  uiAction('layout', '打开插件面板', { 插件: config.pluginId, 面板: config.panelId })
  return true
}
