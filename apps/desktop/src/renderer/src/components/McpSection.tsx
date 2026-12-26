import { useCallback, useEffect, useMemo, useState } from 'react'
import { useExperimental } from '../lib/experimental'
import {
  MCP_LONG_CALL_DEFAULT_SEC,
  MCP_LONG_CALL_MAX_SEC,
  MCP_LONG_CALL_MIN_SEC,
  MCP_PORT_MAX,
  MCP_PORT_MIN,
  buildMcpToolList,
  normalizeMcpLongCall,
  normalizeMcpPort,
  type McpSettingsPatch,
  type McpStatus,
  type McpToolMode
} from '../../../shared/mcp'
import { CC_SWITCH_TARGETS, MCP_CLIENTS, filterMcpClients, maskToken, mcpConn } from '../lib/mcpClients'
import { desktopCall, uiAction, uiFail } from '../lib/uiLog'

function timeText(at: number): string {
  const d = new Date(at)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * 设置 → MCP 接口。
 *
 * 打开后，本机支持 MCP 的 AI 工具（各家写法见 lib/mcpClients.ts）里的 Agent 就能通过 MCP 调软件的剪辑工具
 * （和内置 AI 同一套工具，改的就是这里打开着的工程）。服务只监听本机 127.0.0.1，每个请求都要带访问令牌。
 */
export function McpSection() {
  const [status, setStatus] = useState<McpStatus | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [reveal, setReveal] = useState(false)
  const [client, setClient] = useState<string>(MCP_CLIENTS[0].id)
  const [query, setQuery] = useState('')
  const [portDraft, setPortDraft] = useState('')
  const [longDraft, setLongDraft] = useState('')
  const [agentInfo, setAgentInfo] = useState<Awaited<ReturnType<typeof window.desktop.mcpAgentInstallInfo>> | null>(null)
  const groups = useMemo(() => filterMcpClients(query), [query])
  useEffect(() => {
    void window.desktop.mcpAgentInstallInfo().then(setAgentInfo, () => setAgentInfo(null))
  }, [])

  const refresh = useCallback((): void => {
    void desktopCall('settings', 'mcpStatus', () => window.desktop.mcpStatus())
      .then((next) => {
        setStatus(next)
        setPortDraft(String(next.settings.port))
        setLongDraft(String(next.settings.longCallSec))
      })
      .catch((error: unknown) => setNote(uiFail('settings', '读取 MCP 接口状态失败', error)))
  }, [])

  useEffect(() => {
    refresh()
    // 推过来的状态不带令牌：保留手上那份
    return window.desktop.onMcpStatus((next) => setStatus((prev) => ({ ...next, token: prev?.token ?? '' })))
  }, [refresh])

  const save = async (patch: McpSettingsPatch, label: string): Promise<void> => {
    uiAction('settings', label, { ...patch })
    setBusy(true)
    try {
      const next = await desktopCall('settings', 'mcpSave', () => window.desktop.mcpSave(patch))
      setStatus(next)
      setPortDraft(String(next.settings.port))
      setLongDraft(String(next.settings.longCallSec))
      setNote(next.error ? next.error : next.running ? `已在 ${next.url} 上运行` : next.settings.enabled ? '' : '已关闭')
    } catch (error) {
      setNote(uiFail('settings', '保存 MCP 设置失败', error, { ...patch }))
    } finally {
      setBusy(false)
    }
  }

  const commitPort = (): void => {
    if (!status) return
    const port = normalizeMcpPort(portDraft)
    if (String(port) !== portDraft.trim()) {
      setNote(`端口要在 ${MCP_PORT_MIN}–${MCP_PORT_MAX} 之间`)
      setPortDraft(String(status.settings.port))
      return
    }
    if (port !== status.settings.port) void save({ port }, '改 MCP 端口')
  }

  const commitLongCall = (): void => {
    if (!status) return
    const sec = normalizeMcpLongCall(longDraft.trim() === '' ? undefined : longDraft)
    // 写的数被夹过（太小 / 太大 / 不是数）：输入框改回实际生效的值，并说一句
    if (String(sec) !== longDraft.trim()) setNote(sec ? `长任务转后台按 ${sec} 秒算（${MCP_LONG_CALL_MIN_SEC}–${MCP_LONG_CALL_MAX_SEC} 秒，0 = 不转）` : '长任务不转后台（一直等到跑完）')
    setLongDraft(String(sec))
    if (sec !== status.settings.longCallSec) void save({ longCallSec: sec }, '改 MCP 长任务转后台秒数')
  }

  const regenerate = async (): Promise<void> => {
    const choice = await window.desktop.confirmDialog({
      title: '重新生成访问令牌',
      message: '换一个新的访问令牌吗？',
      detail: '旧令牌立即失效：已经配好的 IDE 都要换成新令牌（重新复制下面的配置）才能再连上。',
      buttons: ['重新生成', '取消'],
      defaultId: 1,
      cancelId: 1,
      type: 'question'
    })
    if (choice !== 0) return
    uiAction('settings', '重新生成 MCP 访问令牌')
    try {
      const next = await desktopCall('settings', 'mcpRegenerateToken', () => window.desktop.mcpRegenerateToken())
      setStatus(next)
      setNote('已换成新令牌，记得更新 IDE 里的配置')
    } catch (error) {
      setNote(uiFail('settings', '重新生成 MCP 访问令牌失败', error))
    }
  }

  const copy = async (text: string, what: string): Promise<void> => {
    setNote((await copyText(text)) ? `已复制${what}` : `复制失败，请手动选中复制`)
  }

  const accountDesk = useExperimental('accountDesk')
  const toolCount = useMemo(() => {
    const count = (mode: McpToolMode): number => buildMcpToolList(mode, accountDesk).length
    return { core: count('core'), all: count('all') }
  }, [accountDesk])

  if (!status) {
    return (
      <>
        <h3 className="settings-title">MCP 接口（外部 Agent 操作软件）</h3>
        <p className="hint">{note || '正在读取…'}</p>
      </>
    )
  }

  const { settings, token, url } = status
  // 搜索把当前选中的那一项过滤掉了：显示过滤结果里的第一项（不改用户的选择，清空搜索就回来）
  const visible = groups.flatMap((group) => group.items)
  const clientInfo = visible.find((item) => item.id === client) ?? visible[0] ?? MCP_CLIENTS[0]
  const realSnippet = clientInfo.snippet(mcpConn(status, token))
  const shownSnippet = reveal ? realSnippet : clientInfo.snippet(mcpConn(status, maskToken(token)))
  const dot = status.error ? 'mcp-dot mcp-dot--error' : status.running ? 'mcp-dot mcp-dot--on' : 'mcp-dot'
  const stateText = status.error
    ? `启动失败：${status.error}`
    : status.running
      ? `运行中：${url}${status.bridgeReady ? '' : '（界面还没准备好，调用会先等一会儿）'}`
      : '未开启'

  return (
    <>
      <h3 className="settings-title">MCP 接口（外部 Agent 操作软件）</h3>
      <p className="hint">
        打开后，装在这台电脑上、支持 MCP 的 AI 工具（MiMo Code、DeepSeek Harness、Qwen Code、Kimi Code、ZCode、MiniMax Code、Trae、CodeBuddy、
        通义灵码、Cherry Studio、Claude Code、Cursor、Codex……）里的 Agent 可以通过 MCP 直接操作这个软件做自动剪辑：
        导入素材、转写、剪气口和口误、落字幕、加包装和配乐、抓帧核对、导出。用的是和内置 AI <strong>同一套工具</strong>，
        改的就是这里正打开着的工程，每一步都能 Ctrl+Z 撤销。
        <br />
        服务<strong>只监听本机</strong>（127.0.0.1），局域网里的其他电脑连不上；每个请求都要带下面的访问令牌。
        软件里的内置 AI 正在跑任务时，外部调用会被拒绝，免得两边同时改一个工程。
      </p>

      <label className="music-dialog__field">
        <span>MCP 接口</span>
        <select
          value={settings.enabled ? 'on' : 'off'}
          disabled={busy}
          onChange={(event) => void save({ enabled: event.target.value === 'on' }, event.target.value === 'on' ? '开启 MCP 接口' : '关闭 MCP 接口')}
        >
          <option value="off">关闭（默认）</option>
          <option value="on">开启</option>
        </select>
      </label>
      <p className="hint">
        <span className={dot} />
        {stateText}
        {status.running ? ` · 累计调用 ${status.totalCalls} 次${status.failedCalls ? `（失败 ${status.failedCalls}）` : ''}${status.inFlight ? ` · 正在执行 ${status.inFlight} 个` : ''}` : ''}
      </p>

      <h4 className="settings-subtitle">连接设置</h4>
      <label className="music-dialog__field">
        <span>端口（{MCP_PORT_MIN}–{MCP_PORT_MAX}；改了要同步改 AI 工具里的地址，命令行方式不用改）</span>
        <input
          type="number"
          min={MCP_PORT_MIN}
          max={MCP_PORT_MAX}
          value={portDraft}
          disabled={busy}
          onChange={(event) => setPortDraft(event.target.value)}
          onBlur={commitPort}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commitPort()
          }}
        />
      </label>
      <label className="music-dialog__field">
        <span>给 Agent 的工具清单</span>
        <select value={settings.toolMode} disabled={busy} onChange={(event) => void save({ toolMode: event.target.value as McpToolMode }, '改 MCP 工具清单模式')}>
          <option value="core">精简（推荐）：口播剪辑主线 {toolCount.core} 个，其余用 search_tools 查、call_tool 调</option>
          <option value="all">全部 {toolCount.all} 个（部分客户端有工具数量上限，描述也更占外部模型的上下文）</option>
        </select>
      </label>
      <p className="hint">改了工具清单后，在 AI 工具里重连一次这个 MCP 服务（或等一分钟）就能看到新的工具列表。</p>

      <h4 className="settings-subtitle">自动执行</h4>
      <label className="music-dialog__field">
        <span>外部 AI 剪的时候要不要停下来问你</span>
        <select
          value={settings.autoRun ? (settings.autoSpend ? 'all' : 'on') : 'off'}
          disabled={busy}
          onChange={(event) => {
            const value = event.target.value
            void save(
              { autoRun: value !== 'off', autoSpend: value === 'all' },
              value === 'off' ? '关闭 MCP 自动执行' : value === 'all' ? '开启 MCP 自动执行（付费生成也不问）' : '开启 MCP 自动执行'
            )
          }}
        >
          <option value="on">自动执行（默认）：按它推荐的做法一路剪完，付费生成先问你</option>
          <option value="all">全自动：付费生成（云端配音 / 配乐 / 出图 / 生视频）也不问</option>
          <option value="off">关：结构改动先给方案、花钱和不可逆的操作先问你</option>
        </select>
      </label>
      <p className="hint">
        开着时，豆包这类外部 AI 遇到要选的地方（字幕语言、剪多剪少、用哪种风格）按它推荐的那一项直接做，技能里的「确认节点」也不停，
        做完一次性汇报；导出遇到同名文件自动加序号，不弹框。下载大模型、删除磁盘文件、缺你才有的素材或事实时，它照样会问。
        改了以后，在 AI 工具里新开一个会话最稳（它在会话开头读规矩，之后每次读状态时也会看到）。
      </p>
      <label className="music-dialog__field">
        <span>长任务转后台（秒；0 = 不转，一直等到跑完）</span>
        <input
          type="number"
          min={0}
          max={MCP_LONG_CALL_MAX_SEC}
          value={longDraft}
          disabled={busy}
          onChange={(event) => setLongDraft(event.target.value)}
          onBlur={commitLongCall}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commitLongCall()
          }}
        />
      </label>
      <p className="hint">
        导出、配音、渲染 MG、风格编排这类工具常常要几分钟，豆包等客户端一次工具调用最多等 60 秒，到点就当失败了（其实软件里还在跑）。
        超过这个秒数还没跑完，就先告诉它「还在跑」和任务号，它再用 wait_job 等结果。默认 {MCP_LONG_CALL_DEFAULT_SEC} 秒；客户端的超时设得很长的可以改成 0。
      </p>
      {status.jobs?.length ? (
        <div className="settings-list">
          {status.jobs.slice(0, 6).map((job) => (
            <div key={job.id} className="settings-list__row">
              <div className="settings-list__main">
                <strong>
                  {job.done ? (job.ok ? '✓' : '✗') : '⏳'} 后台任务 {job.tool}
                  <span className="storage-size">
                    {timeText(job.startedAt)} 开始 · {job.done ? '跑完了，等它来取结果' : '还在跑'}
                    {job.client ? ` · ${job.client}` : ''}
                  </span>
                </strong>
                {job.progress && !job.done ? <p className="hint">{job.progress}</p> : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <h4 className="settings-subtitle">访问令牌</h4>
      <div className="settings-list__row">
        <div className="settings-list__main">
          <strong style={{ fontFamily: 'Consolas, monospace' }}>{reveal ? token : maskToken(token)}</strong>
          <p className="hint">令牌等同于这台电脑上操作软件的钥匙：别发给别人，也别提交进公开的代码仓库。</p>
        </div>
        <button type="button" className="btn" onClick={() => setReveal((value) => !value)}>
          {reveal ? '隐藏' : '显示'}
        </button>
        <button type="button" className="btn" disabled={!token} onClick={() => void copy(token, '访问令牌')}>
          复制
        </button>
        <button type="button" className="btn" onClick={() => void regenerate()}>
          重新生成
        </button>
      </div>

      <h4 className="settings-subtitle">让你的 AI 工具自己接入</h4>
      <p className="hint">
        用 Claude Code、Codex、Cursor、Kiro、VS Code、Gemini CLI、Qwen Code、OpenCode、Kimi Code、MiMo Code 这类能跑终端命令的 AI 工具时，
        不用自己抄配置：点「复制给 AI 的接入指令」，粘贴给它，它会读安装目录里的 AGENTS.md、运行 kb-agent 把 kb-clip-open 写进它自己的 MCP 配置，
        再检查连没连上。也可以只把安装目录告诉它。指令里不含访问令牌。
        {agentInfo && !agentInfo.packaged ? '（这是开发版：命令是 electron.exe 加应用目录；安装版里是安装目录下的 kb-agent.cmd。）' : ''}
      </p>
      {agentInfo ? (
        <>
          <label className="music-dialog__field">
            <span>复制给 AI 工具的话</span>
            <textarea className="mcp-snippet" readOnly rows={Math.min(12, agentInfo.prompt.split('\n').length + 1)} value={agentInfo.prompt} />
          </label>
          <div className="mcp-actions" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '6px 0 14px' }}>
            <button type="button" className="btn" onClick={() => void copy(agentInfo.prompt, '给 AI 的接入指令')}>
              复制给 AI 的接入指令
            </button>
            <button type="button" className="btn" onClick={() => void copy(agentInfo.installDir, '安装目录')}>
              复制安装目录
            </button>
            {agentInfo.agentsMdExists ? (
              <button
                type="button"
                className="btn"
                onClick={() =>
                  void window.desktop.mcpOpenAgentsMd().then((r) => {
                    if (!r.ok) setNote(r.message)
                  })
                }
              >
                打开 AGENTS.md
              </button>
            ) : null}
          </div>
        </>
      ) : null}

      <h4 className="settings-subtitle">在 AI 工具里配置</h4>
      <p className="hint">
        任何支持 MCP 的 AI 工具都能连（编程 IDE、命令行 Agent、桌面 Agent、聊天客户端都行），下面列了常用的写法，可以按工具名或厂商搜；
        列表里没有的，选「通用」里的两种之一。
        <strong>MCP 连的是客户端，不是模型</strong>：想用 DeepSeek、千问、豆包、MiMo 的模型来剪，用它们家（或任意一个）支持 MCP 的工具，
        在那个工具里选这家的模型即可 —— 搜「豆包」「千问」看对应的说明。
        <strong>网页版 / 云端的 Agent</strong>（扣子、各家网页版对话）连不到你电脑上的软件。
      </p>
      <label className="music-dialog__field">
        <span>搜索（工具名或厂商，例如「豆包」「DeepSeek」「千问」「腾讯」）</span>
        <input type="search" value={query} placeholder={`共 ${MCP_CLIENTS.length} 种写法`} onChange={(event) => setQuery(event.target.value)} />
      </label>
      {query && !visible.length ? <p className="hint">没找到「{query}」：选「通用」里的两种之一，所有支持 MCP 的客户端都能用。</p> : null}
      <label className="music-dialog__field">
        <span>客户端</span>
        <select value={clientInfo.id} onChange={(event) => setClient(event.target.value)}>
          {groups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <p className="hint">{clientInfo.where}</p>
      {clientInfo.note ? (
        <p className="hint mcp-note">{shownSnippet}</p>
      ) : (
        <label className="music-dialog__field">
          <textarea className="mcp-snippet" readOnly rows={Math.min(18, shownSnippet.split('\n').length + 1)} value={shownSnippet} />
        </label>
      )}
      <div className="error-boundary__actions">
        {clientInfo.action === 'ccswitch' ? (
          <button
            type="button"
            className="btn"
            disabled={!settings.enabled}
            title={`一次写进 ${CC_SWITCH_TARGETS}`}
            onClick={() => {
              uiAction('settings', '导入到 CC Switch')
              void desktopCall('settings', 'mcpOpenCcSwitch', () => window.desktop.mcpOpenCcSwitch())
                .then((result) => setNote(result.message))
                .catch((error: unknown) => setNote(uiFail('settings', '打开 CC Switch 失败', error)))
            }}
          >
            导入到 CC Switch
          </button>
        ) : null}
        {clientInfo.action === 'doubao' ? (
          <button
            type="button"
            className="btn"
            title="把「剪辑高手9527开源版」技能写进豆包电脑版（工作模式的用户技能）：告诉豆包什么时候用 kb-clip-open 连接器、按什么顺序剪"
            onClick={() => {
              uiAction('settings', '装到豆包')
              void desktopCall('settings', 'mcpInstallDoubaoSkill', () => window.desktop.mcpInstallDoubaoSkill())
                .then((result) => setNote(result.message))
                .catch((error: unknown) => setNote(uiFail('settings', '装豆包技能失败', error)))
            }}
          >
            装到豆包
          </button>
        ) : null}
        {clientInfo.skillPackage ? (
          <button
            type="button"
            className="btn"
            title="把「剪辑高手9527开源版」技能打成 zip 放进下载文件夹，用来在千问办公、Kimi Work 这类软件里上传；本机装了千问办公 / Kimi Code 的会直接装进去。技能里不含令牌"
            onClick={() => {
              uiAction('settings', `导出技能包：${clientInfo.label}`)
              void desktopCall('settings', 'mcpExportSkill', () => window.desktop.mcpExportSkill())
                .then((result) => setNote(result.message))
                .catch((error: unknown) => setNote(uiFail('settings', '导出技能包失败', error)))
            }}
          >
            导出技能包
          </button>
        ) : null}
        {clientInfo.writeTarget ? (
          <button
            type="button"
            className="btn"
            title="把上面这一项合并进它的配置文件（只动 kb-clip-open 这一项，原文件先备份；有注释的配置文件不会自动改）"
            onClick={() => {
              const target = clientInfo.writeTarget
              if (!target) return
              uiAction('settings', `一键写进配置：${clientInfo.label}`)
              void desktopCall('settings', 'mcpWriteClientConfig', () => window.desktop.mcpWriteClientConfig(target))
                .then((result) => setNote(result.message))
                .catch((error: unknown) => setNote(uiFail('settings', '写客户端配置失败', error)))
            }}
          >
            一键写进配置
          </button>
        ) : null}
        {clientInfo.note ? null : (
          <button type="button" className="btn" onClick={() => void copy(realSnippet, `${clientInfo.label} 的配置${/Bearer|token=/.test(realSnippet) ? '（含令牌）' : ''}`)}>
            复制配置
          </button>
        )}
        <button type="button" className="btn" onClick={() => void copy(url, '服务地址')}>
          复制地址
        </button>
        <button type="button" className="btn" onClick={refresh}>
          刷新状态
        </button>
        {note ? <span className="error-boundary__hint">{note}</span> : null}
      </div>
      <p className="hint">
        配好后对 Agent 说「用剪辑高手9527开源版 把 D:\素材\第12期.mp4 剪成竖屏口播，去掉口误和气口，配字幕后导出」即可，
        Agent 第一次接手时会读软件的剪辑守则（editing_guide）。哪种写法都连不上时，换成「通用 → 命令行方式」：所有支持 MCP 的客户端都认它。
        配置里带着令牌，别把配置文件发给别人或提交进公开的代码仓库。
      </p>

      <h4 className="settings-subtitle">最近调用</h4>
      {status.recent.length ? (
        <div className="settings-list">
          {status.recent.slice(0, 12).map((item, index) => (
            <div key={`${item.at}-${index}`} className="settings-list__row">
              <div className="settings-list__main">
                <strong>
                  {item.ok ? '✓' : '✗'} {item.tool}
                  <span className="storage-size">
                    {timeText(item.at)} · {item.ms >= 1000 ? `${(item.ms / 1000).toFixed(1)} 秒` : `${item.ms} ms`}
                    {item.client ? ` · ${item.client}` : ''}
                  </span>
                </strong>
                {item.message ? (
                  <p className="hint" title={item.message}>
                    {item.message}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="hint">还没有外部调用。</p>
      )}
    </>
  )
}
