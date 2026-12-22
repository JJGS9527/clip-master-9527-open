/**
 * 镜头切分的实现。见 `shared/sceneDetect.ts` 头部关于「为什么工具内部自己调模型」
 * 以及「为什么必须挑支持图片的模型」的说明。
 *
 * 流程：抽帧（一次 ffmpeg 出整串）→ 按 token 预算分批 → 每批读成 base64 送模型
 * → 解析 JSON → 跨批合并 → 清理临时帧。
 */

import { previewLog } from '@kb/preview-engine'
import type { AgentChatMessage, AgentImagePart } from '../../../shared/agentChat'
import type { ApiSettings } from '../../../shared/apiSettings'
import type { SequenceFrame } from '../../../shared/frameSequence'
import { preferredFor } from './capabilityPick'
import { pickModel, type ModelPick } from './modelPick'
import {
  MAX_IMAGES_PER_REQUEST,
  SCENE_BATCH_OVERLAP,
  SCENE_BATCH_TOKEN_BUDGET,
  SCENE_DETECT_PROMPT,
  SCENE_FRAME_WIDTH,
  batchTokenBudget,
  estimateImageTokens,
  sceneBatchNote,
  type DetectedScene,
  type SceneDetectResult
} from '../../../shared/sceneDetect'

/** 一段镜头至少多长（秒）。比这个短的相邻段会被并掉 —— 抽帧间隔本身就是 1 秒量级，
 * 报出一个 0.5 秒的"镜头"只会是判断抖动。 */
const MIN_SCENE_SEC = 0.8

export type VisionPick = ModelPick

/**
 * 挑一个能看图的模型。挑选顺序与同厂商内部的取舍规则见 `modelPick.ts`。
 *
 * 这里固定 `preferLargeContext: true`：窗口越大越可能一批送完，
 * 而分批会让压在批边界上的那次镜头切换两边都只看到一半。
 */
export function pickVisionModel(
  settings: ApiSettings | null,
  prefer?: { providerId?: string; modelId?: string } | null
): VisionPick | null {
  return pickModel(settings, { prefer, vision: true, preferLargeContext: true })
}

/**
 * 按 token 预算把帧切成批，相邻批之间留重叠。
 *
 * **均匀分**，不是「装满一批再开下一批」。后者会留下一个只有一两帧的尾批：
 * 600 帧、每批上限 599 时会切成 599 + 3，而那 3 帧里有 2 帧是重叠的 ——
 * 为 1 帧新内容发一次完整请求，模型还只看得到 3 帧、根本判断不了镜头边界。
 * 均匀分成 300 + 300 则每批都有充足上下文，总请求数还是 2 次。
 */
export function planBatches(
  frames: SequenceFrame[],
  perFrameTokens: number,
  budget = SCENE_BATCH_TOKEN_BUDGET,
  overlap = SCENE_BATCH_OVERLAP
): SequenceFrame[][] {
  if (!frames.length) return []
  const maxPerBatch = Math.max(2, Math.floor(budget / Math.max(1, perFrameTokens)))
  if (frames.length <= maxPerBatch) return [frames]

  let count = Math.ceil(frames.length / maxPerBatch)
  // 重叠会让每批变长，可能又顶破预算 —— 递增批数直到装得下
  while (count < frames.length && Math.ceil(frames.length / count) + overlap > maxPerBatch) count += 1
  const size = Math.max(1, Math.ceil(frames.length / count))

  const out: SequenceFrame[][] = []
  for (let index = 0; index < count; index += 1) {
    // 除首批外都往前多取 overlap 帧，让批边界上的切换至少被一批完整看到
    const from = index === 0 ? 0 : Math.max(0, index * size - overlap)
    const to = Math.min(frames.length, (index + 1) * size)
    if (from >= to) break
    out.push(frames.slice(from, to))
  }
  return out
}

/** 从模型回复里抠出 scenes 数组。模型可能带上代码块围栏或前后废话，都要能容忍。 */
export function parseScenes(content: string): DetectedScene[] {
  const text = content.trim()
  // 优先找第一个 { 到最后一个 } 之间的内容：比正则匹配整个 JSON 稳
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return []
  let parsed: unknown
  try {
    parsed = JSON.parse(text.slice(start, end + 1))
  } catch {
    return []
  }
  const raw = (parsed as { scenes?: unknown }).scenes
  if (!Array.isArray(raw)) return []
  const out: DetectedScene[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const startSec = Number(record.startSec)
    const endSec = Number(record.endSec)
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) continue
    const summary = typeof record.summary === 'string' ? record.summary.trim() : ''
    const shot = typeof record.shot === 'string' && record.shot.trim() ? record.shot.trim() : undefined
    out.push({ startSec: Math.max(0, startSec), endSec, summary: summary || '（模型没给描述）', shot })
  }
  return out.sort((a, b) => a.startSec - b.startSec)
}

/**
 * 把各批的结果接成一条时间轴。
 *
 * 批之间有重叠，所以同一个镜头会被报两次（各批各报一段）。这里按时间排序后
 * 逐段合并：和上一段重叠或紧挨着、而且描述看起来是同一个镜头时，就并成一段。
 * 太短的段也并掉 —— 抽帧间隔是 1 秒量级，报一个 0.5 秒的"镜头"只能是判断抖动。
 */
export function mergeScenes(batches: DetectedScene[][], spanEndSec: number): DetectedScene[] {
  const all = batches.flat().sort((a, b) => a.startSec - b.startSec)
  const out: DetectedScene[] = []
  for (const scene of all) {
    const last = out[out.length - 1]
    if (!last) {
      out.push({ ...scene })
      continue
    }
    const sameShot = scene.summary === last.summary
    const overlapping = scene.startSec <= last.endSec + 0.01
    const tooShort = scene.endSec - scene.startSec < MIN_SCENE_SEC
    if (sameShot && overlapping) {
      // 同一个镜头被两批各报一次：取并集
      last.endSec = Math.max(last.endSec, scene.endSec)
      continue
    }
    if (overlapping && tooShort) {
      // 重叠区里冒出来的碎段：并进上一段，不单独成镜头
      last.endSec = Math.max(last.endSec, scene.endSec)
      continue
    }
    if (scene.startSec < last.endSec) {
      // 真的是两个镜头但边界不一致：以后一段的起点为准，把前一段收短
      last.endSec = scene.startSec
    }
    out.push({ ...scene })
  }
  // 收尾：段与段首尾相接，最后一段补到素材末尾
  for (let i = 0; i < out.length - 1; i += 1) {
    if (out[i].endSec < out[i + 1].startSec) out[i].endSec = out[i + 1].startSec
  }
  const tail = out[out.length - 1]
  if (tail && spanEndSec > tail.endSec) tail.endSec = spanEndSec
  return out.filter((scene) => scene.endSec - scene.startSec >= 0.01)
}

export type SceneDetectInput = {
  assetId: string
  filePath: string
  /** 每隔几秒抽一帧，默认 1 */
  everySec?: number
  /** 只看素材的这一段（秒）。不传就是整条 */
  maxFrames?: number
  /**
   * 偏好的厂商与模型。不传就读 `currentAgentModel()` —— 也就是用户此刻在对话窗口
   * 选的那家。他在那家填了密钥、认可质量，优先用它比在配置里从头找更对。
   * 注意偏好只决定**厂商**，模型仍由 `pickVisionModel` 校验能力后挑
   * （用户聊天用的很可能是纯文本型号）。
   */
  prefer?: { providerId?: string; modelId?: string } | null
  /** 品类提示，会拼进提问里（vlog / 探店 / 带货…），帮模型用合适的粒度描述 */
  categoryHint?: string
  /** 每批送出前回调，用于在界面上显示进度 */
  onProgress?: (done: number, total: number) => void
}

export async function detectScenes(input: SceneDetectInput): Promise<SceneDetectResult> {
  const everySec = Math.max(0.2, input.everySec ?? 1)
  const base: SceneDetectResult = {
    ok: false,
    message: '',
    assetId: input.assetId,
    sampledFrames: 0,
    everySec,
    batches: 0,
    scenes: []
  }

  let settings: ApiSettings | null = null
  try {
    settings = await window.desktop.getApiSettings()
  } catch (error) {
    previewLog.error('agent', '镜头切分：读不到 API 配置', error)
  }
  // 调用方显式给的最优先；否则「设置 → 模型与工具」里钉的画面理解模型；再否则对话窗口那家
  const pick = pickVisionModel(settings, input.prefer ?? preferredFor('vision'))
  if (!pick) {
    return {
      ...base,
      message:
        '没有可用的画面理解模型。去「菜单栏 → API 配置」开一个支持看图的厂商并填好密钥（MiMo 的话 V2.6 全系都能看图，V2.5 要选 Omni 档的 mimo-v2.5 或 mimo-v2-omni —— 只有 V2.5-Pro / V2-Pro / V2-Flash 是纯文本的）。'
    }
  }

  // ── 抽帧 ────────────────────────────────────────────────────────
  const sequence = await window.desktop.extractFrameSequence({
    assetId: input.assetId,
    filePath: input.filePath,
    everySec,
    // 取每秒中间那一帧：镜头切换点常常压在整秒附近
    startSec: everySec / 2,
    width: SCENE_FRAME_WIDTH,
    maxFrames: input.maxFrames
  })
  if (!sequence.ok || !sequence.frames.length) {
    return { ...base, message: sequence.message || '抽帧失败' }
  }

  try {
    // 4:3 到 21:9 之间估算都差不多，按 16:9 算 —— 只用来定分批大小
    const perFrame = estimateImageTokens(SCENE_FRAME_WIDTH, Math.round((SCENE_FRAME_WIDTH * 9) / 16))
    // 预算跟着模型的上下文窗口走：1M 的模型能一批吃完 600 帧，不该被固定批大小拖成两批
    // 但有的厂商单次请求的图片张数另有硬上限（DeepSeek 600 张 / 48 MiB），按张数再收一道
    const imageCap = MAX_IMAGES_PER_REQUEST[pick.providerId]
    const tokenBudget = batchTokenBudget(pick.contextTokens)
    const budget = imageCap ? Math.min(tokenBudget, imageCap * perFrame) : tokenBudget
    const batches = planBatches(sequence.frames, perFrame, budget)
    const totalTokens = perFrame * sequence.frames.length
    previewLog.log('agent', 'info', '镜头切分：开始', {
      assetId: input.assetId,
      帧数: sequence.frames.length,
      每帧token: perFrame,
      图片token合计: totalTokens,
      单批预算: budget,
      单批张数上限: imageCap ?? '(只按 token 预算)',
      模型上下文: pick.contextTokens ?? '(未标注，用保守预算)',
      批数: batches.length,
      provider: pick.providerId,
      model: pick.modelId
    })

    const results: DetectedScene[][] = []
    let previousTail: string | undefined
    for (let index = 0; index < batches.length; index += 1) {
      const batch = batches[index]
      input.onProgress?.(index, batches.length)
      const read = await window.desktop.readFrameBatch({ paths: batch.map((item) => item.path) })
      if (!read.ok || !read.images.length) {
        previewLog.log('agent', 'warn', '镜头切分：这一批帧读不出来，跳过', {
          批次: index + 1,
          原因: read.message
        })
        continue
      }
      /**
       * 每张图前面单独放一条文本标上秒数。
       *
       * 不能只在开头说一句「这些图从 0 秒开始每秒一张」—— 模型数到第三十几张就会
       * 算错时间，报出来的切点跟着偏。逐张标注让它不需要数。
       */
      const images: AgentImagePart[] = []
      const labels: string[] = []
      read.images.forEach((image, position) => {
        const frame = batch[position]
        images.push({ mime: 'image/jpeg', data: image.base64 })
        labels.push(`第 ${position + 1} 张：${(frame?.timestampSec ?? 0).toFixed(2)}s`)
      })
      const fromSec = batch[0]?.timestampSec ?? 0
      const toSec = batch[batch.length - 1]?.timestampSec ?? fromSec
      const messages: AgentChatMessage[] = [
        { role: 'system', content: SCENE_DETECT_PROMPT },
        {
          role: 'user',
          content: [
            input.categoryHint ? `这是一条「${input.categoryHint}」类素材。` : '',
            sceneBatchNote(index, batches.length, fromSec, toSec, previousTail),
            '',
            labels.join('\n')
          ]
            .filter(Boolean)
            .join('\n'),
          images
        }
      ]
      const reply = await window.desktop.agentChat({
        providerId: pick.providerId,
        modelId: pick.modelId,
        messages,
        // 提示词已经要求「只输出一个 JSON 对象」，开上它能挡掉外面多一句解释、
        // 或者套了代码块围栏这类最常见的解析失败
        jsonOutput: true,
        /**
         * 读画面切镜头要结论不要过程。MiMo / DeepSeek 不传就默认开思考：一批几十上百张图先想一大段，
         * 慢、思考按输出计费，还容易撞上一次性请求的超时（整批作废）。别家不认这个开关，传了无害。
         */
        thinking: false
      })
      if (!reply.ok) {
        previewLog.log('agent', 'warn', '镜头切分：这一批请求失败', {
          批次: index + 1,
          原因: reply.message
        })
        continue
      }
      const scenes = parseScenes(reply.content ?? '')
      if (!scenes.length) {
        previewLog.log('agent', 'warn', '镜头切分：这一批没解析出镜头', {
          批次: index + 1,
          回复前200字: (reply.content ?? '').slice(0, 200)
        })
        continue
      }
      results.push(scenes)
      previousTail = scenes[scenes.length - 1]?.summary
      previewLog.log('agent', 'info', '镜头切分：一批完成', {
        批次: `${index + 1}/${batches.length}`,
        本批镜头数: scenes.length,
        覆盖: `${fromSec.toFixed(1)}s–${toSec.toFixed(1)}s`
      })
    }
    input.onProgress?.(batches.length, batches.length)

    if (!results.length) {
      return {
        ...base,
        sampledFrames: sequence.frames.length,
        batches: batches.length,
        usedProvider: pick.providerId,
        usedModel: pick.modelId,
        estimatedImageTokens: totalTokens,
        message: '模型没能给出可解析的镜头划分（详情见日志）。可以换一个画面理解模型再试。'
      }
    }
    const scenes = mergeScenes(results, sequence.spanSec)
    previewLog.log('agent', 'info', '镜头切分：完成', {
      assetId: input.assetId,
      镜头数: scenes.length,
      批数: batches.length,
      图片token合计: totalTokens
    })
    return {
      ok: true,
      message: `识别出 ${scenes.length} 个镜头（抽了 ${sequence.frames.length} 帧、分 ${batches.length} 批，图片约 ${Math.round(totalTokens / 1000)}K token，用的是 ${pick.modelName}）`,
      assetId: input.assetId,
      sampledFrames: sequence.frames.length,
      everySec,
      batches: batches.length,
      scenes,
      usedProvider: pick.providerId,
      usedModel: pick.modelId,
      estimatedImageTokens: totalTokens
    }
  } finally {
    // 帧是临时文件，无论成败都要清 —— 一条 10 分钟素材的帧序列有几十 MB
    void window.desktop.clearFrameSequence(input.assetId).catch(() => undefined)
  }
}
