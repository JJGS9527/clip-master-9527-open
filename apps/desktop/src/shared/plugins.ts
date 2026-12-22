/**
 * 插件管理在主进程和渲染进程之间传的数据（主进程实现见 main/pluginFiles.ts，渲染进程见 renderer/src/lib/plugins.ts）。
 */

import type { PluginManifest } from '@kb/plugin-sdk'

/**
 * 插件从哪来：
 * - installed：用户从 .kbplugin 装的（userData\plugins）；
 * - dev：开发目录；
 * - bundled：随软件自带（安装版在 resources\plugins，开发版读仓库的 plugins 目录），不能卸载、可以停用。
 */
export type PluginSource = 'installed' | 'dev' | 'bundled'

export type PluginEntry = {
  /** 唯一键：installed:<插件 id>、bundled:<插件 id> 或 dev:<目录>（读文件时用它定位插件） */
  key: string
  /** 清单里的 id；清单坏了时是目录名 */
  id: string
  source: PluginSource
  dir: string
  enabled: boolean
  /** 清单校验通过才有 */
  manifest: PluginManifest | null
  errors: string[]
  warnings: string[]
  /** 像是给 AI 下指令的文字 */
  injectionHints: string[]
  /** contributes.content.docs 目录里的 json（相对插件目录的路径） */
  docs: string[]
  /** 安装时记下的：插件包的 SHA-256、安装时间、原文件名 */
  sha256?: string
  installedAt?: string
  sourceName?: string
  /** 同 id 的另一份在用（开发目录优先；自带和安装的取版本高的），这一份不加载 */
  shadowed?: boolean
  /** 是被哪一种来源的同 id 插件盖住的 */
  shadowedBy?: PluginSource
  /** contributes.content.skills 里的技能文件（相对插件目录的路径）：<目录>/<名字>.md 或 <目录>/<名字>/SKILL.md */
  skills: string[]
  /** 目录式技能的引用文档：<目录>/<名字>/references/*.md（相对插件目录） */
  skillRefs: string[]
  /** contributes.styles 的样片 / 海报（绝对路径，主进程已放行给预览窗口播）；文件不在就不给 */
  styleMedia: Array<{ id: string; video?: string; poster?: string }>
  /**
   * 版式描述里引用的插件图片：版式里写的相对路径 → 绝对路径（主进程查过在插件目录里、是图片，并且只放行这几个文件）。
   * 渲染进程装载版式时把相对路径换成绝对路径（见 renderer/src/lib/plugins.ts）
   */
  docImages: Record<string, string>
  /** 版式描述各自的问题（图片找不到、写了本机绝对路径…）：文档相对路径 → 错误。有问题的那一份不装载，别的照常 */
  docIssues: Record<string, string[]>
  /** 清单里有注入特征的命令 id：默认不开放给 AI（见 PluginPrefs.ai） */
  aiFlagged: string[]
  /** updateUrl 查到了更新的版本（只提示，不下载） */
  update?: PluginUpdateInfo
}

export type PluginUpdateInfo = {
  version: string
  /** 下载页 / 插件包地址（https） */
  url: string
  notes?: string
  checkedAt: string
}

/**
 * 用户在插件管理器里的选择（存在 plugin-settings.json）：
 * - ai：`<插件 id>/<命令 id>` → 是否开放给内置 AI / MCP。没记录的按清单（ai 字段 + 注入特征）定；
 * - pinned：设为「常驻」的插件 id（它的工具每轮都发给内置 AI，不用先 search_tools）；
 * - skills：用户看过全文、手动启用的插件技能 `<插件 id>/<技能名>`。
 */
export type PluginPrefs = {
  ai: Record<string, boolean>
  pinned: string[]
  skills: string[]
}

export type PluginPrefKind = 'ai' | 'pinned' | 'skill'

export type PluginListResult = {
  /** 已安装插件所在的目录 */
  root: string
  plugins: PluginEntry[]
  prefs: PluginPrefs
}

/** 插件 kb.net.fetch 的请求（渲染进程 → 主进程；权限和域名白名单在主进程查） */
export type PluginNetRequest = {
  url: string
  method?: string
  headers?: Record<string, string>
  body?: string | ArrayBuffer | Uint8Array
}

export type PluginNetResult = {
  ok: boolean
  message: string
  status?: number
  statusText?: string
  headers?: Array<[string, string]>
  body?: Uint8Array
  /** 跟随重定向之后的最终地址 */
  url?: string
}

export type PluginFileFilter = { name: string; extensions: string[] }

export type PluginOpenFileResult = { ok: boolean; message: string; canceled?: boolean; name?: string; data?: Uint8Array }

/** 插件命令开放给 MCP 时的工具说明（渲染进程生成好推给主进程，见 shared/mcp.ts 的 setMcpExtraTools） */
export type PluginAiToolsPush = Array<{
  name: string
  description: string
  inputSchema: Record<string, unknown>
  annotations: { title?: string; readOnlyHint?: boolean; destructiveHint?: boolean; openWorldHint?: boolean }
}>

export type PluginInspectResult = {
  ok: boolean
  message: string
  canceled?: boolean
  /** 暂存的安装包（确认后用它安装，取消就删掉） */
  stagingId?: string
  sourcePath?: string
  sha256?: string
  sizeBytes?: number
  fileCount?: number
  manifest?: PluginManifest
  errors: string[]
  warnings: string[]
  injectionHints: string[]
  /** 有注入特征的命令 id（默认不开放给 AI） */
  aiFlagged: string[]
  /** 已经装了同 id 的插件 */
  existing?: {
    version: string
    author: string
    homepage?: string
    /** 作者名或主页和已装的不一样：可能不是同一个开发者 */
    identityChanged: boolean
    /** 已装版本声明的权限（界面对比新版本多要了哪些） */
    permissions: string[]
  }
}

export type PluginActionResult = { ok: boolean; message: string }

/** 主进程 → 所有窗口：插件装了 / 卸了 / 开关了 / 开发目录里的文件改了，渲染进程要重新加载 */
export const PLUGINS_CHANGED_CHANNEL = 'plugins:changed'

/** 渲染进程能读的插件文件类型（着色器、LUT、文档、技能） */
export const PLUGIN_READABLE_EXTS = ['.frag', '.glsl', '.cube', '.json', '.md'] as const

/** 脚本插件的页面协议：kb-plugin://<插件 id>/<相对路径>（见 main/pluginHost.ts） */
export const PLUGIN_SCHEME = 'kb-plugin'

/** 后台脚本的宿主页（协议生成，加载运行时和 main 脚本） */
export const PLUGIN_HOST_PAGE = '__kb/host.html'

export function pluginPageUrl(pluginId: string, rel: string): string {
  return `${PLUGIN_SCHEME}://${pluginId}/${rel.split('/').map(encodeURIComponent).join('/')}`
}
