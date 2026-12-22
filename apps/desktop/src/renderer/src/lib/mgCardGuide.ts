/**
 * mg_reference topic=cards：卡片库（resources/mg/cards，406 张 HyperFrames 卡片，main/mgCards.ts 适配成 MG 模板）。
 *
 * 不带 query：按风格 × 整屏 / 叠加 × 用途给数量和几个名字（2 千字以内）；
 * 带 query：按用途 / 风格 / 关键词筛 ≤15 张，附槽位；带 name：一张卡的槽位详情和用法。
 * 用卡片：write_mg_scene({ template: 'card-…', params: { 槽位: 中文文案 } })，和内置示例模板同一条路。
 */
import type { MgCardStyleInfo, MgExampleEntry } from '../../../shared/mgScene'

type CardEntry = MgExampleEntry & { card: NonNullable<MgExampleEntry['card']> }

let cached: { list: CardEntry[]; styles: Record<string, MgCardStyleInfo> } | null = null

export async function cardIndex(): Promise<{ list: CardEntry[]; styles: Record<string, MgCardStyleInfo> }> {
  if (cached) return cached
  const res = await window.desktop.mgSceneExample('__cards')
  if (!res.ok) throw new Error(res.message)
  if (!('list' in res)) throw new Error('卡片库清单格式不对')
  cached = { list: res.list.filter((e): e is CardEntry => Boolean(e.card)), styles: res.styles ?? {} }
  return cached
}

const PURPOSE_ZH: Record<string, string> = {
  section: '章节 / 标题卡',
  stat: '大数字 / 数据',
  overview: '总览 / 清单 / 目录 / 步骤',
  label: '标注 / 关键词 / 名词 / 引用',
  'lower-third': '人名条 / 身份条'
}

/** 中文说法 → 用途、风格、层级（筛选时把查询词展开） */
const ALIASES: Array<[RegExp, string]> = [
  [/章节|标题|开场|片头|段落|section|chapter|title/i, 'section'],
  [/数字|数据|统计|百分|占比|增长|计数|大数|stat|number|data|percent/i, 'stat'],
  [/总览|清单|目录|列表|步骤|流程|时间线|时间轴|路线|议程|对比|矩阵|overview|list|agenda|steps?|timeline/i, 'overview'],
  [/标注|标签|关键词|名词|释义|解释|引用|金句|提示|徽章|label|tag|keyword|definition|quote|callout/i, 'label'],
  [/人名|名牌|身份|头衔|介绍|嘉宾|主持|lower|name|byline/i, 'lower-third'],
  // 卡片库的 vox 是 Vox1（纸拼贴）；Vox2 是病毒式图文片，不在卡片库里，别让「vox2」把查询拐到这套卡上
  [/纸|拼贴|剪报|手绘|复古|报纸|vox(?!\s*2)|paper|collage/i, 'vox-explainer'],
  [/暗|黑|极光|玻璃|发光|科技|高级|kal|dark|glass|glow|aurora/i, 'kallaway'],
  [/整屏|全屏|插入|takeover|tier1/i, 'tier1'],
  [/叠加|透明|角标|压在|overlay|tier2/i, 'tier2']
]

function slotGuide(entry: CardEntry): Array<Record<string, unknown>> {
  return entry.card.slots.map((s) => ({
    槽位: s.name,
    写法:
      s.type === 'image'
        ? '图片：write_mg_scene 的 assets 里声明的素材名（assets: { 名字: assetId }，这里填名字）；留空用卡片自带的网点占位'
        : s.fixed
          ? '卡片里原本写死的英文小字：中文片子改成中文（短），当装饰可以保留'
          : s.type === 'richtext'
            ? '可带 ==重点== 和换行（\\n）'
            : '纯文字',
    建议字数: s.max ? `≤${s.max} 个英文字符（中文约 ${Math.max(2, Math.round(s.max / 2))} 字）` : undefined,
    示例: typeof entry.params?.[s.name] === 'string' ? String(entry.params[s.name]).slice(0, 80) : undefined
  }))
}

const USAGE =
  '用法：write_mg_scene({ template: "card-…", params: { 每个槽位都填中文, accent: "#色值（可选，换强调色）" } }) → preview_mg_scene 看图 → render_mg_scene。' +
  '没填的槽位会显示英文示例字：不要的槽位传空串（隐藏）。==词== 用卡片自带的荧光笔 / 色块样式；\\n 换行；放不下程序会自动缩字号。' +
  '叠加卡（透明）压在口播画面上：render_mg_scene place:"at" + startSec，默认进叠加轨；整屏卡当插入镜头。' +
  '卡片按 1920×1080 设计：竖屏工程会等比缩小居中、上下补卡片底色——竖屏优先 compose_mg_scene 或竖屏模板。一条片子只用一种风格。'

export async function cardsTopic(name?: string, query?: string): Promise<Record<string, unknown>> {
  let index: Awaited<ReturnType<typeof cardIndex>>
  try {
    index = await cardIndex()
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : String(error) }
  }
  const { list, styles } = index
  if (name) {
    const entry = list.find((e) => e.name === name)
    if (!entry) return { ok: false, message: `没有卡片「${name}」（不带 name 看分组，带 query 筛选）` }
    return {
      ok: true,
      topic: 'cards',
      name: entry.name,
      标题: entry.title,
      说明: entry.summary,
      风格: styles[entry.card.style]?.look,
      层级: entry.card.tier === 'tier2' ? '叠加卡（透明背景，压在口播画面上，不挡脸）' : '整屏卡（不透明，替换画面一段）',
      时长秒: entry.card.durationMax && entry.card.durationMax !== entry.duration ? `${entry.duration}–${entry.card.durationMax}` : entry.duration,
      槽位: slotGuide(entry),
      用法: USAGE
    }
  }
  const words = (query ?? '').split(/[\s,，、]+/).filter(Boolean)
  if (!words.length) {
    const groups: Record<string, Record<string, string>> = {}
    for (const [styleId, info] of Object.entries(styles)) {
      const mine = list.filter((e) => e.card.style === styleId)
      const out: Record<string, string> = { 风格: info.look }
      for (const tier of ['tier1', 'tier2']) {
        for (const purpose of Object.keys(PURPOSE_ZH)) {
          const hit = mine.filter((e) => e.card.tier === tier && e.card.purpose === purpose)
          if (!hit.length) continue
          out[`${tier === 'tier1' ? '整屏' : '叠加'}·${PURPOSE_ZH[purpose]}`] = `${hit.length} 张，如 ${hit.slice(0, 4).map((e) => e.name).join('、')}`
        }
      }
      groups[`${info.zh}（${mine.length} 张）`] = out
    }
    return {
      ok: true,
      topic: 'cards',
      共: `${list.length} 张卡片（HyperFrames Student Kit 卡片库改编：整屏卡 = 插入镜头，叠加卡 = 透明压在口播画面上）`,
      分组: groups,
      筛选: 'mg_reference({ topic: "cards", query: "人名条 暗场" | "大数字 纸" | "章节" | "清单 叠加" … }) 列出候选和槽位；name=卡片名看详情',
      用法: USAGE
    }
  }
  const want = new Set<string>()
  for (const w of words) for (const [re, key] of ALIASES) if (re.test(w)) want.add(key)
  const scored = list
    .map((e) => {
      const hay = `${e.name} ${e.title} ${e.summary} ${(e.tags ?? []).join(' ')}`.toLowerCase()
      let score = 0
      for (const w of words) if (hay.includes(w.toLowerCase())) score += 1
      if (want.has(e.card.purpose)) score += 2
      if (want.has(e.card.style)) score += 1.5
      if (want.has(e.card.tier)) score += 1
      // 指定了用途 / 风格 / 层级却不符合的直接排除
      const purposes: string[] = [...want].filter((k) => k in PURPOSE_ZH)
      const stylesWanted: string[] = [...want].filter((k) => k === 'vox-explainer' || k === 'kallaway')
      const tiers: string[] = [...want].filter((k) => k === 'tier1' || k === 'tier2')
      if (purposes.length && !purposes.includes(e.card.purpose)) score = 0
      if (stylesWanted.length && !stylesWanted.includes(e.card.style)) score = 0
      if (tiers.length && !tiers.includes(e.card.tier)) score = 0
      return { e, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  const MAX = 15
  return {
    ok: true,
    topic: 'cards',
    筛选: `「${words.join(' ')}」命中 ${scored.length} / ${list.length} 张${scored.length > MAX ? `，列前 ${MAX} 张（加风格 / 层级词缩小：纸、暗场、整屏、叠加）` : ''}`,
    卡片: scored.slice(0, MAX).map(({ e }) => ({
      name: e.name,
      标题: e.title,
      说明: e.summary.length > 140 ? `${e.summary.slice(0, 138)}…` : e.summary,
      透明: e.transparent || undefined,
      时长秒: e.duration,
      槽位: e.card.slots.map((s) => (s.max ? `${s.name}(≤${s.max})` : s.name)).join('、')
    })),
    用法: USAGE
  }
}
