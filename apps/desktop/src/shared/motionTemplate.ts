/**
 * MotionGit .motion 模板（https://motiongit.com/spec）在本软件里的数据形状，主进程和渲染进程共用。
 *
 * 两种包：
 * - personal：官网下载的「个人包」（packageProfile = personal-download-v1）：外层带签名、下载者自己的 Key 和随包官方助手
 *   assistant/motion.mjs，所有操作都交给这个助手（它负责验签、只读解开模板核心、按模板声明的运行方式执行）；
 * - author：作者包 / GitHub 源码包（根目录 motion.json 直接写着 runtime.entry）：解开后直接按入口跑。
 * 运行要 Node.js 22+（随软件带一份，见 main/motionTemplates.ts）、FFmpeg / ffprobe、本机的 Chrome / Edge。
 */

export type MotionPackageKind = 'personal' | 'author'

export type MotionTemplateInfo = {
  /** 本软件里的模板键（模板 id + 版本，安装目录名） */
  key: string
  kind: MotionPackageKind
  /** 模板 id（template.id / 文件名里的英文名） */
  templateId: string
  name: string
  version: string
  /** 运行方式：film-kit/1、html-canvas/1、native-python-node/1、adu-authored-unit/1…；个人包在解开前只知道外层的 motiongit-host/1 */
  profile: string
  /** 个人包的核心是 open（可离线解开）还是 protected（要联网用下载者的 Key 解锁） */
  protection: 'open' | 'protected' | 'none'
  /** 原包大小（字节） */
  bytes: number
  /** 原包 SHA-256 */
  sha256: string
  /** 导入时间 */
  installedAt: string
  /** 00-START-HERE.md 的正文（给 AI 的第一份说明，截到 6000 字） */
  startHere: string
  /** 随包官方助手的版本（个人包） */
  helperVersion?: string
  /** 作者包：入口文件（相对包根目录） */
  entry?: string
}

export type MotionInspectResult =
  | { ok: true; info: MotionTemplateInfo; warnings: string[] }
  | { ok: false; message: string }

export type MotionRunRequest = {
  /** 模板键（MotionTemplateInfo.key） */
  key: string
  /**
   * 操作：
   * - start / read / contract：只读（个人包交给助手；作者包 read 直接读解开的文件）；
   * - new：新建一个制作实例（可写目录），返回 instance；
   * - 其余（doctor / compose / check-params / plan / prepare / preview / render / setup / help…）：在实例里执行模板的运行脚本。
   */
  operation: string
  /** 实例 id（new 返回的），除 start / read / contract / new / doctor / help 外都要 */
  instance?: string
  /** 传给模板运行脚本的参数（只许实例内的相对路径，不许绝对路径和 ..） */
  args?: string[]
  /** 允许联网（加密包第一次解锁、setup 装依赖、检查更新）；默认离线 */
  allowNetwork?: boolean
  /** 进度事件里带的 id（渲染进程订阅 motion:progress 时认它） */
  runId?: string
}

export type MotionRunResult = {
  ok: boolean
  message: string
  /** 退出码 */
  code: number | null
  /** 标准输出（JSON 就解析好；太长截断） */
  output?: unknown
  /** 标准错误最后一段 */
  stderr?: string
  /** new 返回的实例 id 和目录 */
  instance?: string
  instanceDir?: string
  /** preview 出的联系表（JPEG base64，给模型看图） */
  contactSheet?: string
  /** render 出的成片（绝对路径） */
  video?: string
  ms: number
}

export type MotionProgress = { runId: string; line: string }

/** 往实例里写文件（film.json、字幕、参数） */
export type MotionWriteRequest = { key: string; instance: string; path: string; content: string }

/** 把一个媒体文件放进实例（口播视频、配乐、图片、录屏） */
export type MotionStageRequest = { key: string; instance: string; source: string; dest: string }

export type MotionFileResult = { ok: boolean; message: string; path?: string; bytes?: number }
