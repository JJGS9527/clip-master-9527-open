/**
 * 豆包电脑版（2.38 起，Chromium 内核）的操作：全部走 Windows UI 自动化（按控件名字找、Invoke，不靠坐标），
 * 只有往输入框里粘贴 / 回车要把窗口拉到前台、发真按键。控件名字是 2026-12-06 在本机豆包上读出来的：
 *
 * - 左栏「新工作任务 Ctrl N」按钮；输入框里的占位字「发消息或创建任务...」；
 * - 输入框下面一排：「本地电脑」「项目」「按需确认」（权限：始终询问 / 按需确认 / 全部允许）「技能」「插件」，最右是模型按钮（名字 = 当前模型，如「豆包 2.1 Lite 自动」）；
 * - 点模型按钮弹出菜单，每项是 MenuItem，名字 = 模型名 + 倍率（「DeepSeek V4 Pro 0.46x」「Kimi K3.1 Pro 0.95x」），另有「自动 小额免费」「推理强度」。
 *
 * 豆包改版后名字变了就找不到：这里找不到时返回说清楚哪一步没找到，不乱点。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { findWindows, win, type WinInfo } from './winHelper'

// 「插件 · 技能」的创作专题说明里也含“豆包”，不能把宣传按钮认成模型选择器。
const MODEL_RE = /^(?:豆包(?:\s|\d|$)|Doubao|DeepSeek|GLM|Qwen|通义|Kimi|MiniMax|Step|MiMo|Seed|自动(?:\s|$))/i

export async function doubaoWindow(): Promise<WinInfo | null> {
  const list = await findWindows('Doubao')
  const mains = list.filter((w) => /豆包|Doubao/i.test(w.title) && w.cls === 'Chrome_WidgetWin_1')
  if (!mains.length) return null
  // 标题「xxx - 豆包」的是主窗口；悬浮球、小窗没有标题
  return mains.find((w) => / - 豆包$/.test(w.title)) ?? mains[0]
}

type Item = { name: string; aid: string; x: number; y: number; w: number; h: number; off: boolean }
async function list(hwnd: number, type: string): Promise<Item[]> {
  const r = await win('uia_list', { hwnd, type }, 30000)
  return Array.isArray(r.items) ? (r.items as Item[]) : []
}

/** 模型按钮：输入框那一排最右边、名字像模型名的那个按钮 */
async function modelButton(hwnd: number, retry = true): Promise<Item | null> {
  const all = await list(hwnd, 'Button')
  const buttons = all.filter((b) => !b.off && MODEL_RE.test(b.name) && !/工作|对话|技能|插件|项目/.test(b.name))
  // 输入框那一排在窗口最下面：取最靠下、再最靠右的
  if (buttons.length) return buttons.sort((a, b) => b.y - a.y || b.x - a.x)[0]
  // 对话区太窄（右边开着「对话摘要」栏，任务做完时豆包会自己打开）时，模型按钮上只剩推理强度一个字（「高」）：收起摘要栏再找一次（2026-12-06 实测）
  if (retry && all.some((b) => !b.off && b.name === '收起摘要')) {
    await win('uia_invoke', { hwnd, type: 'Button', prefix: '收起摘要' }, 30000)
    await new Promise((r) => setTimeout(r, 800))
    return modelButton(hwnd, false)
  }
  return null
}

function modelName(label: string): string {
  return label.trim().replace(/\s+(自动|快速|深度思考|思考|关闭|极高|最高|高|中|低)$/u, '').trim()
}

/** 当前模型（按钮上的字，去掉末尾的「自动」「深度思考」这类推理强度说明） */
export async function doubaoCurrentModel(hwnd: number): Promise<string> {
  return modelName((await modelButton(hwnd))?.name ?? '')
}

/** 打开模型菜单读一遍有哪些模型（读完点回当前模型把菜单收起来，不改选择） */
export async function doubaoModelOptions(hwnd: number): Promise<{ current: string; options: string[]; message?: string }> {
  const b = await modelButton(hwnd)
  if (!b) return { current: '', options: [], message: '输入框下面找不到模型按钮' }
  const open = await win('uia_invoke', { hwnd, type: 'Button', prefix: b.name }, 30000)
  if (!open.ok) return { current: b.name, options: [], message: `模型菜单没打开：${open.message}` }
  await new Promise((r) => setTimeout(r, 900))
  const items = (await list(hwnd, 'MenuItem')).map((m) => m.name).filter((n) => !/^推理强度/.test(n))
  // 弹出菜单后输入栏可能被遮挡，按打开前的按钮还原。不能把菜单首项「自动」当作回退值。
  const current = modelName(b.name)
  const back = items.find((n) => current && n.startsWith(current))
  if (back) await win('uia_invoke', { hwnd, type: 'MenuItem', prefix: back }, 30000)
  else await win('uia_invoke', { hwnd, type: 'Button', prefix: b.name }, 30000)
  return { current, options: items.map((n) => n.replace(/\s+(限时优惠\s*)?(新上线\s*)?(小额免费|[\d.]+x)$/u, '').trim()) }
}

/** 切到某个模型（want 写模型名开头，比如「DeepSeek V4 Pro」「Kimi K3.1 Pro」）；返回切完按钮上显示的模型 */
export async function doubaoSetModel(hwnd: number, want: string): Promise<{ ok: boolean; current: string; message: string }> {
  const b = await modelButton(hwnd)
  if (!b) return { ok: false, current: '', message: '输入框下面找不到模型按钮' }
  const desired = want.trim().toLowerCase()
  if (!desired) return { ok: false, current: modelName(b.name), message: '请指定要测评的模型' }
  if (modelName(b.name).toLowerCase().startsWith(desired)) return { ok: true, current: modelName(b.name), message: '本来就是这个模型' }
  const open = await win('uia_invoke', { hwnd, type: 'Button', prefix: b.name }, 30000)
  if (!open.ok) return { ok: false, current: b.name, message: `模型菜单没打开：${open.message}` }
  await new Promise((r) => setTimeout(r, 900))
  const items = (await list(hwnd, 'MenuItem')).map((m) => m.name)
  const hit = items.find((n) => n.toLowerCase().startsWith(desired)) ?? items.find((n) => n.toLowerCase().includes(desired))
  if (!hit) {
    const cur = items.find((n) => n.startsWith(modelName(b.name)))
    if (cur) await win('uia_invoke', { hwnd, type: 'MenuItem', prefix: cur }, 30000)
    else await win('uia_invoke', { hwnd, type: 'Button', prefix: b.name }, 30000)
    return { ok: false, current: b.name, message: `豆包的模型菜单里没有「${want}」（有：${items.join('、')}）` }
  }
  const pick = await win('uia_invoke', { hwnd, type: 'MenuItem', prefix: hit }, 30000)
  if (!pick.ok) return { ok: false, current: b.name, message: `没点上「${hit}」：${pick.message}` }
  // 切完按钮重画期间，既可能读出空字串，也可能暂时读出旧模型或「自动」。
  let now = ''
  for (let i = 0; i < 8; i += 1) {
    await new Promise((r) => setTimeout(r, i ? 600 : 700))
    now = await doubaoCurrentModel(hwnd)
    if (now.toLowerCase().startsWith(desired)) return { ok: true, current: now, message: `已切到「${now}」` }
  }
  return { ok: false, current: now, message: now ? `目标为「${want}」，按钮仍显示「${now}」` : '切完读不出按钮上的模型名' }
}

/** 新开一个工作任务（左栏「新工作任务」） */
export async function doubaoNewTask(hwnd: number): Promise<{ ok: boolean; message: string }> {
  // 2026-12-10 实测：豆包左栏把「新工作任务」「新对话」包进一个名字同样以「新工作任务」开头的外层按钮（「新工作任务 Ctrl N 新对话 Ctrl Shift K」），
  // 按名字先找到的是外层，Invoke 报「无法识别的错误」；里面那个按钮（名字正好是「新工作任务 Ctrl N」）Invoke 也报错；
  // 左栏控件的位置读出来常常不对（窗口不在左上角时还是按左上角给的）。所以几种办法挨个试。
  // 2026-12-11 实测：「拿焦点 + 回车」报成功，其实没开新任务，第 2 位参赛者的提示词发进了第 1 位那段对话里。
  // 所以每试一种都要核对：开着一段对话时（窗口标题「xxx - 豆包」）标题得变，才算开成了。
  const titleOf = async (): Promise<string> => (await findWindows('Doubao')).find((w) => w.hwnd === hwnd)?.title ?? ''
  const before = await titleOf()
  const inChat = / - 豆包$/.test(before)
  const opened = async (): Promise<boolean> => {
    for (let i = 0; i < 6; i += 1) {
      await new Promise((res) => setTimeout(res, 500))
      // 连接器检查会停在「插件 · 技能」，标题也叫「豆包」。必须等到任务输入框真正出现。
      if (inChat) {
        const now = await titleOf()
        if (!now || now === before) continue
      }
      const ready = (await list(hwnd, 'Text')).some((item) => !item.off && item.name.startsWith('发消息'))
      if (ready && (await modelButton(hwnd, false))) return true
    }
    return false
  }
  const inner = async (): Promise<Item | undefined> =>
    (await list(hwnd, 'Button')).filter((b) => !b.off && b.name.startsWith('新工作任务') && !b.name.includes('新对话') && b.w > 0 && b.h > 0).sort((p, q) => p.h - q.h)[0]
  // 回车放在后面：焦点没落到按钮上时，回车会把输入框里的草稿发出去
  const ways: Array<[string, () => Promise<{ ok: boolean; message?: string }>]> = [
    ['点「新工作任务」', () => win('uia_invoke', { hwnd, type: 'Button', prefix: '新工作任务' }, 30000)],
    ['按 Ctrl+N', () => win('key', { hwnd, vk: 0x4e, mods: [0x11] }, 15000)],
    [
      '按名字拿焦点再回车',
      async () => {
        const f = await win('uia_focus', { hwnd, type: 'Button', exact: '新工作任务 Ctrl N' }, 30000)
        return f.ok ? win('key', { hwnd, vk: 0x0d, mods: [] }, 15000) : f
      }
    ],
    [
      '按位置点里面的按钮',
      async () => {
        const b = await inner()
        return b ? win('click_xy', { hwnd, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) }, 30000) : { ok: false, message: '没找到按钮' }
      }
    ]
  ]
  const tried: string[] = []
  for (const [label, run] of ways) {
    const r = await run()
    if (r.ok && (await opened())) {
      await new Promise((res) => setTimeout(res, 1000))
      return { ok: true, message: inChat ? `${label}开了新任务（标题从「${before}」变成「${await titleOf()}」）` : '' }
    }
    tried.push(`${label}：${r.ok ? '点了但还停在原来那段对话' : r.message ?? '没成'}`)
  }
  return { ok: false, message: `「新工作任务」没开成（${tried.join('；')}）` }
}

/** 往输入框里放一段话并发送：点占位字让输入框拿到焦点 → 剪贴板粘贴（用完还原）→ 回车 */
export async function doubaoSend(hwnd: number, text: string): Promise<{ ok: boolean; message: string }> {
  let focus = await win('uia_click', { hwnd, type: 'Text', prefix: '发消息' }, 30000)
  if (!focus.ok) focus = await win('uia_focus', { hwnd, type: 'Group', contains: 'ProseMirror' }, 30000)
  if (!focus.ok) {
    // 输入框里已经有字（占位字不在）：点一下输入框那块
    focus = await win('uia_click', { hwnd, type: 'Group', prefix: 'doc_editor' }, 30000)
  }
  if (!focus.ok) return { ok: false, message: `输入框找不到：${focus.message ?? ''}` }
  await new Promise((r) => setTimeout(r, 300))
  // 先清空输入框：豆包会把上一次没发出去的草稿留在框里，光标落在中间时粘进去就成了两段拼在一起（2026-12-06 实测）
  await win('key', { hwnd, vk: 0x41, mods: [0x11] }, 15000)
  await win('key', { hwnd, vk: 0x2e, mods: [] }, 15000)
  await new Promise((r) => setTimeout(r, 200))
  const paste = await win('paste', { hwnd, text }, 30000)
  if (!paste.ok) return { ok: false, message: paste.message ?? '粘贴失败' }
  await new Promise((r) => setTimeout(r, 400))
  const enter = await win('key', { hwnd, vk: 0x0d, mods: [] }, 15000)
  return { ok: enter.ok, message: enter.ok ? '' : enter.message ?? '回车没按上' }
}

type AtItem = { type: string; name: string; cls: string; aid: string; rect: string; enabled: boolean }
const rectOf = (s: string): { x: number; y: number; w: number; h: number } | null => {
  const m = /^(-?\d+),(-?\d+),(\d+)x(\d+)$/.exec(s)
  return m ? { x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]) } : null
}

/**
 * 输入框右下角、模型按钮右边那个圆键（没名字、也不是按钮控件，是一组 Group + Image，2026-12-06 在本机豆包上读的）：
 * - 干活时是停止键：Group 类名带「size-34 rounded-full」、里面的图标类名「block size-18」；
 * - 空闲时是麦克风：Group 类名带「justify-around」「!size-36」、图标「size-20」。
 * 按类名认，认不出给 unknown。invoke=true 且是停止键时点它（真鼠标点，点前把豆包拉到前台），
 * 用在超时 / 收尾时让豆包停下这一轮，免得它接着调工具、把下一个参赛模型的工程改掉。
 */
async function sideKey(hwnd: number, all?: Item[]): Promise<{ kind: 'stop' | 'mic' | 'unknown'; x: number; y: number; cls: string; message: string }> {
  const buttons = all ?? (await list(hwnd, 'Button'))
  const b = buttons.filter((x) => !x.off && MODEL_RE.test(x.name) && !/工作|对话|技能|插件|项目/.test(x.name)).sort((p, q) => q.y - p.y || q.x - p.x)[0]
  if (!b) return { kind: 'unknown', x: 0, y: 0, cls: '', message: '输入框下面找不到模型按钮' }
  const r = await win('uia_at', { hwnd, x0: b.x + b.w, y0: b.y - 16, x1: b.x + b.w + 130, y1: b.y + b.h + 16 }, 30000)
  const items = Array.isArray(r.items) ? (r.items as AtItem[]) : []
  const cls = items.map((i) => i.cls).filter(Boolean).join(' ‖ ')
  const outer = items.map((i) => rectOf(i.rect)).filter((x): x is NonNullable<typeof x> => Boolean(x && x.w >= 20 && x.h >= 20)).sort((p, q) => q.w * q.h - p.w * p.h)[0]
  const stop = items.some((i) => /\bsize-34\b/.test(i.cls) && /\brounded-full\b/.test(i.cls)) || items.some((i) => i.type.endsWith('Image') && /^block size-18$/.test(i.cls.trim()))
  const mic = items.some((i) => /justify-around/.test(i.cls) && /!size-36/.test(i.cls)) || items.some((i) => i.type.endsWith('Image') && /^size-20$/.test(i.cls.trim()))
  return { kind: stop ? 'stop' : mic ? 'mic' : 'unknown', x: outer ? outer.x + outer.w / 2 : 0, y: outer ? outer.y + outer.h / 2 : 0, cls: cls.slice(0, 200), message: items.length ? '' : '模型按钮右边什么都没有' }
}

export async function doubaoSideKey(hwnd: number, invoke = false): Promise<{ ok: boolean; cls: string; name: string; enabled: boolean; message: string }> {
  const k = await sideKey(hwnd)
  if (!invoke) return { ok: k.kind !== 'unknown', cls: k.cls, name: k.kind, enabled: true, message: k.message }
  if (k.kind !== 'stop') return { ok: false, cls: k.cls, name: k.kind, enabled: false, message: k.kind === 'mic' ? '豆包已经停了（右下是麦克风）' : `认不出右下那个键${k.message ? `：${k.message}` : ''}` }
  const c = await win('click_xy', { hwnd, x: Math.round(k.x), y: Math.round(k.y) }, 30000)
  return { ok: c.ok, cls: k.cls, name: 'stop', enabled: true, message: c.message ?? '' }
}

/**
 * 豆包这会儿在干什么（看界面，不看 MCP）：
 * - permission：弹着「拒绝 / 仅允许一次」（它要在本机跑终端命令、删文件这类，等人点）；
 * - busy：模型按钮右边是停止键；idle：是麦克风（见 sideKey）；
 * - unknown：模型按钮都找不到（窗口最小化、改版）或者认不出那个键。
 */
export async function doubaoState(hwnd: number): Promise<{ state: 'permission' | 'busy' | 'idle' | 'unknown'; ask: string }> {
  const all = await list(hwnd, 'Button')
  if (all.some((b) => !b.off && /^仅允许一次|^允许$/.test(b.name)) && all.some((b) => !b.off && /^拒绝/.test(b.name))) {
    const texts = await list(hwnd, 'Text')
    const ask = texts.find((t) => /^是否允许/.test(t.name))?.name ?? ''
    return { state: 'permission', ask }
  }
  const k = await sideKey(hwnd, all)
  return { state: k.kind === 'stop' ? 'busy' : k.kind === 'mic' ? 'idle' : 'unknown', ask: '' }
}

/** 点掉豆包的权限请求（「拒绝」） */
export async function doubaoDeny(hwnd: number): Promise<boolean> {
  const r = await win('uia_invoke', { hwnd, type: 'Button', prefix: '拒绝' }, 30000)
  return r.ok
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/**
 * 豆包电脑版的 Doubao.exe 在哪：调用方给的 → 正在跑的进程 → 卸载信息（安装目录、图标所在目录、卸载程序所在目录）→ 几个常见位置。
 * 只返回真的存在的路径；都找不到返回空串（不写死某台电脑上的路径）。
 */
export async function doubaoExePath(given?: string): Promise<string> {
  const ok = (p: string | undefined): p is string => Boolean(p && /\.exe$/i.test(p) && existsSync(p))
  if (ok(given)) return given
  const running = await win('proc_path', { name: 'Doubao' }, 20000)
  for (const p of Array.isArray(running.paths) ? (running.paths as string[]) : []) if (ok(p) && /doubao\.exe$/i.test(p)) return p
  const reg = await win('reg_uninstall', { match: '^(豆包|Doubao)' }, 20000)
  const clean = (s: string): string => s.replace(/^"|"$/g, '').replace(/,\s*-?\d+$/, '').replace(/^"|"$/g, '').trim()
  for (const it of Array.isArray(reg.items) ? (reg.items as Array<{ icon?: string; location?: string; uninstall?: string }>) : []) {
    const dirs = [it.location ? clean(it.location) : '', it.icon ? dirname(clean(it.icon)) : '', it.uninstall ? dirname(clean(it.uninstall.split(/\s+--?|\s+\//)[0] ?? '')) : ''].filter(Boolean)
    for (const d of dirs) for (const c of [join(d, 'app', 'Doubao.exe'), join(d, 'Doubao.exe'), join(d, 'Application', 'Doubao.exe')]) if (ok(c)) return c
  }
  const local = process.env.LOCALAPPDATA ?? ''
  const pf = process.env.ProgramFiles ?? ''
  for (const c of [join(local, 'Doubao', 'Application', 'Doubao.exe'), join(local, 'Doubao', 'app', 'Doubao.exe'), join(local, 'Programs', 'Doubao', 'Doubao.exe'), join(pf, 'Doubao', 'app', 'Doubao.exe'), join(pf, 'Doubao', 'Doubao.exe')]) {
    if (local && ok(c)) return c
  }
  return ''
}

/** 界面能用了没有：输入框下面的模型按钮，或者左栏的「新工作任务」（刚打开停在首页时只有后者） */
async function doubaoUiReady(hwnd: number): Promise<boolean> {
  const all = await list(hwnd, 'Button')
  return all.some((b) => !b.off && b.name.startsWith('新工作任务')) || Boolean(await modelButton(hwnd, false))
}

/**
 * 豆包没开（或者缩在托盘里、没有主窗口）时把它打开：启动 Doubao.exe（已经在跑的会把主窗口叫出来），等主窗口出来、界面能用。
 * 一直等不到左栏和输入框多半是没登录。
 */
export async function doubaoLaunch(exe0?: string): Promise<{ ok: boolean; win?: WinInfo; message: string }> {
  const exe = await doubaoExePath(exe0)
  if (!exe) return { ok: false, message: '没找到豆包电脑版（Doubao.exe）：装了的话先手动打开一次，或者在 ai_eval_run 的 clientExe 里给出 Doubao.exe 的路径' }
  try {
    spawn(exe, [], { detached: true, stdio: 'ignore' }).unref()
  } catch (error) {
    return { ok: false, message: `豆包电脑版没打开：${error instanceof Error ? error.message : String(error)}` }
  }
  let w: WinInfo | null = null
  for (let i = 0; i < 40 && !w; i += 1) {
    await sleep(1500)
    w = await doubaoWindow()
  }
  if (!w) return { ok: false, message: `启动了 ${exe}，60 秒还没看到豆包的主窗口` }
  if (w.min) {
    await win('show', { hwnd: w.hwnd, state: 9 })
    await sleep(1000)
  }
  for (let i = 0; i < 30; i += 1) {
    if (await doubaoUiReady(w.hwnd)) return { ok: true, win: (await doubaoWindow()) ?? w, message: `打开了豆包电脑版（${exe}）` }
    await sleep(1500)
  }
  return { ok: false, win: w, message: '豆包电脑版打开了，但左栏和输入框一直没出来：可能还没登录，请先在豆包里登录再开始' }
}

/**
 * 豆包「设置 → 插件·技能·连接器 → 连接器」里某个自定义连接器（默认 kb-clip-open）那一行：状态字（「运行失败」…）和「重新启动」键。
 * 路径（2026-12-10，豆包 2.39.16 读的）：左栏「插件 · 技能」→ 右上「管理」→「连接器 N」分页。restart=true 且那一行有「重新启动」时点它。
 * 看完按 Esc 关掉设置（豆包停在插件页，之后新开工作任务会切走）。
 */
export async function doubaoConnectorRow(hwnd: number, name: string, restart: boolean): Promise<{ found: boolean; status: string; restarted: boolean; message: string }> {
  const front = await win('front', { hwnd }, 15000)
  if (!front.ok || front.done === false) return { found: false, status: '', restarted: false, message: '豆包拉不到前台，没法去设置里看连接器' }
  let r = await win('uia_click', { hwnd, type: 'Button', prefix: '插件 · 技能' }, 30000)
  if (!r.ok) r = await win('uia_click', { hwnd, type: 'Button', contains: '插件' }, 30000)
  if (!r.ok) return { found: false, status: '', restarted: false, message: `左栏找不到「插件 · 技能」：${r.message ?? ''}` }
  await sleep(2000)
  r = await win('uia_click', { hwnd, type: 'Button', exact: '管理' }, 30000)
  if (!r.ok) r = await win('uia_click', { hwnd, type: 'Button', prefix: '管理' }, 30000)
  if (!r.ok) return { found: false, status: '', restarted: false, message: `插件页找不到「管理」：${r.message ?? ''}` }
  await sleep(2000)
  r = await win('uia_click', { hwnd, type: 'Button', prefix: '连接器' }, 30000)
  const close = async (): Promise<void> => {
    await win('key', { hwnd, vk: 0x1b, mods: [] }, 15000)
    await sleep(800)
  }
  if (!r.ok) {
    await close()
    return { found: false, status: '', restarted: false, message: `设置里找不到「连接器」分页：${r.message ?? ''}` }
  }
  await sleep(1500)
  const texts = await list(hwnd, 'Text')
  const row = texts.find((t) => !t.off && t.name.trim() === name)
  if (!row) {
    await close()
    return { found: false, status: '', restarted: false, message: `连接器列表里没有叫「${name}」的` }
  }
  const cy = row.y + row.h / 2
  const near = (y: number, h: number): boolean => Math.abs(y + h / 2 - cy) < 30
  const status = texts.filter((t) => !t.off && t !== row && near(t.y, t.h) && t.x > row.x && /失败|未授权|连接中|启动中|已停止|异常|错误/.test(t.name)).map((t) => t.name.trim())[0] ?? ''
  let restarted = false
  let message = status ? `「${name}」显示「${status}」` : `「${name}」没有报错`
  if (restart) {
    const buttons = await list(hwnd, 'Button')
    const btn = buttons.find((b) => !b.off && /^(重新启动|重试|重新连接|重启)/.test(b.name) && near(b.y, b.h))
    if (btn) {
      const c = await win('click_xy', { hwnd, x: Math.round(btn.x + btn.w / 2), y: Math.round(btn.y + btn.h / 2) }, 30000)
      restarted = c.ok
      message += c.ok ? '，点了「重新启动」' : `，「重新启动」没点上：${c.message ?? ''}`
      await sleep(1200)
    }
  }
  await close()
  return { found: true, status, restarted, message }
}

/** 豆包这一轮还在不在输出（输出时输入框旁边会出「停止」一类按钮） */
export async function doubaoBusy(hwnd: number): Promise<boolean> {
  const buttons = await list(hwnd, 'Button')
  return buttons.some((b) => !b.off && /停止|暂停生成|stop/i.test(b.name))
}
