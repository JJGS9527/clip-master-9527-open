/**
 * 深度思考的档位。对话输入框上的下拉框、「设置 → AI 剪辑 → 深度思考」、发请求时带的参数都按这里来。
 *
 * 依据各家官方文档（库\模型api\DeepSeek API、库\模型api\mimo API\新、api-docs.deepseek.com，2026-10-21 查）：
 * - **DeepSeek**：`thinking: { type: enabled | disabled }` 加 `reasoning_effort: low | high | max`，
 *   默认开思考、强度 high。传 minimal 按 low 算，medium / xhigh 按 high 算，ultra 按 max 算，
 *   所以只给 low / high / max 三档，别的写法都是这三档的别名。
 * - **小米 MiMo**：只有 `thinking: { type: enabled | disabled }`，默认开，《深度思考》里**没有强度参数**。
 * - **千问**：`enable_thinking` 开关 + `thinking_budget`（思考最多多少 token）；非流式调用必须关思考（否则 400）。
 *   强度按预算换算：low = 2K、high = 8K、max = 不设预算（模型上限）。
 * - **豆包**：`thinking.type` 开关 + `reasoning_effort`（minimal / low / medium / high，默认 medium）；max 按 high 发。
 * - **Kimi**：K3 用 `reasoning_effort`（low / high / max，默认 max，关不掉）；K2.6 用 `thinking.type` 开关；
 *   K2.7 Code 始终思考（关不掉）。
 * - **MiniMax**：M3 用 `thinking.type`（adaptive / disabled）开关；M2.x 关不掉。没有强度参数。
 * - 其余厂商：本软件还没接它们的思考参数，发请求时不带，按厂商默认。
 * 具体请求字段见 main/llmChat.ts 的 vendorThinking。
 */

/**
 * 用户选的档位（存在设置里，所有对话窗口共用）。
 *
 * - `auto`：程序按这一轮在做什么决定想不想（定计划、排错、看图核对、读完资料后才想），见 agentLoopPolicy 的 decideThinking；
 * - `always`：每一轮都想，强度用厂商默认；
 * - `low` / `high` / `max`：每一轮都想，并指定强度（只有 DeepSeek 认；MiMo 没有强度档位，按 `always` 算）；
 * - `off`：全程不想。
 */
export type ThinkingChoice = 'auto' | 'always' | 'off' | 'low' | 'high' | 'max'

/** 发给厂商的思考强度（DeepSeek 的 reasoning_effort） */
export type ThinkingEffort = 'low' | 'high' | 'max'

const CHOICES: readonly ThinkingChoice[] = ['auto', 'always', 'off', 'low', 'high', 'max']
const EFFORTS: readonly ThinkingEffort[] = ['low', 'high', 'max']

export function isThinkingChoice(value: unknown): value is ThinkingChoice {
  return typeof value === 'string' && (CHOICES as readonly string[]).includes(value)
}

function isEffort(value: ThinkingChoice): value is ThinkingEffort {
  return (EFFORTS as readonly string[]).includes(value)
}

/**
 * 这家厂商的思考能调到什么程度（按官方文档）。
 * - `effort`：能开关，还能选强度（DeepSeek）；
 * - `toggle`：只能开 / 关（小米 MiMo）；
 * - `none`：本软件还没接这家的思考参数。
 */
export type ThinkingSupport = 'effort' | 'toggle' | 'none'

export function thinkingSupport(providerId: string): ThinkingSupport {
  if (providerId === 'deepseek' || providerId === 'qwen' || providerId === 'doubao' || providerId === 'kimi') return 'effort'
  if (providerId === 'mimo' || providerId === 'minimax') return 'toggle'
  return 'none'
}

/** 下拉框悬停说明里的那句「这家的强度是什么」 */
export function thinkingVendorNote(providerId: string): string {
  if (providerId === 'deepseek') return '强度就是 DeepSeek 的 reasoning_effort，默认 high。'
  if (providerId === 'qwen') return '千问的强度按思考预算换算：low 最多想 2K token、high 8K、max 不设上限（模型默认）。'
  if (providerId === 'doubao') return '强度就是豆包的 reasoning_effort（默认 medium），max 按 high 发。'
  if (providerId === 'kimi') return 'Kimi K3 的强度是 reasoning_effort（默认 max，关不掉，「不思考」按 low 发）；K2.6 只认开 / 关；K2.7 Code 始终思考。'
  if (providerId === 'minimax') return 'MiniMax M3 只有开 / 关；M2.x 的思考关不掉。'
  if (providerId === 'mimo') return 'MiMo 的思考只有开 / 关两档。'
  return ''
}

/**
 * 在当前厂商下，这个档位实际按哪一档算。
 *
 * 档位是全局存的，换厂商时不一定对得上：MiMo 没有强度档位，存着的 low / high / max 都按「每轮思考」；
 * DeepSeek 有强度档位，「每轮思考」就是官方默认强度 high。没接思考参数的厂商原样返回。
 */
export function effectiveThinkingChoice(choice: ThinkingChoice, providerId: string): ThinkingChoice {
  const support = thinkingSupport(providerId)
  if (support === 'toggle' && isEffort(choice)) return 'always'
  if (support === 'effort' && choice === 'always') return 'high'
  return choice
}

/** 对话循环按哪种节奏想：low / high / max 都是「每一轮都想」 */
export function thinkingModeOf(choice: ThinkingChoice): 'auto' | 'always' | 'off' {
  if (choice === 'auto' || choice === 'off') return choice
  return 'always'
}

/**
 * 发给厂商的思考强度：只有 DeepSeek 认，而且只有用户点名了 low / high / max 才带。
 * 「自动」「每轮思考」不带，用官方默认（high）。
 */
export function thinkingEffortOf(choice: ThinkingChoice, providerId: string): ThinkingEffort | undefined {
  if (thinkingSupport(providerId) !== 'effort') return undefined
  return isEffort(choice) ? choice : undefined
}

export type ThinkingOption = {
  value: ThinkingChoice
  /** 下拉框里显示的字（输入框旁边只有一指宽，要短） */
  label: string
  /** 悬停说明 */
  hint: string
  /** 放进哪个分组（optgroup），不填就不分组 */
  group?: string
}

const AUTO_OPTION: ThinkingOption = {
  value: 'auto',
  label: '自动思考',
  hint: '定计划、排错、看图核对、读完资料之后的那几轮才想，照着计划执行的轮次直接动手，最省时间。单轮想了 5 分钟还没开口会截停，带着想到的要点直接动手。'
}

const OFF_OPTION: ThinkingOption = {
  value: 'off',
  label: '不思考',
  hint: '全程不思考，最快。复杂的长任务（多场景 MG、整片包装）容易想得不周全。'
}

const EFFORT_GROUP = '每轮思考 · 强度'

/** 这家厂商在下拉框里能选哪几档 */
export function thinkingOptions(providerId: string): ThinkingOption[] {
  const support = thinkingSupport(providerId)
  if (support === 'effort') {
    return [
      AUTO_OPTION,
      {
        value: 'low',
        label: '思考 low',
        group: EFFORT_GROUP,
        hint: '每一轮都先想再做，强度 low：想得最少、最快。不截停。'
      },
      {
        value: 'high',
        label: '思考 high',
        group: EFFORT_GROUP,
        hint: `每一轮都先想再做，强度 high${providerId === 'deepseek' ? '（DeepSeek 默认）' : ''}。不截停。`
      },
      {
        value: 'max',
        label: '思考 max',
        group: EFFORT_GROUP,
        hint:
          '每一轮都先想再做，强度 max：想得最深、最慢，适合复杂的长任务。不截停' +
          (providerId === 'deepseek'
            ? '，单条回复的输出上限放到 128K。'
            : providerId === 'doubao'
              ? '（豆包没有 max 档，按 high 发）。'
              : providerId === 'qwen'
                ? '，不限思考预算（到模型上限）。'
                : '。')
      },
      OFF_OPTION
    ]
  }
  if (support === 'toggle') {
    return [
      AUTO_OPTION,
      {
        value: 'always',
        label: '每轮思考',
        hint: `每一轮都先想再做，想多久都不截停，最慢。${providerId === 'minimax' ? 'MiniMax' : 'MiMo'} 的思考只有开 / 关两档，没有 low / high / max 这类强度。`
      },
      OFF_OPTION
    ]
  }
  return []
}

/** 没接思考参数的厂商，下拉框上的说明 */
export const THINKING_UNSUPPORTED_HINT =
  '这家的思考开关还没接入，按厂商默认。能在这里选的：DeepSeek / 千问 / 豆包 / Kimi（开关 + 强度），小米 MiMo / MiniMax（开 / 关）。'
