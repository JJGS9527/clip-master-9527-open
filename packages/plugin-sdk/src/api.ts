/**
 * 脚本插件里的全局对象 `kb` 的类型（API v1）。
 *
 * 插件脚本跑在软件的沙箱 iframe 里：没有 Node，没有 `window.desktop`，不能联网（只能用 kb.net.fetch 访问声明过的域名），
 * 也不能加载插件目录以外的任何东西。所有能力都通过 `kb` 调宿主，宿主按 plugin.json 的 permissions 检查。
 *
 * 用 TypeScript 写插件时：
 *   /// <reference types="@kb/plugin-sdk/kb" />    （或者 import type { KbApi } from '@kb/plugin-sdk' 后自己 declare）
 */

/** 谁触发的这次命令：用户（菜单 / 面板）、内置 AI、外部 Agent（MCP） */
export type KbCaller = 'user' | 'ai' | 'mcp'

export type KbFileFilter = { name: string; extensions: string[] }

/** 软件工具的说明（就是内置 AI 用的那一套，按插件权限过滤过） */
export type KbToolInfo = {
  name: string
  description: string
  parameters: Record<string, unknown>
  /** 只读工具：不改工程、不出本机 */
  readOnly: boolean
  /** 调这个工具要哪项权限 */
  permission: 'project.read' | 'tools.edit' | 'tools.openWorld'
}

/** 工具的返回值：软件工具返回的 JSON 原样交回（ok:false = 没做成，message 是原因） */
export type KbToolResult = { ok: boolean; message?: string;[key: string]: unknown }

export type KbCommandContext = {
  caller: KbCaller
  commandId: string
}

export type KbCommandHandler = (
  args: Record<string, unknown>,
  ctx: KbCommandContext
) => Promise<Record<string, unknown> | void> | Record<string, unknown> | void

/** 工程快照（结构同软件的工程文件 .jjgs9527，字段见 @kb/project-schema）。这里只列常用字段 */
export type KbClip = {
  [key: string]: unknown
  id: string
  assetId: string
  trackId: string
  /** 片段在时间线上的起始帧 */
  startFrame: number
  /** 素材里的入点 / 出点（帧，变速前） */
  inFrame: number
  outFrame: number
}

export type KbTimeline = {
  [key: string]: unknown
  id: string
  name: string
  clips: KbClip[]
  tracks: Array<{ [key: string]: unknown; id: string; kind: string; name?: string }>
}

export type KbProject = {
  [key: string]: unknown
  name: string
  fps: number
  width: number
  height: number
  activeTimelineId: string
  timelines: KbTimeline[]
  assets: Array<{ [key: string]: unknown; id: string; kind: string; name: string }>
}

export interface KbApi {
  plugin: {
    id: string
    version: string
    apiVersion: number
    /** main = 后台脚本；panel = 面板页面 */
    role: 'main' | 'panel'
    panelId?: string
  }

  /** 写进软件的应用日志（帮助 → 打开预览日志，分类 plugin） */
  log(level: 'info' | 'warn' | 'error', message: string, data?: unknown): void

  /** 本插件的版式描述 / 文档（contributes.content.docs） */
  docs: {
    /**
     * 文档在软件里的 id（`p<短码>-<文档 id>`）：交给 add_motion 的 motionId、add_sticker 的 stickerId、add_effect 的 effectId。
     * 例：kb.tools.call('add_motion', { motionId: kb.docs.id('keyword-card'), clipId, startOffsetSeconds: 2, params: { title: '重点' } })
     */
    id(docId: string): string
  }

  project: {
    /** 当前工程的只读快照（要 project.read 权限） */
    get(): Promise<KbProject>
    /** 工程变了（合并成每 300 毫秒最多一次）。返回取消订阅的函数（要 project.read 权限） */
    onChange(listener: () => void): () => void
  }

  tools: {
    /** 能调的软件工具（按权限过滤；不含任何插件的工具） */
    list(): Promise<KbToolInfo[]>
    /**
     * 调一个软件工具。改工程的工具一次调用 = 一步撤销，标签「插件 · 插件名 · 工具名」；
     * 联网 / 花钱 / 导出这类工具每次都要用户在软件里点同意。
     */
    call(name: string, args?: Record<string, unknown>): Promise<KbToolResult>
  }

  /** 把 run 里的多次 tools.call 合成一步撤销。整组最多 60 秒，超时宿主自动关组 */
  edit<T>(label: string, run: () => Promise<T>): Promise<T>

  commands: {
    /**
     * 注册 plugin.json 里声明过的命令（只能在 main 脚本里注册）。
     * args 已经按清单里的 params 校验过、补好了默认值。返回的对象交给调用方（AI 调用时作为工具结果）。
     */
    register(id: string, handler: KbCommandHandler): void
    /** 运行本插件的一个命令（面板按钮用；算用户触发） */
    run(id: string, args?: Record<string, unknown>): Promise<Record<string, unknown> | null>
  }

  ui: {
    /** 状态栏提示 */
    toast(message: string, kind?: 'info' | 'warn' | 'error'): void
    /** 软件原生确认框，用户点「确定」返回 true */
    confirm(message: string, detail?: string): Promise<boolean>
    /** 打开本插件的一个面板（要 ui.panel 权限） */
    openPanel(panelId: string): void
  }

  files: {
    /** 弹系统对话框让用户挑一个文件读进来（要 files.dialog 权限；最大 100 MB） */
    open(options?: { title?: string; filters?: KbFileFilter[] }): Promise<{ name: string; data: ArrayBuffer } | null>
    /** 弹系统对话框让用户选保存位置（要 files.dialog 权限）。用户取消返回 false */
    saveAs(data: ArrayBuffer | Uint8Array | string, options: { defaultName: string; title?: string; filters?: KbFileFilter[] }): Promise<boolean>
  }

  /** 插件私有的键值存储（JSON 值，整份最大 1 MB）。set(key, undefined) = 删除 */
  storage: {
    get(key: string): Promise<unknown>
    set(key: string, value: unknown): Promise<void>
  }

  /** 插件私有的加密存储（系统钥匙串加密），放登录令牌这类东西。set(key, null) = 删除 */
  secrets: {
    get(key: string): Promise<string | null>
    set(key: string, value: string | null): Promise<void>
  }

  net: {
    /**
     * 只能访问 permissions 里声明过的 net:<域名>（https，重定向也按白名单查）。
     * 请求体最大 10 MB，响应最大 20 MB，30 秒超时。返回标准的 Response。
     */
    fetch(url: string, init?: { method?: string; headers?: Record<string, string>; body?: string | ArrayBuffer | Uint8Array }): Promise<Response>
  }
}
