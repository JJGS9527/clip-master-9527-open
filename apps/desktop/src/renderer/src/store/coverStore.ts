import type { MotionParamValue, MotionValues } from '@kb/preview-engine'
import { create } from 'zustand'
import {
  COVER_KIND_LABEL,
  type CoverBrushLayer,
  type CoverImageLayer,
  type CoverMotionLayer,
  type CoverOrigin,
  type CoverStickerLayer,
  type CoverShapeLayer,
  type CoverSpec,
  type CoverSpecLayer,
  type CoverTextLayer
} from '../lib/coverDraw'
import { storeAction, storeNoop, trackedSet } from '../lib/storeLog'

/** 封面上的一个图层（贴纸 / 动效 / 图片 / 文字 / 形状 / 画笔），结构见 lib/coverDraw.ts */
export type CoverLayer = CoverSpecLayer

/** 新建图层的入参：key 自动分配，名称不给就按种类编号 */
export type CoverLayerInput =
  | Omit<CoverStickerLayer, 'key'>
  | Omit<CoverMotionLayer, 'key'>
  | Omit<CoverImageLayer, 'key'>
  | Omit<CoverTextLayer, 'key'>
  | Omit<CoverShapeLayer, 'key'>
  | Omit<CoverBrushLayer, 'key'>

/** 合进图层的补丁（kind / key 不能改） */
export type CoverLayerPatch = Record<string, unknown>

/** AI 抠像窗口的目标：某个图片图层，或者底图 */
export type CoverMatteTarget = { kind: 'layer'; key: string } | { kind: 'bg' }

type Snapshot = Pick<CoverState, 'aspect' | 'bgColor' | 'bgSrc' | 'bgDataUrl' | 'bgFit' | 'layers' | 'origin'>

/** 封面比例版本的比例（和内置预设能出的四种一致） */
export type CoverVariantRatio = '9:16' | '3:4' | '4:3' | '16:9'
export const COVER_VARIANT_RATIOS: readonly CoverVariantRatio[] = ['9:16', '3:4', '4:3', '16:9']

/** The editor can keep an unfinished draft, but an empty or fully hidden
 * canvas must not replace a finished ratio or count as a deliverable. */
export function hasVisibleCoverContent(spec?: Pick<CoverSpec,'bgSrc'|'bgDataUrl'|'layers'>): boolean {
  if (spec?.bgSrc?.trim() || spec?.bgDataUrl?.trim()) return true
  return !!spec?.layers.some(layer => {
    if (layer.visible === false || (layer.opacity ?? 1) <= 0) return false
    if (layer.kind === 'text') return !!layer.text.trim()
    if (layer.kind === 'image') return !!layer.src.trim()
    if (layer.kind === 'brush') return layer.points.length > 0
    return true
  })
}

export function savedCoverVariants(variants: Partial<Record<CoverVariantRatio, CoverSpec>>) {
  const result: Partial<Record<CoverVariantRatio, CoverSpec>> = {}
  for (const ratio of COVER_VARIANT_RATIOS) {
    if (hasVisibleCoverContent(variants[ratio])) result[ratio] = variants[ratio]
  }
  return result
}

export function isCoverVariantRatio(value: unknown): value is CoverVariantRatio {
  return typeof value === 'string' && (COVER_VARIANT_RATIOS as readonly string[]).includes(value)
}

type CoverState = {
  /**
   * 封面的比例版本：AI 自动封面（设置 → AI 剪辑 → 封面）按勾选的比例各做一张，存在这里；
   * 导出视频时每个版本写一张同名封面（xxx-4x3.png）。随工程保存（projectFile 挂在封面配方的 variants 上），不进撤销。
   */
  variants: Partial<Record<CoverVariantRatio, CoverSpec>>
  /**
   * 编辑器里现在打开的是哪个比例版本：打开（loadVariant）或刚存（saveVariant）之后，
   * 在封面窗口里接着改会同步写回这个版本；画布换成别的比例就脱钩。null = 编辑器里的封面和版本无关
   */
  activeVariant: CoverVariantRatio | null
  /** 把编辑器里的当前封面存成某个比例的版本（画布比例跟着定成这个比例） */
  saveVariant: (ratio: CoverVariantRatio) => void
  /** 把某个比例版本打开到编辑器里（记一步撤销），没有这个版本返回 false */
  loadVariant: (ratio: CoverVariantRatio) => boolean
  removeVariant: (ratio: CoverVariantRatio) => void
  aspect: string
  /**
   * 这张封面从哪个模板套来的（内置预设 / 封面模板）；null = 自己排的。跟着撤销走、随工程保存（在配方里），
   * AI 做封面时按它填空。清空画布、AI 清空图层时去掉
   */
  origin: CoverOrigin | null
  bgColor: string
  /** 底图：路径或 data URL，空 = 纯色底 */
  bgSrc: string
  /** 底图缩小版（套用老预设时来自预设；新取的底图不填） */
  bgDataUrl: string
  bgFit: 'cover' | 'contain'
  layers: CoverLayer[]
  /**
   * 排版提示词（图层区「提示词」页）。纯文本，不进撤销（输入框自己有撤销），
   * 随工程保存；导出封面时写成图片旁边的同名 .txt
   */
  prompt: string
  setPrompt: (prompt: string) => void
  selectedKey: string | null
  /** 图像编辑模式（左工具、右图层）。关掉 = 原来的简洁窗口 */
  editMode: boolean
  /**
   * 画布上播不播贴纸动画 / 动效的动作。
   * 开 = 按循环播放（导出 GIF 动图就是这样动）；关 = 定格在各层的静帧时刻（导出 PNG / JPG 就是这样）。
   */
  animPreview: boolean
  setAnimPreview: (on: boolean) => void
  /** 拖动 / 缩放时吸附到画布边缘、中线和其它图层（按住 Ctrl 临时不吸）。界面状态，不进撤销 */
  snapOn: boolean
  setSnapOn: (on: boolean) => void
  /** 选中图层时常驻显示到四周的间距和宽高（拖动时不管开没开都会显示）。界面状态，不进撤销 */
  measureOn: boolean
  setMeasureOn: (on: boolean) => void
  /** 刚建的文字图层 / 双击的文字：属性面板把文字输入框聚焦过去（消费后清空） */
  focusTextKey: string | null
  setFocusTextKey: (key: string | null) => void
  /**
   * 「模板填空」面板（右侧列出能换的图、能改的字）：套用封面模板后自动打开，name = 套用的模板名；
   * 底栏「填空」按钮也能手动开关（name 为空）。null = 关着。界面状态，不进撤销。
   */
  templateFill: { name: string } | null
  setTemplateFill: (fill: { name: string } | null) => void
  /** 「AI 抠像」窗口正在抠哪张图：某个图片图层 / 底图；null = 关着。界面状态，不进撤销 */
  matteTarget: CoverMatteTarget | null
  setMatteTarget: (target: CoverMatteTarget | null) => void
  past: Snapshot[]
  future: Snapshot[]

  /** 老入口：拖一个贴纸 / 动效上来 */
  add: (input: { kind: 'sticker' | 'motion'; id: string; params: MotionValues }) => string
  /** 加一个图层（放在最上面，或 index 指定的位置），返回 key */
  addLayer: (input: CoverLayerInput, options?: { index?: number; select?: boolean }) => string
  remove: (key: string) => void
  select: (key: string | null) => void
  /** 贴纸 / 动效的单个参数（属性面板） */
  setParam: (key: string, param: string, value: MotionParamValue) => void
  /** 贴纸 / 动效的参数补丁（画布拖动） */
  setParams: (key: string, patch: MotionValues) => void
  resetParams: (key: string, params: MotionValues) => void
  /** 改图层属性（记一步撤销；同一图层同一批字段 600ms 内的连续改动合并成一步） */
  updateLayer: (key: string, patch: CoverLayerPatch) => void
  /** 拖动过程中的实时改动：不记撤销（拖动开始时调用方先 checkpoint 一次） */
  patchLayerLive: (key: string, patch: CoverLayerPatch) => void
  /** 调整叠放次序：up/down 一层，top/bottom 到头，数字 = 目标下标 */
  reorder: (key: string, to: 'up' | 'down' | 'top' | 'bottom' | number) => void
  duplicate: (key: string) => string | null
  setAspect: (aspect: string) => void
  setBackground: (patch: { color?: string; src?: string; dataUrl?: string; fit?: 'cover' | 'contain' }) => void
  setEditMode: (on: boolean) => void
  /** 整份替换（套用预设 / AI 一次性写入） */
  loadSpec: (spec: CoverSpec) => void
  /** 当前封面的配方快照 */
  spec: () => CoverSpec
  /**
   * 换工程时整份换掉（打开工程带出来的封面 / 新建工程的空封面）。
   * 不记撤销、清掉撤销栈：上一个工程的封面历史不该能撤回到这个工程里来。
   */
  resetFor: (spec?: CoverSpec | null) => void
  /**
   * 图片换了位置（保存工程时封面图被带进了这个工程的缓存）：按「旧路径 → 新路径」改底图和图片图层。
   * 不记撤销 —— 画面没变，只是文件挪了地方。
   */
  relinkImages: (moved: Record<string, string>) => void
  /** 清空全部图层（底图保留），记一步撤销。AI 的 edit_cover「clear」走这条 */
  clear: () => void
  /** 清空画布：图层和底图都去掉（底色、比例保留），记一步撤销。封面窗口的「清空」按钮 */
  clearCanvas: () => void
  checkpoint: () => void
  /**
   * 批量改动算一步撤销：beginBatch 记一个撤销点，endBatch 之前的改动都不再单独记。
   * AI 的 edit_cover 一次十几个操作，不包起来的话 Ctrl+Z 要按十几下，而且每一下都停在半成品上。
   * 可以嵌套；最外层 endBatch 时发现什么都没改就把那个撤销点撤掉。
   */
  beginBatch: () => void
  endBatch: () => void
  /** 撤回刚才那一步且不留重做（画形状时只点了一下没拖开，那个空形状要当没发生过） */
  discardLast: () => void
  undo: () => boolean
  redo: () => boolean
}

const HISTORY_MAX = 60
/** 连续改同一处多久以内算一步（拖滑块会一秒触发几十次） */
const COALESCE_MS = 600

let seq = 0
let lastCheckpoint: { signature: string; at: number } | null = null
/** 批量改动的嵌套深度；> 0 时 pushHistory 不再记新的撤销点 */
let batchDepth = 0
/** 批量开始时的状态，结束时比一下有没有真的改动 */
let batchStart: Snapshot | null = null
/** 批量开始前的重做栈：什么都没改时要还原回去 */
let batchFuture: Snapshot[] = []

function nextKey(kind: string): string {
  seq += 1
  return `cover-${kind}-${Date.now().toString(36)}-${seq}`
}

function defaultName(kind: CoverLayer['kind'], layers: CoverLayer[]): string {
  const count = layers.filter((layer) => layer.kind === kind).length + 1
  return `${COVER_KIND_LABEL[kind]} ${count}`
}

/** 老预设 / AI 写进来的图层补齐 key 和默认字段 */
function normalizeLayer(raw: CoverSpecLayer, layers: CoverLayer[]): CoverLayer {
  const key = raw.key || nextKey(raw.kind)
  return { ...raw, key, name: raw.name || defaultName(raw.kind, layers) } as CoverLayer
}

export const useCover = create<CoverState>((rawSet, get) => {
  const set = trackedSet<CoverState>('cover', rawSet, get)

  const snapshot = (): Snapshot => {
    const state = get()
    return {
      aspect: state.aspect,
      bgColor: state.bgColor,
      bgSrc: state.bgSrc,
      bgDataUrl: state.bgDataUrl,
      bgFit: state.bgFit,
      layers: state.layers,
      origin: state.origin
    }
  }

  /** 记一步撤销点。signature 相同且挨得很近就不重复记（合并连续改动） */
  const pushHistory = (signature?: string): void => {
    // 批量改动期间只认开头那一个撤销点
    if (batchDepth > 0) return
    const now = performance.now()
    if (signature && lastCheckpoint && lastCheckpoint.signature === signature && now - lastCheckpoint.at < COALESCE_MS) {
      lastCheckpoint.at = now
      return
    }
    lastCheckpoint = signature ? { signature, at: now } : null
    const past = [...get().past, snapshot()].slice(-HISTORY_MAX)
    rawSet({ past, future: [] })
  }

  const mapLayer = (key: string, update: (layer: CoverLayer) => CoverLayer): void =>
    set((state) => ({ layers: state.layers.map((layer) => (layer.key === key ? update(layer) : layer)) }))

  const mergePatch = (layer: CoverLayer, patch: CoverLayerPatch): CoverLayer => {
    const { kind: _kind, key: _key, ...rest } = patch
    return { ...layer, ...rest } as CoverLayer
  }

  return {
    variants: {},
    activeVariant: null,
    saveVariant: (ratio) => {
      const state = get()
      if (!hasVisibleCoverContent(state)) return
      // 「自动（跟随项目）」也定成这个比例：版本是按比例存的，之后工程改了画幅也不跟着变
      if (state.aspect !== ratio) rawSet({ aspect: ratio })
      const spec: CoverSpec = { ...get().spec(), aspect: ratio }
      storeAction('cover', 'saveVariant', { ratio, 图层数: spec.layers.length, 模板: spec.origin?.name })
      rawSet({ variants: { ...get().variants, [ratio]: spec }, activeVariant: ratio })
    },
    loadVariant: (ratio) => {
      const spec = get().variants[ratio]
      if (!spec || !hasVisibleCoverContent(spec)) return false
      get().loadSpec(structuredClone(spec))
      rawSet({ activeVariant: ratio })
      return true
    },
    removeVariant: (ratio) => {
      if (!get().variants[ratio]) return
      const next = { ...get().variants }
      delete next[ratio]
      storeAction('cover', 'removeVariant', { ratio })
      rawSet({ variants: next, activeVariant: get().activeVariant === ratio ? null : get().activeVariant })
    },
    aspect: 'auto',
    origin: null,
    bgColor: '#1b2130',
    bgSrc: '',
    bgDataUrl: '',
    bgFit: 'cover',
    layers: [],
    prompt: '',
    setPrompt: (prompt) => rawSet({ prompt }),
    selectedKey: null,
    editMode: false,
    animPreview: true,
    setAnimPreview: (animPreview) => rawSet({ animPreview }),
    snapOn: true,
    setSnapOn: (snapOn) => rawSet({ snapOn }),
    measureOn: false,
    setMeasureOn: (measureOn) => rawSet({ measureOn }),
    focusTextKey: null,
    setFocusTextKey: (focusTextKey) => rawSet({ focusTextKey }),
    templateFill: null,
    setTemplateFill: (templateFill) => rawSet({ templateFill }),
    matteTarget: null,
    setMatteTarget: (matteTarget) => rawSet({ matteTarget }),
    past: [],
    future: [],

    add: (input) => get().addLayer({ kind: input.kind, id: input.id, params: { ...input.params } }),
    addLayer: (input, options = {}) => {
      pushHistory()
      const key = nextKey(input.kind)
      const layer = { ...input, key, name: input.name || defaultName(input.kind, get().layers) } as CoverLayer
      storeAction('cover', 'addLayer', { key, kind: input.kind, name: layer.name })
      set((state) => {
        const layers = state.layers.slice()
        const index = options.index === undefined ? layers.length : Math.max(0, Math.min(layers.length, options.index))
        layers.splice(index, 0, layer)
        return { layers, selectedKey: options.select === false ? state.selectedKey : key }
      })
      return key
    },
    remove: (key) => {
      if (!get().layers.some((layer) => layer.key === key)) return
      pushHistory()
      storeAction('cover', 'remove', { key })
      set((state) => ({
        layers: state.layers.filter((item) => item.key !== key),
        selectedKey: state.selectedKey === key ? null : state.selectedKey
      }))
    },
    select: (key) => set({ selectedKey: key }),
    setParam: (key, param, value) => {
      pushHistory(`param:${key}:${param}`)
      mapLayer(key, (layer) =>
        layer.kind === 'sticker' || layer.kind === 'motion' ? { ...layer, params: { ...layer.params, [param]: value } } : layer
      )
    },
    setParams: (key, patch) =>
      mapLayer(key, (layer) =>
        layer.kind === 'sticker' || layer.kind === 'motion' ? { ...layer, params: { ...layer.params, ...patch } } : layer
      ),
    resetParams: (key, params) => {
      pushHistory()
      mapLayer(key, (layer) =>
        layer.kind === 'sticker' || layer.kind === 'motion' ? { ...layer, params: { ...params } } : layer
      )
    },
    updateLayer: (key, patch) => {
      if (!get().layers.some((layer) => layer.key === key)) {
        storeNoop('cover', 'updateLayer', '找不到图层', { key })
        return
      }
      pushHistory(`layer:${key}:${Object.keys(patch).sort().join(',')}`)
      mapLayer(key, (layer) => mergePatch(layer, patch))
    },
    patchLayerLive: (key, patch) => mapLayer(key, (layer) => mergePatch(layer, patch)),
    reorder: (key, to) => {
      const layers = get().layers.slice()
      const from = layers.findIndex((layer) => layer.key === key)
      if (from < 0) return
      const target =
        to === 'up'
          ? from + 1
          : to === 'down'
            ? from - 1
            : to === 'top'
              ? layers.length - 1
              : to === 'bottom'
                ? 0
                : Math.round(to)
      const index = Math.max(0, Math.min(layers.length - 1, target))
      if (index === from) return
      pushHistory()
      const [moved] = layers.splice(from, 1)
      if (moved) layers.splice(index, 0, moved)
      storeAction('cover', 'reorder', { key, from, to: index })
      set({ layers })
    },
    duplicate: (key) => {
      const layer = get().layers.find((item) => item.key === key)
      if (!layer) return null
      const index = get().layers.indexOf(layer) + 1
      const copy = JSON.parse(JSON.stringify(layer)) as CoverLayer
      // 副本错开一点，否则和原来的完全重合，看起来像没复制
      const shifted =
        copy.kind === 'sticker' || copy.kind === 'motion'
          ? { ...copy, params: { ...copy.params, x: Number(copy.params.x ?? 0) + 0.03, y: Number(copy.params.y ?? 0) + 0.03 } }
          : copy.kind === 'brush'
            ? { ...copy, points: copy.points.map(([x, y]) => [x + 0.02, y + 0.02] as [number, number]) }
            : { ...copy, x: copy.x + 0.02, y: copy.y + 0.02 }
      const { key: _key, ...input } = shifted
      return get().addLayer({ ...input, name: `${layer.name ?? COVER_KIND_LABEL[layer.kind]} 副本` } as CoverLayerInput, { index })
    },
    setAspect: (aspect) => {
      if (aspect === get().aspect) return
      pushHistory()
      set({ aspect })
    },
    setBackground: (patch) => {
      // 拖取色器会连续触发几十次，按「改底色」合并成一步撤销
      pushHistory(patch.color !== undefined ? 'bg:color' : undefined)
      set((state) => ({
        bgColor: patch.color ?? state.bgColor,
        bgSrc: patch.src ?? state.bgSrc,
        // 换了新底图，老预设带来的缩小版就作废了（否则新图加载失败时会退回到旧图）
        bgDataUrl: patch.dataUrl ?? (patch.src !== undefined ? '' : state.bgDataUrl),
        bgFit: patch.fit ?? state.bgFit
      }))
    },
    setEditMode: (editMode) => {
      storeAction('cover', 'setEditMode', { editMode })
      set({ editMode })
    },
    loadSpec: (spec) => {
      pushHistory()
      const layers: CoverLayer[] = []
      for (const raw of spec.layers ?? []) layers.push(normalizeLayer(raw, layers))
      storeAction('cover', 'loadSpec', { 图层数: layers.length, aspect: spec.aspect, 模板: spec.origin?.name })
      set({
        aspect: spec.aspect || 'auto',
        origin: spec.origin ?? null,
        bgColor: spec.bgColor || '#1b2130',
        bgSrc: spec.bgSrc ?? '',
        bgDataUrl: spec.bgDataUrl ?? '',
        bgFit: spec.bgFit ?? 'cover',
        layers,
        // 配方里带了提示词（套用存过提示词的模板）就换上；没带就留着用户已经写的
        ...(typeof spec.prompt === 'string' ? { prompt: spec.prompt } : {}),
        selectedKey: null
      })
    },
    spec: () => {
      const state = get()
      return {
        aspect: state.aspect,
        ...(state.origin ? { origin: state.origin } : {}),
        bgColor: state.bgColor,
        ...(state.bgSrc ? { bgSrc: state.bgSrc } : {}),
        ...(state.bgDataUrl ? { bgDataUrl: state.bgDataUrl } : {}),
        bgFit: state.bgFit,
        layers: state.layers,
        ...(state.prompt.trim() ? { prompt: state.prompt } : {})
      }
    },
    relinkImages: (moved) => {
      const swap = (src: string): string => moved[src] ?? src
      const state = get()
      const bgSrc = swap(state.bgSrc)
      let changed = bgSrc !== state.bgSrc
      const relinkLayers = (list: CoverLayer[]): CoverLayer[] =>
        list.map((layer) => {
          if (layer.kind !== 'image' || !moved[layer.src]) return layer
          changed = true
          return { ...layer, src: swap(layer.src) }
        })
      const layers = relinkLayers(state.layers)
      // 比例版本里的图同样被带进了工程缓存（主进程 projectFiles 一并收的）
      const variants: Partial<Record<CoverVariantRatio, CoverSpec>> = {}
      for (const ratio of COVER_VARIANT_RATIOS) {
        const one = state.variants[ratio]
        if (!one) continue
        const src = one.bgSrc ? swap(one.bgSrc) : one.bgSrc
        if (src !== one.bgSrc) changed = true
        variants[ratio] = { ...one, ...(src ? { bgSrc: src } : {}), layers: relinkLayers(one.layers as CoverLayer[]) }
      }
      if (!changed) return
      storeAction('cover', 'relinkImages', { 数量: Object.keys(moved).length })
      rawSet({ bgSrc, layers, variants })
    },
    resetFor: (spec) => {
      lastCheckpoint = null
      // 换工程时结束所有进行中的批量改动（AI 的 edit_cover 横跨 await）：不然剩下的操作算在新工程头上，还没有撤销点
      batchDepth = 0
      batchStart = null
      batchFuture = []
      const layers: CoverLayer[] = []
      for (const raw of spec?.layers ?? []) layers.push(normalizeLayer(raw, layers))
      storeAction('cover', 'resetFor', { 图层数: layers.length, 有底图: Boolean(spec?.bgSrc || spec?.bgDataUrl) })
      rawSet({
        aspect: spec?.aspect || 'auto',
        origin: spec?.origin ?? null,
        bgColor: spec?.bgColor || '#1b2130',
        bgSrc: spec?.bgSrc ?? '',
        bgDataUrl: spec?.bgDataUrl ?? '',
        bgFit: spec?.bgFit ?? 'cover',
        layers,
        prompt: typeof spec?.prompt === 'string' ? spec.prompt : '',
        // 换工程：比例版本也换成那个工程自己的（没有就清空）
        variants: savedCoverVariants(spec?.variants ?? {}),
        activeVariant: null,
        selectedKey: null,
        focusTextKey: null,
        templateFill: null,
        matteTarget: null,
        past: [],
        future: []
      })
    },
    clear: () => {
      if (!get().layers.length) return
      pushHistory()
      storeAction('cover', 'clear', { 被清空的元素数: get().layers.length })
      // 版面都没了：不再算「从模板套来的」
      set({ layers: [], selectedKey: null, origin: null, activeVariant: null })
    },
    clearCanvas: () => {
      const state = get()
      if (!state.layers.length && !state.bgSrc && !state.bgDataUrl) return
      pushHistory()
      storeAction('cover', 'clearCanvas', { 被清空的元素数: state.layers.length, 有底图: Boolean(state.bgSrc || state.bgDataUrl) })
      set({ layers: [], bgSrc: '', bgDataUrl: '', selectedKey: null, origin: null, activeVariant: null })
    },
    checkpoint: () => pushHistory(),
    beginBatch: () => {
      if (batchDepth === 0) {
        // 不和用户手上正在拖的那一步合并：AI 的改动单独成一步
        lastCheckpoint = null
        batchFuture = get().future
        pushHistory()
        batchStart = snapshot()
      }
      batchDepth += 1
    },
    endBatch: () => {
      if (batchDepth === 0) return
      batchDepth -= 1
      if (batchDepth > 0) return
      lastCheckpoint = null
      const start = batchStart
      batchStart = null
      const now = snapshot()
      const unchanged =
        start &&
        start.layers === now.layers &&
        start.aspect === now.aspect &&
        start.bgColor === now.bgColor &&
        start.bgSrc === now.bgSrc &&
        start.bgDataUrl === now.bgDataUrl &&
        start.bgFit === now.bgFit &&
        start.origin === now.origin
      // 一个操作都没成功：开头记的那个撤销点是空的，撤掉（重做栈也还原），别让用户按一下 Ctrl+Z 什么都没发生
      if (unchanged) rawSet({ past: get().past.slice(0, -1), future: batchFuture })
      batchFuture = []
    },
    discardLast: () => {
      const past = get().past
      const prev = past[past.length - 1]
      if (!prev) return
      lastCheckpoint = null
      rawSet({ ...prev, past: past.slice(0, -1) })
      if (get().selectedKey && !prev.layers.some((layer) => layer.key === get().selectedKey)) rawSet({ selectedKey: null })
    },
    undo: () => {
      const past = get().past
      const prev = past[past.length - 1]
      if (!prev) return false
      lastCheckpoint = null
      const current = snapshot()
      rawSet({ ...prev, past: past.slice(0, -1), future: [...get().future, current].slice(-HISTORY_MAX) })
      if (get().selectedKey && !prev.layers.some((layer) => layer.key === get().selectedKey)) rawSet({ selectedKey: null })
      storeAction('cover', 'undo', { 剩余: past.length - 1 })
      return true
    },
    redo: () => {
      const future = get().future
      const next = future[future.length - 1]
      if (!next) return false
      lastCheckpoint = null
      const current = snapshot()
      rawSet({ ...next, future: future.slice(0, -1), past: [...get().past, current].slice(-HISTORY_MAX) })
      if (get().selectedKey && !next.layers.some((layer) => layer.key === get().selectedKey)) rawSet({ selectedKey: null })
      storeAction('cover', 'redo', { 剩余: future.length - 1 })
      return true
    }
  }
})

/**
 * 打开着某个比例版本时，编辑器里的改动同步写回那个版本（用户在封面窗口里接着改 4:3 那张，导出的就是改过的）。
 * 画布换成了别的比例就脱钩：那已经不是这个比例的封面了。
 */
useCover.subscribe((state, prev) => {
  const ratio = state.activeVariant
  if (!ratio) return
  const same =
    state.layers === prev.layers &&
    state.aspect === prev.aspect &&
    state.bgColor === prev.bgColor &&
    state.bgSrc === prev.bgSrc &&
    state.bgDataUrl === prev.bgDataUrl &&
    state.bgFit === prev.bgFit &&
    state.origin === prev.origin &&
    state.prompt === prev.prompt
  if (same) return
  if (state.aspect !== ratio || !hasVisibleCoverContent(state)) {
    useCover.setState({ activeVariant: null })
    return
  }
  useCover.setState({ variants: { ...state.variants, [ratio]: state.spec() } })
})
