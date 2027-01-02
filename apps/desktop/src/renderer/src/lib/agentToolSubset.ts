/**
 * 每次请求带哪些工具（剪辑场景）。
 *
 * 现在：常用工具（CORE_TOOL_NAMES，剪辑 / 字幕 / 包装 / 配音 / 导出的通用件）一直带着；
 * 其余的按这次会话**用得上**的才加进来：
 * - 选中的技能、会话里 load_skill 过的技能，它们 tools 清单里的工具；
 * - search_tools 搜到的工具（搜到就能在下一轮直接调）；
 * - 历史里调用过的工具（接着改不用再搜一遍）；
 * - 用户消息里点名的工具。
 * 不在清单里的工具照样能执行（runAgentTool 认全部工具），只是模型看不到它的说明 —— 系统提示里告诉它先 search_tools。
 *
 * 清单按 AGENT_TOOLS 原来的顺序过滤：同一会话里工具集合不变时，请求前缀逐字节相同，前缀缓存照常命中。
 */
import type { AgentChatMessage, AgentToolDef } from '../../../shared/agentChat'
import { findSkill } from './agentSkills'
import { CUBE_WORDS_RE } from './cubeGuard'
import { pickedStyleOf } from './pickedStyle'
import { useSettings } from '../store/settingsStore'
import { HIDDEN_AGENT_TOOLS, isExperimentalOn } from './experimental'
import { DOUYIN_TOOL_NAMES } from '../../../shared/douyinTools'
import { DESKTOP_CONTROL_TOOL } from '../../../shared/desktopControl'
import { AI_EVAL_RUN_TOOL as AI_EVAL_TOOL_NAME } from '../../../shared/aiEvalTools'

/** 要「鼠标键盘操控」实验功能开着才发给模型的工具 */
const DESKTOP_GATED_NAMES: ReadonlySet<string> = new Set([DESKTOP_CONTROL_TOOL, AI_EVAL_TOOL_NAME])

/** 自动封面开着时每次都带的工具（和 coverAuto.AUTO_COVER_REQUEST_TOOLS 一致；这里不 import coverAuto，免得把封面预设那一大包拖进来） */
const AUTO_COVER_REQUEST_TOOLS: readonly string[] = ['auto_cover', 'get_cover', 'edit_cover', 'render_cover', 'place_cover_layers']

/**
 * 用户话里提到就带上的工具：这些不属于任何技能的 tools 清单，又是用户点名要的东西。
 * 2026-11-15：用户说「使用 blender 方块人」，make_icecube_talk 不在清单里，search_tools 搜「Blender 三维渲染 角色」又是 0 条，
 * 模型回了一句「这台机器没有接 Blender」就去 MG 里画方块人了。
 */
const KEYWORD_TOOLS: ReadonlyArray<{ re: RegExp; tools: readonly string[] }> = [
  { re: /室内设计|刁钻的业主|毛坯房|户型图|室内巡视|\.dxf\b/i, tools: ['inspect_interior_cad', 'make_interior_style1'] },
  { re: CUBE_WORDS_RE, tools: ['make_icecube_talk', 'icecube_status', 'install_icecube', 'make_character_talk'] },
  // 鼠标键盘操控（实验功能，关着时下面整组过滤掉）：让 AI 去点 / 敲别的程序、录别的窗口；AI 剪辑大测评的全自动采集
  {
    re: /鼠标|键盘|(点|操作|控制|打开).{0,6}(豆包|别的(程序|软件|窗口)|浏览器|窗口)|录(一下)?(屏|窗口)|自动(操作|点击|录屏)|desktop_control/i,
    tools: [DESKTOP_CONTROL_TOOL]
  },
  { re: /(ai|模型).{0,6}(剪辑)?(大)?测评|测评采集|ai_eval_run/i, tools: [AI_EVAL_TOOL_NAME, DESKTOP_CONTROL_TOOL] },
  // 旁人说话检测（只在用户要求时用，见 otherSpeakerTool.ts）：用户说到别人的声音才带上这个工具，用什么技能都一样
  {
    re: /(别人|旁人|其他人|其它人|旁边的人|镜头外|画外|后面有人|导演).{0,8}(说话|的声音|声音|插话|念|提词|喊)|有人(插话|提词|在说|说话)|提词|只要(他|她|主讲人|本人)(自己)?说的|只保留(主讲人|他|她)|说话人分离|find_other_speakers/i,
    tools: ['find_other_speakers']
  },
  { re: /air[ _+-]*suit|rgb[ _-]*mocap|动捕.{0,8}(歌舞|唱跳|mv)|歌舞\s*mv|唱跳\s*mv/i, tools: ['air_suit_mv'] },
  { re: /猪大山|二维骨骼|2d\s*骨骼|grease\s*pencil|dashan_|讲解分镜/i, tools: ['plan_dashan_film','make_dashan_2d'] },
  // Blender 角色唱歌：让 Blender 里的角色唱歌、角色主播插件、Main.blend
  {
    re: /(blender|三维|3d|角色|人物|大叔|胖子).{0,12}(唱歌|唱一首|唱首|演唱|歌手|mv)|(唱歌|演唱|歌手).{0,8}(blender|角色)|角色主播插件|main\.blend|kb_character_host/i,
    tools: ['make_blender_singer', 'plan_blender_singer', 'blender_singer_status', 'install_blender_singer']
  },
  // 快捷工作流发的每一步（消息开头「【快捷工作流】」）：交回结果的工具一直要看得见；文章重制版的两个工具也带上
  { re: /【快捷工作流】/, tools: ['finish_flow_step', 'tidy_transcript', 'save_article'] },
  // 文章重制版：视频转文章、改写成文章
  { re: /文章重制版|视频转文章|转成文章|改写成文章|写成文章|公众号文章|文字稿/, tools: ['tidy_transcript', 'save_article', 'read_video', 'transcribe_media', 'verify_facts', 'check_originality'] },
  // 角色代替真人出镜（水果 / 方块人当主播）
  {
    re: /水果|橘子|橙子|苹果|草莓|西红柿|番茄|香蕉|火龙果|方块人|虚拟主播|卡通主播|角色(出镜|主播|口播|讲解)|代替真人|不露脸|数字人/,
    tools: ['make_character_talk']
  },
  // MetaHuman 写实数字人出镜（虚幻引擎「数字人演播室」插件出片）
  { re: /metahuman|meta\s*human|虚幻|unreal|\bue5?\b|写实数字人|真人数字人|超写实|数字人/i, tools: ['make_metahuman_talk'] },
  // 头像小窗主播（卡通角色在圆形 / 矩形小窗里说话）
  { re: /头像小窗|小窗主播|圆形头像|圆窗主播|卡通头像|头像讲解|方形小窗|矩形小窗|avatar/i, tools: ['make_avatar_host'] },
  { re: /github|开源项目|开源仓库|开源库|仓库推荐|项目推荐|推荐.{0,10}(开源|仓库|项目)|介绍.{0,12}(开源|仓库)/i, tools: ['github_repo_info'] },
  { re: /同词快切|关键词片头|文章快切|报刊特写|杂志批注|暗房检索|match\s*cut/i, tools: ['make_match_cut_intro'] },
  // 抖音助手（实验功能）：发抖音、看抖音作品 / 评论 / 数据、在抖音搜；抖音助手转交过来的任务也带上（实验功能关着时 toolsForRequest 会滤掉）
  {
    re: /抖音助手|douyin|(发|投稿|上传|传|发布)\S{0,6}抖音|抖音\S{0,8}(发布|投稿|评论|回复|复盘|数据|作品|搜|热门|热点|爆款|对标|账号|登录|扫码|选题)|【抖音助手转交】/i,
    tools: [...DOUYIN_TOOL_NAMES]
  },
  { re: /gsmotion|AI\s*剪辑风格|风格包|剪辑风格/i, tools: ['gsmotion_import', 'gsmotion_list', 'gsmotion_apply'] },
  // MotionGit .motion 模板：用户发来 .motion 文件、说 motion 模板 / MotionGit
  {
    re: /\.motion\b|motiongit|motion\s*模板/i,
    tools: ['motion_template_import', 'motion_template_list', 'motion_template_read', 'motion_template_new', 'motion_template_stage', 'motion_template_write', 'motion_template_run']
  }
]

/** 一直带着的工具：discovery、时间线读写、转写 / 字幕、包装、音频、核对导出 */
export const CORE_TOOL_NAMES: ReadonlySet<string> = new Set([
  // 找技能 / 找工具 / 计划 / 环境
  'load_skill',
  'search_skills',
  'search_tools',
  'describe_capabilities',
  'call_plugin_tool',
  'update_plan',
  'check_environment', 'list_local_models', 'install_model',
  'configure_settings',
  'undo_edit',
  'check_timeline_health',
  // 时间线
  'read_timeline',
  'batch_edit',
  'select_clip',
  'set_playhead',
  'split_clip',
  'trim_clip',
  'move_clip',
  'delete_clip',
  'edit_track',
  'edit_cut',
  'ensure_timeline',
  'rename_timeline',
  'set_project_format',
  'describe_clip_timing',
  'set_clip_props',
  'set_volume_keyframes',
  'set_param_keyframes',
  'list_param_keyframes',
  'add_transition',
  'edit_transition',
  // 素材
  'list_assets',
  'import_media',
  'place_asset',
  'inspect_assets',
  'extract_clip_frames',
  'list_asset_folders',
  'assign_assets_folder',
  'spread_folders_to_tracks',
  'list_external_assets',
  'list_favorites',
  'generate_asset',
  // 语音 / 配音
  'transcribe_media',
  'get_transcript',
  'apply_cut_ranges',
  'auto_rough_cut',
  'smart_pause_cut',
  'find_retakes',
  'anchor_quote',
  'term_dictionary',
  'generate_voiceover',
  'list_voices',
  'save_voice',
  'clone_voice',
  'set_default_voice',
  'listen_audio',
  'align_visuals_to_voiceover',
  // 字幕
  'add_subtitles_from_transcript',
  'add_subtitle',
  'edit_subtitle_text',
  'style_subtitles',
  'resplit_subtitles',
  'emphasize_keywords',
  // 包装 / 画面
  'list_packaging',
  'describe_effect',
  'add_effect',
  'timeline_elements',
  'scene_elements',
  'place_cover_layers',
  'graphic_element',
  'add_motion',
  'add_sticker',
  'add_color',
  'set_packaging_params',
  'plan_packaging',
  'plan_punch_ins',
  'plan_visual_edit',
  'apply_visual_edit',
  'set_clip_face',
  'auto_grade',
  // 音频
  'list_sfx',
  'list_music',
  'add_sfx',
  'add_music_bed',
  'plan_explainer_audio',
  'fit_music',
  'generate_music',
  // 核对 / 导出
  'capture_preview',
  'review_video',
  'export_video',
  'account_list',
  'account_request_review',
  'account_publish',
  'web_search'
])

/** 下划线连接的小写英文：用户消息里点名的工具名 */
const TOOL_NAME_RE = /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/g
/** search_tools 结果里的工具名 */
const SEARCHED_RE = /"name"\s*:\s*"([a-z][a-z0-9_]*)"/g

/** 编号风格工具只带读过对应引用的部分。 */
const STYLE_TOOL_RE = /_style(\d+)$/
/** 用到剪辑风格时一直带着的：风格组件核对、动效设计窗口 */
const STYLE_REVIEW_TOOLS: readonly string[] = ['review_style_components', 'motion_design']

/**
 * 只加载本轮技能需要的工具，编号风格工具只加
 * 读过对应引用（load_skill ref:"styleN"）的那几个；没读过引用的风格工具要用时先 load_skill 那个 ref 或 search_tools。
 */
function skillTools(ref: string | null | undefined, into: Set<string>, styles: ReadonlySet<string>): void {
  if (!ref) return
  const skill = findSkill(ref)
  for (const name of skill?.tools ?? []) {
    const m = STYLE_TOOL_RE.exec(name)
    if (m && !styles.has(`style${m[1]}`)) continue
    into.add(name)
  }
}

/**
 * 这一次请求要带的工具。`all` 是完整清单（内置 + 插件），返回它的子集（顺序不变）。
 * 想要的工具不在 all 里（没开放的插件工具、拼错的名字）就忽略。
 *
 * 插件工具（plugin_ 开头）：`pinned` 不传 = all 里的插件工具都是常驻的，全带（旧调用方式）；
 * 传了 = 只带常驻的，和这次会话用得上的（选中 / 加载的插件技能点名的、选定的插件风格的编排工具、搜到过、调过的）。
 * 2026-12-03：不常驻的插件工具原来永远不进清单，插件技能 / 风格点名的命令模型看不到说明。
 */
export function toolsForRequest(
  all: AgentToolDef[],
  messages: AgentChatMessage[],
  skillId?: string | null,
  pinned?: ReadonlySet<string>
): AgentToolDef[] {
  const want = new Set<string>(CORE_TOOL_NAMES)
  const callName = new Map<string, string>()
  /** 会话里 load_skill 过的技能，和读过的风格引用（style1、style12…） */
  const skills: string[] = skillId ? [skillId] : []
  const styles = new Set<string>()
  for (const message of messages) {
    if (message.role !== 'assistant') continue
    for (const call of message.toolCalls ?? []) {
      if (call.name !== 'load_skill') continue
      try {
        const args = JSON.parse(call.arguments || '{}') as { name?: unknown; ref?: unknown }
        if (typeof args.name === 'string') skills.push(args.name)
        if (typeof args.ref === 'string' && /^style\d+$/.test(args.ref.trim())) styles.add(args.ref.trim())
      } catch {
        // 参数坏了就算了，模型下一轮还会再 load
      }
    }
  }
  for (const name of skills) skillTools(name, want, styles)
  for (const message of messages) {
    if (message.role === 'assistant') {
      for (const call of message.toolCalls ?? []) {
        want.add(call.name)
        callName.set(call.id, call.name)
        // 经 call_plugin_tool 转调过的插件工具：下一轮直接带上它的说明
        if (call.name === 'call_plugin_tool') {
          const target = /"name"\s*:\s*"(plugin_[a-z0-9_]+)"/.exec(call.arguments ?? '')?.[1]
          if (target) want.add(target)
        }
      }
    } else if (message.role === 'tool') {
      if (message.toolCallId && callName.get(message.toolCallId) === 'search_tools') {
        for (const m of message.content.matchAll(SEARCHED_RE)) want.add(m[1])
      }
    } else if (message.role === 'user') {
      for (const m of message.content.matchAll(TOOL_NAME_RE)) want.add(m[0])
      for (const item of KEYWORD_TOOLS) if (item.re.test(message.content)) for (const name of item.tools) want.add(name)
    }
  }
  // 用户点了「用这个风格」：那个风格的编排工具从第一轮就带着（不用等模型先读配方）
  const picked = pickedStyleOf(messages, skillId)
  if (picked?.tool) want.add(picked.tool)
  if (picked?.tool || [...want].some((name) => STYLE_TOOL_RE.test(name))) {
    for (const name of STYLE_REVIEW_TOOLS) want.add(name)
  }
  // 设置里开着「AI 剪辑时自动设计封面」：做封面的那几个工具一直带着（不然模型看不到 auto_cover 的说明）
  if (useSettings.getState().ai.autoCover && useSettings.getState().ai.autoCoverRatios.length) {
    for (const name of AUTO_COVER_REQUEST_TOOLS) want.add(name)
  }
  // 插件工具（plugin_ 开头）是用户设成常驻的，一直带着
  // 隐藏的实验功能（AIR SUIT 动捕歌舞 MV）的工具不发给模型
  const pluginWanted = (name: string): boolean => name.startsWith('plugin_') && (!pinned || pinned.has(name))
  // 「抖音助手」实验功能关着：它的工具不发给模型
  const douyinOff = !isExperimentalOn('douyinAssistant')
  // 「鼠标键盘操控」实验功能关着：desktop_control、ai_eval_run 不发给模型（调了也会被 runAgentTool 入口拦下）
  const desktopOff = !isExperimentalOn('desktopControl')
  return all.filter(
    (tool) =>
      !HIDDEN_AGENT_TOOLS.has(tool.name) &&
      !(tool.name.startsWith('account_') && !isExperimentalOn('accountDesk')) &&
      !(douyinOff && DOUYIN_TOOL_NAMES.has(tool.name)) &&
      !(desktopOff && DESKTOP_GATED_NAMES.has(tool.name)) &&
      (want.has(tool.name) || pluginWanted(tool.name))
  )
}
