import { useState, type DragEvent } from 'react'
import { pluginToolDescription, pluginToolName, type PluginManifest } from '@kb/plugin-sdk'
import type { PluginInspectResult, PluginPrefKind } from '../../../shared/plugins'
import { openPluginPanel } from '../lib/pluginHost'
import { loadPlugins, usePlugins, type PluginView } from '../lib/plugins'
import { pluginCommandAiEnabled, usePluginAi, type PluginSkillRecord } from '../lib/pluginTools'
import { desktopCall, uiAction, uiFail } from '../lib/uiLog'

const KIND_LABEL = { effect: '效果', lut: 'LUT', doc: '文档', transition: '转场' } as const

/** 权限说的是什么（安装对话框和详情里给人看） */
const PERMISSION_TEXT: Record<string, string> = {
  'project.read': '读取当前工程（时间线、素材列表、字幕、转写）',
  'tools.edit': '修改工程（剪切、加字幕、加效果……每次都能撤销）',
  'tools.openWorld': '调用会联网、调云端模型或可能花钱的软件工具（每次都会先问你）',
  'files.dialog': '弹出系统对话框，读取或保存你亲手选的文件',
  'ui.panel': '在软件里显示自己的面板'
}

function permissionText(permission: string): string {
  if (permission.startsWith('net:')) return `联网访问 ${permission.slice(4)}（只能访问这个域名，https）`
  return PERMISSION_TEXT[permission] ?? permission
}

function sizeText(bytes: number | undefined): string {
  if (!bytes) return '-'
  return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function contentsText(manifest: PluginManifest, skills?: number): string {
  const c = manifest.contributes
  const parts = [
    c.effects.length ? `效果 ${c.effects.length} 个` : '',
    c.luts.length ? `LUT ${c.luts.length} 个` : '',
    c.transitions.length ? `转场 ${c.transitions.length} 个` : '',
    c.commands.length ? `命令 ${c.commands.length} 个` : '',
    c.panels.length ? `面板 ${c.panels.length} 个` : '',
    c.content.docs ? '效果 / 动效文档' : '',
    c.content.skills ? `AI 技能${skills ? ` ${skills} 个` : ''}` : '',
    c.styles.length ? `剪辑风格 ${c.styles.length} 种` : '',
    manifest.main ? '脚本（在沙箱里运行）' : ''
  ].filter(Boolean)
  return parts.join('、') || '无'
}

/** 安装前的确认：把插件包里有什么、来自谁、要什么权限、AI 会看到什么、哪些地方可疑全摊开给用户看 */
function InstallReview(props: { result: PluginInspectResult; busy: boolean; onInstall: () => void; onCancel: () => void }) {
  const { result, busy } = props
  const manifest = result.manifest
  const contributes = manifest?.contributes
  const oldPermissions = new Set(result.existing?.permissions ?? [])
  const added = result.existing && manifest ? manifest.permissions.filter((item) => !oldPermissions.has(item)) : []
  return (
    <div className="plugin-review">
      <h4 className="settings-subtitle">{result.ok ? '确认安装' : '这个插件包装不了'}</h4>
      {manifest ? (
        <>
          <p>
            <strong>{manifest.name}</strong> {manifest.version}
            <span className="plugin-muted">（{manifest.id}）</span>
          </p>
          <p className="hint hint--warn">
            作者「{manifest.author.name}」是插件自己写的，软件<strong>没法验证开发者身份</strong>（插件不签名）。只装你信任的来源发的插件。
          </p>
          {result.existing ? (
            <p className={result.existing.identityChanged ? 'hint hint--warn plugin-danger' : 'hint'}>
              已经装了 {result.existing.version}（作者「{result.existing.author}」），安装会替换成 {manifest.version}。
              {result.existing.identityChanged ? ' 注意：作者名或主页和已装的不一样，可能不是同一个开发者发的。' : ''}
            </p>
          ) : null}
          <ul className="plugin-facts">
            {manifest.description ? <li>说明：{manifest.description}</li> : null}
            {manifest.homepage ? <li>主页：{manifest.homepage}</li> : null}
            {manifest.license ? <li>许可证：{manifest.license}</li> : null}
            <li>内容：{contentsText(manifest)}</li>
            {contributes?.effects.length ? <li>效果：{contributes.effects.map((item) => item.name).join('、')}</li> : null}
            {contributes?.luts.length ? <li>LUT：{contributes.luts.map((item) => item.name).join('、')}</li> : null}
            {contributes?.transitions.length ? <li>转场：{contributes.transitions.map((item) => item.name).join('、')}</li> : null}
            {contributes?.panels.length ? <li>面板：{contributes.panels.map((item) => item.title).join('、')}</li> : null}
            <li>
              文件：{result.fileCount ?? '-'} 个，插件包 {sizeText(result.sizeBytes)}
            </li>
            {result.sha256 ? (
              <li>
                SHA-256：<code className="plugin-code">{result.sha256}</code>
              </li>
            ) : null}
          </ul>
          {manifest.permissions.length ? (
            <div className={added.length ? 'hint hint--warn' : 'hint'}>
              要的权限：
              <ul>
                {manifest.permissions.map((item) => (
                  <li key={item} className={added.includes(item) ? 'plugin-danger' : undefined}>
                    {permissionText(item)}
                    {added.includes(item) ? '（新版本新要的）' : ''}
                  </li>
                ))}
              </ul>
            </div>
          ) : manifest.main ? (
            <p className="hint">脚本不要任何权限：它读不到工程、也联不了网。</p>
          ) : null}
          {contributes?.commands.length ? (
            <div className="hint">
              命令（顶部「插件」菜单里能点；开放给 AI 的，内置 AI 和外部 Agent 看到的就是下面这段文字）：
              <ul>
                {contributes.commands.map((command) => {
                  const flagged = result.aiFlagged.includes(command.id)
                  return (
                    <li key={command.id}>
                      「{command.title}」
                      {command.ai && !flagged ? (
                        <span className="plugin-muted">
                          {' '}
                          AI 看到：<code className="plugin-code">{pluginToolDescription(manifest, command)}</code>
                        </span>
                      ) : (
                        <span className="plugin-muted">{flagged ? ' 文字有注入特征：默认不开放给 AI' : ' 不开放给 AI'}</span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}
          {contributes?.content.skills ? (
            <p className="hint">
              带 AI 技能：装好后默认不启用，要你在插件详情里看过全文、手动打开才会交给 AI。技能可能会让 AI 用内置剪辑工具（加字幕、动效、效果这类改工程的操作），
              具体哪些在详情里列着。
            </p>
          ) : null}
          {contributes?.styles.length ? (
            <p className="hint">
              剪辑风格：{contributes.styles.map((item) => item.name).join('、')}（技能启用后出现在「技能 → 效果预览」里）
            </p>
          ) : null}
        </>
      ) : null}
      {result.injectionHints.length ? (
        <div className="hint hint--warn plugin-danger">
          这些文字像是在给 AI 下指令（插件的名字和说明会被内置 AI 看到）。不确定就别装：
          <ul>
            {result.injectionHints.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {result.errors.length ? (
        <div className="hint hint--warn">
          错误：
          <ul>
            {result.errors.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {result.warnings.length ? (
        <div className="hint">
          提示：
          <ul>
            {result.warnings.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="plugin-actions">
        {result.ok ? (
          <button type="button" className="btn btn--primary" disabled={busy} onClick={props.onInstall}>
            安装
          </button>
        ) : null}
        <button type="button" className="btn" disabled={busy} onClick={props.onCancel}>
          {result.ok ? '取消' : '关闭'}
        </button>
      </div>
    </div>
  )
}

/** 插件技能：先看全文，看过才能启用（方案 7.6） */
function SkillRow(props: { record: PluginSkillRecord; busy: boolean; onToggle: (on: boolean) => void }) {
  const { record } = props
  const [open, setOpen] = useState(false)
  const [seen, setSeen] = useState(record.enabled)
  const title = record.doc?.title || record.doc?.name || record.rel
  return (
    <li>
      <label className="plugin-check">
        <input
          type="checkbox"
          checked={record.enabled}
          disabled={props.busy || Boolean(record.errors.length) || (!seen && !record.enabled)}
          onChange={(event) => props.onToggle(event.target.checked)}
        />
        技能「{title}」<span className="plugin-muted">（{record.slug}）</span>
      </label>
      {' · '}
      <button
        type="button"
        className="btn-link"
        onClick={() => {
          setOpen((value) => !value)
          setSeen(true)
        }}
      >
        {open ? '收起全文' : '查看全文'}
      </button>
      {!seen && !record.enabled ? <span className="plugin-muted"> 先看过全文才能启用</span> : null}
      {record.doc?.description ? <p className="hint">{record.doc.description}</p> : null}
      {record.editTools.length ? (
        <p className={record.openWorldTools.length ? 'hint hint--warn' : 'hint'}>
          会让 AI 用这些内置剪辑工具（改工程，能撤销）：<code className="plugin-code">{record.editTools.join('、')}</code>
          {record.openWorldTools.length ? (
            <>
              <br />
              其中联网 / 调云端模型 / 可能花钱的：<code className="plugin-code">{record.openWorldTools.join('、')}</code>（每次照常先问你）
            </>
          ) : null}
        </p>
      ) : null}
      {record.styles.length ? <p className="hint">带剪辑风格：{record.styles.join('、')}（启用后在「技能 → 效果预览」里能看到、能点「用这个风格」）</p> : null}
      {record.refs.length ? <p className="plugin-muted">引用文档：{record.refs.join('、')}</p> : null}
      {record.errors.map((item) => (
        <p key={item} className="hint hint--warn">
          错误：{item}
        </p>
      ))}
      {record.warnings.map((item) => (
        <p key={item} className="plugin-muted">
          提示：{item}
        </p>
      ))}
      {open ? (
        <pre className="plugin-log plugin-skill-text">
          {[record.markdown, ...record.extras.map((item) => `\n\n======== ${item.label} ========\n\n${item.text}`)].join('')}
        </pre>
      ) : null}
    </li>
  )
}

function PluginRow(props: {
  plugin: PluginView
  busy: boolean
  onToggle: () => void
  onRemove: () => void
  onPref: (kind: PluginPrefKind, key: string, value: boolean | null) => void
}) {
  const { plugin } = props
  const [open, setOpen] = useState(false)
  const prefs = usePlugins((state) => state.prefs)
  const recent = usePluginAi((state) => state.recent[plugin.id])
  // 选整个数组再过滤：选择器每次返回新数组会让 zustand 无限重渲染
  const allSkills = usePluginAi((state) => state.skills)
  const skills = allSkills.filter((item) => item.pluginId === plugin.id)
  const allStyles = usePluginAi((state) => state.styles)
  const styleProblems = allStyles.filter((item) => item.pluginId === plugin.id && item.problem)
  const manifest = plugin.manifest
  const failed = plugin.loaded.filter((item) => !item.ok)
  const status = !manifest
    ? { cls: 'mcp-dot mcp-dot--error', text: '清单有错误，没有加载' }
    : plugin.shadowed
      ? { cls: 'mcp-dot', text: plugin.shadowedBy === 'dev' ? '同 id 的开发目录在用，这一份没加载' : plugin.shadowedBy === 'bundled' ? '软件自带了更新的版本，这一份没加载' : '你装的同 id 插件在用，自带的这一份没加载' }
      : !plugin.enabled
        ? { cls: 'mcp-dot', text: '已停用' }
        : failed.length
          ? { cls: 'mcp-dot mcp-dot--error', text: `已加载，${failed.length} 项失败` }
          : { cls: 'mcp-dot mcp-dot--on', text: `已启用 · ${contentsText(manifest, skills.length)}` }
  const commands = manifest?.contributes.commands ?? []
  const pinned = prefs.pinned.includes(plugin.id)
  return (
    <div className="settings-list__row plugin-row">
      <div className="settings-list__main">
        <strong>
          {manifest?.name ?? plugin.id} {manifest?.version ?? ''}
        </strong>
        <span className="plugin-muted">
          {' '}
          {plugin.id} · {plugin.source === 'dev' ? '开发目录' : plugin.source === 'bundled' ? '随软件自带' : '已安装'}
          {manifest ? (plugin.source === 'bundled' ? ` · 作者「${manifest.author.name}」` : ` · 作者「${manifest.author.name}」（未经验证）`) : ''}
        </span>
        {plugin.update ? (
          <p className="hint hint--warn">
            有新版本 {plugin.update.version}
            {plugin.update.notes ? `：${plugin.update.notes}` : ''}{' '}
            <button type="button" className="btn-link" onClick={() => void window.desktop.pluginsOpenUpdate(plugin.id).catch(() => undefined)}>
              打开下载页
            </button>
            <span className="plugin-muted">（下载后拖进这一页安装，软件不会自动更新插件）</span>
          </p>
        ) : null}
        <p className="hint">
          <span className={status.cls} />
          {status.text}
          {plugin.injectionHints.length ? ' · 有像是给 AI 下指令的文字' : ''}
          {' · '}
          <button type="button" className="btn-link" onClick={() => setOpen((value) => !value)}>
            {open ? '收起' : '详情'}
          </button>
        </p>
        {open ? (
          <div className="plugin-detail">
            <p className="hint plugin-path">{plugin.dir}</p>
            {plugin.sha256 ? (
              <p className="hint">
                安装包 SHA-256：<code className="plugin-code">{plugin.sha256}</code>
                {plugin.installedAt ? ` · 安装于 ${new Date(plugin.installedAt).toLocaleString()}` : ''}
              </p>
            ) : null}
            {manifest?.permissions.length ? (
              <div className="hint">
                权限：
                <ul>
                  {manifest.permissions.map((item) => (
                    <li key={item}>{permissionText(item)}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {plugin.loaded.length ? (
              <ul className="plugin-facts">
                {plugin.loaded.map((item) => (
                  <li key={`${item.kind}:${item.id}`}>
                    {item.ok ? '✓' : '✗'} {KIND_LABEL[item.kind]}「{item.name}」
                    {item.error ? <pre className="plugin-log">{item.error}</pre> : null}
                    {item.note ? <span className="plugin-muted"> {item.note}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {manifest && commands.length ? (
              <div className="hint">
                命令：
                {plugin.active ? (
                  <label className="plugin-check">
                    <input type="checkbox" checked={pinned} disabled={props.busy} onChange={(event) => props.onPref('pinned', plugin.id, event.target.checked)} />
                    常驻（这个插件开放给 AI 的命令每轮都发给内置 AI，不用它先搜；会多占一点上下文）
                  </label>
                ) : null}
                <ul>
                  {commands.map((command) => {
                    const flagged = plugin.aiFlagged.includes(command.id)
                    const on = pluginCommandAiEnabled(prefs, plugin.id, command, flagged)
                    return (
                      <li key={command.id}>
                        <label className="plugin-check">
                          <input
                            type="checkbox"
                            checked={on}
                            disabled={props.busy}
                            onChange={(event) => props.onPref('ai', `${plugin.id}/${command.id}`, event.target.checked)}
                          />
                          「{command.title}」允许内置 AI / 外部 Agent 调用
                        </label>
                        {flagged ? <span className="plugin-danger"> 文字有注入特征，默认关</span> : null}
                        <p className="plugin-muted">
                          {command.summary} · 工具名 <code className="plugin-code">{pluginToolName(plugin.id, command.id)}</code>
                        </p>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ) : null}
            {manifest && plugin.active && manifest.contributes.panels.length && manifest.permissions.includes('ui.panel') ? (
              <p className="hint">
                面板：
                {manifest.contributes.panels.map((panel) => (
                  <button key={panel.id} type="button" className="btn-link" onClick={() => void openPluginPanel(plugin.id, panel.id)}>
                    打开「{panel.title}」
                  </button>
                ))}
              </p>
            ) : null}
            {skills.length ? (
              <div className="hint">
                AI 技能（第三方写给 AI 的工作流：看过全文、确认没问题再启用；启用后 AI 加载它时，本轮的联网、导出等操作会先问你）：
                <ul>
                  {skills.map((record) => (
                    <SkillRow
                      key={record.key}
                      record={record}
                      busy={props.busy}
                      onToggle={(on) => props.onPref('skill', record.key, on)}
                    />
                  ))}
                </ul>
              </div>
            ) : null}
            {styleProblems.length ? (
              <div className="hint hint--warn">
                剪辑风格的问题：
                <ul>
                  {styleProblems.map((item) => (
                    <li key={item.id}>
                      「{item.name}」：{item.problem}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {recent?.length ? (
              <div className="hint">
                最近被 AI 调用：
                <ul>
                  {recent.slice(0, 8).map((item) => (
                    <li key={`${item.at}:${item.tool}`}>
                      {new Date(item.at).toLocaleTimeString()} {item.channel === 'mcp' ? '外部 Agent' : '内置 AI'} · {item.tool} ·{' '}
                      {item.ok ? '成功' : `失败${item.message ? `（${item.message}）` : ''}`}
                      {item.confirmed ? ' · 你确认过' : ''} · {item.ms} ms
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {[...plugin.errors.map((item) => `错误：${item}`), ...plugin.warnings.map((item) => `提示：${item}`), ...plugin.injectionHints.map((item) => `像是给 AI 下指令：${item}`)].map(
              (item) => (
                <p key={item} className="hint">
                  {item}
                </p>
              )
            )}
          </div>
        ) : null}
      </div>
      {manifest ? (
        <button type="button" className="btn" disabled={props.busy} onClick={props.onToggle}>
          {plugin.enabled ? '停用' : '启用'}
        </button>
      ) : null}
      {plugin.source === 'bundled' ? null : (
        <button type="button" className="btn" disabled={props.busy} onClick={props.onRemove}>
          {plugin.source === 'dev' ? '移除开发目录' : '卸载'}
        </button>
      )}
    </div>
  )
}

/**
 * 设置 → 插件。
 *
 * 安装分两步：先选文件（或拖进来），主进程解到暂存目录校验，界面把内容、来源、权限、AI 会看到的文字、可疑文字摊开；
 * 用户点「安装」才真正装上。插件不签名，这一步就是用户把关的地方。
 */
export function PluginSection() {
  const plugins = usePlugins((state) => state.plugins)
  const loading = usePlugins((state) => state.loading)
  const loadedAt = usePlugins((state) => state.loadedAt)
  const [review, setReview] = useState<PluginInspectResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [dragging, setDragging] = useState(false)

  const run = async <T,>(label: string, call: () => Promise<T>): Promise<T | null> => {
    uiAction('settings', label)
    setBusy(true)
    try {
      return await desktopCall('settings', label, call)
    } catch (error) {
      setNote(uiFail('settings', `${label}失败`, error))
      return null
    } finally {
      setBusy(false)
    }
  }

  const showInspect = (result: PluginInspectResult | null): void => {
    if (!result || result.canceled) return
    setNote('')
    setReview(result)
  }

  const install = async (): Promise<void> => {
    if (!review?.stagingId) return
    const result = await run('安装插件', () => window.desktop.pluginsInstall(review.stagingId as string))
    if (result) {
      setNote(result.message)
      if (result.ok) setReview(null)
    }
  }

  const cancel = (): void => {
    const stagingId = review?.stagingId
    setReview(null)
    if (stagingId) void window.desktop.pluginsCancelInstall(stagingId).catch(() => undefined)
  }

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (!file) return
    const path = window.desktop.pathFromFile(file)
    if (!path) {
      setNote('拿不到这个文件的路径，请用「从文件安装」')
      return
    }
    void run('检查拖入的插件包', () => window.desktop.pluginsInspectPath(path)).then(showInspect)
  }

  const toggle = async (plugin: PluginView): Promise<void> => {
    const result = await run(plugin.enabled ? '停用插件' : '启用插件', () => window.desktop.pluginsSetEnabled(plugin.id, !plugin.enabled))
    if (result) setNote(`「${plugin.manifest?.name ?? plugin.id}」${result.message}`)
  }

  const setPref = async (kind: PluginPrefKind, key: string, value: boolean | null): Promise<void> => {
    const result = await run('修改插件设置', () => window.desktop.pluginsSetPref(kind, key, value))
    if (result && !result.ok) setNote(result.message)
  }

  const remove = async (plugin: PluginView): Promise<void> => {
    if (plugin.source === 'dev') {
      const result = await run('移除开发目录', () => window.desktop.pluginsRemoveDev(plugin.dir))
      if (result) setNote(result.message)
      return
    }
    const choice = await window.desktop.confirmDialog({
      title: '卸载插件',
      message: `卸载「${plugin.manifest?.name ?? plugin.id}」？`,
      detail:
        '插件目录会移到回收站，插件自己存的数据和登录信息一起删除。工程里用到它的效果参数会保留，画面暂时原样通过（转场退回叠化），重新安装后恢复。',
      buttons: ['卸载', '取消'],
      defaultId: 1,
      cancelId: 1,
      type: 'question'
    })
    if (choice !== 0) return
    const result = await run('卸载插件', () => window.desktop.pluginsUninstall(plugin.id))
    if (result) setNote(result.message)
  }

  return (
    <div
      className={`plugin-section${dragging ? ' is-dragging' : ''}`}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <h3 className="settings-title">插件</h3>
      <p className="hint">
        插件由第三方开发者自由制作和发布，软件<strong>不审核、不签名</strong>：只装你信任的来源。插件能提供
        <strong>着色器效果、LUT 调色、着色器转场、效果 / 动效文档、命令、面板和 AI 技能</strong>。
        带脚本的插件跑在沙箱里：读不到你的文件和账号，只能做它声明过的权限里的事，联网只能访问它声明的域名。
        <br />
        插件命令在顶部「插件」菜单里，也可以开放给内置 AI 和外部 Agent（MCP）调用：AI 看到的描述由软件生成，插件返回的内容只当数据，
        联网、导出这类操作会先问你。
        <br />
        把 .kbplugin 文件拖到这一页，或点「从文件安装」。开发者可以「添加开发目录」直接加载未打包的插件，改文件保存后自动重新加载
        （开发文档见软件目录下 packages/plugin-sdk/README.md）。
      </p>
      <div className="plugin-actions">
        <button
          type="button"
          className="btn btn--primary"
          disabled={busy}
          onClick={() => void run('选择插件包', () => window.desktop.pluginsInspect()).then(showInspect)}
        >
          从文件安装…
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => void run('添加插件开发目录', () => window.desktop.pluginsAddDev()).then((result) => result && setNote(result.message))}
        >
          添加开发目录…
        </button>
        <button type="button" className="btn" onClick={() => void window.desktop.pluginsOpenDir().catch(() => undefined)}>
          打开插件目录
        </button>
        <button type="button" className="btn" disabled={loading} onClick={() => void loadPlugins('manual')}>
          {loading ? '正在加载…' : '重新加载'}
        </button>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => void run('检查插件更新', () => window.desktop.pluginsCheckUpdates()).then((result) => result && setNote(result.message))}
        >
          检查更新
        </button>
      </div>
      {note ? <p className="hint">{note}</p> : null}
      {review ? <InstallReview result={review} busy={busy} onInstall={() => void install()} onCancel={cancel} /> : null}
      <h4 className="settings-subtitle">已有插件（{plugins.length}）</h4>
      {!plugins.length ? <p className="hint">{loadedAt ? '还没有插件。' : '正在读取…'}</p> : null}
      {plugins.map((plugin) => (
        <PluginRow
          key={plugin.key}
          plugin={plugin}
          busy={busy}
          onToggle={() => void toggle(plugin)}
          onRemove={() => void remove(plugin)}
          onPref={(kind, key, value) => void setPref(kind, key, value)}
        />
      ))}
    </div>
  )
}
