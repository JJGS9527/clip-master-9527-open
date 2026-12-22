import { createId, mapTimeline, syncTimelineTracks, type Asset, type Clip } from '@kb/project-schema'
import { useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { importPath } from './mediaPlacement'
import { spokenDuration } from './evalTiming'
import { runAiEval } from './aiEvalRun'
import { aiEvalCancelled } from './aiEvalProgress'
import { newProjectWith } from './projectFile'

type Raw = Record<string, unknown>

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })

const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined)

const parse = (r: AgentToolResult): Raw => {
  try {
    return JSON.parse(r.content) as Raw
  } catch {
    return { ok: false, message: r.content.slice(0, 300) }
  }
}

export const EVAL_ASPECTS: Record<string, [number, number]> = { '3:4': [1080, 1440], '9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080], '4:3': [1440, 1080] }

export type Contestant = {
  provider: string
  model: string
  client: string
  logo: string
  shot: string
  params: string
  priceIn: string
  priceOut: string
  ctx: string
  rank: string
  time: string
  calls: string
  tokens: string
  cost: string
  asks: number
  result: string
  editorRec: string
  clientRec: string
  timelineRec: string
  timelineOffsetSec: number
}

export type EvalData = {
  dir: string
  source: { path: string; topic: string; aspect: string }
  prompt: string
  board: string
  script: string
  contestants: Contestant[]
}

const join = (dir: string, p: string): string => (!p || /^[a-zA-Z]:[\\/]|^[\\/]{2}|^\//.test(p) || !dir ? p : `${dir.replace(/[\\/]+$/, '')}\\${p}`)

function contestantOf(raw: Raw, dir: string): Contestant {
  const timeSec = num(raw.timeSec)
  return {
    provider: str(raw.provider) || '厂商',
    model: str(raw.model) || str(raw.provider) || '模型',
    client: str(raw.client) || 'doubao-desktop',
    logo: join(dir, str(raw.logo)),
    shot: join(dir, str(raw.shot)),
    params: str(raw.params) || '未公开',
    priceIn: str(raw.priceIn) || '—',
    priceOut: str(raw.priceOut) || '—',
    ctx: str(raw.ctx) || '—',
    // 没给名次先空着：没给排行截图的会去榜上截（截到了填名次），最后还空着才写「未收录」
    rank: str(raw.rank),
    time: str(raw.time) || (timeSec !== undefined ? spokenDuration(timeSec) : '—'),
    calls: str(raw.calls) || '—',
    // 用户的规矩：客户端拿不到用量、用户也没给数据时写「免费」
    tokens: str(raw.tokens) || '免费',
    cost: str(raw.cost) || '免费',
    asks: Math.max(0, Math.round(num(raw.asks) ?? 0)),
    result: join(dir, str(raw.result)),
    editorRec: join(dir, str(raw.editorRec)),
    clientRec: join(dir, str(raw.clientRec)),
    timelineRec: join(dir, str(raw.timelineRec)),
    timelineOffsetSec: Math.max(0, num(raw.timelineOffsetSec) ?? 0)
  }
}

const LOGO_IDS: Array<[RegExp, string]> = [
  [/deepseek/i, 'deepseek-color'],
  [/豆包|doubao|seed/i, 'doubao-color'],
  [/qwen|通义|千问/i, 'qwen-color'],
  [/kimi|月之暗面|moonshot/i, 'kimi-color'],
  [/glm|智谱|zhipu|chatglm/i, 'zhipu-color'],
  [/minimax|海螺/i, 'minimax-color'],
  [/step|阶跃/i, 'stepfun-color'],
  [/mimo|小米/i, 'xiaomimimo'],
  [/混元|hunyuan/i, 'hunyuan-color'],
  [/文心|ernie|wenxin/i, 'wenxin-color'],
  [/claude|anthropic/i, 'claude-color'],
  [/gemini/i, 'gemini-color'],
  [/gpt|openai|o\d/i, 'openai'],
  [/grok|xai/i, 'grok']
]

export async function bundledLogoPng(provider: string, model: string): Promise<string> {
  const id = LOGO_IDS.find(([re]) => re.test(provider) || re.test(model))?.[1]
  if (!id) return ''
  const r = await window.desktop.aiEvalLogo({ id })
  if (r.ok && r.path) return r.path
  if (!r.svg) return ''
  try {
    const img = new Image()
    const url = URL.createObjectURL(new Blob([r.svg], { type: 'image/svg+xml' }))
    await new Promise<void>((ok, bad) => {
      img.onload = () => ok()
      img.onerror = () => bad(new Error('SVG 读不出来'))
      img.src = url
    })
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 512
    const g = c.getContext('2d') as CanvasRenderingContext2D
    g.drawImage(img, 0, 0, 512, 512)
    URL.revokeObjectURL(url)
    const w = await window.desktop.aiEvalLogo({ id, png: c.toDataURL('image/png') })
    return w.ok && w.path ? w.path : ''
  } catch {
    return ''
  }
}

export async function toolValues(clients: string[], custom: Raw[] = []): Promise<Record<string, string>> {
  const base = await defaultToolValues(clients)
  if (!custom.length) return base
  const lines = base.tools.split('\n')
  const icons = Array.from({ length: 3 }, (_, i) => base[`toolIcon${i + 1}`] ?? '')
  const clean = (s: string): string => s.replace(/[|\n]/g, ' ').trim()
  custom.slice(0, 3).forEach((t, i) => {
    const [n0 = '', d0 = '', p0 = ''] = (lines[i] ?? '').split('|')
    const pts = Array.isArray(t.points) ? (t.points as unknown[]).map(str).filter(Boolean).map(clean).join('/') : clean(str(t.points))
    lines[i] = [clean(str(t.name)) || n0 || '工具', clean(str(t.desc)) || d0, pts || p0].join('|')
    if (str(t.icon)) icons[i] = str(t.icon)
  })
  return { tools: lines.join('\n'), ...Object.fromEntries(icons.flatMap((p, i) => (p ? [[`toolIcon${i + 1}`, p]] : []))) }
}

async function defaultToolValues(clients: string[]): Promise<Record<string, string>> {
  const lines = ['剪辑高手 9527|AI 视频剪辑软件：口播、Vlog、短剧、宣传片，什么视频都能剪|剪辑功能开放给 AI 调用/剪辑、字幕、导出']
  const icons: string[] = []
  const kb = await window.desktop.aiEvalLogo({ id: 'kb9527' })
  icons.push(kb.ok && kb.path ? kb.path : '')
  for (const c of clients.slice(0, 2)) {
    if (c === 'doubao-desktop') {
      lines.push('豆包电脑版|字节跳动的 AI 助手电脑版|通过连接器操作剪辑高手9527/能切换不同的大模型来剪')
      icons.push(await bundledLogoPng('豆包', ''))
    } else if (c === 'builtin') {
      lines.push('剪辑高手9527 内置 AI|软件里自带的 AI 对话|直接调用剪辑工具/在设置里换模型商和模型')
      icons.push(kb.ok && kb.path ? kb.path : '')
    }
  }
  return { tools: lines.join('\n'), ...Object.fromEntries(icons.flatMap((p, i) => (p ? [[`toolIcon${i + 1}`, p]] : []))) }
}

export const CLIENT_LABEL: Record<string, string> = { 'doubao-desktop': '豆包电脑版', builtin: '剪辑高手9527 内置 AI', mcp: '外部 AI 客户端' }

export async function loadEval(args: Raw): Promise<EvalData | string> {
  const dir = str(args.evalDir)
  let file: Raw = {}
  if (dir) {
    const r = await window.desktop.aiEvalReadJson(`${dir.replace(/[\\/]+$/, '')}\\contestants.json`)
    if (!r.ok) return `测评目录里读不到 contestants.json：${r.message}`
    file = (r.data ?? {}) as Raw
  }
  const given = (o: Raw): Raw => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''))
  const src = { ...((file.source as Raw) ?? {}), ...given((args.source as Raw) ?? {}) }
  // 用户给的参赛资料盖在测评目录那份上：按模型名对上同一位，用户写了的字段（自己的 logo、截图、录屏、价格…）用用户的，
  // 没写的用测评目录里的；测评目录里没有的模型就是新加的一位
  const norm = (v: unknown): string => str(v).toLowerCase().replace(/[\s\-_·.]/g, '')
  // （相对路径都按测评目录拼，绝对路径照用）
  const list: Raw[] = (Array.isArray(file.contestants) ? (file.contestants as Raw[]) : []).map((c) => ({ ...c }))
  const taken = new Set<number>()
  for (const a of Array.isArray(args.contestants) ? (args.contestants as Raw[]) : []) {
    const mine = given(a)
    const j = list.findIndex((c, k) => !taken.has(k) && norm(c.model) !== '' && norm(c.model) === norm(mine.model))
    if (j >= 0) {
      list[j] = { ...list[j], ...mine }
      taken.add(j)
    } else list.push(mine)
  }
  return {
    dir,
    source: { path: join(dir, str(src.path)), topic: str(src.topic), aspect: str(src.aspect) },
    prompt: str(args.prompt) || str(file.prompt),
    board: str(args.board) || str(file.board),
    script: str(args.script) || str(file.script),
    contestants: list.slice(0, 8).map((c) => contestantOf(c, dir))
  }
}

export function quietMusic(timelineId: string, musicIds: Set<string>, quiet: Array<[number, number]>): number {
  if (!musicIds.size || !quiet.length) return 0
  const project = useEditor.getState().project
  const fps = Math.max(1, project.fps)
  const F = (s: number): number => Math.round(s * fps)
  const fade = Math.round(0.6 * fps)
  let cuts = 0
  const next = mapTimeline(project, timelineId, (tl) => {
    const out: Clip[] = []
    for (const c of tl.clips) {
      if (!musicIds.has(c.id)) {
        out.push(c)
        continue
      }
      let pieces: Array<[number, number]> = [[c.startFrame, c.startFrame + (c.outFrame - c.inFrame)]]
      for (const [a, b] of quiet) {
        const qa = F(a)
        const qb = F(b)
        pieces = pieces.flatMap(([s, e]) => (qb <= s || qa >= e ? [[s, e]] : [[s, qa], [qb, e]].filter(([x, y]) => y - x > fps * 0.5) as Array<[number, number]>))
      }
      if (pieces.length > 1) cuts += pieces.length - 1
      for (const [s, e] of pieces) {
        out.push({ ...c, id: s === c.startFrame ? c.id : createId('clip'), startFrame: s, inFrame: c.inFrame + (s - c.startFrame), outFrame: c.inFrame + (e - c.startFrame), audio: { speed: 1, pitch: 0, pan: 0, ...(c.audio ?? {}), fadeInFrames: s === c.startFrame ? c.audio?.fadeInFrames ?? fade : fade, fadeOutFrames: fade } })
      }
    }
    return syncTimelineTracks({ ...tl, clips: out })
  })
  useEditor.setState({ project: next })
  return cuts
}

export async function importOrNull(path: string, what: string, notes: string[]): Promise<Asset | null> {
  if (!path) return null
  const a = await importPath(path)
  if (typeof a === 'string') {
    notes.push(`${what}没导进来：${a}`)
    return null
  }
  return a
}

export async function autoCollect(args: Raw): Promise<{ evalDir: string; notes: unknown } | AgentToolResult> {
  const source = (args.source as Raw | undefined) ?? {}
  if (!str(source.path)) return fail('auto 要给 source.path（原片路径）')
  const list = Array.isArray(args.contestants) ? (args.contestants as Raw[]).filter((c) => str(c.model)) : []
  if (list.length < 1) return fail('auto 要在 contestants 里给测评模型：[{ provider:"豆包", model:"豆包 2.1 Lite" }, { provider:"豆包", model:"豆包 2.1 Pro" }]（model 写豆包模型菜单里的名字开头）')
  if (dryRunOf(args)) return fail('auto 和 dryRun 不能一起用：dryRun 只看方案，auto 会真的去操作豆包。先不带 auto 用 evalDir 看方案，或者直接 auto')
  let runDir = str(args.evalDir)
  if (!runDir) {
    const made = await window.desktop.aiEvalNewRunDir()
    if (!made.ok) return fail('测评目录没建出来')
    runDir = made.path
  }
  const project0 = useEditor.getState().project
  const collected = parse(
    await runAiEval(
      {
        runDir,
        source,
        contestants: list.map((c) => ({ ...(str(c.id) ? { id: str(c.id) } : {}), provider: str(c.provider), model: str(c.model), ...(str(c.logo) ? { logo: str(c.logo) } : {}) })),
        ...(str(args.prompt) ? { prompt: str(args.prompt) } : {}),
        ...(num(args.timeoutMin) ? { timeoutMin: num(args.timeoutMin) } : {}),
        ...(str(args.client) ? { client: str(args.client) } : {}),
        ...(str(args.clientExe) ? { clientExe: str(args.clientExe) } : {}),
        ...(args.recordAudio === false ? { recordAudio: false } : {}),
        skipDone: true
      },
      { keepPanel: true }
    )
  )
  if (collected.cancelled === true || aiEvalCancelled()) return fail('用户停止了：测评片没做（已经剪完的几位在测评目录里，之后可以 make_glasses_ball_style2({ evalDir }) 接着做）', { 测评目录: runDir, 结果: collected.结果 })
  if (collected.ok !== true) return fail(`测评采集没成：${str(collected.message)}`, { 测评目录: runDir, 结果: collected.结果 })
  // 采集时最后一位选手的工程还开着：测评片另开一个工程做，不改选手的工程（选手工程已经存进测评目录）
  const opened = await newProjectWith({ name: str(args.name) || 'AI 剪辑大测评', fps: project0.fps, width: project0.width, height: project0.height }, { keepDefaults: true })
  if (!opened) return fail('采集完了，但新工程没开出来（当前工程有没保存的修改）：先保存，再 make_glasses_ball_style2({ evalDir }) 做测评片', { 测评目录: runDir })
  return { evalDir: runDir, notes: collected.结果 }
}

const dryRunOf = (args: Raw): boolean => args.dryRun === true

