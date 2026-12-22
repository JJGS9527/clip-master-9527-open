/**
 * 渲染进程的插件加载器（主进程那一半见 main/pluginFiles.ts，方案见 方案/插件系统方案.md）。
 *
 * 这里只加载数据类的内容（不执行插件 JS）：
 * - 着色器效果：读 GLSL → 在单独的小上下文里试编译 → 登记成效果（效果面板、属性面板、渲染、导出都认）；
 * - LUT：读 .cube → 解析 → 登记成一个只有「强度」参数的调色效果；
 * - 着色器转场（gl-transitions 写法）：解析参数、试编译、登记成转场；
 * - 内容文档（EffectDoc / MotionDoc）：改成带插件前缀的 id，交给 customAssets 和自制资产一起装载。
 * 脚本插件（命令、面板）、开放给 AI 的工具、插件技能挂在 onPluginsLoaded 钩子上（见 pluginTools.ts / pluginHost.ts）。
 *
 * 每次重载都是整批替换：先撤掉所有插件效果和转场，再按当前的插件列表重新登记。
 */

import { create } from 'zustand'
import {
  LUT_PARAMS,
  buildLutEffect,
  buildPluginShaderEffect,
  checkPluginFragment,
  checkPluginTransition,
  customEffectDoc,
  effectAssetById,
  effectIdFromPath,
  isPluginEffectId,
  lintMotionDoc,
  motionAssetById,
  parseEffectDoc,
  parseMotionDoc,
  stickerAssetById,
  pluginEffectId,
  pluginFragmentSource,
  pluginHashText,
  pluginIdOfEffect,
  pluginTransitionParams,
  previewLog,
  registerPluginEffect,
  registerPluginTransition,
  transitionAssetById,
  unregisterPluginEffects,
  unregisterPluginTransitions,
  type EffectAssetDef,
  type EffectCategory,
  type MotionParamDef,
  type PluginEffectOwner
} from '@kb/preview-engine'
import { parseCubeLut, parseTransitionShader, sanitizeText, type PluginManifest, type PluginShaderParam } from '@kb/plugin-sdk'
import type { Project } from '@kb/project-schema'
import type { PluginEntry, PluginPrefs } from '../../../shared/plugins'
import { docCategoryOfKind, type DocCategory } from '../../../shared/storage'
import { useEditor } from '../store'

export type PluginLoadItem = {
  kind: 'effect' | 'lut' | 'doc' | 'transition'
  /** 效果 / LUT 是全局 id（插件id/效果id），文档是改过前缀后的 id */
  id: string
  name: string
  ok: boolean
  error?: string
  /** 不影响加载的提示（例如这台电脑拿不到 WebGL2） */
  note?: string
}

export type PluginView = PluginEntry & {
  /** 这次真的加载了（启用、清单没错、没被开发目录覆盖） */
  active: boolean
  loaded: PluginLoadItem[]
  /** 插件内容变了就加 1（后台脚本重启、面板重载按它判断；只改了设置不加） */
  revision: number
}

type PluginsState = {
  root: string
  plugins: PluginView[]
  prefs: PluginPrefs
  loading: boolean
  /** 最近一次加载完成的时间（0 = 还没加载过） */
  loadedAt: number
  error: string
}

export const usePlugins = create<PluginsState>(() => ({
  root: '',
  plugins: [],
  prefs: { ai: {}, pinned: [], skills: [] },
  loading: false,
  loadedAt: 0,
  error: ''
}))

export type PluginsLoaded = { plugins: PluginView[]; prefs: PluginPrefs; reason: string }

const loadedHooks = new Set<(state: PluginsLoaded) => void | Promise<void>>()
let lastLoaded: PluginsLoaded | null = null

/**
 * 每次加载完插件后调（脚本插件宿主、AI 工具、插件技能挂在这里，见 pluginTools.ts）。
 * 已经加载过的话立刻按当前状态调一次。返回取消函数。
 *
 * 用钩子而不是在这里直接 import 它们：那几个模块要 import agentTools，agentTools → customAssets → 这里会成环。
 */
export function onPluginsLoaded(hook: (state: PluginsLoaded) => void | Promise<void>): () => void {
  loadedHooks.add(hook)
  if (lastLoaded) void Promise.resolve(hook(lastLoaded)).catch((error: unknown) => previewLog.error('plugin', '插件加载钩子出错', error))
  return () => loadedHooks.delete(hook)
}

/** 每个插件的内容签名和 revision（签名 = 清单 + 目录 + 生效与否；开发目录改了文件也算变） */
const revisions = new Map<string, { signature: string; revision: number }>()

function revisionOf(entry: PluginEntry, active: boolean, reason: string): number {
  const signature = `${active}|${entry.dir}|${JSON.stringify(entry.manifest)}`
  const prev = revisions.get(entry.key)
  const changed = !prev || prev.signature !== signature || (reason === 'devFileChanged' && entry.source === 'dev')
  const revision = changed ? (prev?.revision ?? 0) + 1 : prev.revision
  revisions.set(entry.key, { signature, revision })
  return revision
}

/** 插件提供的内容文档，customAssets 每次装载自制资产时一起装（见 loadCustomAssets） */
export type PluginContentDoc = { id: string; category: DocCategory; doc: Record<string, unknown>; json: string; path: string; pluginId: string }

let contentDocs: PluginContentDoc[] = []

export function pluginContentDocs(): readonly PluginContentDoc[] {
  return contentDocs
}

/** 插件文档 id 的前缀：p + 插件 id 哈希的前 6 位。文档 id 只许字母数字和 -_，插件 id 里的点放不进去 */
function docPrefix(pluginId: string): string {
  // 和 SDK 的 pluginDocId（沙箱里 kb.docs.id 用的）同一个算法：FNV-1a 前 6 位
  return `p${pluginHashText(pluginId).slice(0, 6)}`
}

/**
 * 版式里引用的插件图片：相对路径换成绝对路径（主进程查过、放行过的那几个文件，见 main/pluginFiles.ts checkDocImages）。
 * 图片图层的 props.src、type:"image" 参数的默认值两处。换成绝对路径之后，渲染器按普通本地图片去画，导出前也会提前解码。
 */
function withPluginImages(doc: Record<string, unknown>, images: Readonly<Record<string, string>>): Record<string, unknown> {
  if (!Object.keys(images).length) return doc
  const swap = (value: unknown): unknown => (typeof value === 'string' && images[value.trim()] ? images[value.trim()] : value)
  const walk = (layers: unknown): unknown =>
    Array.isArray(layers)
      ? layers.map((layer) => {
        if (!layer || typeof layer !== 'object') return layer
        const record = { ...(layer as Record<string, unknown>) }
        if (record.type === 'image' && record.props && typeof record.props === 'object') {
          const props = { ...(record.props as Record<string, unknown>) }
          props.src = swap(props.src)
          record.props = props
        }
        if (record.children) record.children = walk(record.children)
        return record
      })
      : layers
  const params = Array.isArray(doc.params)
    ? doc.params.map((param) =>
      param && typeof param === 'object' && (param as Record<string, unknown>).type === 'image'
        ? { ...(param as Record<string, unknown>), default: swap((param as Record<string, unknown>).default) }
        : param
    )
    : doc.params
  return { ...doc, layers: walk(doc.layers), params }
}

/** 版式描述的校验：动效 / 贴纸按 MotionDoc，其余按 EffectDoc（分屏、排版、文字、花字） */
function checkLayoutDoc(doc: Record<string, unknown>, category: DocCategory): { ok: true; notes: string[] } | { ok: false; message: string; issues: string[] } {
  if (category === 'effect') {
    const parsed = parseEffectDoc(doc)
    return parsed.ok ? { ok: true, notes: [] } : { ok: false, message: parsed.message, issues: parsed.issues ?? [] }
  }
  const parsed = parseMotionDoc(doc)
  if (!parsed.ok) return { ok: false, message: parsed.message, issues: parsed.issues ?? [] }
  const reserved = category === 'motion' ? reservedMotionParams(parsed.doc.params.map((param) => param.key)) : []
  if (reserved.length) return { ok: false, message: '参数名和动效的外层通用控制重名', issues: reserved }
  return { ok: true, notes: lintMotionDoc(parsed.doc) }
}

/**
 * 动效（kind=motion）的外层通用控制：x / y 是相对画面中心的位移（默认 0）、scale / rotate / intensity / speed 由软件统一施加，
 * color 会把所有字染成一色（见 preview-engine 的 motionParams PLACE_PARAMS、builtinDocs 的参数约定）。
 * 版式自己再声明同名参数，属性面板上会出现两套、值互相顶掉（2026-12-03 示例插件的卡片 x 默认 0.5，被当成位移，整张卡跑出画面）。
 * 贴纸没有外层控制，不受限。kb-plugin validate 同一条规则（scripts/layoutCheck.ts）。
 */
const RESERVED_MOTION_PARAMS = ['x', 'y', 'scale', 'rotate', 'intensity', 'speed', 'color']

function reservedMotionParams(keys: string[]): string[] {
  return keys
    .filter((key) => RESERVED_MOTION_PARAMS.includes(key))
    .map((key) => `params 里的「${key}」是动效的外层通用控制（x / y 是位移、scale 缩放…），软件已经给了，换个名字（例如 cardY、cardSize）`)
}

function toMotionParam(param: PluginShaderParam): MotionParamDef {
  const base = { key: param.key, label: param.label, group: 'look' as const }
  switch (param.type) {
    case 'range':
      return {
        ...base,
        type: 'range',
        default: param.default,
        ...(param.min !== undefined ? { min: param.min } : {}),
        ...(param.max !== undefined ? { max: param.max } : {}),
        ...(param.step !== undefined ? { step: param.step } : {}),
        ...(param.unit ? { unit: param.unit } : {})
      }
    case 'color':
      return { ...base, type: 'color', default: param.default }
    case 'toggle':
      return { ...base, type: 'toggle', default: param.default }
    case 'select':
      return { ...base, type: 'select', default: param.default, options: param.options.map((option) => ({ value: option.value, label: option.label })) }
  }
}

async function readText(entry: PluginEntry, rel: string): Promise<{ text: string } | { error: string }> {
  try {
    const result = await window.desktop.pluginsReadFile(entry.key, rel)
    return result.ok && typeof result.text === 'string' ? { text: result.text } : { error: result.message || `读不出 ${rel}` }
  } catch (error) {
    return { error: `读不出 ${rel}：${error instanceof Error ? error.message : String(error)}` }
  }
}

async function loadEffects(entry: PluginEntry, manifest: PluginManifest, owner: PluginEffectOwner, out: PluginLoadItem[]): Promise<void> {
  for (const effect of manifest.contributes.effects) {
    const id = pluginEffectId(manifest.id, effect.id)
    const source = await readText(entry, effect.shader)
    if ('error' in source) {
      out.push({ kind: 'effect', id, name: effect.name, ok: false, error: source.error })
      continue
    }
    const check = checkPluginFragment(pluginFragmentSource(source.text))
    if (!check.ok && !check.unavailable) {
      out.push({ kind: 'effect', id, name: effect.name, ok: false, error: `着色器编译失败（${effect.shader}）：\n${check.error}` })
      continue
    }
    const params = effect.params.map(toMotionParam)
    const def: EffectAssetDef = {
      id,
      name: effect.name,
      category: effect.category as EffectCategory,
      durationFrames: effect.durationFrames ?? 150,
      params
    }
    const result = registerPluginEffect({ owner, def, gl: buildPluginShaderEffect({ id, source: source.text, params }) })
    out.push({
      kind: 'effect',
      id,
      name: effect.name,
      ok: result.ok,
      ...(result.ok ? {} : { error: result.message }),
      ...(!check.ok && check.unavailable ? { note: check.error } : {})
    })
  }
}

async function loadLuts(entry: PluginEntry, manifest: PluginManifest, owner: PluginEffectOwner, out: PluginLoadItem[]): Promise<void> {
  for (const lut of manifest.contributes.luts) {
    const id = pluginEffectId(manifest.id, lut.id)
    const text = await readText(entry, lut.file)
    if ('error' in text) {
      out.push({ kind: 'lut', id, name: lut.name, ok: false, error: text.error })
      continue
    }
    const parsed = parseCubeLut(text.text)
    if (!parsed.ok) {
      out.push({ kind: 'lut', id, name: lut.name, ok: false, error: `${lut.file}：${parsed.error}` })
      continue
    }
    const def: EffectAssetDef = { id, name: lut.name, category: lut.category as EffectCategory, durationFrames: 150, params: LUT_PARAMS.map((item) => ({ ...item })) }
    const gl = buildLutEffect({ id, lut: parsed.lut, contentKey: pluginHashText(text.text) })
    const result = registerPluginEffect({ owner, def, gl })
    out.push({ kind: 'lut', id, name: lut.name, ok: result.ok, ...(result.ok ? {} : { error: result.message }) })
  }
}

/** 着色器转场（gl-transitions 写法）：读 → 静态解析参数 → 试编译 → 登记 */
async function loadTransitions(entry: PluginEntry, manifest: PluginManifest, owner: PluginEffectOwner, out: PluginLoadItem[]): Promise<void> {
  for (const transition of manifest.contributes.transitions) {
    const id = pluginEffectId(manifest.id, transition.id)
    const source = await readText(entry, transition.shader)
    if ('error' in source) {
      out.push({ kind: 'transition', id, name: transition.name, ok: false, error: source.error })
      continue
    }
    const info = parseTransitionShader(source.text)
    if (!info.ok) {
      out.push({ kind: 'transition', id, name: transition.name, ok: false, error: `${transition.shader}：${info.errors.join('；')}` })
      continue
    }
    const check = checkPluginTransition(source.text)
    if (!check.ok && !check.unavailable) {
      out.push({ kind: 'transition', id, name: transition.name, ok: false, error: `着色器编译失败（${transition.shader}）：\n${check.error}` })
      continue
    }
    const result = registerPluginTransition({
      owner,
      def: { id, name: transition.name, category: 'plugin', durationFrames: transition.durationFrames ?? 18, params: pluginTransitionParams(info.params) },
      source: source.text,
      uniforms: info.uniforms
    })
    out.push({
      kind: 'transition',
      id,
      name: transition.name,
      ok: result.ok,
      ...(result.ok ? {} : { error: result.message }),
      ...(info.warnings.length ? { note: info.warnings.join('；') } : !check.ok && check.unavailable ? { note: check.error } : {})
    })
  }
}

async function loadDocs(entry: PluginEntry, manifest: PluginManifest, out: PluginLoadItem[], docs: PluginContentDoc[]): Promise<void> {
  const prefix = docPrefix(manifest.id)
  for (const rel of entry.docs) {
    const text = await readText(entry, rel)
    if ('error' in text) {
      out.push({ kind: 'doc', id: rel, name: rel, ok: false, error: text.error })
      continue
    }
    let doc: Record<string, unknown>
    try {
      const parsed = JSON.parse(text.text) as unknown
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('不是 JSON 对象')
      doc = parsed as Record<string, unknown>
    } catch (error) {
      out.push({ kind: 'doc', id: rel, name: rel, ok: false, error: `${rel} 不是合法 JSON：${error instanceof Error ? error.message : String(error)}` })
      continue
    }
    const rawId = typeof doc.id === 'string' ? doc.id.replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 60) : ''
    if (!rawId) {
      out.push({ kind: 'doc', id: rel, name: rel, ok: false, error: `${rel} 缺少 id` })
      continue
    }
    const id = `${prefix}-${rawId}`
    // 文档的名字和说明会进效果 / 动效面板和 AI 的上下文：和清单里的显示文字一样清洗
    const name = sanitizeText(typeof doc.name === 'string' ? doc.name : rawId, 40).text || rawId
    // 主进程查出来的问题（图片找不到、写了本机绝对路径…）：这一份不装
    const issues = entry.docIssues?.[rel] ?? []
    if (issues.length) {
      out.push({ kind: 'doc', id, name: typeof doc.name === 'string' ? doc.name : rawId, ok: false, error: `${rel}：\n${issues.slice(0, 8).join('\n')}` })
      continue
    }
    const next: Record<string, unknown> = { ...withPluginImages(doc, entry.docImages ?? {}), id, name }
    if (typeof doc.note === 'string') next.note = sanitizeText(doc.note, 200).text
    /**
     * 版式描述（MotionDoc / EffectDoc）在这里先校验一遍：坏的不装，错误写进插件管理器这一行
     * （原来坏文档只在自制资产装载时记一条日志，开发者在插件详情里看到的是「✓」）。
     * 能装的把 lint 的提醒（字压视频没描边、整份没有动画…）挂成备注。
     */
    const category = docCategoryOfKind(doc.kind)
    const check = checkLayoutDoc(next, category)
    if (!check.ok) {
      out.push({ kind: 'doc', id, name, ok: false, error: `${rel}：${check.message}${check.issues.length ? `\n${check.issues.slice(0, 8).join('\n')}` : ''}` })
      continue
    }
    const json = JSON.stringify(next)
    docs.push({ id, category, doc: next, json, path: `${entry.dir}\\${rel.replace(/\//g, '\\')}`, pluginId: manifest.id })
    out.push({ kind: 'doc', id, name, ok: true, ...(check.notes.length ? { note: check.notes.slice(0, 3).join('；') } : {}) })
  }
}

let loadChain: Promise<void> = Promise.resolve()
let firstLoad: Promise<void> | null = null
let reloadCustomAssets: (() => Promise<unknown>) | null = null

/** customAssets 注册「重新装载自制资产」的入口（反过来 import 会成环） */
export function setPluginDocsReloader(reload: () => Promise<unknown>): void {
  reloadCustomAssets = reload
}

async function doLoad(reason: string): Promise<void> {
  const started = performance.now()
  usePlugins.setState({ loading: true })
  let list: Awaited<ReturnType<typeof window.desktop.pluginsList>>
  try {
    list = await window.desktop.pluginsList()
  } catch (error) {
    previewLog.error('plugin', '读取插件列表失败，这次不加载插件', error)
    usePlugins.setState({ loading: false, error: error instanceof Error ? error.message : String(error), loadedAt: Date.now() })
    return
  }
  unregisterPluginEffects()
  unregisterPluginTransitions()
  const docs: PluginContentDoc[] = []
  const views: PluginView[] = []
  for (const entry of list.plugins) {
    const manifest = entry.manifest
    const active = Boolean(manifest && entry.enabled && !entry.shadowed)
    const loaded: PluginLoadItem[] = []
    if (manifest && active) {
      const owner: PluginEffectOwner = { pluginId: manifest.id, pluginName: manifest.name, version: manifest.version }
      await loadEffects(entry, manifest, owner, loaded)
      await loadLuts(entry, manifest, owner, loaded)
      await loadTransitions(entry, manifest, owner, loaded)
      await loadDocs(entry, manifest, loaded, docs)
    }
    views.push({ ...entry, active, loaded, revision: revisionOf(entry, active, reason) })
  }
  contentDocs = docs
  // 文档要和自制资产一起整批装载（loadMotionDocs 是整表替换），交给 customAssets 重装一遍
  if (reloadCustomAssets) {
    await reloadCustomAssets().catch((error: unknown) => {
      // 下面的核对会把「没进注册表」的文档逐条报出来；这里先把根因（整批重装失败）记下
      previewLog.error('plugins', '插件文档随自制资产整批重装失败', error)
    })
  }
  else useEditor.getState().bumpCustomAssets()
  // JSON 合法不等于文档合格（schema 校验在 loadMotionDocs / loadEffectDocs 里）：装完再核对一遍有没有真的进注册表
  for (const view of views) {
    for (const item of view.loaded) {
      if (item.kind !== 'doc' || !item.ok) continue
      const entry = docs.find((doc) => doc.id === item.id)
      const registered =
        entry?.category === 'effect' ? Boolean(customEffectDoc(item.id)) : Boolean(motionAssetById(item.id) || stickerAssetById(item.id))
      if (!registered) {
        item.ok = false
        item.error = '文档内容不符合格式，没有装上（详情见日志「已装载自定义资产」那一条）'
      }
    }
  }
  const prefs = list.prefs ?? { ai: {}, pinned: [], skills: [] }
  usePlugins.setState({ root: list.root, plugins: views, prefs, loading: false, loadedAt: Date.now(), error: '' })
  lastLoaded = { plugins: views, prefs, reason }
  for (const hook of loadedHooks) {
    try {
      await hook(lastLoaded)
    } catch (error) {
      previewLog.error('plugin', '插件加载钩子出错', error)
    }
  }
  const failed = views.flatMap((view) => view.loaded.filter((item) => !item.ok).map((item) => ({ 插件: view.id, 项: item.id, 原因: item.error })))
  previewLog.log('plugin', failed.length ? 'warn' : 'info', '插件已加载', {
    原因: reason,
    插件: views.filter((view) => view.active).map((view) => `${view.id}@${view.manifest?.version ?? '?'}`),
    效果: views.reduce((sum, view) => sum + view.loaded.filter((item) => item.ok && item.kind !== 'doc').length, 0),
    文档: docs.length,
    失败: failed.slice(0, 10),
    ms: Math.round(performance.now() - started)
  })
}

/** 重新加载全部插件（串行：两次重载不会交错） */
export function loadPlugins(reason: string): Promise<void> {
  loadChain = loadChain.then(() => doLoad(reason)).catch((error: unknown) => previewLog.error('plugin', '加载插件出错', error))
  return loadChain
}

/** 启动时第一次加载完成（检查工程缺不缺插件要等它，否则会把还没加载的插件当成缺失） */
export function pluginsReady(): Promise<void> {
  return firstLoad ?? Promise.resolve()
}

let installed = false

/** App 挂载时调一次：加载插件，并在主进程通知变化时重载（开发目录改文件会连着触发几次，合并成一次） */
export function installPluginAutoload(): () => void {
  if (installed || typeof window.desktop?.pluginsList !== 'function') return () => undefined
  installed = true
  firstLoad = loadPlugins('startup')
  let timer = 0
  const off = window.desktop.onPluginsChanged((payload) => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void loadPlugins(payload?.reason ?? 'changed'), 300)
  })
  return () => {
    window.clearTimeout(timer)
    off()
    installed = false
  }
}

// ---------------------------------------------------------------------------
// 工程里缺的插件
// ---------------------------------------------------------------------------

export type MissingPlugin = {
  pluginId: string
  /** 放上时间线时记下的插件名和版本（Asset.plugin） */
  name?: string
  version?: string
  effects: string[]
  clips: number
}

export function missingPluginsOf(project: Project): MissingPlugin[] {
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]))
  const byPlugin = new Map<string, MissingPlugin>()
  const note = (id: string, asset: Project['assets'][number] | undefined): void => {
    const pluginId = pluginIdOfEffect(id) ?? id
    const item = byPlugin.get(pluginId) ?? {
      pluginId,
      ...(asset?.plugin?.name ? { name: asset.plugin.name } : {}),
      ...(asset?.plugin?.version ? { version: asset.plugin.version } : {}),
      effects: [],
      clips: 0
    }
    if (!item.effects.includes(id)) item.effects.push(id)
    item.clips += 1
    byPlugin.set(pluginId, item)
  }
  for (const timeline of project.timelines) {
    for (const clip of timeline.clips) {
      const asset = assets.get(clip.assetId)
      const id = clip.effect?.id ?? (asset?.kind === 'effect' ? effectIdFromPath(asset.path) : null)
      if (id && isPluginEffectId(id) && !effectAssetById(id)) note(id, asset)
      // 插件转场挂在片段的入点 / 出点上（缺了就退回叠化）
      for (const edge of [clip.transitionIn, clip.transitionOut]) {
        if (edge && isPluginEffectId(edge.id) && !transitionAssetById(edge.id)) note(edge.id, undefined)
      }
    }
  }
  return [...byPlugin.values()]
}

export function describeMissingPlugin(item: MissingPlugin): string {
  return `${item.name ? `「${item.name}」` : ''}${item.pluginId}${item.version ? ` ${item.version}` : ''}`
}

/** 打开工程后检查一遍：缺插件就在状态栏说清楚缺了谁（效果参数照样保留，装回就恢复） */
export async function reportMissingPlugins(): Promise<MissingPlugin[]> {
  await pluginsReady()
  const missing = missingPluginsOf(useEditor.getState().project)
  if (missing.length) {
    const names = missing.map(describeMissingPlugin).join('、')
    useEditor.getState().setStatus(`这个工程用到了没装（或已停用）的插件：${names}。这些效果暂时原样通过（转场退回叠化），装回插件就恢复`)
    previewLog.log('plugin', 'warn', '工程里有缺失的插件效果', {
      插件: missing.map((item) => ({ id: item.pluginId, 版本: item.version, 片段: item.clips, 效果: item.effects }))
    })
  }
  return missing
}
