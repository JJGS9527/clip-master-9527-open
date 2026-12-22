import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { MCP_SERVER_KEY, type McpStdioInfo } from '../../shared/mcp'
import { skillWorkflowLines } from './agentSkill'

/**
 * 「装到豆包」：给豆包电脑版装一个「剪辑高手9527开源版」技能。
 *
 * 豆包电脑版的自定义连接器（技能 → 新建自定义连接器）只能在它的界面里建，程序写不进去；
 * 技能是普通文件夹（Agent Skills 格式：SKILL.md + references/），放进豆包工作模式的用户技能目录
 * `<数据目录>\User Data\<配置>\.doubao\agent_mode\workspace\.user_skills\` 就能用 —— 豆包自带的
 * skill-creator-for-work 也往这里写。技能告诉豆包：什么时候用 kb-clip-open 连接器、按什么顺序剪、
 * 云电脑上用不了、连接器缺了怎么引导用户添加。
 *
 * 位置只从 %LOCALAPPDATA% 推（豆包装在哪个盘，数据都在这里）；海外版 Dola 按同一套结构找。
 * 写的内容不含令牌：命令方式不用令牌，URL 方式只说去软件里复制。
 */

export const DOUBAO_SKILL_NAME = `${MCP_SERVER_KEY}-9527`

const APP_DIRS = ['Doubao', 'Dola']
const BRAND_DIRS = ['.doubao', '.dola']

/** 本机豆包 / Dola 工作模式的工作区（每个配置一个；没打开过「工作」模式的配置没有） */
export function doubaoWorkspaces(localAppData = process.env.LOCALAPPDATA ?? ''): string[] {
  if (!localAppData) return []
  const found: string[] = []
  for (const appDir of APP_DIRS) {
    const userData = join(localAppData, appDir, 'User Data')
    let profiles: string[] = []
    try {
      profiles = readdirSync(userData, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
    } catch {
      continue
    }
    for (const profile of profiles) {
      for (const brand of BRAND_DIRS) {
        const workspace = join(userData, profile, brand, 'agent_mode', 'workspace')
        if (existsSync(workspace)) found.push(workspace)
      }
    }
  }
  return found
}

/** 技能文件（相对技能目录的路径 → 内容，UTF-8、LF、不带 BOM：豆包的校验脚本要求文件以 --- 开头） */
export function doubaoSkillFiles(stdio: McpStdioInfo, url: string): Array<{ path: string; content: string }> {
  const key = MCP_SERVER_KEY
  const skill = [
    '---',
    `name: ${DOUBAO_SKILL_NAME}`,
    'description: 用户要用「剪辑高手9527开源版」剪视频时使用：口播剪辑、去口误和停顿、转写、加字幕、强调关键词、包装、镜头推近、配乐音效、套用剪辑风格、导出成片、保存工程，' +
    `或提到 剪辑高手9527开源版、${key} 连接器。通过本地自定义连接器 ${key}（剪辑高手9527开源版 的 MCP 接口）直接操作用户电脑上的软件，只能在本地电脑上运行。`,
    'metadata:',
    '  display_name: 剪辑高手9527开源版',
    `  display_description: 通过本地连接器 ${key} 操作电脑上的剪辑高手9527开源版：导入素材、词级转写、去口误、字幕、包装、配乐、剪辑风格、导出成片。只能在本地电脑上用。`,
    '---',
    '',
    '# 用剪辑高手9527开源版 剪视频',
    '',
    '## 先确认环境',
    '',
    '- 当前任务在云电脑上时，请用户在对话底部切换到「本地电脑」，切换后再继续。自定义连接器只能在本地电脑上用。',
    `- 找不到 ${key} 连接器的工具时，按 [连接器设置](references/setup.md) 告诉用户怎么添加，不要改用剪映、电脑操作或其他软件代替。`,
    '- 工具报连不上或「没找到连接信息」：请用户打开剪辑高手9527开源版，并在「设置 → MCP 接口」里开启。',
    '',
    // 「怎么剪」「规则」和通用技能（agentSkill.ts）是同一段
    ...skillWorkflowLines()
  ].join('\n')
  const setup = [
    '# 连接器设置',
    '',
    '先在剪辑高手9527开源版 里打开「设置 → MCP 接口」并开启（软件要一直开着）。再在豆包电脑版「技能」里点「新建自定义连接器」，两种填法任选一种：',
    '',
    '## 命令方式（推荐，不用填令牌）',
    '',
    `- 服务器名称：${key}`,
    '- 传输类型：STDIO',
    `- 命令：\`${stdio.command}\``,
    '- 参数（一行填一个）：',
    ...stdio.args.map((arg) => `  - \`${arg}\``),
    '',
    '命令行桥从软件维护的连接信息里读地址和令牌，软件换了端口或令牌都不用改这里。',
    '',
    '## 服务器 URL 方式',
    '',
    `- 服务器名称：${key}`,
    '- 传输类型：Streamable HTTP',
    `- 服务器 URL：\`${url}\`（端口以软件「设置 → MCP 接口」里显示的为准）`,
    '- 自定义 Headers：名称 `Authorization`，值 `Bearer ` 加软件里复制的访问令牌',
    '',
    `添加后显示「连接成功」。新建工作任务时选「本地电脑」，在「技能和插件」里加上 ${key}。`,
    ''
  ].join('\n')
  return [
    { path: 'SKILL.md', content: skill },
    { path: join('references', 'setup.md'), content: setup }
  ]
}

export type DoubaoSkillResult = { ok: boolean; message: string; dirs: string[] }

/** 写进每个找到的工作区（已经装过就覆盖成当前版本） */
export function installDoubaoSkill(stdio: McpStdioInfo, url: string, localAppData?: string): DoubaoSkillResult {
  const workspaces = doubaoWorkspaces(localAppData)
  if (!workspaces.length) {
    return {
      ok: false,
      message: '没找到豆包电脑版的工作模式数据：装好豆包电脑版、打开过一次「工作」模式后再点。连接器照样可以按上面的写法手动建。',
      dirs: []
    }
  }
  const files = doubaoSkillFiles(stdio, url)
  const dirs: string[] = []
  const failed: string[] = []
  for (const workspace of workspaces) {
    const dir = join(workspace, '.user_skills', DOUBAO_SKILL_NAME)
    try {
      for (const file of files) {
        const target = join(dir, file.path)
        mkdirSync(dirname(target), { recursive: true })
        writeFileSync(target, file.content, 'utf8')
      }
      dirs.push(dir)
    } catch (error) {
      failed.push(`${dir}：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (!dirs.length) return { ok: false, message: `写不进豆包的技能目录：${failed.join('；')}`, dirs }
  const where = dirs.length > 1 ? `（${dirs.length} 个豆包配置都装了）` : ''
  return {
    ok: true,
    message:
      `已把「剪辑高手9527开源版」技能装进豆包${where}，新开的工作任务就能用（没认出来就重开一下豆包）。` +
      `连接器还要在豆包里建一次：技能 → 新建自定义连接器，按上面的写法填。${failed.length ? `另有 ${failed.length} 处没写进去：${failed.join('；')}` : ''}`,
    dirs
  }
}
