/**
 * @kb/plugin-sdk —— 剪辑高手9527 插件开发包。
 *
 * 软件本身和命令行工具（kb-plugin）共用这里的校验，开发者打包前看到的报错和用户安装时一致。
 * 开发文档见同目录的 README.md。
 */

export {
  HOST_GLSL_FUNCTIONS,
  HOST_UNIFORMS,
  PLUGIN_API_VERSION,
  PLUGIN_EFFECT_CATEGORIES,
  PLUGIN_EFFECT_SEP,
  PLUGIN_FILE_EXT,
  PLUGIN_LIMITS,
  PLUGIN_LUT_CATEGORIES,
  PLUGIN_MANIFEST_FILE,
  PLUGIN_PERMISSIONS,
  SHADER_PARAM_TYPES,
  SUPPORTED_API_VERSIONS
} from './constants'
export type { PluginEffectCategory, ShaderParamType } from './constants'
export {
  LOCAL_ID_RE,
  PARAM_KEY_RE,
  PLUGIN_ID_RE,
  isSafeRelPath,
  lintPluginShader,
  parsePluginManifest
} from './manifest'
export type {
  ManifestParseOptions,
  ManifestParseResult,
  PluginCommandManifest,
  PluginEffectManifest,
  PluginLutManifest,
  PluginManifest,
  PluginPanelManifest,
  PluginShaderParam,
  PluginStyleManifest,
  PluginTransitionManifest,
  ShaderLintResult
} from './manifest'
export { COMMAND_ARRAY_MAX, COMMAND_STRING_MAX, parseCommandParams, validateCommandArgs } from './commandParams'
export type { CommandArgsResult, CommandParamSchema, CommandParams, CommandParamsParseResult } from './commandParams'
export {
  PLUGIN_TOOL_PREFIX,
  commandToolSegment,
  isPluginToolName,
  pluginDocId,
  pluginShortCode,
  pluginSourceLabel,
  pluginToolDescription,
  pluginToolName,
  pluginToolTitle
} from './aiTools'
export { parseTransitionShader } from './transition'
export type { TransitionShaderInfo, TransitionShaderParam } from './transition'
export type {
  KbApi,
  KbCaller,
  KbClip,
  KbCommandContext,
  KbCommandHandler,
  KbFileFilter,
  KbProject,
  KbTimeline,
  KbToolInfo,
  KbToolResult
} from './api'
export { parseCubeLut } from './cube'
export type { CubeLut, CubeParseResult } from './cube'
export { findInjectionHints, sanitizeText } from './text'
export type { SanitizedText } from './text'
