/**
 * 「剪辑前先出效果图」：主窗口（AI 试剪）和「效果预览」窗口（preedit.html）之间传的数据。
 *
 * - 主窗口出完图把 PreEditState 推给主进程，主进程转给效果预览窗口（PRE_EDIT_STATE_CHANNEL）；
 * - 用户在效果预览窗口里写意见 / 确认 / 放弃，发 PreEditAction 给主进程，主进程校验后转回主窗口（PRE_EDIT_ACTION_CHANNEL）。
 * 效果预览窗口和主窗口同源、同一个 preload，但动作要经过 sanitizePreEditAction 才转发：
 * 它最后会变成发给 AI 的消息，长度和形状都要在这里卡住。
 */
export const PRE_EDIT_STATE_CHANNEL = 'preEdit:statePush'
export const PRE_EDIT_ACTION_CHANNEL = 'preEdit:action'

/** 一张效果图：试剪工程里一个出图点（相邻太近的几个改动合成一张） */
export type PreEditShot = {
  id: string
  /** 第几张（从 1 起，按时间顺序） */
  index: number
  /** 时间线上的帧号 */
  frame: number
  timeSec: number
  timecode: string
  /** 这一帧要加的效果（素材名，带动效 / 效果 / 贴纸 id） */
  effects: string[]
  /** 对应 AI 计划里的哪几步 */
  steps: Array<{ step: number; tool: string; clipId: string }>
  /** 这一帧对应的那句字幕或原话 */
  quote: string
  /** data:image/jpeg;base64,…；还没出完时没有 */
  image?: string
  /** 出图失败的原因 */
  error?: string
}

export type PreEditStatus = 'rendering' | 'ready' | 'revising' | 'done' | 'cancelled'

export type PreEditState = {
  sessionId: string
  chatId: string
  timelineName?: string
  /** 第几轮出图（每次按意见改完 +1） */
  round: number
  status: PreEditStatus
  /** 画幅（定卡片宽高比） */
  width: number
  height: number
  /** 一共要出几张、已出几张 */
  total: number
  rendered: number
  shots: PreEditShot[]
  /** 没有画面效果的其他改动（给人看的改动列表） */
  edits: string[]
  message?: string
}

export type PreEditActionKind = 'feedback' | 'confirm' | 'cancel'

export type PreEditAction = {
  round?: number
  sessionId: string
  kind: PreEditActionKind
  /** 逐张的修改意见 */
  notes: Array<{ shotId: string; text: string }>
  /** 总体意见 */
  general?: string
}

const KINDS: readonly PreEditActionKind[] = ['feedback', 'confirm', 'cancel']
const MAX_NOTES = 200
const MAX_SHOT_ID = 64
const MAX_NOTE_TEXT = 2000
const MAX_GENERAL = 4000
const MAX_SESSION_ID = 128

/**
 * 信任边界：效果预览窗口发来的动作。形状不对返回 null（调用方不转发）；
 * 意见去掉首尾空白，空的丢掉，超长的截断。
 */
export function sanitizePreEditAction(raw: unknown): PreEditAction | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (typeof r.sessionId !== 'string' || !r.sessionId || r.sessionId.length > MAX_SESSION_ID) return null
  if (typeof r.kind !== 'string' || !(KINDS as readonly string[]).includes(r.kind)) return null
  const rawNotes = r.notes === undefined ? [] : r.notes
  if (!Array.isArray(rawNotes)) return null
  const notes: PreEditAction['notes'] = []
  for (const item of rawNotes.slice(0, MAX_NOTES)) {
    if (!item || typeof item !== 'object') continue
    const n = item as Record<string, unknown>
    if (typeof n.shotId !== 'string' || !n.shotId || n.shotId.length > MAX_SHOT_ID) continue
    if (typeof n.text !== 'string') continue
    const text = n.text.trim().slice(0, MAX_NOTE_TEXT)
    if (text) notes.push({ shotId: n.shotId, text })
  }
  const action: PreEditAction = { sessionId: r.sessionId, kind: r.kind as PreEditActionKind, notes }
  if (r.round !== undefined) {
    if (typeof r.round !== 'number' || !Number.isSafeInteger(r.round) || r.round < 1) return null
    action.round = r.round
  }
  if (typeof r.general === 'string') {
    const general = r.general.trim().slice(0, MAX_GENERAL)
    if (general) action.general = general
  }
  return action
}
