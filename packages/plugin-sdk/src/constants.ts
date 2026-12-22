/**
 * 插件 API 的常量。软件（宿主）和开发者用的命令行工具共用这一份，两边的规则不会走偏。
 */

/** 插件 API 的大版本号。plugin.json 里的 apiVersion 必须等于它（软件同时支持当前版本和上一个版本）。 */
export const PLUGIN_API_VERSION = 1

/** 软件能装的 apiVersion（当前版本 + 上一个版本；v1 是第一版，所以只有 1） */
export const SUPPORTED_API_VERSIONS: readonly number[] = [1]

/** 插件包的扩展名（一个 zip，改了扩展名） */
export const PLUGIN_FILE_EXT = 'kbplugin'

/** 清单文件名，必须放在插件根目录 */
export const PLUGIN_MANIFEST_FILE = 'plugin.json'

/** 插件效果的全局 id = `<插件 id>/<效果 id>`。内置效果的 id 里没有这个字符，不会撞车。 */
export const PLUGIN_EFFECT_SEP = '/'

/** 各项上限。超出的插件包直接拒绝，避免一个坏包把软件拖慢或撑爆磁盘。 */
export const PLUGIN_LIMITS = {
  /** 插件包（.kbplugin）大小 */
  packageBytes: 200 * 1024 * 1024,
  /** 解压后的文件数 */
  files: 2000,
  /** 单个文件大小（着色器、LUT、文档） */
  fileBytes: 32 * 1024 * 1024,
  effects: 100,
  luts: 200,
  params: 32,
  docs: 200,
  /** LUT 的边长上限（65³ 是常见的最大规格） */
  lutSize: 65
} as const

/** 插件效果可以放进的分类（决定效果面板里放哪一栏、能不能打关键帧） */
export const PLUGIN_EFFECT_CATEGORIES = ['filter', 'color', 'style', 'crop', 'mask', 'key', 'custom'] as const
export type PluginEffectCategory = (typeof PLUGIN_EFFECT_CATEGORIES)[number]

/** LUT 效果可以放进的分类 */
export const PLUGIN_LUT_CATEGORIES = ['color', 'filter', 'style'] as const

/** 着色器效果支持的参数类型（v1） */
export const SHADER_PARAM_TYPES = ['range', 'color', 'toggle', 'select'] as const
export type ShaderParamType = (typeof SHADER_PARAM_TYPES)[number]

/** 权限（脚本插件用，P2 起生效）。`net:<域名>` 另算。 */
export const PLUGIN_PERMISSIONS = ['project.read', 'tools.edit', 'tools.openWorld', 'files.dialog', 'ui.panel'] as const

/**
 * 宿主提供给着色器的 uniform。插件着色器里**不要再声明**这些名字（重复声明会编译失败）。
 * 前三个在公共头里，后五个是插件专用的前置声明。
 */
export const HOST_UNIFORMS = ['uTex', 'uSize', 'uProgress', 'uTime', 'uDuration', 'uFrameSec', 'uCanvasSize', 'uBoxOrigin'] as const

/**
 * 公共着色器头里已经定义好的函数。插件可以直接用，但**不能再定义同名同参数的函数**。
 */
export const HOST_GLSL_FUNCTIONS = [
  'toLinear',
  'toSrgb',
  'luma',
  'rgb2hsv',
  'hsv2rgb',
  'hash',
  'cpuPixel',
  'cpuUvNearest',
  'sampleCpu',
  'px255',
  'q8',
  'quantLevel'
] as const
