/**
 * 插件效果的登记表。
 *
 * 一个插件效果同时登记两处：
 * - 效果资产表（registerCustomEffect）：效果面板、属性面板、AI 的 list_packaging 都从这里看到它；
 * - GL 效果表（registerGlEffect）：渲染时按 id 找着色器。
 * 另外记下它属于哪个插件、哪个版本：放上时间线时写进素材（Asset.plugin），
 * 换一台没装这个插件的电脑打开工程，才知道缺的是谁。
 */

import { registerCustomEffect, unregisterCustomEffect, type EffectAssetDef } from '../effects'
import { registerGlEffect, unregisterGlEffect, type GlEffectDef } from '../gl/glEffects'
import { previewLog } from '../previewLog'
import { isPluginEffectId, pluginIdOfEffect } from './pluginIds'
import { installPluginShaderStage } from './pluginStage'

export type PluginEffectOwner = {
  pluginId: string
  pluginName: string
  version: string
}

const owners = new Map<string, PluginEffectOwner>()

export function registerPluginEffect(input: { owner: PluginEffectOwner; def: EffectAssetDef; gl: GlEffectDef }): { ok: boolean; message: string } {
  const id = input.def.id
  if (!isPluginEffectId(id) || pluginIdOfEffect(id) !== input.owner.pluginId) {
    return { ok: false, message: `插件效果的 id 必须是「${input.owner.pluginId}/效果id」，收到的是「${id}」` }
  }
  installPluginShaderStage()
  const registered = registerCustomEffect(input.def)
  if (!registered.ok) return registered
  if (!registerGlEffect(id, input.gl)) {
    unregisterCustomEffect(id)
    return { ok: false, message: `效果 id「${id}」和内置效果重名` }
  }
  owners.set(id, { ...input.owner })
  return { ok: true, message: `已登记插件效果「${input.def.name}」` }
}

/** 撤掉一个插件（不传 = 全部插件）登记的所有效果，返回撤掉了几个 */
export function unregisterPluginEffects(pluginId?: string): number {
  let count = 0
  for (const [id, owner] of [...owners]) {
    if (pluginId && owner.pluginId !== pluginId) continue
    unregisterCustomEffect(id)
    unregisterGlEffect(id)
    owners.delete(id)
    count += 1
  }
  if (count) previewLog.log('plugin', 'debug', '撤掉插件效果', { 插件: pluginId ?? '(全部)', 数量: count })
  return count
}

/** 这个效果是哪个插件的（不是插件效果或插件没装返回 null） */
export function pluginEffectOwner(effectId: string): PluginEffectOwner | null {
  return owners.get(effectId) ?? null
}

/** 已登记的插件效果 id（诊断用） */
export function registeredPluginEffectIds(pluginId?: string): string[] {
  return [...owners].filter(([, owner]) => !pluginId || owner.pluginId === pluginId).map(([id]) => id)
}
