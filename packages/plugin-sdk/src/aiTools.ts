/**
 * 插件命令开放给内置 AI / MCP 时的工具名和描述（方案见 方案/插件系统方案.md 7.2）。
 *
 * 工具名和描述都由宿主按固定模板生成，不照搬开发者写的原文：
 * - 名字是 `plugin_<插件短码>_<命令 id>`，开发者起不出和内置工具相似的名字；
 * - 描述是「[第三方插件「名」版本，未经验证] + 命令简介」，简介在清单校验时已经清洗过（单行、限长、去标签）。
 * 开发者用 `kb-plugin validate` 能看到 AI 最终会看到的文字，和用户安装时看到的一样。
 */

import type { PluginManifest } from './manifest'

/** 插件工具名的前缀。内置工具没有以它开头的 */
export const PLUGIN_TOOL_PREFIX = 'plugin_'

/** FNV-1a 32 位（只用来生成短码，不做安全用途） */
function fnv1a(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

/** 插件短码：插件 id 哈希的前 6 位十六进制（小写） */
export function pluginShortCode(pluginId: string): string {
  return fnv1a(pluginId).toString(16).padStart(8, '0').slice(0, 6)
}

/** 命令 id 换成工具名里的那一段（- 换成 _，工具名只许 [a-z0-9_]） */
export function commandToolSegment(commandId: string): string {
  return commandId.replace(/-/g, '_')
}

/** 插件命令对应的工具名，例如 plugin_3fa2c1_remove_short（最长 54 个字符） */
export function pluginToolName(pluginId: string, commandId: string): string {
  return `${PLUGIN_TOOL_PREFIX}${pluginShortCode(pluginId)}_${commandToolSegment(commandId)}`
}

/**
 * 插件版式 / 文档（contributes.content.docs 里的 MotionDoc / EffectDoc）在软件里的 id：`p<短码>-<文档 id>`。
 * 和软件装载时（renderer/src/lib/plugins.ts）同一个算法；插件命令里用 `kb.docs.id('文档 id')` 拿到它，再交给 add_motion / add_effect。
 * 发布后不要改文档 id：工程文件里存的就是这个 id。
 */
export function pluginDocId(pluginId: string, docId: string): string {
  return `p${pluginShortCode(pluginId)}-${docId.replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 60)}`
}

export function isPluginToolName(name: string): boolean {
  return /^plugin_[0-9a-f]{6}_[a-z0-9_]+$/.test(name)
}

/** 来源标签：工具描述和结果包装共用 */
export function pluginSourceLabel(manifest: Pick<PluginManifest, 'name' | 'version'>): string {
  return `第三方插件「${manifest.name}」${manifest.version}（未经验证）`
}

type CommandLike = { title: string; summary: string }

/** 模型看到的工具描述 */
export function pluginToolDescription(manifest: Pick<PluginManifest, 'name' | 'version'>, command: CommandLike): string {
  return `[第三方插件「${manifest.name}」${manifest.version}，未经验证] ${command.summary}`
}

/** MCP tools/list 里的 title */
export function pluginToolTitle(manifest: Pick<PluginManifest, 'name'>, command: CommandLike): string {
  return `[第三方插件] ${manifest.name} · ${command.title}`
}
