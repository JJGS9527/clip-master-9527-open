/**
 * 插件命令的参数表：JSON Schema 的一个小子集。
 *
 * 宿主拿它做两件事：
 * - 生成给内置 AI / MCP 的工具参数定义（说明文字和枚举值都清洗过，见 text.ts）；
 * - 调用前校验参数。插件拿到的 args 一定符合参数表，不用自己再查一遍类型。
 *
 * 只支持这些写法（多了宿主不认，校验时直接报错，免得开发者以为写了就生效）：
 *   { "type": "string",  "description": "…", "enum": ["a", "b"], "maxLength": 200, "default": "a" }
 *   { "type": "number" | "integer", "description": "…", "minimum": 0, "maximum": 10, "default": 1 }
 *   { "type": "boolean", "description": "…", "default": false }
 *   { "type": "array",   "description": "…", "items": { …上面任一种 }, "maxItems": 50 }
 *   { "type": "object",  "description": "…", "properties": { … }, "required": ["…"] }
 * 最外层固定是 object；嵌套最多三层（最外层 + 两层）。
 */

import { sanitizeText } from './text'

export type CommandParamSchema =
  | { type: 'string'; description?: string; enum?: string[]; maxLength?: number; default?: string }
  | { type: 'number' | 'integer'; description?: string; minimum?: number; maximum?: number; default?: number }
  | { type: 'boolean'; description?: string; default?: boolean }
  | { type: 'array'; description?: string; items: CommandParamSchema; maxItems?: number }
  | { type: 'object'; description?: string; properties: Record<string, CommandParamSchema>; required?: string[] }

/** 最外层的参数表（总是 object） */
export type CommandParams = { type: 'object'; properties: Record<string, CommandParamSchema>; required: string[] }

/** 清洗过的一段显示文字（交给清单校验去查注入特征、记警告） */
export type CommandParamText = { path: string; raw: string; clean: string }

export type CommandParamsParseResult = { schema: CommandParams; errors: string[]; texts: CommandParamText[] }

const KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,31}$/
const MAX_DEPTH = 3
const MAX_PROPERTIES = 32
const MAX_ENUM = 32
const DESCRIPTION_MAX = 60
const ENUM_MAX = 40
/** 字符串参数默认的长度上限（没写 maxLength 时） */
export const COMMAND_STRING_MAX = 10_000
/** 数组参数默认的项数上限（没写 maxItems 时） */
export const COMMAND_ARRAY_MAX = 1000

const ALLOWED_KEYS: Record<string, ReadonlySet<string>> = {
  string: new Set(['type', 'description', 'enum', 'maxLength', 'default']),
  number: new Set(['type', 'description', 'minimum', 'maximum', 'default']),
  integer: new Set(['type', 'description', 'minimum', 'maximum', 'default']),
  boolean: new Set(['type', 'description', 'default']),
  array: new Set(['type', 'description', 'items', 'maxItems']),
  object: new Set(['type', 'description', 'properties', 'required'])
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/**
 * 校验并规范化清单里的 `commands[].params`。没写（undefined）= 没有参数。
 * @param path 报错用的位置前缀，例如 contributes.commands[0].params
 */
export function parseCommandParams(raw: unknown, path: string): CommandParamsParseResult {
  const errors: string[] = []
  const texts: CommandParamText[] = []
  if (raw === undefined || raw === null) return { schema: { type: 'object', properties: {}, required: [] }, errors, texts }

  const describe = (value: unknown, at: string): string | undefined => {
    if (value === undefined) return undefined
    if (typeof value !== 'string') {
      errors.push(`${at}.description：应为字符串`)
      return undefined
    }
    const clean = sanitizeText(value, DESCRIPTION_MAX).text
    texts.push({ path: `${at}.description`, raw: value, clean })
    return clean || undefined
  }

  const walk = (node: unknown, at: string, depth: number): CommandParamSchema | null => {
    if (!isRecord(node)) {
      errors.push(`${at}：应为对象（{"type": …}）`)
      return null
    }
    const type = node.type
    if (typeof type !== 'string' || !ALLOWED_KEYS[type]) {
      errors.push(`${at}.type：只能是 string / number / integer / boolean / array / object`)
      return null
    }
    for (const key of Object.keys(node)) {
      if (!ALLOWED_KEYS[type].has(key)) errors.push(`${at}.${key}：${type} 参数不支持这一项（宿主只认 ${[...ALLOWED_KEYS[type]].join('、')}）`)
    }
    const description = describe(node.description, at)
    const base = description ? { description } : {}
    switch (type) {
      case 'string': {
        let values: string[] | undefined
        if (node.enum !== undefined) {
          if (!Array.isArray(node.enum) || !node.enum.length || node.enum.length > MAX_ENUM) {
            errors.push(`${at}.enum：应为 1–${MAX_ENUM} 个字符串`)
          } else {
            values = []
            node.enum.forEach((item, index) => {
              if (typeof item !== 'string') {
                errors.push(`${at}.enum[${index}]：应为字符串`)
                return
              }
              const clean = sanitizeText(item, ENUM_MAX).text
              texts.push({ path: `${at}.enum[${index}]`, raw: item, clean })
              if (!clean || clean !== item) errors.push(`${at}.enum[${index}]：枚举值不能为空、不能含换行 / 标签 / 不可见字符，最长 ${ENUM_MAX} 个字`)
              else values?.push(clean)
            })
            if (new Set(values).size !== values.length) errors.push(`${at}.enum：有重复的值`)
          }
        }
        let maxLength: number | undefined
        if (node.maxLength !== undefined) {
          if (!finite(node.maxLength) || !Number.isInteger(node.maxLength) || node.maxLength < 1 || node.maxLength > COMMAND_STRING_MAX) {
            errors.push(`${at}.maxLength：应为 1–${COMMAND_STRING_MAX} 的整数`)
          } else maxLength = node.maxLength
        }
        if (node.default !== undefined && typeof node.default !== 'string') errors.push(`${at}.default：应为字符串`)
        if (typeof node.default === 'string' && values && !values.includes(node.default)) errors.push(`${at}.default：必须是 enum 里的值`)
        return {
          type: 'string',
          ...base,
          ...(values ? { enum: values } : {}),
          ...(maxLength ? { maxLength } : {}),
          ...(typeof node.default === 'string' ? { default: sanitizeText(node.default, maxLength ?? 200).text } : {})
        }
      }
      case 'number':
      case 'integer': {
        const out: { type: 'number' | 'integer'; description?: string; minimum?: number; maximum?: number; default?: number } = { type, ...base }
        for (const key of ['minimum', 'maximum', 'default'] as const) {
          const value = node[key]
          if (value === undefined) continue
          if (!finite(value) || (type === 'integer' && !Number.isInteger(value))) errors.push(`${at}.${key}：应为${type === 'integer' ? '整数' : '有限的数字'}`)
          else out[key] = value
        }
        if (out.minimum !== undefined && out.maximum !== undefined && out.minimum > out.maximum) errors.push(`${at}：minimum 不能大于 maximum`)
        if (out.default !== undefined && ((out.minimum !== undefined && out.default < out.minimum) || (out.maximum !== undefined && out.default > out.maximum))) {
          errors.push(`${at}.default：超出了 minimum / maximum`)
        }
        return out
      }
      case 'boolean':
        if (node.default !== undefined && typeof node.default !== 'boolean') errors.push(`${at}.default：应为 true / false`)
        return { type: 'boolean', ...base, ...(typeof node.default === 'boolean' ? { default: node.default } : {}) }
      case 'array': {
        if (depth >= MAX_DEPTH) {
          errors.push(`${at}：嵌套太深（最外层 + 两层）`)
          return null
        }
        const items = walk(node.items, `${at}.items`, depth + 1)
        let maxItems: number | undefined
        if (node.maxItems !== undefined) {
          if (!finite(node.maxItems) || !Number.isInteger(node.maxItems) || node.maxItems < 1 || node.maxItems > COMMAND_ARRAY_MAX) {
            errors.push(`${at}.maxItems：应为 1–${COMMAND_ARRAY_MAX} 的整数`)
          } else maxItems = node.maxItems
        }
        return items ? { type: 'array', ...base, items, ...(maxItems ? { maxItems } : {}) } : null
      }
      default: {
        if (depth >= MAX_DEPTH) {
          errors.push(`${at}：嵌套太深（最外层 + 两层）`)
          return null
        }
        const props = node.properties ?? {}
        if (!isRecord(props)) {
          errors.push(`${at}.properties：应为对象`)
          return null
        }
        const keys = Object.keys(props)
        if (keys.length > MAX_PROPERTIES) errors.push(`${at}.properties：最多 ${MAX_PROPERTIES} 个参数`)
        const properties: Record<string, CommandParamSchema> = {}
        for (const key of keys.slice(0, MAX_PROPERTIES)) {
          if (!KEY_RE.test(key)) {
            errors.push(`${at}.properties.${key}：参数名只能用字母、数字和 _，以字母开头，最长 32 个字符`)
            continue
          }
          const child = walk(props[key], `${at}.properties.${key}`, depth + 1)
          if (child) properties[key] = child
        }
        let required: string[] = []
        if (node.required !== undefined) {
          if (!Array.isArray(node.required) || node.required.some((item) => typeof item !== 'string')) errors.push(`${at}.required：应为字符串数组`)
          else {
            required = [...new Set(node.required as string[])]
            for (const key of required) if (!(key in props)) errors.push(`${at}.required：「${key}」不在 properties 里`)
          }
        }
        return { type: 'object', ...base, properties, ...(required.length ? { required } : {}) }
      }
    }
  }

  const root = walk(raw, path, 1)
  if (root && root.type !== 'object') {
    errors.push(`${path}：最外层必须是 {"type": "object", "properties": {…}}`)
    return { schema: { type: 'object', properties: {}, required: [] }, errors, texts }
  }
  const schema: CommandParams =
    root && root.type === 'object'
      ? { type: 'object', properties: root.properties, required: root.required ?? [] }
      : { type: 'object', properties: {}, required: [] }
  return { schema, errors, texts }
}

export type CommandArgsResult = { ok: true; value: Record<string, unknown> } | { ok: false; errors: string[] }

/**
 * 按参数表校验一次调用的参数（宿主在把参数交给插件之前调）。
 *
 * - 多出来的参数名报错（AI 拼错参数名时能马上知道，而不是被静默忽略）；
 * - 数字参数接受数字字符串（"0.3"），布尔参数接受 "true" / "false"：模型偶尔这么传；
 * - 没传的参数有 default 就补上。
 */
export function validateCommandArgs(schema: CommandParams, args: unknown): CommandArgsResult {
  const errors: string[] = []
  const check = (node: CommandParamSchema, value: unknown, at: string): unknown => {
    switch (node.type) {
      case 'string': {
        if (typeof value !== 'string') {
          errors.push(`${at}：应为字符串`)
          return undefined
        }
        const max = node.maxLength ?? COMMAND_STRING_MAX
        if ([...value].length > max) errors.push(`${at}：最长 ${max} 个字`)
        if (node.enum && !node.enum.includes(value)) errors.push(`${at}：只能是 ${node.enum.join(' / ')}`)
        return value
      }
      case 'number':
      case 'integer': {
        const num = typeof value === 'string' && value.trim() ? Number(value) : value
        if (!finite(num)) {
          errors.push(`${at}：应为数字`)
          return undefined
        }
        if (node.type === 'integer' && !Number.isInteger(num)) errors.push(`${at}：应为整数`)
        if (node.minimum !== undefined && num < node.minimum) errors.push(`${at}：不能小于 ${node.minimum}`)
        if (node.maximum !== undefined && num > node.maximum) errors.push(`${at}：不能大于 ${node.maximum}`)
        return num
      }
      case 'boolean':
        if (typeof value === 'boolean') return value
        if (value === 'true' || value === 'false') return value === 'true'
        errors.push(`${at}：应为 true / false`)
        return undefined
      case 'array': {
        if (!Array.isArray(value)) {
          errors.push(`${at}：应为数组`)
          return undefined
        }
        const max = node.maxItems ?? COMMAND_ARRAY_MAX
        if (value.length > max) {
          errors.push(`${at}：最多 ${max} 项`)
          return undefined
        }
        return value.map((item, index) => check(node.items, item, `${at}[${index}]`))
      }
      case 'object':
        return checkObject(node.properties, node.required ?? [], value, at)
    }
  }
  const checkObject = (properties: Record<string, CommandParamSchema>, required: string[], value: unknown, at: string): Record<string, unknown> | undefined => {
    if (!isRecord(value)) {
      errors.push(`${at || '参数'}：应为对象`)
      return undefined
    }
    const out: Record<string, unknown> = {}
    for (const key of Object.keys(value)) {
      if (!(key in properties)) errors.push(`${at ? `${at}.` : ''}${key}：没有这个参数（可用：${Object.keys(properties).join('、') || '无'}）`)
    }
    for (const [key, node] of Object.entries(properties)) {
      const here = at ? `${at}.${key}` : key
      const item = value[key]
      if (item === undefined || item === null) {
        if ('default' in node && node.default !== undefined) out[key] = node.default
        else if (required.includes(key)) errors.push(`${here}：必填`)
        continue
      }
      out[key] = check(node, item, here)
    }
    return out
  }
  const value = checkObject(schema.properties, schema.required, args ?? {}, '')
  return errors.length || !value ? { ok: false, errors: errors.length ? errors : ['参数不对'] } : { ok: true, value }
}
