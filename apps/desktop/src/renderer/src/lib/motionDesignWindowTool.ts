/**
 * 剪辑这边的 AI（外部 Agent 经 MCP、内置剪辑对话）用软件的「动效设计」窗口自己设计动效：工具 motion_design。
 *
 * 2026-12-14 用户问：外部 AI 能不能调动效设计窗口的功能自己设计动效？原来只能调 design_motion ——
 * 一次写好就装进面板，放上时间线之前看不到画面；窗口里那套「写文档 → 渲染看图 → 微调 → 存」剪辑这边的 AI 用不上。
 * 这里把窗口的六个工具（motion_reference / get / write / patch / render / save，lib/motionDesignTools.ts）按 action 开出来：
 * 读写的就是窗口编辑区里那一份文档，用户在窗口里实时看得到；窗口里的 AI 对话不动。
 *
 * 不冲掉用户的东西：窗口里有用户没保存的设计（不是剪辑这边写进去的）时，write / patch / new / open 先拒绝，
 * 问过用户再传 replace:true；窗口里的动效设计 AI 正在跑时一律拒绝。
 */
import { MOTION_DOC_GUIDE } from '../../../shared/motionDesign'
import { toolEditor as useEditor } from '../store'
import { useMotionDesign } from '../store/motionDesignStore'
import type { AgentToolResult } from './agentTools'
import { runMotionDesignTool, type DocHost } from './motionDesignTools'
import { openWindow } from './windowOpeners'

type Args = Record<string, unknown>

const reply = (payload: Record<string, unknown>): AgentToolResult => ({ content: JSON.stringify(payload) })
const fail = (message: string, extra?: Args): AgentToolResult => reply({ ok: false, message, ...(extra ?? {}) })

export const MOTION_DESIGN_ACTIONS = ['guide', 'reference', 'open', 'new', 'get', 'write', 'patch', 'render', 'save'] as const

/** 这一路最后一次写进编辑区的原文：编辑区还是它，就是这一路自己的稿子，接着改不用再确认 */
let lastWritten: string | null = null
/** 这一路有没有把窗口打开过（只在第一次写的时候打开，之后不再抢焦点） */
let openedOnce = false

/** 和窗口自己的 docHost 一样（store 里那份是闭包，这里按 getState 现取） */
function host(): DocHost {
  return {
    read: () => useMotionDesign.getState().docText,
    write: (text) => useMotionDesign.getState().setDocText(text),
    save: (options) => useMotionDesign.getState().saveDoc(options),
    saved: () => {
      const st = useMotionDesign.getState()
      return { id: st.savedId, scope: st.savedScope, target: st.saveTarget, asAsset: st.saveAsAsset }
    },
    projectSize: () => {
      const project = useEditor.getState().project
      return { width: project.width, height: project.height }
    }
  }
}

function ensureOpen(force = false): boolean {
  if (openedOnce && !force) return true
  const visible = useMotionDesign.getState().mode !== 'hidden'
  const ok = visible && !force ? true : openWindow('motionDesign')
  if (ok) openedOnce = true
  return ok
}

/** 窗口里的 AI 在跑、或者编辑区里有用户没保存的设计（不是这一路写的）→ 返回拒绝的结果 */
function guard(args: Args, what: string): AgentToolResult | null {
  const st = useMotionDesign.getState()
  if (st.run.running) {
    return fail('动效设计窗口里的 AI 正在干活（用户在那边对话），等它这一轮做完再来，或请用户在窗口里点停止')
  }
  const mine = lastWritten !== null && st.docText === lastWritten
  if (!mine && args.replace !== true && st.hasUnsavedDesign()) {
    return fail(
      `动效设计窗口的编辑区里有用户还没保存的设计，${what}会把它替换掉。先问用户：要保留就请用户在窗口里「保存为新的」；` +
      '用户同意替换时再调一次并传 replace:true',
      { 窗口里的文档: summary() }
    )
  }
  return null
}

function summary(): Record<string, unknown> {
  const st = useMotionDesign.getState()
  const status = st.status
  if (status.kind !== 'ok') return { 状态: status.kind }
  return {
    状态: 'ok',
    名字: status.doc.name,
    类型: status.doc.kind === 'sticker' ? '贴纸' : '动效',
    图层数: status.doc.layers.length,
    参数数: status.doc.params.length,
    时长帧: status.doc.durationFrames,
    ...(st.savedId ? { 上一次存档: st.savedId } : {})
  }
}

function argsOf(args: Args, keys: readonly string[]): string {
  const out: Args = {}
  for (const key of keys) if (args[key] !== undefined) out[key] = args[key]
  return JSON.stringify(out)
}

const EXTERNAL_RULES = `# 你（剪辑这边的 AI）用 motion_design 的规矩

- motion_design 读写的是软件「动效设计」窗口编辑区里那一份文档，用户在窗口里实时看得到；action 对应窗口里动效设计 AI 的工具：
  reference = motion_reference（查预设名、效果、粒子、形状、图表…；topic=sounds 查元件音效 id）、get = get_motion_doc、write = write_motion_doc、
  patch = patch_motion_layer、render = render_motion_doc（返回截图）、save = save_motion_doc。参数和那几个工具一样，doc 直接给对象。
- 一次做一份：write 写整份 → render 看图（默认 0 / 0.35 / 0.7 / 1 四个进度点；动效再传 background:"video" 抓一次，看压在口播上清不清楚、挡不挡脸）→
  不对就 patch 微调或重写 → 满意了 save（默认存当前工程缓存，返回 id；不用等用户说「存」，放上时间线要用）→
  add_motion（动效，参数 motionId / clipId / startOffsetSeconds / durationSeconds）或 add_sticker（贴纸，stickerId）放到时间线 → capture_preview 核对。
- render 的截图是你判断画面的唯一依据，不要凭 JSON 想象；校验失败就是没写成，按返回的原因改。
- 给剪辑风格补一个组件（review_style_components 判了不合适、风格里又没有贴的）时，照这个风格的样子做：字体气质、主色 / 强调色、线条粗细、
  有没有底板，都从 review_style_components show 返回的帧和风格样片里取；素净细线的风格就别加底板和粗描边。内容照那一刻的原话。
- 文案、主色声明成参数并绑定（params + {"param":"title"}），图层起有意义的 id；id 不用管（save 时分配）。
- save 默认存成新的一份，不覆盖任何已有作品；只有改刚才存的那份时传 mode:"update"。窗口里有用户没保存的设计时 write 会先拒绝，问过用户再传 replace:true。`

export async function motionDesignTool(args: Args): Promise<AgentToolResult> {
  const action = typeof args.action === 'string' ? args.action.trim() : ''
  if (!(MOTION_DESIGN_ACTIONS as readonly string[]).includes(action)) {
    return fail(`action 写 ${MOTION_DESIGN_ACTIONS.join(' / ')} 之一（第一次用先 action:"guide" 读写法）`)
  }
  if (action === 'guide') return { content: `${EXTERNAL_RULES}\n\n${MOTION_DOC_GUIDE}` }
  if (action === 'reference') return runMotionDesignTool(host(), 'motion_reference', argsOf(args, ['topic', 'name']))
  if (action === 'get') return runMotionDesignTool(host(), 'get_motion_doc', '{}')
  if (action === 'render') return runMotionDesignTool(host(), 'render_motion_doc', argsOf(args, ['progresses', 'aspect', 'background']))

  if (action === 'open') {
    const id = typeof args.id === 'string' ? args.id.trim() : ''
    if (id) {
      const blocked = guard(args, '载入')
      if (blocked) return blocked
      const loaded = useMotionDesign.getState().loadSavedDoc(id, { force: true })
      if (!loaded.ok) return fail(loaded.message)
      lastWritten = useMotionDesign.getState().docText
    }
    const opened = ensureOpen(true)
    return reply({
      ok: true,
      message: `${opened ? '已打开动效设计窗口' : '窗口没能自动打开（请用户从菜单栏打开「动效设计」），编辑区照样能写'}${id ? `，载入了「${id}」：改完 save mode:"update" 覆盖这一份，或不带 mode 另存一份` : ''}`,
      文档: summary()
    })
  }

  if (action === 'new') {
    const blocked = guard(args, '新建')
    if (blocked) return blocked
    useMotionDesign.getState().resetDoc()
    lastWritten = useMotionDesign.getState().docText
    ensureOpen()
    return reply({ ok: true, message: '编辑区换成了一份空白模板（还没存过）：接着 action:"write" 写整份文档', 文档: summary() })
  }

  if (action === 'write') {
    const blocked = guard(args, '写入')
    if (blocked) return blocked
    let doc: unknown = args.doc
    if (typeof doc === 'string') {
      try {
        doc = JSON.parse(doc)
      } catch (error) {
        return fail(`doc 不是合法 JSON：${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return fail('缺少 doc（完整的 MotionDoc 对象）')
    const result = await runMotionDesignTool(host(), 'write_motion_doc', JSON.stringify({ doc }))
    if (/"ok"\s*:\s*true/.test(result.content.slice(0, 40))) {
      lastWritten = useMotionDesign.getState().docText
      ensureOpen()
    }
    return result
  }

  if (action === 'patch') {
    const blocked = guard(args, '修改')
    if (blocked) return blocked
    const result = await runMotionDesignTool(host(), 'patch_motion_layer', argsOf(args, ['layerId', 'props', 'enter', 'exit', 'stagger', 'fields']))
    if (/"ok"\s*:\s*true/.test(result.content.slice(0, 40))) lastWritten = useMotionDesign.getState().docText
    return result
  }

  // save
  const result = await runMotionDesignTool(host(), 'save_motion_doc', argsOf(args, ['mode', 'target', 'name', 'asAsset']))
  // 存的时候编辑区会回写成实际的 id / 名字：这一路接着改不用再确认
  lastWritten = useMotionDesign.getState().docText
  let parsed: Record<string, unknown> = {}
  try {
    parsed = JSON.parse(result.content) as Record<string, unknown>
  } catch {
    return result
  }
  if (parsed.ok !== true || typeof parsed.id !== 'string') return result
  const sticker = useMotionDesign.getState().saveTarget === 'sticker'
  return reply({
    ...parsed,
    下一步: sticker
      ? `add_sticker({ stickerId: "${parsed.id}", clipId: 口播片段 id, startOffsetSeconds: 相对片段起点的秒数, durationSeconds })，放完 capture_preview 核对`
      : `add_motion({ motionId: "${parsed.id}", clipId: 口播片段 id, startOffsetSeconds: 相对片段起点的秒数, durationSeconds })，放完 capture_preview 核对`
  })
}

/** 换工程时：忘掉「剪辑这边写过的稿子」，下次写之前重新看窗口里有没有用户的东西 */
export function resetMotionDesignWindowTool(): void {
  lastWritten = null
  openedOnce = false
}
