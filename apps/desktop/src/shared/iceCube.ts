/**
 * 实验功能「方块人口播」（接 Blender 的 Ice Cube 插件）：渲染进程和主进程之间传的东西。
 *
 * 配音（TTS）和词级时间（转写）都由剪辑软件自己做好再交过来；主进程只管：
 * （插件随包带着，没装进 Blender 就自动装）→ Python（默认 Blender 自带的）跑插件的表演规划（表情 / 手势 / 口型 / 运镜）→ 后台 Blender 搭场景 → 分段渲染 PNG → FFmpeg 合成 MP4。
 */

export type IceCubeWord = { word: string; startMs: number; endMs: number }

export type IceCubeRenderRequest = {
  /** 任务 id（取消用） */
  id: string
  /** 配音文件（任意格式，主进程转成 48k 16bit 单声道 WAV） */
  audioPath: string
  /** 配音文案 */
  text: string
  /** 音频内的词级时间 */
  words: IceCubeWord[]
  /** landscape 横屏 / portrait 竖屏 / square 方形 */
  orientation?: 'landscape' | 'portrait' | 'square'
  /** 出片分辨率 [宽, 高]，不给按画面方向取 1080p */
  resolution?: [number, number]
  fps?: number
  gender?: 'male' | 'female'
  posture?: 'stand' | 'sit'
  /** 运镜：fixed 固定机位 / calm 稳重 / dynamic 动感 / vlog */
  camera?: 'fixed' | 'calm' | 'dynamic' | 'vlog'
  /** 固定机位的景别：closeup 面部特写 / close 近景（胸以上）/ medium 中景（腰以上）/ medium_wide 中远景（膝以上）/ wide 全景（全身） */
  shot?: string
  /** 构图微调（所有镜头）：zoom 远近倍数（>1 推近）、offsetX / offsetY 画框左右 / 上下平移（占画面，-0.4..0.4）、tilt 俯仰角（度，正 = 俯拍） */
  framing?: { zoom?: number; offsetX?: number; offsetY?: number; tilt?: number }
  /** 口型幅度（0.2–1.5，默认 0.55：正常说话；1 = 插件原来的卡通大嘴）。同时缩开口和嘴宽 */
  mouthScale?: number
  /** 透明背景：不渲背景板和地面，出 VP9 透明 WebM（叠到别的画面上用） */
  transparent?: boolean
  /** 皮肤（Minecraft 64×64 PNG） */
  skin?: string
  /** 背景主色 / 辅色（#rrggbb） */
  bgColor?: string
  bgColor2?: string
  /** BLENDER_EEVEE（默认）/ CYCLES / BLENDER_WORKBENCH */
  engine?: string
  samples?: number
  /**
   * 画面明暗。不给用默认（Khronos PBR Neutral 色彩映射 + 灯光 0.7），浅色皮肤（白发、粉肤）也有明暗层次、不会顶到纯白。
   * viewTransform：Blender 的色彩映射（Khronos PBR Neutral / AgX / Filmic / Standard，Standard = 插件原来的样子、最亮最硬，AgX 偏灰）；
   * exposure：曝光（档，-3..3，负 = 暗）；light：三点光和环境光整体乘的系数（0.2..2）
   */
  look?: { viewTransform?: string; exposure?: number; light?: number }
  /** 出片文件名（不带扩展名） */
  name?: string
  seed?: number
}

export type IceCubeProgress = {
  id: string
  phase: 'prepare' | 'plan' | 'scene' | 'render' | 'encode' | 'done' | 'error'
  /** 0..1 */
  percent: number
  message: string
}

export type IceCubeRenderResult = {
  ok: boolean
  message: string
  path?: string
  durationSec?: number
  frames?: number
  cancelled?: boolean
  /** 表演规划的摘要（情绪、手势、镜头数） */
  plan?: Record<string, unknown>
  ms?: number
}

export type IceCubeStatus = {
  /** 能出片（插件没装但能自动装也算） */
  ok: boolean
  /** 插件自带的皮肤名（make_icecube_talk 的 skin 直接写名字，比如「女生2」） */
  skins?: string[]
  blender: string | null
  python: string | null
  /** 出片用的插件目录（装好了才有） */
  addonDir: string | null
  /** Blender 扩展里有没有 ice_cube_rig */
  addonInstalled: boolean
  /**
   * Blender 扩展目录里那份插件：missing 没装 / broken 装了但不能出片（比如原版没有 Studio）/ current 随软件的这一版 /
   * outdated 随软件装过、但软件带的更新了 / foreign 别处装的（不自动覆盖）/ linked 目录联接（开发用，不动）
   */
  addonState: 'missing' | 'broken' | 'current' | 'outdated' | 'foreign' | 'linked'
  /** 要装到哪（这个 Blender 的 extensions\user_default\ice_cube_rig） */
  addonTarget: string | null
  /** 随软件带的插件在哪（没带为 null） */
  addonSource: string | null
  addonVersion?: string
  /** 能一键安装 / 更新 */
  canInstall: boolean
  message: string
}

export type IceCubeInstallResult = {
  ok: boolean
  /** installed 新装 / updated 换成了新版 / kept 没动 */
  action?: 'installed' | 'updated' | 'kept'
  message: string
  dir?: string
  state: IceCubeStatus['addonState']
  ms?: number
}

export type IceCubeConfig = { blender?: string; python?: string; addonDir?: string }
