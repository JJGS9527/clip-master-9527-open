/**
 * 插件效果 id 的约定：`<插件 id>/<效果 id>`，例如 `com.example.film-look/film`。
 *
 * 内置效果的 id 里没有 `/`，所以一眼就能分出来。这个文件不 import 任何东西：
 * effects.ts 要用它，而插件模块又要 import effects.ts，放在这里才不会成环。
 */

export const PLUGIN_EFFECT_SEP = '/'

export function isPluginEffectId(id: string | null | undefined): boolean {
  return typeof id === 'string' && id.indexOf(PLUGIN_EFFECT_SEP) > 0
}

/** 插件效果 id → 插件 id；不是插件效果返回 null */
export function pluginIdOfEffect(id: string | null | undefined): string | null {
  if (typeof id !== 'string') return null
  const index = id.indexOf(PLUGIN_EFFECT_SEP)
  return index > 0 ? id.slice(0, index) : null
}

export function pluginEffectId(pluginId: string, localId: string): string {
  return `${pluginId}${PLUGIN_EFFECT_SEP}${localId}`
}
