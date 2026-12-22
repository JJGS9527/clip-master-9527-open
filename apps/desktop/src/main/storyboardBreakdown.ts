import type { AgentChatMessage } from '../shared/agentChat'
import {
  chunkStoryText,
  normalizeCharacter,
  normalizeName,
  normalizeScene,
  normalizeShot,
  parseJsonObject,
  pickArray,
  resolveNames,
  CAMERA_MOVES,
  DEFAULT_SHOT_SEC,
  ENTITY_CHUNK_CHARS,
  SHOT_SIZES,
  STORY_CHUNK_CHARS,
  type StoryBreakdownProgress,
  type StoryBreakdownRequest,
  type StoryBreakdownResult,
  type StoryCharacter,
  type StoryScene,
  type StoryShot
} from '../shared/storyboard'
import { loadApiSettings } from './apiSettingsStore'
import { mainCount, mainLog, mainSpan } from './fileLog'
import { runAgentChat } from './llmChat'

/**
 * 把一篇文章 / 故事拆成结构化分镜。
 *
 * 分两步调 LLM，而不是一步到位：
 * 1. 抽实体（角色、场景）—— 产出全片共用的外观锚点与环境锚点；
 * 2. 切分镜 —— 拿着第一步的实体表，逐块把原文变成镜头。
 *
 * 为什么必须分两步：一步到位时，模型在第 3 个镜头写的是「穿灰毛衣的女孩」，
 * 到第 15 个镜头就变成「穿风衣的女人」——同一个角色在不同镜头里的描述会漂。
 * 先把外观定死成一张表，再让每个镜头**引用**这张表，漂移就不可能发生在描述层，
 * 只可能发生在模型出图那一层（那是 IP-Adapter 和反漂移负向词的职责）。
 *
 * 这个「资产先行」的顺序是 lumenx（角色三视图 → 场景定调图 → 分镜）和
 * PenShot（三视图 + 记忆体）的共同做法，也是当前引擎能力下唯一可行的路子。
 */
export async function breakdownStory(
  request: StoryBreakdownRequest,
  emit?: (progress: StoryBreakdownProgress) => void
): Promise<StoryBreakdownResult> {
  const text = (request.text ?? '').trim()
  if (!text) return { ok: false, message: '请先粘贴要拆解的文章或故事' }

  const settings = await loadApiSettings()
  const providerId = request.providerId ?? settings.defaultProvider
  const modelId = request.modelId
  const defaultSec =
    Number.isFinite(request.defaultDurationSec) && (request.defaultDurationSec as number) > 0
      ? (request.defaultDurationSec as number)
      : DEFAULT_SHOT_SEC

  mainLog('storyboard:breakdown', 'info', '开始拆解', {
    provider: providerId,
    model: modelId || '(默认)',
    原文字数: text.length,
    目标分镜数: request.targetShots || '(由模型决定)',
    已有角色: request.knownCharacters?.length ?? 0,
    已有场景: request.knownScenes?.length ?? 0
  })

  /** 一次对话：只有 system + user，不带历史。拆解是无状态的，带历史只会污染输出 */
  const ask = async (system: string, user: string): Promise<{ ok: boolean; reply: string; message: string }> => {
    const messages: AgentChatMessage[] = [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ]
    const result = await runAgentChat({ providerId, modelId, messages })
    return { ok: result.ok, reply: result.content ?? '', message: result.message }
  }

  // ────────────────── 第一步：抽实体 ──────────────────
  const characters: StoryCharacter[] = (request.knownCharacters ?? [])
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name, index) => normalizeCharacter({ name }, index))
  const scenes: StoryScene[] = (request.knownScenes ?? [])
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name, index) => normalizeScene({ name }, index))

  const entityChunks = chunkStoryText(text, ENTITY_CHUNK_CHARS)
  let entityFailures = 0
  let lastEntityError = ''
  let lastHead = ''

  for (let index = 0; index < entityChunks.length; index += 1) {
    emit?.({
      stage: 'entities',
      chunk: index + 1,
      chunks: entityChunks.length,
      found: characters.length + scenes.length,
      label: `抽取角色与场景 ${index + 1}/${entityChunks.length}`
    })
    const known = [
      characters.length ? `已知角色：${characters.map((item) => item.name).join('、')}` : '',
      scenes.length ? `已知场景：${scenes.map((item) => item.name).join('、')}` : ''
    ]
      .filter(Boolean)
      .join('\n')
    const reply = await mainSpan(
      'storyboard:breakdown:entities',
      () =>
        ask(
          entitySystemPrompt(request.styleHint, request.appearanceRule),
          `${known ? `${known}\n\n` : ''}原文：\n${entityChunks[index]}`
        ),
      { slowMs: 180_000, data: { 块: index + 1, 共: entityChunks.length } }
    )
    if (!reply.ok) {
      entityFailures += 1
      lastEntityError = reply.message
      mainLog('storyboard:breakdown', 'warn', '抽实体失败，继续下一块', { 块: index + 1, message: reply.message })
      continue
    }
    const { data, head } = parseJsonObject(reply.reply)
    lastHead = head
    if (!data) {
      entityFailures += 1
      lastEntityError = '模型没有返回可解析的 JSON'
      mainLog('storyboard:breakdown', 'warn', '抽实体的输出不是 JSON', { 块: index + 1, 开头: head })
      continue
    }
    // 按名字合并：同一个角色在后面几块里被再次提到时，补齐外观而不是新建一条
    for (const raw of pickArray(data, ['characters', 'character_list', 'roles', '角色'])) {
      mergeCharacter(characters, raw)
    }
    for (const raw of pickArray(data, ['scenes', 'scene_list', 'locations', '场景'])) {
      mergeScene(scenes, raw)
    }
  }

  if (!characters.length && !scenes.length) {
    mainCount('storyboard.breakdown.entities.empty')
    return {
      ok: false,
      message: entityFailures
        ? `抽取角色与场景失败：${lastEntityError || '模型没有可用输出'}`
        : '模型没能从原文里认出任何角色或场景，换个对话模型或把原文写具体一些',
      failedAt: 'entities',
      rawHead: lastHead
    }
  }

  mainLog('storyboard:breakdown', 'info', '实体抽取完成', {
    角色: characters.map((item) => item.name),
    场景: scenes.map((item) => item.name),
    失败块: entityFailures
  })

  // ────────────────── 第二步：切分镜 ──────────────────
  const shotChunks = chunkStoryText(text, STORY_CHUNK_CHARS)
  const shots: StoryShot[] = []
  let shotFailures = 0
  let lastShotError = ''
  let missedRefs = 0

  const entityTable = [
    characters.length
      ? `角色（characters 字段只能填这些名字）：\n${characters
        .map((item) => `- ${item.name}${item.appearance ? `：${item.appearance}` : ''}`)
        .join('\n')}`
      : '角色：（无）',
    scenes.length
      ? `场景（scene 字段只能填这些名字）：\n${scenes
        .map((item) => `- ${item.name}${item.setting ? `：${item.setting}` : ''}`)
        .join('\n')}`
      : '场景：（无）'
  ].join('\n\n')

  for (let index = 0; index < shotChunks.length; index += 1) {
    emit?.({
      stage: 'shots',
      chunk: index + 1,
      chunks: shotChunks.length,
      found: shots.length,
      label: `切分镜 ${index + 1}/${shotChunks.length}`
    })
    /**
     * 上一块的结尾镜头。
     *
     * 不给的话每一块都会从「大全景交代环境」重新开始 —— 第 2 块的第一个镜头
     * 又去拍一遍已经拍过的房间。给最后 3 个镜头就够模型接上，
     * 给多了会挤占原文的篇幅（同一个上下文窗口里争位置）。
     */
    const tail = shots
      .slice(-3)
      .map((shot) => `- ${shot.size} / ${shot.move}：${shot.action}`)
      .join('\n')
    // 目标分镜数按块长度摊下去：整篇要 24 个镜头，长的块自然该多分几个
    const quota = request.targetShots
      ? Math.max(1, Math.round((request.targetShots * shotChunks[index].length) / text.length))
      : 0
    const user = [
      entityTable,
      tail ? `上一段的结尾镜头（接着往下拍，不要重复交代）：\n${tail}` : '',
      quota ? `这一段大约切 ${quota} 个镜头。` : '',
      `原文：\n${shotChunks[index]}`
    ]
      .filter(Boolean)
      .join('\n\n')
    const reply = await mainSpan(
      'storyboard:breakdown:shots',
      () => ask(shotSystemPrompt(request.styleHint, defaultSec), user),
      { slowMs: 180_000, data: { 块: index + 1, 共: shotChunks.length } }
    )
    if (!reply.ok) {
      shotFailures += 1
      lastShotError = reply.message
      mainLog('storyboard:breakdown', 'warn', '切分镜失败，继续下一块', { 块: index + 1, message: reply.message })
      continue
    }
    const { data, head } = parseJsonObject(reply.reply)
    lastHead = head
    if (!data) {
      shotFailures += 1
      lastShotError = '模型没有返回可解析的 JSON'
      mainLog('storyboard:breakdown', 'warn', '切分镜的输出不是 JSON', { 块: index + 1, 开头: head })
      continue
    }
    for (const raw of pickArray(data, ['shots', 'shot_list', 'fragments', 'storyboard', '分镜'])) {
      const cast = resolveNames(raw.characters ?? raw.character_names ?? raw.角色, characters)
      const sceneRef = resolveNames(
        typeof raw.scene === 'string' ? [raw.scene] : (raw.scene ?? raw.scene_name ?? raw.场景),
        scenes
      )
      missedRefs += cast.missed.length + sceneRef.missed.length
      if (cast.missed.length || sceneRef.missed.length) {
        mainLog('storyboard:breakdown', 'debug', '模型引用了不在表里的实体，已忽略', {
          角色: cast.missed,
          场景: sceneRef.missed
        })
      }
      const duration = Number(raw.durationSec ?? raw.duration ?? raw.时长)
      shots.push(
        normalizeShot(
          {
            size: typeof raw.size === 'string' ? raw.size : undefined,
            move: typeof raw.move === 'string' ? raw.move : (raw.camera as string | undefined),
            action: typeof raw.action === 'string' ? raw.action : (raw.description as string | undefined),
            characterIds: cast.ids,
            sceneId: sceneRef.ids[0],
            timeOfDay: typeof raw.timeOfDay === 'string' ? raw.timeOfDay : (raw.time as string | undefined),
            dialogue: typeof raw.dialogue === 'string' ? raw.dialogue : undefined,
            // 模型给的时长不可信就退回默认值，不要出现 0 秒或 90 秒的镜头
            durationSec: Number.isFinite(duration) && duration >= 0.5 && duration <= 30 ? duration : defaultSec,
            sourceQuote: typeof raw.sourceQuote === 'string' ? raw.sourceQuote : (raw.quote as string | undefined),
            // seedOffset 按最终顺序统一分配，模型不该参与
            seedOffset: shots.length
          },
          shots.length
        )
      )
    }
  }

  // 动作为空的镜头留着只会在界面上占位又不能生成，直接丢掉并计数
  const usable = shots.filter((shot) => shot.action.trim())
  const dropped = shots.length - usable.length
  usable.forEach((shot, index) => {
    shot.seedOffset = index
  })

  if (!usable.length) {
    mainCount('storyboard.breakdown.shots.empty')
    return {
      ok: false,
      message: shotFailures ? `切分镜失败：${lastShotError || '模型没有可用输出'}` : '模型没有产出任何可用镜头',
      characters,
      scenes,
      failedAt: 'shots',
      rawHead: lastHead
    }
  }

  const notes = [
    `已拆出 ${usable.length} 个分镜、${characters.length} 个角色、${scenes.length} 个场景`,
    shotFailures ? `${shotFailures} 段切分镜失败` : '',
    entityFailures ? `${entityFailures} 段抽实体失败` : '',
    dropped ? `丢弃 ${dropped} 个没有画面动作的镜头` : '',
    missedRefs ? `${missedRefs} 处引用了表外实体已忽略` : ''
  ].filter(Boolean)

  mainLog('storyboard:breakdown', 'info', '拆解完成', {
    分镜: usable.length,
    角色: characters.length,
    场景: scenes.length,
    丢弃: dropped,
    表外引用: missedRefs,
    实体失败块: entityFailures,
    分镜失败块: shotFailures,
    总时长秒: Math.round(usable.reduce((sum, shot) => sum + shot.durationSec, 0))
  })
  mainCount('storyboard.breakdown.ok')

  return { ok: true, message: notes.join('；'), characters, scenes, shots: usable }
}

// ──────────────────────────────────────────────────────────────
// 合并实体
// ──────────────────────────────────────────────────────────────

/**
 * 合并一条角色。
 *
 * 已经存在的名字只**补空字段**，不覆盖已有内容：第一块给的外观通常最完整
 * （人物出场时作者才会详写），后面几块提到同一个人往往只有一句「她」，
 * 用它去覆盖会把锚点冲淡。
 */
/** 模型给的道具列表：字段名可能是 keyProps 或 props，元素也可能混进非字符串 */
function propList(...values: unknown[]): string[] {
  for (const value of values) {
    if (Array.isArray(value)) return value.filter((item): item is string => typeof item === 'string')
  }
  return []
}

function mergeCharacter(pool: StoryCharacter[], raw: Record<string, unknown>): void {
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  if (!name) return
  const key = normalizeName(name)
  const appearance = typeof raw.appearance === 'string' ? raw.appearance.trim() : ''
  const props = propList(raw.keyProps, raw.props, raw.道具)
  const existing = pool.find((item) => normalizeName(item.name) === key)
  if (existing) {
    if (!existing.appearance.trim() && appearance) existing.appearance = appearance
    for (const prop of props) {
      if (!existing.keyProps.some((item) => normalizeName(item) === normalizeName(prop))) existing.keyProps.push(prop)
    }
    return
  }
  pool.push(normalizeCharacter({ name, appearance, keyProps: props }, pool.length))
}

function mergeScene(pool: StoryScene[], raw: Record<string, unknown>): void {
  const name = typeof raw.name === 'string' ? raw.name.trim() : ''
  if (!name) return
  const key = normalizeName(name)
  const setting = typeof raw.setting === 'string' ? raw.setting.trim() : ''
  const props = propList(raw.keyProps, raw.props, raw.道具)
  const existing = pool.find((item) => normalizeName(item.name) === key)
  if (existing) {
    if (!existing.setting.trim() && setting) existing.setting = setting
    for (const prop of props) {
      if (!existing.keyProps.some((item) => normalizeName(item) === normalizeName(prop))) existing.keyProps.push(prop)
    }
    return
  }
  pool.push(normalizeScene({ name, setting, keyProps: props }, pool.length))
}

// ──────────────────────────────────────────────────────────────
// 提示词
// ──────────────────────────────────────────────────────────────

/**
 * 第一步的 system prompt。
 *
 * 几条硬约束的理由：
 * - **appearance / setting 必须英文**：它们会被原样拼进出图提示词，
 *   sd.cpp 用的 CLIP / T5 对中文基本无效，写中文等于没写。
 * - **appearance 只写不变的外观**：混进「她皱着眉」这类当下状态，
 *   这个表情就会被焊死在这个角色的每一个镜头上。
 * - **keyProps 是反漂移负向词的原料**：它会被转成 `wrong X color`。
 *
 * `appearanceRule` 由画风预设给，用来替换第 2 条的书写口径。默认那条是写实风的要求
 * （发型 + 布料 + 配色 + 配饰），放到简笔画里全是画不出来的废字，
 * 还会把那一两个真正能画出来的识别特征挤掉。
 */
function entitySystemPrompt(styleHint?: string, appearanceRule?: string): string {
  const rule = (appearanceRule ?? '').trim()
  return [
    '你是影视分镜的前期策划。从用户给的原文里抽出反复出现的角色与场景，只输出 JSON。',
    '',
    '严格按这个结构输出（不要多字段、不要注释）：',
    '{"characters":[{"name":"角色名","appearance":"英文外观描述","keyProps":["英文道具1","英文道具2"]}],',
    ' "scenes":[{"name":"场景名","setting":"英文环境描述","keyProps":["英文道具1"]}]}',
    '',
    '规则：',
    '1. name 用原文的语言写；appearance、setting、keyProps 一律写英文 —— 它们会被直接喂给图像模型，中文无效。',
    rule
      ? `2. appearance 只写不会变的外观，并且按这个画风的要求来写：${rule}`
      : '2. appearance 只写不会变的外观：发型、发色、体型、常穿的衣服、显著配饰。',
    '   不要写表情、情绪、当下的动作姿态 —— 那些属于单个镜头，写进来会被焊死在这个角色的每一个镜头上。',
    '3. setting 写环境本身：室内外、空间类型、光线氛围、天气。不要写人。',
    '4. keyProps 写标志性物件与配色，每条 2~5 项，例如 ["gray wool blanket","black rimmed glasses"]。',
    '5. 只保留出现两次以上或对剧情关键的角色；一次性的路人不要建条目。',
    '6. 用户给了「已知角色 / 已知场景」时，同一个人或同一个地点必须沿用原名，不要改写、不要新建重复条目。',
    '7. 直接输出 JSON，不要前言、不要解释、不要 markdown 代码块。',
    styleHint ? `\n画面取向：${styleHint}` : ''
  ]
    .filter(Boolean)
    .join('\n')
}

/**
 * 第二步的 system prompt。
 *
 * 最关键的一条是「action 只写画面上能看见的东西」。原文里大量内容是
 * 心理活动、因果解释、旁白 —— 它们没有对应画面。不点明这件事的话，
 * 模型会写出 "she realizes he was lying all along" 这种提示词，
 * 出图模型只能瞎猜，结果就是一张和故事无关的人像。
 */
function shotSystemPrompt(styleHint: string | undefined, defaultSec: number): string {
  return [
    '你是分镜师。把原文切成可拍摄的分镜，只输出 JSON。',
    '',
    '严格按这个结构输出：',
    '{"shots":[{"size":"medium","move":"static","action":"英文画面描述","characters":["角色名"],',
    '  "scene":"场景名","timeOfDay":"late night","dialogue":"台词原文","durationSec":4,"sourceQuote":"原文摘句"}]}',
    '',
    `size 只能取：${SHOT_SIZES.join(' / ')}`,
    `move 只能取：${CAMERA_MOVES.join(' / ')}`,
    '',
    '规则：',
    '1. action 用英文写，一句话，只写画面上能看见的东西。',
    '   心理活动、因果解释、旁白都不是画面：要么转成可见的动作或表情，要么放进 dialogue，要么不要这个镜头。',
    '2. characters 只能填用户给出的角色名，原样抄；scene 同理。表里没有就给空数组 / 空字符串，不要编造名字。',
    '3. 同一场里连续的镜头景别要有变化，不要连着三个 medium；进入新场景先给一个 establishing 或 wide 交代环境。',
    '4. dialogue 只放真的会被说出口的台词，用原文的语言；没有台词就不要这个字段。',
    `5. durationSec 按这一镜的信息量给 1.5~8 之间的数，默认 ${defaultSec} 秒左右；台词长的镜头要相应更长。`,
    '6. sourceQuote 抄原文里对应的那一句（40 字以内），用来回溯核对，必须是原文里真实存在的文字。',
    '7. 直接输出 JSON，不要前言、不要解释、不要 markdown 代码块。',
    styleHint ? `\n画面取向：${styleHint}` : ''
  ]
    .filter(Boolean)
    .join('\n')
}
