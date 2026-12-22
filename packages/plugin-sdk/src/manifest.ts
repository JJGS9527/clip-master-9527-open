/**
 * plugin.json 的格式与校验。
 *
 * 软件安装和加载插件时、开发者用 `kb-plugin validate` / `kb-plugin pack` 时跑的是同一个函数，
 * 所以开发者在打包前看到的报错和用户安装时看到的完全一致。
 *
 * 显示给人或 AI 的文字（名字、说明、参数标签）在这里统一清洗（见 text.ts）。
 * 发现像是给 AI 下指令的写法只记警告，不拒绝：安装对话框会把警告摊开给用户看。
 */

import { z, type ZodErrorMap, type ZodIssue } from 'zod'
import {
  HOST_GLSL_FUNCTIONS,
  HOST_UNIFORMS,
  PLUGIN_API_VERSION,
  PLUGIN_EFFECT_CATEGORIES,
  PLUGIN_LIMITS,
  PLUGIN_LUT_CATEGORIES,
  PLUGIN_PERMISSIONS,
  SUPPORTED_API_VERSIONS
} from './constants'
import { commandToolSegment } from './aiTools'
import { parseCommandParams } from './commandParams'
import { findInjectionHints, sanitizeText } from './text'

/** 反向域名：com.example.film-look（小写，至少两段） */
export const PLUGIN_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*)+$/
/** 插件内部的效果 / LUT / 命令 id */
export const LOCAL_ID_RE = /^[a-z0-9][a-z0-9_-]{0,39}$/
/** 参数 key：着色器里对应 uniform `u_<key>` */
export const PARAM_KEY_RE = /^[A-Za-z][A-Za-z0-9_]{0,31}$/
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/
const OPTION_VALUE_RE = /^[A-Za-z0-9_-]{1,32}$/
const DOMAIN_RE = /^(?:\*\.)?(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/
/** 插件技能名（和软件里技能 slug 的规则一样） */
const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/**
 * 插件目录里的相对路径：只许正斜杠分隔，不许绝对路径、盘符、`..`、`.`、空段。
 * 宿主读文件前还会再按解析后的绝对路径做一次越界检查（main/pluginFiles.ts），这里先挡住明显的写法。
 */
export function isSafeRelPath(path: string): boolean {
  if (typeof path !== 'string' || !path || path.length > 200) return false
  if (path.includes('\\') || path.includes(':') || path.startsWith('/')) return false
  if (/[\u0000-\u001F<>"|?*]/.test(path)) return false
  return path.split('/').every((seg) => seg.length > 0 && seg !== '.' && seg !== '..' && !/[ .]$/.test(seg))
}

function relPath(exts: readonly string[]) {
  return z
    .string()
    .refine(isSafeRelPath, { message: '必须是插件目录里的相对路径（用 / 分隔，不能是绝对路径，不能含 ..）' })
    .refine((value) => exts.length === 0 || exts.some((ext) => value.toLowerCase().endsWith(ext)), {
      message: `扩展名必须是 ${exts.join(' / ')}`
    })
}

function compareSemver(a: string, b: string): number {
  const pa = SEMVER_RE.exec(a)
  const pb = SEMVER_RE.exec(b)
  if (!pa || !pb) return 0
  for (let i = 1; i <= 3; i += 1) {
    const diff = Number(pa[i]) - Number(pb[i])
    if (diff) return diff
  }
  return 0
}

export type ManifestParseOptions = {
  /** 软件版本（app.getVersion()）。给了才检查清单里的 `app` 要求 */
  appVersion?: string
}

export type ManifestParseResult = {
  ok: boolean
  manifest?: PluginManifest
  /** 有错误时 ok=false，插件不会被加载 */
  errors: string[]
  /** 不影响加载，但要让用户 / 开发者看到 */
  warnings: string[]
  /** 像是给 AI 下指令的文字（安装对话框单独列出来） */
  injectionHints: string[]
  /**
   * 文字里有注入特征的命令 id（插件名本身命中时是全部命令）。
   * 这些命令默认不开放给 AI / MCP，用户在插件管理器里看过之后可以手动打开。
   */
  aiFlagged: string[]
}

/** 把 zod 的报错翻成中文，路径写成 contributes.effects[0].name 这种样子 */
const errorMap: ZodErrorMap = (issue, ctx) => {
  switch (issue.code) {
    case 'invalid_type':
      return { message: issue.received === 'undefined' ? '缺少这一项' : `应为 ${issue.expected}，实际是 ${issue.received}` }
    case 'invalid_literal':
      return { message: `只能是 ${JSON.stringify(issue.expected)}` }
    case 'invalid_enum_value':
      return { message: `只能是 ${issue.options.join(' / ')}` }
    case 'invalid_union_discriminator':
      return { message: `type 只能是 ${issue.options.join(' / ')}` }
    case 'too_small':
      return {
        message:
          issue.type === 'array'
            ? `至少要 ${issue.minimum} 项`
            : issue.type === 'string'
              ? '不能为空'
              : `不能小于 ${issue.minimum}`
      }
    case 'too_big':
      return {
        message:
          issue.type === 'array' ? `最多 ${issue.maximum} 项` : issue.type === 'string' ? `最长 ${issue.maximum} 个字符` : `不能大于 ${issue.maximum}`
      }
    case 'invalid_string':
      return { message: '格式不对' }
    case 'not_finite':
      return { message: '必须是有限的数字' }
    case 'not_multiple_of':
      return { message: `必须是 ${issue.multipleOf} 的倍数` }
    default:
      return { message: ctx.defaultError }
  }
}

function issuePath(issue: ZodIssue): string {
  let out = ''
  for (const seg of issue.path) {
    if (typeof seg === 'number') out += `[${seg}]`
    else out += out ? `.${seg}` : seg
  }
  return out || '(根)'
}

/**
 * 建 schema。显示文字的清洗要往外报警告，所以每次解析新建一份，闭包里收集。
 */
function buildSchema(note: (path: string, raw: string, clean: string) => void) {
  /** 显示文字：清洗 + 限长；清洗改了内容就记一条（安装对话框会显示） */
  const text = (max: number, label: string) =>
    z
      .string()
      .max(max * 4, { message: `太长了（最多 ${max} 个字）` })
      .transform((value, ctx) => {
        const result = sanitizeText(value, max)
        if (!result.text) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: `${label}不能为空（或只剩看不见的字符）` })
          return z.NEVER
        }
        note(ctx.path.map(String).join('.'), value, result.text)
        return result.text
      })

  const localId = z.string().regex(LOCAL_ID_RE, { message: 'id 只能用小写字母、数字、- 和 _，以字母或数字开头，最长 40 个字符' })
  const paramKey = z.string().regex(PARAM_KEY_RE, { message: '参数 key 只能用字母、数字和 _，以字母开头，最长 32 个字符（着色器里对应 u_<key>）' })
  const url = z
    .string()
    .max(300)
    .url({ message: '必须是完整的网址' })
    .refine((value) => /^https?:\/\//i.test(value), { message: '只能是 http(s) 网址' })

  const rangeParam = z.object({
    key: paramKey,
    label: text(24, '参数名'),
    type: z.literal('range'),
    default: z.number().finite(),
    min: z.number().finite().optional(),
    max: z.number().finite().optional(),
    step: z.number().finite().positive().optional(),
    unit: text(8, '单位').optional()
  })
  const colorParam = z.object({
    key: paramKey,
    label: text(24, '参数名'),
    type: z.literal('color'),
    default: z.string().regex(HEX_COLOR_RE, { message: '颜色要写成 #rrggbb' })
  })
  const toggleParam = z.object({
    key: paramKey,
    label: text(24, '参数名'),
    type: z.literal('toggle'),
    default: z.boolean()
  })
  const selectParam = z.object({
    key: paramKey,
    label: text(24, '参数名'),
    type: z.literal('select'),
    default: z.string(),
    options: z
      .array(z.object({ value: z.string().regex(OPTION_VALUE_RE, { message: '选项值只能用字母、数字、- 和 _' }), label: text(24, '选项名') }))
      .min(2)
      .max(32)
  })
  // discriminatedUnion 只接受普通 object：跨字段的检查放在外面这一层
  const shaderParam = z.discriminatedUnion('type', [rangeParam, colorParam, toggleParam, selectParam]).superRefine((value, ctx) => {
    if (value.type === 'range' && value.min !== undefined && value.max !== undefined && value.min >= value.max) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'min 必须小于 max' })
    }
    if (value.type === 'select') {
      if (!value.options.some((option) => option.value === value.default)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'default 必须是 options 里的某个 value' })
      }
      if (new Set(value.options.map((option) => option.value)).size !== value.options.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'options 里的 value 重复了' })
      }
    }
  })

  const uniqueKeys = (params: Array<{ key: string }>, ctx: z.RefinementCtx): void => {
    const seen = new Set<string>()
    for (const param of params) {
      if (seen.has(param.key)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: `参数 key「${param.key}」重复了` })
      seen.add(param.key)
    }
  }

  const effect = z.object({
    id: localId,
    name: text(40, '效果名'),
    description: text(120, '说明').optional(),
    category: z.enum(PLUGIN_EFFECT_CATEGORIES).default('filter'),
    shader: relPath(['.frag', '.glsl']),
    durationFrames: z.number().int().min(1).max(36_000).optional(),
    params: z.array(shaderParam).max(PLUGIN_LIMITS.params).default([]).superRefine(uniqueKeys)
  })

  const lut = z.object({
    id: localId,
    name: text(40, 'LUT 名'),
    description: text(120, '说明').optional(),
    file: relPath(['.cube']),
    category: z.enum(PLUGIN_LUT_CATEGORIES).default('color')
  })

  const transition = z.object({
    id: localId,
    name: text(40, '转场名'),
    description: text(120, '说明').optional(),
    shader: relPath(['.glsl', '.frag']),
    durationFrames: z.number().int().min(1).max(600).optional()
  })

  const command = z
    .object({
      id: localId,
      title: text(24, '命令名'),
      summary: text(120, '命令简介'),
      /** 参数表（JSON Schema 子集，见 commandParams.ts） */
      params: z.unknown().optional(),
      /** 开放给内置 AI / MCP（用户还能在插件管理器里逐条关掉） */
      ai: z.boolean().default(true),
      /** 放进顶部「插件」菜单 */
      menu: z.boolean().default(true)
    })
    .transform((value, ctx) => {
      // 参数表的报错挂在命令这一级：路径写成 contributes.commands[0]：params.properties.x.type：…
      const parsed = parseCommandParams(value.params, 'params')
      for (const message of parsed.errors) ctx.addIssue({ code: z.ZodIssueCode.custom, message })
      const at = ctx.path.map(String).join('.')
      for (const item of parsed.texts) note(`${at}.${item.path}`, item.raw, item.clean)
      return { ...value, params: parsed.schema }
    })

  const panel = z.object({
    id: localId,
    title: text(24, '面板名'),
    page: relPath(['.html'])
  })

  /**
   * 剪辑风格：挂在某个插件技能下面，出现在「技能 → 效果预览」里（样片 + 「用这个风格」）。
   * 用户点「用这个风格」后，AI 按 recipe 配方做；写了 command 的，导出前这个命令必须真正跑过一次（风格闸门）。
   */
  const style = z.object({
    id: localId,
    name: text(24, '风格名'),
    description: text(120, '风格说明'),
    /** 插件技能名（skills 目录里那份技能的 name） */
    skill: z.string().max(40).regex(SKILL_NAME_RE, { message: '技能名只能用小写字母、数字和单个短横线' }),
    /** 编排命令：风格本身交给它做（contributes.commands 里的 id） */
    command: localId.optional(),
    /** 配方（Markdown）：AI 按它做这个风格 */
    recipe: relPath(['.md']).optional(),
    /** 样片（5–9 秒，横屏 16:9）和海报 */
    preview: relPath(['.webm', '.mp4']).optional(),
    poster: relPath(['.jpg', '.jpeg', '.png', '.webp']).optional(),
    /** 预览窗口里的分组小标题 */
    group: text(16, '分组名').optional()
  })

  const permission = z.string().refine(
    (value) =>
      (PLUGIN_PERMISSIONS as readonly string[]).includes(value) || (value.startsWith('net:') && DOMAIN_RE.test(value.slice(4).toLowerCase())),
    { message: `未知权限。可用：${PLUGIN_PERMISSIONS.join('、')}、net:<域名>` }
  )

  return z.object({
    id: z.string().max(80).regex(PLUGIN_ID_RE, { message: '插件 id 要用反向域名，例如 com.example.film-look（小写，至少两段）' }),
    name: text(40, '插件名'),
    version: z.string().max(40).regex(SEMVER_RE, { message: '版本号要写成 1.2.3' }),
    apiVersion: z.number().int(),
    app: z.string().max(40).optional(),
    description: text(200, '插件说明').optional(),
    author: z.object({ name: text(60, '作者名'), url: url.optional() }),
    homepage: url.optional(),
    support: url.optional(),
    license: text(40, '许可证').optional(),
    updateUrl: url.refine((value) => /^https:\/\//i.test(value), { message: '更新地址必须是 https' }).optional(),
    contributes: z
      .object({
        effects: z.array(effect).max(PLUGIN_LIMITS.effects).default([]),
        luts: z.array(lut).max(PLUGIN_LIMITS.luts).default([]),
        transitions: z.array(transition).max(100).default([]),
        content: z.object({ docs: relPath([]).optional(), skills: relPath([]).optional() }).default({}),
        commands: z.array(command).max(100).default([]),
        panels: z.array(panel).max(20).default([]),
        styles: z.array(style).max(100).default([])
      })
      .default({}),
    main: relPath(['.js', '.mjs']).optional(),
    permissions: z.array(permission).max(20).default([])
  })
}

export type PluginManifest = z.output<ReturnType<typeof buildSchema>>
export type PluginEffectManifest = PluginManifest['contributes']['effects'][number]
export type PluginShaderParam = PluginEffectManifest['params'][number]
export type PluginLutManifest = PluginManifest['contributes']['luts'][number]
export type PluginTransitionManifest = PluginManifest['contributes']['transitions'][number]
export type PluginCommandManifest = PluginManifest['contributes']['commands'][number]
export type PluginPanelManifest = PluginManifest['contributes']['panels'][number]
export type PluginStyleManifest = PluginManifest['contributes']['styles'][number]

const TOP_LEVEL_KEYS = new Set([
  '$schema',
  'id',
  'name',
  'version',
  'apiVersion',
  'app',
  'description',
  'author',
  'homepage',
  'support',
  'license',
  'updateUrl',
  'contributes',
  'main',
  'permissions'
])

/** 显示文字的字段名（检查注入特征用），按 schema 路径的末段判断 */
const DISPLAY_FIELDS = new Set(['name', 'description', 'label', 'title', 'summary', 'unit', 'license'])

/**
 * 校验并规范化一份 plugin.json（已经 JSON.parse 过的对象）。
 */
export function parsePluginManifest(raw: unknown, options: ManifestParseOptions = {}): ManifestParseResult {
  const errors: string[] = []
  const warnings: string[] = []
  const injectionHints: string[] = []
  const aiFlagged: string[] = []
  const notes: Array<{ path: string; raw: string; clean: string }> = []

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['plugin.json 必须是一个 JSON 对象'], warnings, injectionHints, aiFlagged }
  }
  for (const key of Object.keys(raw as Record<string, unknown>)) {
    if (!TOP_LEVEL_KEYS.has(key)) warnings.push(`未知字段「${key}」，已忽略`)
  }

  const schema = buildSchema((path, value, clean) => notes.push({ path, raw: value, clean }))
  const parsed = schema.safeParse(raw, { errorMap })
  if (!parsed.success) {
    for (const issue of parsed.error.issues) errors.push(`${issuePath(issue)}：${issue.message}`)
    return { ok: false, errors, warnings, injectionHints, aiFlagged }
  }
  const manifest = parsed.data
  const { effects, luts, transitions, commands, panels, content, styles } = manifest.contributes

  // 显示文字：清洗改了内容的、像是给 AI 下指令的，都记下来
  const flagged = new Set<string>()
  for (const item of notes) {
    const field = item.path.split('.').pop() ?? ''
    if (item.raw.trim() !== item.clean) warnings.push(`${item.path}：去掉了不可见字符 / 标签或截断了过长的文字`)
    if (!DISPLAY_FIELDS.has(field) && !field.startsWith('enum[')) continue
    const hints = findInjectionHints(item.raw)
    for (const hint of hints) injectionHints.push(`${item.path}「${item.clean}」：${hint}`)
    if (!hints.length) continue
    // 插件名会拼进每个工具的描述：插件名命中 = 所有命令都算
    if (item.path === 'name') commands.forEach((command) => flagged.add(command.id))
    const hit = /^contributes\.commands\.(\d+)\./.exec(item.path)
    if (hit && commands[Number(hit[1])]) flagged.add(commands[Number(hit[1])].id)
    // 风格名 / 说明会进「用这个风格」那一行和给 AI 的风格约束：它绑定的编排命令一起默认不开放
    const styleHit = /^contributes\.styles\.(\d+)\./.exec(item.path)
    const boundCommand = styleHit ? styles[Number(styleHit[1])]?.command : undefined
    if (boundCommand) flagged.add(boundCommand)
  }
  aiFlagged.push(...flagged)

  if (!SUPPORTED_API_VERSIONS.includes(manifest.apiVersion)) {
    errors.push(
      manifest.apiVersion > PLUGIN_API_VERSION
        ? `apiVersion ${manifest.apiVersion} 比软件支持的新（软件支持 ${SUPPORTED_API_VERSIONS.join(' / ')}），请更新软件`
        : `apiVersion ${manifest.apiVersion} 已经不再支持（软件支持 ${SUPPORTED_API_VERSIONS.join(' / ')}）`
    )
  }

  if (manifest.app) {
    const required = /^>=\s*(\d+\.\d+\.\d+)$/.exec(manifest.app.trim())
    if (!required) warnings.push(`app「${manifest.app}」：目前只认 >=x.y.z 的写法，已忽略`)
    else if (options.appVersion && compareSemver(options.appVersion, required[1]) < 0) {
      errors.push(`这个插件需要软件 ${required[1]} 或更新的版本（当前 ${options.appVersion}）`)
    }
  }

  const ids = new Map<string, string>()
  for (const [kind, list] of [
    ['effects', effects],
    ['luts', luts]
  ] as const) {
    list.forEach((item, index) => {
      const other = ids.get(item.id)
      if (other) errors.push(`contributes.${kind}[${index}].id「${item.id}」和 ${other} 重复（效果和 LUT 共用一个 id 空间）`)
      else ids.set(item.id, `contributes.${kind}[${index}]`)
    })
  }
  const uniqueIn = (kind: string, list: ReadonlyArray<{ id: string }>, key: (id: string) => string = (id) => id, why = ''): void => {
    const seen = new Map<string, number>()
    list.forEach((item, index) => {
      const k = key(item.id)
      const other = seen.get(k)
      if (other !== undefined) errors.push(`contributes.${kind}[${index}].id「${item.id}」和 contributes.${kind}[${other}] 重复${why}`)
      else seen.set(k, index)
    })
  }
  uniqueIn('transitions', transitions)
  uniqueIn('panels', panels)
  uniqueIn('styles', styles)
  const commandIds = new Set(commands.map((command) => command.id))
  styles.forEach((item, index) => {
    if (item.command && !commandIds.has(item.command)) {
      errors.push(`contributes.styles[${index}].command「${item.command}」不在 contributes.commands 里`)
    } else if (item.command && commands.find((command) => command.id === item.command)?.ai === false) {
      warnings.push(`contributes.styles[${index}]：绑定的命令「${item.command}」写了 ai:false，AI 调不到它，这个风格只能按配方手做`)
    }
    if (!item.recipe && !item.command) warnings.push(`contributes.styles[${index}]「${item.name}」既没有 recipe 也没有 command：AI 只能凭一句说明去做`)
    if (!item.preview) warnings.push(`contributes.styles[${index}]「${item.name}」没有 preview 样片：效果预览里只显示占位框`)
  })
  if (styles.length && !content.skills) errors.push('contributes.styles：风格挂在插件技能下面，要写 contributes.content.skills')
  // 工具名里 - 换成 _：a-b 和 a_b 会变成同一个工具名
  uniqueIn('commands', commands, commandToolSegment, '（工具名里 - 和 _ 算同一个字符）')

  if (!effects.length && !luts.length && !content.docs && !transitions.length && !commands.length && !panels.length && !content.skills && !styles.length) {
    warnings.push('这个插件什么都没提供（contributes 是空的）')
  }
  // 脚本插件：命令由 main 脚本注册；面板要声明 ui.panel 权限
  if (commands.length && !manifest.main) errors.push('contributes.commands：命令由 main 脚本注册（kb.commands.register），要写 main')
  if (panels.length && !manifest.permissions.includes('ui.panel')) errors.push('contributes.panels：提供面板要在 permissions 里声明 ui.panel')
  if (manifest.main && !commands.length && !panels.length) warnings.push('写了 main 但没有 commands / panels：main 脚本只在用到命令或面板时才会启动')

  return { ok: errors.length === 0, manifest, errors, warnings, injectionHints, aiFlagged }
}

export type ShaderLintResult = { errors: string[]; warnings: string[] }

/**
 * 不编译着色器也能查出来的问题（命令行工具用；软件里还会真正编译一遍）：
 * 重复声明宿主提供的 uniform、重复定义公共头里的函数、自己写了 #version / precision / main 之外的入口。
 */
export function lintPluginShader(source: string): ShaderLintResult {
  const errors: string[] = []
  const warnings: string[] = []
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  if (/^\s*#version\b/m.test(code)) errors.push('不要写 #version：宿主会在前面拼上 #version 300 es 和公共头')
  for (const name of HOST_UNIFORMS) {
    if (new RegExp(`\\buniform\\s+\\w+\\s+(\\w+\\s+)?${name}\\b`).test(code)) errors.push(`uniform ${name} 由宿主提供，不要再声明`)
  }
  for (const name of HOST_GLSL_FUNCTIONS) {
    if (new RegExp(`\\b(float|vec2|vec3|vec4|int|bool)\\s+${name}\\s*\\(`).test(code)) {
      warnings.push(`公共头里已经有函数 ${name}，同名同参数会编译失败（换个名字，或直接用公共头里的）`)
    }
  }
  if (/\bout\s+vec4\s+fragColor\b/.test(code)) errors.push('不要声明 out vec4 fragColor：宿主已经声明了，直接给 fragColor 赋值')
  if (!/\bvoid\s+main\s*\(\s*\)/.test(code)) errors.push('缺少 void main()')
  return { errors, warnings }
}
