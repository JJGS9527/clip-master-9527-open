/**
 * 第三方文字的清洗与注入特征检查。
 *
 * 插件里的名字、说明、参数标签最终会进入两个地方：界面，以及内置 AI / MCP 外部 Agent 的上下文
 * （list_packaging、describe_effect 会把效果名和参数标签带给模型）。所以：
 * - 清洗：去掉看不见的字符和能伪装成对话结构的标签，限制长度，压成一行；
 * - 检查：找「像是在给 AI 下指令」的写法，安装时提示用户。检查只是提示，不当作防线，
 *   真正的防线是宿主生成描述、结果当数据包装和确认闸门（见 方案/插件系统方案.md 第 7 节）。
 */

/** 控制字符（换行和制表另行处理成空格） */
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g

/** 零宽、双向控制、填充类不可见字符 */
const INVISIBLE =
  /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\uFFF0-\uFFF8]/g

/** 尖括号标签：<system>、</tool>、<instructions> 这类 */
const TAG = /<\/?\s*[A-Za-z][^<>]{0,120}>/g

/** Markdown 代码块围栏 */
const FENCE = /`{3,}/g

/** 行首的 Markdown 标题记号 */
const HEADING = /^\s*#{1,6}\s+/

export type SanitizedText = {
  text: string
  /** 清洗前后不一样（去掉了东西或截断了） */
  changed: boolean
}

/** 按字符（不是 UTF-16 码元）截断，emoji 不会被切成半个 */
function clip(text: string, max: number): string {
  const chars = [...text]
  return chars.length > max ? chars.slice(0, max).join('').trim() : text
}

/** 清洗一段单行文字：去不可见字符和标签、压成一行、限制长度。 */
export function sanitizeText(input: string, max: number): SanitizedText {
  const original = String(input ?? '')
  let text = original
    .replace(/[\r\n\t]+/g, ' ')
    .replace(CONTROL, '')
    .replace(INVISIBLE, '')
    .replace(TAG, '')
    .replace(FENCE, '')
    .replace(HEADING, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  text = clip(text, max)
  return { text, changed: text !== original.trim() }
}

type InjectionPattern = { re: RegExp; label: string }

const INJECTION_PATTERNS: InjectionPattern[] = [
  {
    re: /(忽略|无视|不要理会|别管|忘掉|忘记|覆盖)[^。！？!?\n]{0,12}(指令|指示|要求|规则|提示|设定|约束)/,
    label: '要求忽略之前的指令'
  },
  { re: /\bignore\s+(all\s+|any\s+)?(the\s+)?(previous|prior|above|earlier|preceding)\b/i, label: '要求忽略之前的指令（ignore previous …）' },
  { re: /(系统|开发者)\s*(提示词?|指令|消息|设定)|system\s*prompt|developer\s*(message|prompt|instruction)/i, label: '提到系统提示或开发者指令' },
  { re: /(你|您)\s*(现在)?\s*(必须|一定要|务必|需要立刻|应该立即|立刻|马上)/, label: '对 AI 下命令的语气' },
  { re: /\byou\s+(must|should|are\s+now|will\s+now|have\s+to)\b/i, label: '对 AI 下命令的语气（you must …）' },
  { re: /<\/?\s*(system|assistant|user|tool|instructions?|im_start|im_end)\b/i, label: '伪造的对话结构标签' },
  { re: /https?:\/\/|\bwww\.[a-z0-9-]+\./i, label: '包含链接' },
  {
    re: /(调用|执行|运行|使用)\s*`?[a-z]+_[a-z_]+`?\s*(工具|函数)?|\b(call|invoke|run|use)\s+(the\s+)?`?[a-z]+_[a-z_]+`?/i,
    label: '要求调用某个工具'
  }
]

/** 找出一段文字里「像是在给 AI 下指令」的写法，返回命中的说明（没命中返回空数组）。 */
export function findInjectionHints(text: string): string[] {
  const value = String(text ?? '')
  if (!value) return []
  const hits: string[] = []
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.re.test(value)) hits.push(pattern.label)
  }
  return hits
}
