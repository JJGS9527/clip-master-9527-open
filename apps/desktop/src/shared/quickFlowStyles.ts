/**
 * 快捷工作流「剪辑风格」节点的能力表：哪种整片风格能接在哪种工作流后面。
 *
 * 风格的样片和名字来自技能效果预览（`素材\技能预览\styles.json`，见 shared/skillPreview.ts），这里只记能力：
 * - main：主画面要什么。person = 要有人在画面里说话（真人原片、AI 对口型后的人、角色主播出镜都算）；
 *   voice = 只有配音也能做（没有人的画面）；both = 两种都行。
 * - selfVoice：风格自己会按文稿配音，工作流里的「配音」节点跳过，文稿和音色交给风格。
 * - newTimeline：风格自己新建一条时间线做完（工作流把它当成这条任务的时间线）。
 * - groups：styles.json 里这个技能有好几层选项时，只列哪几组。
 * - note：选它之前要知道的（题材限制、慢、要装什么）。
 *
 * 2026-12-01 按各风格工具的说明逐个标的（tools.tsv / skills.tsv 在 _tmp_moves\flow-plan\）。
 * 加了新的整片风格要在这里补一条，不然风格节点里看不到它。
 */
export type QfStyleMain = 'person' | 'voice' | 'both'

export type QfStyleCap = {
  main: QfStyleMain
  selfVoice?: boolean
  newTimeline?: boolean
  note?: string
}

export type QfSkillCaps = {
  slug: string
  label: string
  /** 整个技能的默认能力 */
  cap: QfStyleCap
  /** 只列 styles.json 里这几组 */
  groups?: string[]
  /** 只列这几种风格（不写 = 全部） */
  only?: string[]
  /** 某几种风格和默认不一样 */
  styles?: Record<string, Partial<QfStyleCap>>
}

const P: QfStyleCap = { main: 'person' }
const V: QfStyleCap = { main: 'voice' }

export const QF_STYLE_SKILLS: QfSkillCaps[] = [
  // ── 要有人在画面里 ──
  { slug: 'koubo-talk-cards', label: '卡片式口播', cap: P, groups: ['题材模板'] },
  { slug: 'koubo-motion-talk', label: '运动口播', cap: P, groups: ['题材模板'] },
  { slug: 'koubo-detail-show', label: '细节展示口播（美妆 / 美食 / 测评…）', cap: { main: 'person', note: '要有细节素材（口红、菜品、产品特写）' } },
  { slug: 'koubo-outfit-show', label: '穿搭展示', cap: { main: 'person', note: '要有单品素材' } },
  { slug: 'genre-packaging', label: '题材化包装', cap: P },
  // ── 只有配音也能做 ──
  { slug: 'koubo-reel-style', label: '病毒式图文片', cap: V },
  { slug: 'koubo-kinetic-type', label: '动态文字', cap: V },
  { slug: 'koubo-wechat-chat', label: '微信聊天剪辑', cap: V },
  { slug: 'koubo-meme-edit', label: '表情包剪辑', cap: { main: 'voice', note: '画面全用外部资产里的表情包' } },
  { slug: 'koubo-mg-video', label: 'MG 动画视频', cap: { main: 'voice', note: '整片都是 MG，比较慢' } },
  // ── 两种都行 ──
  { slug: 'koubo-pc-window', label: '电脑窗口', cap: { main: 'both' } }
]

export const QF_STYLE_SKILL_BY_SLUG: ReadonlyMap<string, QfSkillCaps> = new Map(QF_STYLE_SKILLS.map((s) => [s.slug, s]))

/** 一种风格的能力（不在表里返回 null） */
export function styleCap(slug: string, styleId: string): QfStyleCap | null {
  const skill = QF_STYLE_SKILL_BY_SLUG.get(slug)
  if (!skill) return null
  if (skill.only && styleId && !skill.only.includes(styleId)) return null
  return { ...skill.cap, ...(skill.styles?.[styleId] ?? {}) }
}

/** 这种风格能不能接在这种主画面后面；不能时给原因 */
export function styleFits(cap: QfStyleCap | null, main: 'person' | 'voice'): { ok: boolean; why?: string } {
  if (!cap) return { ok: false, why: '这种风格还没登记进快捷工作流' }
  if (cap.main === 'both' || cap.main === main) return { ok: true }
  return cap.main === 'person' ? { ok: false, why: '要有人在画面里说话，这条工作流只有配音' } : { ok: false, why: '这种风格画面里没有人，适合「无真人口播」' }
}

/** `slug::styleId` ↔ 两段 */
export function parseStyleRef(ref: string): { slug: string; styleId: string } | null {
  const m = /^([\w-]+)::([\w-]*)$/.exec(ref.trim())
  return m ? { slug: m[1], styleId: m[2] } : null
}
