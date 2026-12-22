/**
 * 镜头切分（`detect_scenes`）的类型、提示词与用量估算。
 *
 * ## 为什么工具内部要自己调一次模型
 *
 * 项目里已有的 `extract_clip_frames` 是「工具返回图片 → `agentRun` 包成 user 消息
 * → 外层模型看图」。那条路对三五张图很合适，但**长镜头切分用不了**：
 * `agentRun` 的上下文预算是 26000 字符、只保留最近 4 条消息里的图
 * （`HISTORY_BUDGET` / `KEEP_IMAGE_TAIL`），而一条 10 分钟素材按 1 秒 1 帧是 600 张。
 * 塞进对话历史会把预算整个炸掉，而且下一轮还要回灌一次。
 *
 * 所以这个工具自己发一次（或几次）请求，**只把结论——镜头切点和每段拍了什么——
 * 返回给外层 agent**。600 张图只过一遍，不进对话历史。
 *
 * ## 为什么必须挑支持图片的模型
 *
 * 用户在对话窗口选的模型不一定能看图（MiMo 的 V2.5-Pro / V2-Pro / V2-Flash 就不支持），
 * 选错时厂商会整个请求拒掉并回 `404 No endpoints found that support image input`。
 * 所以这里不用「当前对话模型」，而是按 `ApiModelInfo.vision` 挑一个能看图的。
 */

import type { ApiProviderId } from './apiSettings'

export type DetectedScene = {
  /** 镜头开始（素材内秒数） */
  startSec: number
  /** 镜头结束（素材内秒数） */
  endSec: number
  /** 这个镜头拍的是什么，一句话 */
  summary: string
  /** 景别与运镜，例如「中景 手持轻晃」。模型给不出就为空 */
  shot?: string
}

export type SceneDetectResult = {
  ok: boolean
  message: string
  assetId: string
  /** 抽了多少帧、每隔几秒 */
  sampledFrames: number
  everySec: number
  /** 分了几批送给模型 */
  batches: number
  scenes: DetectedScene[]
  /** 实际用的模型，便于对账 */
  usedProvider?: string
  usedModel?: string
  /** 估算的图片 token 总量（不含提示词） */
  estimatedImageTokens?: number
}

/**
 * 一张图占多少 token。
 *
 * 逐行翻译自 MiMo 官方文档《图片理解 → 图片 Token 用量及缩放规则说明》给的 Python：
 * 宽高各自按 32 对齐，超/低于像素区间时整体缩放，再按 16×16 的 patch 网格算，
 * 最后除以 `SPATIAL_MERGE_SIZE²`。
 *
 * 用它来决定分批大小 —— 比「一批拍脑袋定 20 张」准得多，也让「这次要花多少」
 * 在发请求之前就是已知的。
 */
export function estimateImageTokens(width: number, height: number): number {
  const PATCH_SIZE = 16
  const SPATIAL_MERGE_SIZE = 2
  const MIN_PIXELS = 8192
  const MAX_PIXELS = 8388608
  const factor = PATCH_SIZE * SPATIAL_MERGE_SIZE
  let hBar = Math.round(height / factor) * factor
  let wBar = Math.round(width / factor) * factor
  if (hBar * wBar > MAX_PIXELS) {
    const beta = Math.sqrt((height * width) / MAX_PIXELS)
    hBar = Math.floor(height / beta / factor) * factor
    wBar = Math.floor(width / beta / factor) * factor
  } else if (hBar * wBar < MIN_PIXELS) {
    const beta = Math.sqrt(MIN_PIXELS / (height * width))
    hBar = Math.ceil(height / beta / factor) * factor
    wBar = Math.ceil(width / beta / factor) * factor
  }
  const gridH = Math.max(1, Math.floor(hBar / PATCH_SIZE))
  const gridW = Math.max(1, Math.floor(wBar / PATCH_SIZE))
  return Math.max(1, Math.floor((gridH * gridW) / SPATIAL_MERGE_SIZE ** 2))
}

/** 抽帧的输出宽度。720 宽时一张约 299 token，600 张 179K，1M 上下文很轻松。 */
export const SCENE_FRAME_WIDTH = 720

/**
 * 不知道模型上下文窗口时用的保守预算。
 *
 * 只在 `ApiModelInfo.contextTokens` 缺失（用户自填的模型 id、厂商返回的新模型）时兜底。
 * 知道窗口大小的走 `batchTokenBudget()`。
 */
export const SCENE_BATCH_TOKEN_BUDGET = 120_000

/**
 * 图片能占上下文窗口的多少。
 *
 * 剩下的留给提示词、模型的思考过程和输出 —— MiMo 的 Omni 系列会输出
 * `reasoning_content`，长素材上那段本身就不短。顶满窗口会换来一个
 * 「上下文超限」的硬错误，而它发生在**已经把几十兆图片传上去之后**。
 */
const IMAGE_SHARE = 0.7

/**
 * 按模型的上下文窗口算这一批能装多少 token。
 *
 * **能一批送完就别分批**：分批之后模型看不到全局，压在批边界上的那次镜头切换
 * 两边都只看到一半。1M 窗口下 600 帧（约 18 万 token）能一次吃完，
 * 写死一个批大小会让这种模型白白降质。
 */
export function batchTokenBudget(contextTokens?: number): number {
  if (!contextTokens || !Number.isFinite(contextTokens) || contextTokens <= 0) {
    return SCENE_BATCH_TOKEN_BUDGET
  }
  return Math.max(SCENE_BATCH_TOKEN_BUDGET, Math.floor(contextTokens * IMAGE_SHARE))
}

/**
 * 一次请求最多放几张图（厂商的硬限制）。没列出的厂商只按上面的 token 预算分批。
 *
 * DeepSeek（官方《图像理解》→「限制」）：一个请求最多 600 张图，请求体最大 48 MiB。
 * 只按 token 预算算的话，1M 窗口会让一条十几分钟的素材一批送完，请求直接被拒。
 * 镜头切分的帧是 720 宽、ffmpeg `-q:v 5` 的 JPEG，一张几十 KB，转成 base64 再大三分之一，
 * 600 张就可能顶到 48 MiB；按 300 张一批，给请求体留出一倍余量。
 */
export const MAX_IMAGES_PER_REQUEST: Partial<Record<ApiProviderId, number>> = {
  deepseek: 300
}

/**
 * 批之间重叠几帧。
 *
 * 不重叠的话，正好压在批边界上的那次镜头切换两边都看不全：
 * 前一批的最后一帧是旧镜头、后一批的第一帧是新镜头，
 * 两批各自都以为「我这批里没有切换」。重叠两帧让边界至少被一批完整看到。
 */
export const SCENE_BATCH_OVERLAP = 2

/** 给模型的镜头切分提示词。 */
export const SCENE_DETECT_PROMPT = `你在帮一个视频剪辑软件做镜头切分。

用户会给你一串按固定间隔从同一条素材里抽出的画面，每张都标了它在素材里的秒数。
你的任务是判断**哪里换了镜头**，并说清每个镜头拍的是什么。

# 什么算换镜头
- 硬切：画面内容整体变了（换机位、换场景、换被摄主体）
- 转场：一段渐变/叠化之后变成另一个画面
- **不算**换镜头：同一个镜头里的推拉摇移、被摄主体走动、光线变化、手持晃动、焦点变化

拿不准的时候倾向于**不切**。多切一刀会把一个完整动作切断，少切一刀最多是两个镜头并成一段。

# 怎么定时间
相邻两张画面之间才可能有切点。如果第 12 秒那张还是旧镜头、第 13 秒那张已经是新镜头，
那切点就取后面那张的时间（13），因为新镜头至少从那一刻起是成立的。

# 输出格式
只输出一个 JSON 对象，不要任何解释文字、不要代码块围栏：

{"scenes":[{"startSec":0,"endSec":13,"summary":"街边全景，行人从左往右走","shot":"全景 固定"},{"startSec":13,"endSec":28,"summary":"咖啡杯特写，蒸汽上升","shot":"特写 手持"}]}

- \`startSec\` / \`endSec\`：秒，可以带一位小数。第一段从给你的第一张画面的时间开始，
  最后一段到最后一张画面的时间结束。段与段首尾相接，不要留空隙也不要重叠。
- \`summary\`：这个镜头拍的是什么。具体一点（"街边全景，行人从左往右走"），
  不要写"一个画面"这种空话。这句话后面会被用来判断该配什么 B-roll、加什么包装。
- \`shot\`：景别 + 运镜，例如"全景 固定"、"中景 手持"、"特写 推进"。判断不出来就省略这个字段。

# 只有一个镜头的情况
整串画面都是同一个镜头时，就输出一段，覆盖全部时间。这是长镜头素材的常见情况，不要为了凑数硬切。`

/** 批与批之间的衔接提示。带上前一批的结尾，让模型知道上文。 */
export function sceneBatchNote(
  index: number,
  total: number,
  fromSec: number,
  toSec: number,
  previousTail?: string
): string {
  const head =
    total > 1
      ? `这是第 ${index + 1}/${total} 批画面，覆盖素材的 ${fromSec.toFixed(1)}s – ${toSec.toFixed(1)}s。`
      : `这串画面覆盖素材的 ${fromSec.toFixed(1)}s – ${toSec.toFixed(1)}s。`
  const context = previousTail
    ? `\n上一批最后一个镜头是：${previousTail}。如果这一批开头还是同一个镜头，第一段就从 ${fromSec.toFixed(1)} 接着写，不要重新起一个镜头。`
    : ''
  return `${head}${context}\n每张画面前面都标了它的秒数。请按上面的格式输出这一批的镜头划分。`
}
