/**
 * MetaHuman 主播（make_metahuman_talk）：剪辑高手 ↔ 虚幻引擎「数字人演播室」插件的本机出片接口。
 *
 * UE 插件开了本机接口后，把 { enabled, url, token } 写在 %LOCALAPPDATA%\DigitalHumanStudio\connection.json，
 * 主进程读它、带令牌调 http://127.0.0.1:<端口>/dhs/v1/...（见 main/metahumanService.ts）。
 */
export const METAHUMAN_SHOTS = ['close', 'upper', 'full'] as const
export type MetahumanShot = (typeof METAHUMAN_SHOTS)[number]

export const METAHUMAN_BODY_MOTIONS = ['talk', 'idle', 'idle_loop', 'none'] as const
export type MetahumanBodyMotion = (typeof METAHUMAN_BODY_MOTIONS)[number]
export type MetahumanCharacter = { name: string; path: string }

export type MetahumanStatus = {
  ok: boolean
  message: string
  /** UE 本机接口地址（连上了才有） */
  url?: string
  engineVersion?: string
  project?: string
  activeJobs?: number
}

export type MetahumanTalkRequest = {
  audioPath: string
  /** MetaHuman 蓝图路径（/characters 返回的 path） */
  character: string
  shot: MetahumanShot
  width: number
  height: number
  fps: number
  outputDir?: string
  outputName?: string
  /** 带背景版的背景色 #RRGGBB */
  backgroundColor?: string
  /** 带背景版的背景图（本机路径） */
  backgroundImage?: string
  /** auto / neutral / happiness / sadness / anger / surprise … */
  mood?: string
  moodIntensity?: number
  /** 身体动作：talk 讲话手势（默认，按配音节奏生成）/ idle 只有待机 / idle_loop 另一套待机 / none 不加（A 字姿势） */
  bodyMotion?: MetahumanBodyMotion
}

export type MetahumanJob = {
  ok: boolean
  jobId: string
  /** queued / preparing / animating / rendering / encoding / done / failed / cancelled */
  state: string
  progress: number
  message: string
  videoPath: string
  alphaVideoPath: string
  durationSeconds: number
  finished: boolean
}

export type MetahumanSubmitResult = { ok: true; job: MetahumanJob } | { ok: false; message: string }

// ── 实验功能「MetaHuman 数字人主播」：把随包的「数字人演播室」插件装进虚幻引擎（main/metahumanInstall.ts） ──
/** 找到的一个虚幻引擎 */
export type MetahumanEngine = {
  /** 引擎根目录（下面有 Engine\Binaries\Win64\UnrealEditor.exe） */
  root: string
  /** 5.8 这种 */
  version: string
  /** 哪里找到的：launcher（Epic 启动器）/ registry（源码版注册）/ picked（自己选的） */
  from: 'launcher' | 'registry' | 'picked'
  /** 引擎里装的插件版本（没装为空） */
  installedVersion: string
  /** 装的是不是随软件带的这一份（按内容指纹比） */
  upToDate: boolean
  /** 随包插件是给这个版本编的（预编译只适配一个引擎版本） */
  compatible: boolean
}
export type MetahumanSetupStatus = {
  /** 随包插件在不在（开发版要先跑 packaging/stage-dhs.mjs） */
  bundled: boolean
  bundledVersion: string
  /** 随包插件是给哪个引擎版本编的，如 5.8 */
  bundledEngine: string
  engines: MetahumanEngine[]
  /** 虚幻编辑器在运行（装插件前要关） */
  editorRunning: boolean
  message: string
}
export type MetahumanInstallTarget = { kind: 'engine'; root: string } | { kind: 'project'; uproject: string }
export type MetahumanInstallResult = { ok: boolean; message: string; target?: string; elevated?: boolean }