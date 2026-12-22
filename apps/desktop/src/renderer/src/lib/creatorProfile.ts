/**
 * 创作者画像记忆：把用户稳定的偏好（账号定位、受众、风格、习惯、禁忌）记下来，每轮注入给模型。
 *
 * 思路来自狗头军师（shengjidaguai-china/goutoujunshi，MIT）的 memory_store：
 * - **同意门**：默认关闭。没开启时模型不能写入，只能问用户要不要开（开关在对话窗口「画像」页）。
 * - **来源资格**：用户亲口说的（source=user，要附原话）才算事实；模型推断的一律存成「推测（待确认）」，
 *   注入时带标记，用户确认后才转正。这是防止模型把一次性要求当成长期偏好、越记越偏的关键。
 * - **分层 + 限额**：五层，每层 ≤12 条、每条 ≤120 字，注入总量 ≤1500 字 —— 画像是提示，不是档案。
 * - **可撤销**：最近 20 步操作可撤销；暂停 = 保留但不读不写；清空要确认。
 *
 * 只存在本机 localStorage。会随每轮对话发给当前选的模型厂商（和对话内容一样），界面上写清了。
 */

import { persistRead, persistWrite, storeAction } from './storeLog'
import { genrePreset, isGenreId, type GenreId } from './genrePresets'

export type ProfileLayer = 'identity' | 'audience' | 'style' | 'preference' | 'avoid'

export const PROFILE_LAYERS: Array<{ id: ProfileLayer; label: string; hint: string }> = [
  { id: 'identity', label: '身份定位', hint: '账号赛道、人设、平台、更新频率' },
  { id: 'audience', label: '受众', hint: '给谁看、他们关心什么、什么水平' },
  { id: 'style', label: '风格', hint: '节奏、字幕、包装、配色、字体、音乐' },
  { id: 'preference', label: '工作习惯', hint: '怎么确认方案、要多详细、先做哪步' },
  { id: 'avoid', label: '禁忌', hint: '绝对不要做的事' }
]

export type ProfileEntry = {
  id: string
  layer: ProfileLayer
  text: string
  /** user = 用户亲口说的；inferred = 模型推断 */
  source: 'user' | 'inferred'
  /** 推断的默认是 hypothesis，用户确认后 confirmed */
  status: 'confirmed' | 'hypothesis'
  /** 依据：用户原话 / 观察到的现象 */
  evidence?: string
  createdAt: string
  updatedAt: string
}

export type CreatorProfile = {
  /** 用户同意记忆（同意门） */
  enabled: boolean
  /** 暂停：保留但不注入、不写入 */
  paused: boolean
  /** 默认题材：新会话没选题材时用它 */
  genre?: GenreId
  entries: ProfileEntry[]
}

const STORAGE_KEY = 'kb.agent.profile.v1'
export const PROFILE_LAYER_MAX = 12
export const PROFILE_TEXT_MAX = 120
const PROMPT_BUDGET = 1500
const UNDO_MAX = 20

function blank(): CreatorProfile {
  return { enabled: false, paused: false, entries: [] }
}

function load(): CreatorProfile {
  const raw = persistRead<Partial<CreatorProfile> | null>('agent', STORAGE_KEY, null)
  if (!raw || typeof raw !== 'object') return blank()
  const layers = new Set(PROFILE_LAYERS.map((item) => item.id))
  return {
    enabled: raw.enabled === true,
    paused: raw.paused === true,
    ...(isGenreId(raw.genre) ? { genre: raw.genre } : {}),
    entries: (Array.isArray(raw.entries) ? raw.entries : []).filter(
      (item): item is ProfileEntry =>
        Boolean(item) && typeof item.id === 'string' && typeof item.text === 'string' && layers.has(item.layer)
    )
  }
}

let profile: CreatorProfile = load()
const undoStack: CreatorProfile[] = []
const listeners = new Set<() => void>()

export function getProfile(): CreatorProfile {
  return profile
}

export function subscribeProfile(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function commit(next: CreatorProfile, action: string, data?: Record<string, unknown>): void {
  undoStack.push(profile)
  if (undoStack.length > UNDO_MAX) undoStack.shift()
  profile = next
  persistWrite('agent', STORAGE_KEY, JSON.stringify(profile))
  storeAction('agent', `profile.${action}`, { 条数: profile.entries.length, ...data })
  for (const listener of listeners) listener()
}

export function canUndoProfile(): boolean {
  return undoStack.length > 0
}

export function undoProfile(): boolean {
  const previous = undoStack.pop()
  if (!previous) return false
  profile = previous
  persistWrite('agent', STORAGE_KEY, JSON.stringify(profile))
  storeAction('agent', 'profile.undo', { 条数: profile.entries.length })
  for (const listener of listeners) listener()
  return true
}

export function setProfileEnabled(enabled: boolean): void {
  if (profile.enabled === enabled) return
  commit({ ...profile, enabled, paused: enabled ? profile.paused : false }, enabled ? 'enable' : 'disable')
}

export function setProfilePaused(paused: boolean): void {
  if (profile.paused === paused) return
  commit({ ...profile, paused }, paused ? 'pause' : 'resume')
}

export function setProfileGenre(genre: GenreId | undefined): void {
  const next = { ...profile }
  if (genre) next.genre = genre
  else delete next.genre
  commit(next, 'genre', { genre })
}

const now = (): string => new Date().toISOString()
const uid = (): string => `p-${crypto.randomUUID().slice(0, 8)}`
const norm = (text: string): string => text.replace(/[\s，。,.!！?？、；;：:「」“”"'（）()]/g, '').toLowerCase()

export type RememberInput = {
  layer: ProfileLayer
  text: string
  source: 'user' | 'inferred'
  evidence?: string
}

export type ProfileWriteResult = { ok: boolean; message: string; entry?: ProfileEntry; merged?: boolean }

/**
 * 记一条。同层里意思一样的（去掉标点后相同或互相包含）就更新那一条，不重复记。
 * 调用方（界面 / 工具）负责同意门；这里只管限额和来源资格。
 */
export function rememberEntry(input: RememberInput, options: { fromUi?: boolean } = {}): ProfileWriteResult {
  const text = input.text.trim().replace(/\s+/g, ' ')
  if (!text) return { ok: false, message: '内容是空的' }
  if (text.length > PROFILE_TEXT_MAX) {
    return { ok: false, message: `一条最多 ${PROFILE_TEXT_MAX} 字（现在 ${text.length} 字）：只记结论，不记过程` }
  }
  if (!PROFILE_LAYERS.some((item) => item.id === input.layer)) return { ok: false, message: `没有「${input.layer}」这一层` }
  // 来源资格：说是用户说的，就要有原话；没有原话的一律按推测存
  const evidence = input.evidence?.trim().slice(0, 200) || undefined
  const source: 'user' | 'inferred' = input.source === 'user' && (evidence || options.fromUi) ? 'user' : 'inferred'
  const status: ProfileEntry['status'] = source === 'user' ? 'confirmed' : 'hypothesis'
  const key = norm(text)
  const same = profile.entries.find(
    (item) => item.layer === input.layer && (norm(item.text) === key || norm(item.text).includes(key) || key.includes(norm(item.text)))
  )
  if (same) {
    const updated: ProfileEntry = {
      ...same,
      text,
      // 已经确认过的不会因为一次推测被降级
      source: same.source === 'user' ? 'user' : source,
      status: same.status === 'confirmed' ? 'confirmed' : status,
      evidence: evidence ?? same.evidence,
      updatedAt: now()
    }
    commit({ ...profile, entries: profile.entries.map((item) => (item.id === same.id ? updated : item)) }, 'update', {
      layer: input.layer
    })
    return { ok: true, merged: true, entry: updated, message: `已更新画像里原有的一条（${updated.id}）` }
  }
  if (profile.entries.filter((item) => item.layer === input.layer).length >= PROFILE_LAYER_MAX) {
    return {
      ok: false,
      message: `「${PROFILE_LAYERS.find((item) => item.id === input.layer)?.label}」已经有 ${PROFILE_LAYER_MAX} 条了：先合并或删掉旧的（forget）再记`
    }
  }
  const entry: ProfileEntry = { id: uid(), layer: input.layer, text, source, status, evidence, createdAt: now(), updatedAt: now() }
  commit({ ...profile, entries: [...profile.entries, entry] }, 'remember', { layer: input.layer, source })
  return {
    ok: true,
    entry,
    message:
      status === 'hypothesis'
        ? `已记为「推测（待确认）」（${entry.id}）：找机会问用户一句，确认后再当真`
        : `已记下（${entry.id}）`
  }
}

export function updateEntry(id: string, patch: Partial<Pick<ProfileEntry, 'text' | 'layer'>>): ProfileWriteResult {
  const found = profile.entries.find((item) => item.id === id)
  if (!found) return { ok: false, message: `没有 ${id} 这一条` }
  const text = (patch.text ?? found.text).trim()
  if (!text) return { ok: false, message: '内容是空的' }
  if (text.length > PROFILE_TEXT_MAX) return { ok: false, message: `一条最多 ${PROFILE_TEXT_MAX} 字` }
  const entry: ProfileEntry = { ...found, text, layer: patch.layer ?? found.layer, updatedAt: now() }
  commit({ ...profile, entries: profile.entries.map((item) => (item.id === id ? entry : item)) }, 'edit')
  return { ok: true, entry, message: '已修改' }
}

/** 推测转正（用户在界面上点 ✓，或者在对话里亲口确认） */
export function confirmEntry(id: string, evidence?: string): ProfileWriteResult {
  const found = profile.entries.find((item) => item.id === id)
  if (!found) return { ok: false, message: `没有 ${id} 这一条` }
  const entry: ProfileEntry = {
    ...found,
    status: 'confirmed',
    source: 'user',
    evidence: evidence?.trim() || found.evidence,
    updatedAt: now()
  }
  commit({ ...profile, entries: profile.entries.map((item) => (item.id === id ? entry : item)) }, 'confirm')
  return { ok: true, entry, message: `已确认：${entry.text}` }
}

/** 删一条：按 id，或按内容模糊匹配（只删唯一命中的那条，命中多条要求给 id） */
export function forgetEntry(target: { id?: string; text?: string }): ProfileWriteResult {
  let found = target.id ? profile.entries.find((item) => item.id === target.id) : undefined
  if (!found && target.text?.trim()) {
    const key = norm(target.text)
    const hits = profile.entries.filter((item) => norm(item.text).includes(key) || key.includes(norm(item.text)))
    if (hits.length > 1) {
      return { ok: false, message: `有 ${hits.length} 条都像：${hits.map((item) => `${item.id}「${item.text}」`).join('；')}。请给 id` }
    }
    found = hits[0]
  }
  if (!found) return { ok: false, message: '画像里没有这一条' }
  const removed = found
  commit({ ...profile, entries: profile.entries.filter((item) => item.id !== removed.id) }, 'forget')
  return { ok: true, entry: removed, message: `已忘掉：${removed.text}` }
}

export function clearProfile(): void {
  commit({ ...profile, entries: [] }, 'clear')
}

const layerLabel = (layer: ProfileLayer): string => PROFILE_LAYERS.find((item) => item.id === layer)?.label ?? layer

/** 导出成 Markdown（界面「导出」用） */
export function profileMarkdown(): string {
  const lines = ['# 创作者画像', '', `导出时间：${new Date().toLocaleString()}`, '']
  const genre = genrePreset(profile.genre)
  if (genre) lines.push(`默认题材：${genre.name}（${genre.scope}）`, '')
  for (const layer of PROFILE_LAYERS) {
    const items = profile.entries.filter((item) => item.layer === layer.id)
    if (!items.length) continue
    lines.push(`## ${layer.label}`, '')
    for (const item of items) {
      lines.push(`- ${item.text}${item.status === 'hypothesis' ? '（推测，待确认）' : ''}${item.evidence ? ` —— 依据：${item.evidence}` : ''}`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

/**
 * 注入 system 段的画像。**永远返回一条**（未开启 / 暂停也有一行占位）：
 * system 段条数每轮必须固定，否则 refreshSystem 会停止刷新 editor_state（见 agentRun.ts）。
 */
export function creatorProfilePrompt(): string {
  if (!profile.enabled) {
    return '\n<creator_profile>用户没有开启创作者画像记忆。用户明确说出长期偏好（「我的视频都……」「以后别……」）时，可以顺口问一句要不要开启（对话窗口侧栏「画像」页），不要假装已经记住。</creator_profile>'
  }
  if (profile.paused) return '\n<creator_profile>创作者画像已暂停：这段时间不读也不写。</creator_profile>'
  const genre = genrePreset(profile.genre)
  const head = [
    '',
    '<creator_profile>',
    '这是这位创作者的长期画像（本机保存，用户可以在「画像」页查看和修改）。优先级：用户这次的明确要求 > 画像 > 题材预设。',
    '标「推测」的是之前推断的，没确认前别当成事实；用户说出新的长期偏好时用 creator_profile(action="remember") 记下',
    '（用户原话 → source="user" 并把原话放 evidence；你自己推断的 → source="inferred"）。一次性的要求不要记。',
    genre ? `默认题材：${genre.name}` : ''
  ].filter(Boolean)
  const body: string[] = []
  let used = head.join('\n').length
  // 先放确认过的，再放推测；超预算就截掉后面的推测
  const ordered = [...profile.entries].sort((a, b) =>
    a.status === b.status ? a.createdAt.localeCompare(b.createdAt) : a.status === 'confirmed' ? -1 : 1
  )
  let hidden = 0
  for (const layer of PROFILE_LAYERS) {
    const items = ordered.filter((item) => item.layer === layer.id)
    if (!items.length) continue
    const lines: string[] = []
    for (const item of items) {
      const line = `- ${item.text}${item.status === 'hypothesis' ? '（推测）' : ''} [${item.id}]`
      if (used + line.length > PROMPT_BUDGET) {
        hidden += 1
        continue
      }
      used += line.length + 1
      lines.push(line)
    }
    if (lines.length) body.push(`## ${layerLabel(layer.id)}`, ...lines)
  }
  if (!body.length) body.push('（还没有记下任何条目）')
  if (hidden) body.push(`（另有 ${hidden} 条因篇幅没列出，用 creator_profile(action="list") 查看）`)
  return [...head, ...body, '</creator_profile>'].join('\n')
}

/** creator_profile 工具的实现（同意门在这里） */
export function runCreatorProfileTool(args: Record<string, unknown>): Record<string, unknown> {
  const action = String(args.action ?? 'list')
  const layerOf = (value: unknown): ProfileLayer | null => {
    const key = String(value ?? '').trim()
    const hit = PROFILE_LAYERS.find((item) => item.id === key || item.label === key)
    return hit ? hit.id : null
  }
  if (action === 'list') {
    return {
      ok: true,
      message: profile.enabled ? (profile.paused ? '画像已暂停' : `画像共 ${profile.entries.length} 条`) : '用户没有开启画像',
      enabled: profile.enabled,
      paused: profile.paused,
      默认题材: genrePreset(profile.genre)?.name,
      layers: PROFILE_LAYERS.map((item) => ({ id: item.id, label: item.label, hint: item.hint })),
      entries: profile.entries.map((item) => ({
        id: item.id,
        layer: item.layer,
        text: item.text,
        状态: item.status === 'hypothesis' ? '推测（待确认）' : '已确认',
        依据: item.evidence
      }))
    }
  }
  if (!profile.enabled) {
    return {
      ok: false,
      message:
        '用户还没有开启「创作者画像」记忆（同意门）。先问用户要不要开启：开启后会把长期偏好保存在本机、每次对话发给模型参考；' +
        '用户同意的话请他在对话窗口侧栏「画像」页打开开关。得到同意之前不要记，也不要说已经记住了。'
    }
  }
  if (profile.paused) return { ok: false, message: '用户暂停了画像记忆，现在不读也不写。' }
  if (action === 'remember') {
    const layer = layerOf(args.layer)
    if (!layer) return { ok: false, message: `layer 要是 ${PROFILE_LAYERS.map((item) => item.id).join(' / ')} 之一` }
    const result = rememberEntry({
      layer,
      text: String(args.text ?? ''),
      source: args.source === 'user' ? 'user' : 'inferred',
      evidence: typeof args.evidence === 'string' ? args.evidence : undefined
    })
    return {
      ...result,
      ...(args.source === 'user' && result.entry?.source === 'inferred'
        ? { note: '说是用户说的但没给原话（evidence），已按「推测」存。确认后用 action="confirm" 并附原话' }
        : {})
    }
  }
  if (action === 'confirm') {
    const id = String(args.id ?? '')
    if (!id) return { ok: false, message: '要给 id' }
    if (!String(args.evidence ?? '').trim()) return { ok: false, message: '确认要附上用户确认时的原话（evidence）' }
    return { ...confirmEntry(id, String(args.evidence)) }
  }
  if (action === 'forget') {
    return { ...forgetEntry({ id: typeof args.id === 'string' ? args.id : undefined, text: typeof args.text === 'string' ? args.text : undefined }) }
  }
  return { ok: false, message: 'action 只能是 list / remember / confirm / forget（清空只能用户在界面上操作）' }
}
