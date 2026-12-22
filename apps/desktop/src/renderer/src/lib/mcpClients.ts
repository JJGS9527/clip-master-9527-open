/**
 * 设置 → MCP 接口里「在 AI 工具里配置」那张清单：各家客户端的配置写法。
 *
 * MCP 连的是**客户端**，不是模型：DeepSeek、千问、豆包、MiMo 这些模型要通过一个支持 MCP 的客户端来用。
 * 所以清单按客户端列，另有一条专门说明「官方聊天 App 怎么办、用哪个工具跑这家的模型」。
 *
 * 写法的取舍：
 * - 文档里确认支持自定义请求头的，令牌放请求头；
 * - 拿不准、或有已知问题的（Claude Code 连接前的检测请求不带请求头），令牌拼进地址 —— 服务端两种都认；
 * - 哪家都加不上时，「通用 → 命令行方式」所有客户端都支持（Windows 自带 PowerShell 跑的桥，不用装 Node.js）。
 */
import { CC_SWITCH_APPS, MCP_SERVER_KEY, mcpClientConfigEntry, type McpConfigTarget, type McpStatus, type McpStdioInfo } from '../../../shared/mcp'

export type McpConn = {
  url: string
  token: string
  /** 令牌拼在地址里：给不能加请求头、或者连接前的检测请求不带请求头的客户端 */
  tokenUrl: string
  stdio: McpStdioInfo
}

export type McpClientDef = {
  id: string
  label: string
  /** 搜索用的别名（厂商、模型名、英文名） */
  keywords?: string
  where: string
  snippet: (conn: McpConn) => string
  /** 这一项有额外的一键操作：CC Switch 深链导入 / 给豆包电脑版装技能 */
  action?: 'ccswitch' | 'doubao'
  /** 能一键写进配置文件（主进程合并进这个客户端的配置，见 main/mcp/clientConfigs.ts）；snippet 显示的就是写进去的那一项 */
  writeTarget?: McpConfigTarget
  /** 这个客户端能装技能：显示「导出技能包」（通用的「剪辑高手9527开源版」技能，见 main/mcp/agentSkill.ts） */
  skillPackage?: boolean
  /** 只是说明、没有可复制的配置：按普通文字折行显示 */
  note?: boolean
}

export type McpClientGroup = { label: string; items: McpClientDef[] }

const KEY = MCP_SERVER_KEY
const json = (value: unknown): string => JSON.stringify(value, null, 2)
const bearer = (conn: McpConn): { Authorization: string } => ({ Authorization: `Bearer ${conn.token}` })
const stdioServer = (conn: McpConn): { command: string; args: string[] } => ({ command: conn.stdio.command, args: conn.stdio.args })
/** Cursor 一系最常见的写法：mcpServers → url + headers */
const cursorStyle = (conn: McpConn): string => json({ mcpServers: { [KEY]: { url: conn.url, headers: bearer(conn) } } })
/** 只认地址的写法（令牌在地址里） */
const urlOnly = (conn: McpConn): string => json({ mcpServers: { [KEY]: { url: conn.tokenUrl } } })
/**
 * 豆包电脑版「技能 → 新建自定义连接器」的表单：按它的字段顺序写（服务器名称 / 传输类型 / 命令 / 参数 / 服务器 URL / 自定义 Headers），
 * 参数一行一个（它的表单是逐行加参数）。只能在「本地电脑」上用，所以本机地址和命令行桥都连得上。
 */
const doubaoForm = (conn: McpConn): string =>
  [
    '方式一：命令（推荐：不用填令牌，软件换端口、换令牌都不用改）',
    `  服务器名称：${KEY}`,
    '  传输类型：STDIO',
    `  命令：${conn.stdio.command}`,
    '  参数（一行填一个）：',
    ...conn.stdio.args.map((arg) => `    ${arg}`),
    '',
    '方式二：服务器 URL',
    `  服务器名称：${KEY}`,
    '  传输类型：Streamable HTTP',
    `  服务器 URL：${conn.url}`,
    '  自定义 Headers：',
    '    Header 名称：Authorization',
    `    Header 值：Bearer ${conn.token}`
  ].join('\n')

/** 「一键写进配置」写进去的那一项（和主进程写的同一份，见 shared/mcp.ts 的 mcpClientConfigEntry） */
const configEntry =
  (target: McpConfigTarget) =>
    (conn: McpConn): string => {
      const { section, entry } = mcpClientConfigEntry(target, conn.stdio)
      return json({ [section]: { [KEY]: entry } })
    }

/**
 * 千问办公（QwenWork）「扩展 → 连接器 → 添加 → 手动填写配置」的字段顺序，后面附「粘贴 JSON 配置」那一段。
 * 它的连接超时默认只有 10 秒（日志里是 timeout of 10000ms exceeded），导出一条片要几分钟，所以超时写满 1 小时。
 */
const qwenWorkForm = (conn: McpConn): string =>
  [
    '手动填写配置：',
    '  服务器类型：Streamable HTTP',
    `  服务器名称：${KEY}`,
    `  服务器地址：${conn.url}`,
    `  Headers：Authorization = Bearer ${conn.token}`,
    '  超时时间（秒）：3600',
    '',
    '选「粘贴 JSON 配置」时粘这段：',
    json({ mcpServers: { [KEY]: { url: conn.url, type: 'streamableHttp', headers: bearer(conn), timeout: 3_600_000 } } })
  ].join('\n')

/** MiniMax Code「插件管理 → MCP Servers → 添加」：表单模式的字段，后面附 JSON 模式那一段（timeout 是毫秒，管连接和调用） */
const minimaxForm = (conn: McpConn): string =>
  [
    '表单模式：',
    `  名称：${KEY}`,
    '  类型：streamable-http',
    `  URL：${conn.url}`,
    `  Headers：Authorization = Bearer ${conn.token}`,
    '  timeout（毫秒）：3600000',
    '',
    'JSON 模式粘这段：',
    json({
      mcpServers: {
        [KEY]: { type: 'streamable-http', url: conn.url, headers: bearer(conn), enabled: true, description: '剪辑高手9527开源版（本机的剪辑软件）', timeout: 3_600_000 }
      }
    })
  ].join('\n')

/** Kimi Work 只能从插件接 MCP：把这段发给它内置的 Plugin Builder，让它做成个人插件 */
const kimiWorkPrompt = (conn: McpConn): string =>
  [
    '发给 Plugin Builder 的话：',
    `帮我把本机「剪辑高手9527开源版」的 MCP 服务做成一个个人插件，插件名「剪辑高手9527开源版」，MCP 服务名 ${KEY}，类型 Streamable HTTP。`,
    '这是本机服务（127.0.0.1），只在这台电脑上用；地址和请求头按下面这段：',
    json({ mcpServers: { [KEY]: { url: conn.url, headers: bearer(conn) } } })
  ].join('\n')

/** CC Switch 深链导入的 MCP 配置（Claude Code 的写法，CC Switch 自己转成各家的格式；链接本身在主进程拼，见 mcp:openCcSwitch） */
export function ccSwitchConfig(conn: McpConn): Record<string, unknown> {
  return { mcpServers: { [KEY]: { type: 'http', url: conn.tokenUrl } } }
}

/** CC Switch 导入时写进的工具（给界面显示） */
export const CC_SWITCH_APP_LABELS: Record<string, string> = {
  claude: 'Claude Code',
  codex: 'Codex',
  gemini: 'Gemini CLI',
  opencode: 'OpenCode',
  agy: 'Antigravity',
  mcode: 'MiniMax Code',
  hermes: 'Hermes'
}

export const CC_SWITCH_TARGETS = CC_SWITCH_APPS.map((id) => CC_SWITCH_APP_LABELS[id] ?? id).join('、')

const MODEL_APPS_NOTE = [
  '各家的电脑版里能加自定义 MCP 的，列表里都有单独一项：豆包电脑版（自定义连接器）、千问办公 QwenWork（扩展 → 连接器）、QoderWork、',
  'Kimi 电脑版 Kimi Work（做成个人插件）、Kimi Code 桌面版、MiniMax Code、小米 MiMo 电脑版 / MiMo Code、WorkBuddy。',
  '国际版的 Qwen 电脑版（Qwen Chat）在它的 MCP 页面能加本地命令：按「通用 → 命令行方式」填命令和参数。',
  '',
  '元宝、DeepSeek 的官方 App 目前没找到添加自定义 MCP 的入口；各家的网页版和手机版也连不到你电脑上的软件。',
  '',
  'MCP 连的是客户端，不是模型。想让某家的模型来剪，换一个支持 MCP 的工具，模型照样用它们家的：',
  '  · DeepSeek → DeepSeek Harness（DeepSeek 官方的 Agent 框架）；或 Claude Code / OpenCode 接 DeepSeek 的 API（用 CC Switch 一键切换）',
  '  · 千问 → 千问办公、QoderWork、Qwen Code、Qoder、通义灵码',
  '  · 豆包 → 豆包电脑版的自定义连接器；或 Trae（自带豆包模型）；或在 Cherry Studio / Claude Code 里接火山方舟的豆包 API',
  '  · 小米 MiMo → MiMo 电脑版 / MiMo Code',
  '  · Kimi → Kimi Work、Kimi Code（命令行 / 桌面版）',
  '  · 智谱 GLM → ZCode',
  '  · MiniMax → MiniMax Code',
  '  · 腾讯混元 / 元宝 → WorkBuddy、CodeBuddy',
  '',
  '你用的 App 新版本里要是有「MCP / 连接器 / 插件 → 添加自定义」的入口，选「通用」按里面的说明填就行。'
].join('\n')

export const MCP_CLIENT_GROUPS: McpClientGroup[] = [
  {
    label: '国产大模型的官方工具',
    items: [
      {
        id: 'doubao',
        label: '豆包电脑版（自定义连接器）',
        keywords: '豆包 doubao 字节 bytedance 豆包工作 工作任务 工作模式 连接器 插件 技能 dola',
        where:
          '豆包电脑版 → 技能 → 新建自定义连接器，按下面任选一种填，保存后显示「连接成功」。自定义连接器只能在「本地电脑」上用：' +
          '新建工作任务时选「本地电脑」，在「技能和插件」里加上 kb-clip-open。点「装到豆包」会再装一个「剪辑高手9527开源版」技能，告诉豆包什么时候用它、按什么顺序剪。',
        snippet: doubaoForm,
        action: 'doubao'
      },
      {
        id: 'qianwenWork',
        label: '千问办公 QwenWork（千问电脑版）',
        keywords: '千问 通义 qwen qwenwork 千问办公 千问电脑版 千问工作 阿里 alibaba 连接器 扩展',
        where:
          '左侧边栏「扩展 → 连接器」，右上角「添加」→「手动填写配置」按下面填，或选「粘贴 JSON 配置」粘最后那段。超时一定要改大：默认只有 10 秒，导出一条片要好几分钟。' +
          '添加后在「连接器 → 已安装」里能看到连接状态和工具列表。千问办公调工具前不会再问你一次，导出、覆盖文件这类操作可以让它先说方案。' +
          '再点「导出技能包」，在「扩展 → 技能 → 添加 → 上传技能」里把 zip 传上去，千问办公就知道什么时候用 kb-clip-open、按什么顺序剪（本机装了千问办公的，按钮会直接装进它的技能目录）。',
        snippet: qwenWorkForm,
        skillPackage: true
      },
      {
        id: 'qoderwork',
        label: 'QoderWork（阿里）',
        keywords: '阿里 alibaba qoder qoderwork 千问 连接器 扩展',
        where:
          '左侧边栏「扩展 → 连接器」，右上角「+ 添加」→「粘贴 JSON 配置」粘这段；也可以「手动填写配置」：类型选 Streamable HTTP，填名称、地址和 Authorization 请求头。' +
          '加好后在「已安装 → 自定义」里打开。「导出技能包」得到的 zip 可以在它的技能页上传。',
        snippet: (conn) => json({ mcpServers: { [KEY]: { type: 'streamable-http', url: conn.url, headers: bearer(conn) } } }),
        skillPackage: true
      },
      {
        id: 'kimiWork',
        label: 'Kimi 电脑版（Kimi Work）',
        keywords: 'kimi moonshot 月之暗面 kimi work 电脑版 工作模式 插件 plugin builder 个人插件',
        where:
          'Kimi Work 从插件接 MCP：在「工作」模式里输入 / 选 Plugin Builder（或在插件市场点「自定义插件」），把下面这段发给它，让它做成个人插件；' +
          '做好后到「插件 → 个人」点 + 安装，对话里用 / 调出来。要最新版的 Kimi 电脑版。再点「导出技能包」，在 Kimi Work 的「技能」里上传 zip，它就知道按什么顺序剪。',
        snippet: kimiWorkPrompt,
        skillPackage: true
      },
      {
        id: 'mimocode',
        label: '小米 MiMo 电脑版 / MiMo Code',
        keywords: 'xiaomi mimo 小米 mimocode mimo desktop 电脑版 桌面版',
        where:
          '点「一键写进配置」：写进 ~/.config/mimocode/mimocode.json（已经有 mimocode.jsonc 就写它，原文件先备份）。MiMo 电脑版用的也是这份 MiMo Code 配置，重开后生效。' +
          '写的是命令行方式，配置里没有令牌，软件换端口、换令牌都不用改。也可以复制这段，自己合并进配置里的 mcp。',
        snippet: configEntry('mimocode'),
        writeTarget: 'mimocode'
      },
      {
        id: 'deepseek',
        label: 'DeepSeek Harness（DeepSeek 官方 Agent）',
        keywords: 'deepseek 深度求索 dsh harness dsh desktop',
        where:
          '把这一项加进 cordis.patch.yml 的插件列表（项目里的或全局的），保存后自动生效。它默认一次工具调用只等 60 秒，导出要好几分钟，所以设了 toolCallTimeoutMs。' +
          '装了 MCP 管理插件（MCP Center 之类）的，也可以在它的设置页里按「通用」填。',
        snippet: (conn) =>
          [
            `- id: mcp-${KEY}`,
            "  name: '@deepseek-ai/dsh-mcp-client'",
            '  config:',
            `    serverName: ${KEY}`,
            '    transport: streamable-http',
            `    url: ${conn.url}`,
            '    headers:',
            `      Authorization: 'Bearer ${conn.token}'`,
            '    toolCallTimeoutMs: 3600000'
          ].join('\n')
      },
      {
        id: 'qwen',
        label: 'Qwen Code（千问）',
        keywords: '千问 通义 qwen 阿里 alibaba',
        where: '在终端运行（写进 ~/.qwen/settings.json）。--timeout 是一次工具调用最长等多久：导出一条长片要好几分钟，这里给了 1 小时。',
        snippet: (conn) =>
          `qwen mcp add --scope user --transport http ${KEY} ${conn.url} --header "Authorization: Bearer ${conn.token}" --timeout 3600000`
      },
      {
        id: 'kimi',
        label: 'Kimi Code（命令行 / 桌面版，月之暗面）',
        keywords: 'kimi moonshot 月之暗面 kimi code kimi-code 桌面版 命令行',
        where:
          '点「一键写进配置」：写进 ~/.kimi-code/mcp.json（命令行和 Kimi Code 桌面版共用这一份；设了 KIMI_CODE_HOME 就写在那里，原文件先备份）。新开的会话生效，命令行里 /mcp 看连接状态。' +
          '写的是命令行方式，配置里没有令牌；toolTimeoutMs 给了 1 小时，导出长片不会超时。也可以复制这段，自己合并进 mcpServers。' +
          '点「导出技能包」：本机装了 Kimi Code 的，会把「剪辑高手9527开源版」技能装进 ~/.kimi-code/skills（新会话里 /skill:kb-clip-open-editing 能调出来）。',
        snippet: configEntry('kimiCode'),
        writeTarget: 'kimiCode',
        skillPackage: true
      },
      {
        id: 'zcode',
        label: 'ZCode（智谱 GLM）',
        keywords: '智谱 zhipu glm z.ai zcode',
        where: '设置 → MCP Servers → 右上角 New MCP Server，切到「完整配置」粘贴这段；或者在表单里类型选 HTTP、地址填这里的地址（已带令牌）。它的配置校验很严，多一个字段整条都不认，别自己加。',
        snippet: (conn) => json({ mcpServers: { [KEY]: { type: 'http', url: conn.tokenUrl } } })
      },
      {
        id: 'minimax',
        label: 'MiniMax Code（MiniMax 电脑版 / mcode）',
        keywords: 'minimax 海螺 mcode minimax code 电脑版 桌面版',
        where:
          '插件管理 → MCP Servers → 添加：表单模式按下面填，或切到 JSON 模式粘最后那段。timeout 给了 1 小时，导出长片不会超时。' +
          '手动改文件是 ~/.minimax/mcp.json；命令行 mcode mcp list --human 能看到状态。也可以用「CC Switch」那一项一键写进去。',
        snippet: minimaxForm
      },
      {
        id: 'modelApps',
        label: '还有哪些电脑版能接、元宝 / DeepSeek 官方 App 怎么办',
        keywords: '豆包 doubao 字节 千问 元宝 腾讯 kimi deepseek 聊天 app 网页版 手机版 电脑版 豆包工作 千问办公',
        where: '这些 App 怎么接、用哪个工具跑这家的模型，看下面的说明。',
        snippet: () => MODEL_APPS_NOTE,
        note: true
      }
    ]
  },
  {
    label: '国内 IDE / 编程助手',
    items: [
      {
        id: 'trae',
        label: 'Trae / Trae CN（字节）',
        keywords: '字节 bytedance 豆包 trae solo marscode',
        where: '设置 → MCP → 添加 → 手动添加，粘贴这段；也可以放进项目里的 .trae/mcp.json（再到设置里打开「项目级 MCP」）。',
        snippet: cursorStyle
      },
      {
        id: 'codebuddy',
        label: 'CodeBuddy / WorkBuddy（腾讯）',
        keywords: '腾讯 tencent 混元 元宝 codebuddy workbuddy 云代码助手',
        where: 'CodeBuddy IDE、CodeBuddy 插件、WorkBuddy：MCP 设置 / 连接器 → 添加（手动配置 / 编辑 JSON），粘贴这段。加不上就用「通用 → 命令行方式」。',
        snippet: cursorStyle
      },
      {
        id: 'lingma',
        label: '通义灵码 / Lingma IDE（阿里）',
        keywords: '阿里 alibaba 通义 灵码 lingma 千问',
        where: 'MCP 服务 → 添加 → 手动添加，粘贴这段；要选类型时选「Streamable HTTP（可流式 HTTP）」。地址里已经带了令牌。加不上就用「通用 → 命令行方式」。',
        snippet: urlOnly
      },
      {
        id: 'qoder',
        label: 'Qoder（阿里）',
        keywords: '阿里 alibaba qoder 千问',
        where: 'IDE：设置 → MCP → 添加（编辑 JSON），粘贴这段；命令行版写进它的 MCP 配置文件。地址里已经带了令牌。',
        snippet: (conn) => json({ mcpServers: { [KEY]: { type: 'streamable-http', url: conn.tokenUrl } } })
      },
      {
        id: 'comate',
        label: '文心快码 Comate（百度）',
        keywords: '百度 baidu 文心 comate 快码',
        where: 'MCP 管理 → 添加 / 手动配置，粘贴这段；要选类型时选「Streamable HTTP」。地址里已经带了令牌。加不上就用「通用 → 命令行方式」。',
        snippet: urlOnly
      }
    ]
  },
  {
    label: '桌面 Agent / 聊天客户端',
    items: [
      {
        id: 'cherry',
        label: 'Cherry Studio',
        keywords: 'cherry 樱桃',
        where:
          '设置 → MCP → 添加 → 从 JSON 导入，粘贴这段；然后在要用的助手的「MCP」页签里把 kb-clip-open 打开（新建的助手默认一个服务都没开）。longRunning 让导出这类长任务不会超时。',
        snippet: (conn) =>
          json({ mcpServers: { [KEY]: { type: 'streamableHttp', url: conn.url, headers: bearer(conn), longRunning: true, timeout: 3600 } } })
      },
      {
        id: 'ccswitch',
        label: 'CC Switch（一键写进 Claude Code / Codex / Gemini / OpenCode / MiniMax Code 等）',
        keywords: 'cc switch ccswitch 一键 导入 claude codex gemini opencode antigravity hermes minimax',
        where:
          '装了 CC Switch 就点下面的「导入到 CC Switch」：它会把这条 MCP 一次写进 Claude Code、Codex、Gemini CLI、OpenCode、Antigravity、MiniMax Code、Hermes 的配置（确认框里能看到）。' +
          '地址指向本机，CC Switch 会提示「指向本机」的风险，这是正常的。',
        snippet: (conn) => json(ccSwitchConfig(conn)),
        action: 'ccswitch'
      },
      {
        id: 'openclaw',
        label: 'OpenClaw / 龙虾系（QClaw 等）',
        keywords: 'openclaw 龙虾 qclaw clawdbot 小龙虾 腾讯电脑管家',
        where: '在终端运行（写进 ~/.openclaw/openclaw.json）；之后 openclaw mcp list 能看到。基于 OpenClaw 的客户端如果有自己的 MCP 设置页，按「通用」填。',
        snippet: (conn) => `openclaw mcp add ${KEY} --url "${conn.tokenUrl}" --transport streamable-http`
      },
      {
        id: 'lmstudio',
        label: 'LM Studio',
        keywords: 'lm studio lmstudio 本地模型',
        where: '右侧 Program 页签 → Install → Edit mcp.json，粘贴这段。',
        snippet: cursorStyle
      },
      {
        id: 'claudeDesktop',
        label: 'Claude Desktop',
        keywords: 'claude anthropic desktop',
        where: '设置 → 开发者 → 编辑配置（claude_desktop_config.json），把 kb-clip-open 加进 mcpServers，然后完全退出再打开。它的配置文件只支持命令行方式。',
        snippet: (conn) => json({ mcpServers: { [KEY]: stdioServer(conn) } })
      }
    ]
  },
  {
    label: '国外 IDE',
    items: [
      { id: 'cursor', label: 'Cursor', where: '写进项目的 .cursor/mcp.json（或 ~/.cursor/mcp.json 对所有项目生效）。', snippet: cursorStyle },
      {
        id: 'windsurf',
        label: 'Windsurf',
        where: '设置 → Cascade → MCP → View Raw Config（~/.codeium/windsurf/mcp_config.json），粘贴这段。',
        snippet: (conn) => json({ mcpServers: { [KEY]: { serverUrl: conn.url, headers: bearer(conn) } } })
      },
      {
        id: 'vscode',
        label: 'VS Code / GitHub Copilot',
        keywords: 'vscode copilot github',
        where: '写进项目的 .vscode/mcp.json。',
        snippet: (conn) => json({ servers: { [KEY]: { type: 'http', url: conn.url, headers: bearer(conn) } } })
      },
      {
        id: 'kiro',
        label: 'Kiro',
        where: '写进工作区的 .kiro/settings/mcp.json（或 ~/.kiro/settings/mcp.json 对所有工作区生效）。',
        snippet: cursorStyle
      },
      {
        id: 'antigravity',
        label: 'Antigravity（Google）',
        keywords: 'google antigravity agy',
        where: '智能体面板右上角 … → MCP Servers → Manage MCP Servers → View raw config（~/.gemini/antigravity/mcp_config.json），粘贴这段。',
        snippet: (conn) => json({ mcpServers: { [KEY]: { serverUrl: conn.url, headers: bearer(conn) } } })
      },
      {
        id: 'jetbrains',
        label: 'JetBrains（AI Assistant / Junie）',
        keywords: 'jetbrains idea pycharm webstorm junie',
        where: '设置 → Tools → AI Assistant → Model Context Protocol (MCP) → 添加，粘贴这段；Junie 在 设置 → Tools → Junie → MCP Settings，同一段。',
        snippet: cursorStyle
      },
      {
        id: 'zed',
        label: 'Zed',
        where: '命令 zed: open settings file 打开 settings.json，把 context_servers 这一段合并进去（Zed 不认 mcpServers）。',
        snippet: (conn) => json({ context_servers: { [KEY]: { url: conn.url, headers: bearer(conn) } } })
      }
    ]
  },
  {
    label: '国外命令行 / 插件',
    items: [
      {
        id: 'claude',
        label: 'Claude Code',
        keywords: 'claude anthropic',
        where: '在终端运行（加 --scope user 对所有项目生效）。令牌放在地址里：有的版本连接前的检测请求不带自定义请求头，令牌放请求头里会被当成未授权。',
        snippet: (conn) => `claude mcp add --transport http ${KEY} "${conn.tokenUrl}"`
      },
      {
        id: 'codex',
        label: 'Codex（OpenAI）',
        keywords: 'openai codex chatgpt',
        where: '加到 ~/.codex/config.toml（命令行、IDE 插件、ChatGPT 桌面版的 Codex 共用这一份）。',
        snippet: (conn) => [`[mcp_servers.${KEY}]`, `url = "${conn.url}"`, `http_headers = { "Authorization" = "Bearer ${conn.token}" }`].join('\n')
      },
      {
        id: 'gemini',
        label: 'Gemini CLI',
        keywords: 'google gemini',
        where: '写进 ~/.gemini/settings.json。timeout 是一次工具调用最长等多久（毫秒）。',
        snippet: (conn) => json({ mcpServers: { [KEY]: { httpUrl: conn.url, headers: bearer(conn), timeout: 3600000 } } })
      },
      {
        id: 'copilotCli',
        label: 'GitHub Copilot CLI',
        keywords: 'github copilot cli',
        where: '写进 ~/.copilot/mcp-config.json；或者在交互界面里 /mcp add，类型选 HTTP 按同样的内容填。',
        snippet: (conn) => json({ mcpServers: { [KEY]: { type: 'http', url: conn.url, headers: bearer(conn), tools: ['*'] } } })
      },
      {
        id: 'opencode',
        label: 'OpenCode',
        keywords: 'opencode sst',
        where: '写进 opencode.json（项目里的或 ~/.config/opencode/opencode.json），已经有内容就把 mcp 这一段合并进去。',
        snippet: (conn) => json({ mcp: { [KEY]: { type: 'remote', url: conn.url, headers: bearer(conn), enabled: true } } })
      },
      {
        id: 'cline',
        label: 'Cline',
        where: 'Cline 面板 → MCP Servers → Configure → Configure MCP Servers，粘进 mcpServers。type 必须是 streamableHttp（驼峰），写错会退回 SSE 连不上。',
        snippet: (conn) => json({ mcpServers: { [KEY]: { type: 'streamableHttp', url: conn.url, headers: bearer(conn) } } })
      },
      {
        id: 'roo',
        label: 'Roo Code',
        keywords: 'roo code roocode',
        where: 'MCP 设置 → 编辑全局 / 项目 MCP（.roo/mcp.json），粘进 mcpServers。注意 Roo 的 type 是 streamable-http（和 Cline 不一样）。',
        snippet: (conn) => json({ mcpServers: { [KEY]: { type: 'streamable-http', url: conn.url, headers: bearer(conn) } } })
      }
    ]
  },
  {
    label: '通用（上面没有的客户端）',
    items: [
      {
        id: 'http',
        label: '支持 Streamable HTTP 的客户端（填地址）',
        keywords: 'http url 通用 其它 其他',
        where:
          '客户端里添加「远程 / HTTP / Streamable HTTP」类型的 MCP 服务，按下面填。只有「SSE」一个选项的老客户端连不上这个地址，用「命令行方式」。',
        snippet: (conn) =>
          [
            '传输方式：Streamable HTTP（可流式传输的 HTTP）',
            `地址：${conn.url}`,
            `请求头：Authorization: Bearer ${conn.token}`,
            '',
            '不能加请求头的客户端，地址改填这个（令牌在地址里）：',
            conn.tokenUrl,
            '',
            '要粘 JSON 的客户端，多数认这种写法：',
            cursorStyle(conn)
          ].join('\n')
      },
      {
        id: 'stdio',
        label: '命令行方式 stdio（所有客户端都支持）',
        keywords: 'stdio 命令 command 通用 其它 其他 本地',
        where:
          '客户端添加「本地 / 命令（stdio）」类型的 MCP 服务时用。走的是 Windows 自带的 PowerShell，不用装 Node.js；令牌不写在配置里，软件换端口、换令牌都不用改配置。第一次启动要两三秒（编译一个小程序缓存起来）。',
        snippet: (conn) =>
          [
            `命令：${conn.stdio.command}`,
            `参数：${conn.stdio.args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)).join(' ')}`,
            '',
            '要粘 JSON 的客户端：',
            json({ mcpServers: { [KEY]: stdioServer(conn) } })
          ].join('\n')
      }
    ]
  }
]

export const MCP_CLIENTS: McpClientDef[] = MCP_CLIENT_GROUPS.flatMap((group) => group.items)

export function mcpConn(status: McpStatus, token: string): McpConn {
  // 令牌是 base64url（只有字母数字 - _），放进查询串不用转义；打码显示时也不会被转成 %E2%80%A2
  return { url: status.url, token, tokenUrl: `${status.url}?token=${token}`, stdio: status.stdio }
}

export function maskToken(token: string): string {
  return token.length > 10 ? `${token.slice(0, 4)}${'•'.repeat(12)}${token.slice(-4)}` : '••••••••'
}

/** 搜索：名字、别名、分组名里任意一个包含关键词（不分大小写） */
export function filterMcpClients(query: string): McpClientGroup[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return MCP_CLIENT_GROUPS
  return MCP_CLIENT_GROUPS.map((group) => ({
    label: group.label,
    items: group.items.filter((item) => {
      const hay = `${item.label} ${item.keywords ?? ''} ${group.label}`.toLowerCase()
      return words.every((word) => hay.includes(word))
    })
  })).filter((group) => group.items.length > 0)
}
