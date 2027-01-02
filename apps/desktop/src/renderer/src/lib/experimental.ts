import { useSettings } from '../store/settingsStore'

/**
 * 实验功能。
 *
 * 还在打磨、可能有明显毛病的功能挂在这里，默认开不开由程序形态决定：
 * - 开发版（没打包运行：electron-vite dev、build:test 出来的自检构建）默认开，方便开发和自检；
 * - 正式版（安装包 / 便携版）默认关，用户在「设置 → 实验功能」里自己打开。
 *
 * 关着的时候：菜单栏上的入口（「手绘动画」按钮、「剪辑 | 3D合成」页签）不显示；其他入口（视图菜单、右键菜单、
 * 属性面板按钮）灰掉、点不动；快捷键、AI 工具也拦（入口处用 {@link useExperimental} / {@link isExperimentalOn} 判断）。
 * 已经做进工程里的东西（时间线上的 3D合成片段、放好的手绘动画）照常预览、照常导出，只是不能再进去编辑。
 *
 * 以后再有实验功能：往 {@link EXPERIMENTAL_FEATURES} 里加一条，再在它的入口处判断一下即可，
 * 设置页会自动多出一个开关。
 */
export type ExperimentalFeatureId =
  | 'scene3d'
  | 'handAnim'
  | 'tutorial'
  | 'cursorFleet'
  | 'iceCube'
  | 'greasePencil2d'
  | 'podcastBalls'
  | 'blenderSinger'
  | 'airSuitMv'
  | 'metahuman'
  | 'aiLive'
  | 'accountDesk'
  | 'autoPublish'
  | 'douyinAssistant'
  | 'douyinDownload'
  | 'fruitBuddy'
  | 'quickFlow'
  | 'desktopControl'

export type ExperimentalFeature = {
  id: ExperimentalFeatureId
  label: string
  /** 一句话说明这个功能是什么 */
  desc: string
  /** 关着时界面上会怎样（哪些入口不显示、哪些灰掉；写在设置页上给用户看） */
  entries: string
  /** 开发版也默认关（开着会改变别的功能的行为，比如让 AI 每一步都慢下来，只能用户自己打开） */
  offByDefault?: boolean
  /**
   * 隐藏：设置页不列、一律当关着（以前存过的「开」也不算），它的 AI 工具不发给模型（{@link HIDDEN_AGENT_TOOLS}）。
   * 代码留着，以后要放出来去掉这一项即可。
   */
  hidden?: boolean
}

export const EXPERIMENTAL_FEATURES: readonly ExperimentalFeature[] = [
  {
    id: 'scene3d',
    label: '3D合成',
    desc: '把画面层摆进三维空间做合成：摄像机运动与跟踪、景深、卡片投影、复制器、自由曲线。',
    entries:
      '菜单栏上的「剪辑 | 3D合成」页签不显示；片段右键「新建 3D合成 / 进入 3D合成」、属性面板的「进入 3D合成」变灰，双击 3D合成片段不再进入'
  },
  {
    id: 'handAnim',
    label: '手绘动画',
    desc: '逐帧手绘动画窗口：AI 一笔一笔起稿、手动修改、对口型与眨眼、放上时间线。',
    entries: '菜单栏上的「手绘动画」按钮不显示；视图菜单里的「手绘动画 / 停靠手绘动画」不勾、变灰；对应的快捷键和 AI 工具不可用'
  },
  {
    id: 'tutorial',
    label: '教程录屏',
    desc: '录软件界面做教程：原样录本窗口、记下你点了哪里按了什么，录完自动做后期（镜头跟着操作推近平移、圆角画框 + 壁纸、点击波纹、快捷键键帽，之后还能改）；也能边录边放大。可带麦克风，录完自动进素材库。',
    entries: '菜单栏上的「教程」按钮不显示'
  },
  {
    id: 'cursorFleet',
    label: '鼠标集群片头',
    desc: '从已剪好的工程生成片头。鼠标按原片段位置点出真实缩略图和波形，单独建一条时间线。只做演示，不会控制鼠标或自动剪片。',
    entries: '关闭后隐藏菜单栏的「鼠标片头」，停用新增与调参。已生成的片头仍可预览、导出。'
  },
  {
    id: 'iceCube',
    label: '方块人口播（Blender）',
    desc: '接 Blender 的 Ice Cube 插件：AI 对话里一句话出片 —— 用本软件的配音和转写，插件的方块角色自动对口型、做表情手势、运镜，后台 Blender 渲染成视频放上时间线。需要本机装 Blender（4.4+）；Ice Cube 插件随软件带着，第一次出片时自动装进 Blender（下面也能一键安装），不用另装 Python。',
    entries: 'AI 工具「make_icecube_talk」不可用'
  },
  {
    id: 'airSuitMv',
    label: 'AIR SUIT 动捕歌舞 MV',
    desc: '从 AI 对话控制独立的 Blender 歌舞 MV 插件，导入 RGB MoCap 舞蹈，为 AIR SUIT 编排镜头和演唱口型。在 Blender 的「歌舞 MV」侧栏连接后即可对话修改。',
    entries: '控制工具 air_suit_mv 将停用，Blender 侧栏仍可独立制作。',
    // 2026-12-02 用户要求：隐藏这个实验功能，它的 Blender 插件也不随包（安装包里本来就没带它的文件，只有对接代码）
    hidden: true
  },
  {
    id: 'metahuman',
    label: 'MetaHuman 数字人主播（虚幻引擎）',
    desc:
      '用虚幻引擎里的 MetaHuman 写实数字人代替真人出镜：AI 对话里一句话（例如「用 MetaHuman 数字人把这段文案讲一遍」）→ 本软件配音 → 虚幻引擎按声音对口型、做表情和手势、渲染 → 成片（带背景版 + 透明版）放上时间线当口播主画面，接着就能套剪辑风格。' +
      '准备：① 用 Epic Games 启动器装 Unreal Engine 5.8（随软件带的插件「数字人演播室」是给 5.8 编的）；② 在下面点「一键安装插件」装进引擎（装在 Program Files 下会弹一次管理员确认），或者「装到工程…」装进某个工程的 Plugins 目录；' +
      '③ 用 UE 打开一个放了 MetaHuman 角色的工程（角色自己在 MetaHuman Creator / Fab 里做或下载，软件不带角色资产），菜单「窗口 → 数字人 → 数字人演播室」，在「出片」页勾选「开启本机接口」；④ UE 开着，回到本软件的 AI 对话里说要用 MetaHuman 出镜。' +
      'UE 那边要一张能跑 MetaHuman 的显卡；十秒配音大约一分钟内出好。',
    entries: 'AI 工具「make_metahuman_talk」不可用'
  },
  {
    id: 'greasePencil2d',
    label: '2D 骨骼动画 · 猪大山',
    desc: '用 Blender 5.3 制作蜡笔动画。可按分镜检查干声，生成正面讲解与朝左行走的双机位表演。',
    entries: '关闭后停用分镜和新动画生成。已导入的动画仍可剪辑。'
  },
  {
    id: 'podcastBalls',
    label: 'Blender 播客表情球',
    desc: '黑框眼镜球技能的 Blender 分支。内含五球模型、可摘戴眼镜、Beatbox 舞台和口技采样。用自己的音频驱动角色或用配音生成口播。打开工程和制作新口播需要 Blender 5.3 及以上。原有 3D 合成角色单独保留。',
    entries: '关闭时隐藏插件和模型入口，停用风格 7、8。风格 3 至 6 可独立使用。'
  },
  {
    id: 'blenderSinger',
    label: 'Blender 角色唱歌',
    desc:
      '接剪辑高手9527 的 Blender 插件「角色主播」：AI 对话里一句话出一条角色唱歌的视频 —— 大模型写歌词和表演、本软件生成歌曲（YuE 等）并逐字对齐歌词、找节拍，' +
      'Blender 里的 Rigify 角色（默认 Main.blend 里那位）站在舞台上唱：口型和表情跟着歌词、手和腰跟着节奏、下半身律动、相机环绕拍、头和眼睛跟着相机，后台渲染成视频导入素材库。' +
      '插件随软件带着，第一次出片时自动装进 Blender（侧边栏「角色主播」里能直接和本软件对话）。需要本机装 Blender（4.2+，推荐 5.x）。',
    entries: 'AI 工具「make_blender_singer / plan_blender_singer」不可用（Blender 插件里的对话框也连不上）'
  },
  {
    id: 'aiLive',
    label: 'AI 剪辑直播',
    desc: '竖屏展示独立节目预览、剪辑全窗、跟拍时间线和对话。支持框选 Codex 等窗口，自动切换对话、落片和原声回看。通过 OBS 或抖音直播伴侣采集独立输出窗口。',
    entries: '隐藏「AI 剪辑直播」入口，并关闭导播台和直播输出'
  },
  {
    id: 'accountDesk',
    label: '账号管理',
    desc: '默认手动上传。AI 剪完会提供标题、简介和可复制的封面与视频地址。开启后可另行管理账号、合集与审核，AI 请求发布仍需你确认。',
    entries: '关闭时不收片、不查询账号、不打开账号窗口或上传，已有记录保留',
    offByDefault: true
  },
  {
    id: 'autoPublish',
    label: '自动发布',
    desc:
      '单独一个发布窗口：选导出的视频，勾抖音 / B站 / YouTube / Instagram / X / 快手 / 公众号，AI 按平台写标题和 #话题，自动带上同名封面，可以定时。' +
      '抖音默认走抖音官方接口（抖音开放平台的官方组件，第一次用时从抖音官方下载，扫码登录；作品描述按「标题 / 简介 / #话题 / AI 声明」分行），发布窗口里能切回网页脚本。' +
      '其余平台用电脑上的 Microsoft Edge / Google Chrome 打开网页（发布专用的浏览器资料夹，第一次在里面登录，之后记住），按脚本模拟鼠标键盘上传、填写、发布；碰到验证码会停下来等你。' +
      '平台网页改版会让某一步失效：第一次用某个平台先关掉「填完自动点发布」试一次。软件要开着才会到点发。',
    entries: '关闭时停止定时队列，关闭发布窗口，保留已有任务。再次启用会恢复队列。',
    offByDefault: true
  },
  {
    id: 'douyinDownload',
    label: '抖音参考视频下载',
    desc: '粘贴单条分享链接，或从博主主页勾选多条视频批量下载。自动跳过已有版本，保留出处。无水印直下不转码，局部修复需手动选择。可回看并附到「学习复刻」，不改动工程。',
    entries: '菜单栏的「参考视频」入口隐藏，已下载的文件保留在原目录'
  },
  {
    id: 'douyinAssistant',
    label: '抖音助手',
    desc:
      '单独一个窗口，全部走抖音官方接口（抖音开放平台的官方组件 douyin-open-cli，第一次用时从抖音官方下载，扫码登录，一次登录约管 1 天）：' +
      '发布（只发抖音，可定时、可只上传先不发）、作品复盘（自己的作品数据和口播文稿交给 AI 分析）、评论（AI 起草回复，整份清单你确认一次后一条条间隔发）、搜索（综合 / 视频 / 图文 / 用户）。' +
      '窗口里有自己的 AI 对话框，能直接调「导出当前工程、读时间线、读字幕、查素材库」，也能把剪辑的事转交给 AI 剪辑；AI 剪辑的对话也能直接调抖音功能，或者把整件事转交给抖音助手。' +
      '发布和发评论都要你在确认框里点了才执行。和「自动发布」是两个独立的功能，但共用同一个抖音登录。',
    entries: '菜单栏上的「抖音助手」按钮不显示；AI 工具 douyin_* 和 ask_douyin_assistant 不可用；已经排好的抖音助手定时任务照样会到点发（在抖音助手窗口里可以删掉）'
  },
  {
    id: 'fruitBuddy',
    label: '水果助手',
    desc:
      '3D合成里的六只水果角色蹲在各个窗口的右下角：火龙果在 AI 对话、苹果在素材库、橘子和西红柿在时间线、草莓在属性、香蕉在预览。' +
      '打开后 AI 剪辑的每一步都由水果真的去做：接活的那只先跳到要改的地方（切的那一刀、要放片段的那条轨那一秒、要调的那段），' +
      '「放上时间线」先去素材库把素材举起来搬过去，落点先用虚线框标出来；它到了、下手的那一刻工程才真的改，新片段就出现在它脚下。' +
      '做成了举手蹦、没做成流汗；批量修改里每一步也是对应的那只去做。' +
      'AI 一口气要做很多步时：步数越多动作越快（最快 3 倍），下一步要用的角色提前过去准备（比如先把素材拿在手上），' +
      '做完一步不回角落、退到轨道下面等着，这一批全做完才一起回去。第一步原速时 AI 会多等一两秒；一批里最多多等 25 秒或这一批时长的 35%，超了以后的步骤不再等。' +
      '点停止时还没下手的那一步不会执行。不挡任何点击，鼠标靠近会变淡。',
    entries: '各窗口角落不显示水果角色，AI 剪辑照常全速执行',
    offByDefault: true
  }
  ,
  {
    id: 'quickFlow',
    label: '快捷工作流',
    desc:
      '单独一个窗口，按场景做好的一条龙出片流程：真人口播、真人无声口播（AI 对口型）、无真人口播、角色主播、视频翻新、视频转文章。' +
      '每个节点就是软件里现有的一个功能（转写、剪口误、配音、对口型、剪辑风格、调色、配乐、封面、自检、导出），节点上选风格、音色、引擎和开关；' +
      '素材库的一级文件夹（或一段文字、一个链接）出一条成片，一批按顺序跑。可以复制内置工作流改成自己的，存很多条。' +
      '跑的时候主窗口锁住只能看和播放（可以暂停），AI 那几步用 AI 对话里选的模型。',
    entries: '菜单栏上的「快捷工作流」按钮不显示（正在跑的那一批会停在当前这一步之后）'
  },
  {
    id: 'desktopControl',
    label: '鼠标键盘操控（AI 对话）',
    desc:
      '软件自带的 AI 对话可以动你的鼠标键盘去操作别的程序（只在 Windows 上）：列出打开的窗口、给某个窗口截图看一眼、读窗口里的按钮和文字、按名字或按截图上的位置点、往输入框里粘贴文字、按键和快捷键、录这个窗口的屏。' +
      '「AI 剪辑大测评」的全自动采集也靠它：自动打开豆包电脑版的新任务、切模型、发提示词、盯着它剪、录剪辑软件和豆包两路屏、剪完回放录时间线。' +
      '操作的时候会抢走键盘鼠标，别同时动电脑；豆包要在本机跑命令、删文件时默认替你点「拒绝」。外部 AI（MCP）调不了这个功能。',
    entries: 'AI 工具「desktop_control」「ai_eval_run」不可用；AI 剪辑大测评不能自动去操作豆包电脑版、不能自动录屏，只能用「给素材」的方式（自己把成片、录屏、数据交给它）',
    offByDefault: true
  }
]

/** 这台机器上实验功能的默认值：开发版开，正式版（安装包 / 便携版）关；标了 offByDefault 的一律关 */
export function experimentalDefault(id?: ExperimentalFeatureId): boolean {
  if (id && EXPERIMENTAL_FEATURES.some((item) => item.id === id && (item.offByDefault || item.hidden))) return false
  return !(typeof window !== 'undefined' && window.desktop?.isPackaged === true)
}

export function experimentalFeature(id: ExperimentalFeatureId): ExperimentalFeature {
  return EXPERIMENTAL_FEATURES.find((item) => item.id === id) ?? EXPERIMENTAL_FEATURES[0]
}

/** 非 React 的地方（命令、store、AI 工具）判断某个实验功能现在开没开 */
export function isExperimentalOn(id: ExperimentalFeatureId): boolean {
  if (isHiddenFeature(id)) return false
  const override = useSettings.getState().experimental[id]
  return typeof override === 'boolean' ? override : experimentalDefault(id)
}

/** 组件里订阅某个实验功能的开关（设置里一改，入口马上变灰 / 变亮） */
export function useExperimental(id: ExperimentalFeatureId): boolean {
  const override = useSettings((state) => state.experimental[id])
  if (isHiddenFeature(id)) return false
  return typeof override === 'boolean' ? override : experimentalDefault(id)
}

/** 隐藏的实验功能（设置页不列、一律当关着） */
export function isHiddenFeature(id: ExperimentalFeatureId): boolean {
  return EXPERIMENTAL_FEATURES.some((item) => item.id === id && item.hidden)
}

/** 设置页列出来的实验功能（去掉隐藏的） */
export const VISIBLE_EXPERIMENTAL_FEATURES: readonly ExperimentalFeature[] = EXPERIMENTAL_FEATURES.filter((item) => !item.hidden)

/** 隐藏的实验功能的 AI 工具：不发给模型、search_tools 也搜不到（调了照样被 isExperimentalOn 拦住） */
export const HIDDEN_AGENT_TOOLS: ReadonlySet<string> = new Set(['air_suit_mv'])

/** 关着时统一的提示语（状态栏、按钮悬停、AI 工具返回都用这一句） */
import { EDITING_EXPERIMENTS } from '../../../shared/agentPermissions'

export function experimentalOffMessage(id: ExperimentalFeatureId): string {
  if (EDITING_EXPERIMENTS.some(feature => feature === id) && !isHiddenFeature(id)) {
    return '「' + experimentalFeature(id).label + '」未开启。外部 Agent 可用 set_agent_access 传 feature=' + id + '、enabled=true，也可在设置的实验功能中打开。'
  }
  return `「${experimentalFeature(id).label}」是实验功能，还没开启：到「设置 → 实验功能」里打开`
}

/** 打开设置并停在「实验功能」那一页 */
export function openExperimentalSettings(): void {
  const settings = useSettings.getState()
  settings.setSection('experimental')
  settings.setOpen(true)
}
