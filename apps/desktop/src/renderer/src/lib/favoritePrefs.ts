/**
 * AI 剪辑「优先用收藏的内容」现在开没开，和「这个组件收藏了没有」。
 *
 * 单独一个小文件：只依赖设置和收藏两个 store，规划类工具（agentPlanTools 的 pickComponent）引它不会顺带把
 * 音效渠道、合成器（带 Web Worker）都拉进来。音效 / 配乐那部分在 favoritePicks.ts。
 *
 * 什么时候算「要用收藏」（favoritesPreferred）：
 * - 内置 AI 对话里用户最近一次提到收藏时说的（「用收藏的动效包装」= 用，「这次别用收藏」= 不用），由 favoritesPrompt 每轮更新；
 * - 对话里没提，就看「设置 → AI 剪辑 → AI 剪辑偏好 · 优先用收藏的内容」（ai.preferFavorites）。
 * 外部 Agent（MCP）没有这边的对话，只看设置。
 */
import { useFavorites, type FavoriteScope } from '../store/favoriteStore'
import { useSettings } from '../store/settingsStore'

let chatVerdict: boolean | null = null

export function setChatFavoritesVerdict(verdict: boolean | null): void {
  chatVerdict = verdict
}

/** 设置里有没有开「优先用收藏的内容」 */
export function favoritesSettingOn(): boolean {
  return useSettings.getState().ai.preferFavorites === true
}

/** 现在 AI 挑包装 / 音效 / 配乐时要不要先看收藏 */
export function favoritesPreferred(): boolean {
  return chatVerdict ?? favoritesSettingOn()
}

/** 为什么要用收藏（写进工具结果和提示词） */
export function favoritesReason(): string {
  return chatVerdict === true ? '用户在对话里要求用收藏' : '设置里开了「AI 剪辑偏好 · 优先用收藏的内容」'
}

/** 这一类收藏的 id 集合（动效 / 贴纸 / 视频效果 / 转场…） */
export function favoriteIdSet(scope: FavoriteScope): Set<string> {
  return new Set(useFavorites.getState().lists[scope] ?? [])
}

/** 动效或贴纸被收藏了没有（plan_packaging 的组件两种都有） */
export function isFavoriteComponent(id: string): boolean {
  const lists = useFavorites.getState().lists
  return lists.motion.includes(id) || lists.sticker.includes(id)
}
