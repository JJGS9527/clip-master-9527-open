/**
 * MotionGit .motion 模板（AI 工具）：导入 → 读说明 → 新建实例 → 放素材 / 写参数 → 执行模板自己的流程 → 成片入库上时间线。
 *
 * 模板不由本软件渲染：执行的是模板包里声明的运行脚本（个人包交给随包官方助手 assistant/motion.mjs），
 * 主进程只准备环境（随软件带的 Node 22、ffmpeg 转接器、本机 Chrome / Edge），见 main/motionTemplates.ts。
 * 每个模板的步骤不一样（film-kit 是 compose → check-params → plan → preview → render，别的运行方式另有命令），
 * 以模板自己的 00-START-HERE.md / guide.json 为准 —— 工具只负责把这些命令安全地跑起来、把结果交回来。
 */
import { getTimeline, type Asset, type Clip } from '@kb/project-schema'
import { toolEditor as useEditor } from '../store'
import type { AgentImagePart } from '../../../shared/agentChat'
import type { MotionRunResult, MotionTemplateInfo } from '../../../shared/motionTemplate'
import type { AgentToolResult } from './agentTools'
import { completeAssets } from './completeAsset'
import { detectFace } from './editContext'
import { toolSignal } from './toolSignal'

type Raw = Record<string, unknown>
export const MOTION_TEMPLATE_TOOL_NAMES: ReadonlySet<string> = new Set([
  'motion_template_import',
  'motion_template_list',
  'motion_template_read',
  'motion_template_new',
  'motion_template_stage',
  'motion_template_write',
  'motion_template_run'
])
export type MotionToolDeps = { runTool: (name: string, rawArgs: string) => Promise<AgentToolResult> }

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const parse = (r: AgentToolResult): Raw => {
  try {
    return JSON.parse(r.content) as Raw
  } catch {
    return { ok: false, message: r.content }
  }
}

/** template 参数：模板键、模板 id 或中文名都认；只导入过一个时可以不写 */
async function resolveTemplate(args: Raw): Promise<MotionTemplateInfo | string> {
  const list = await window.desktop.motionList()
  if (!list.length) return '还没有导入过 .motion 模板：先 motion_template_import（给 .motion 文件路径）'
  const want = str(args.template)
  if (!want) return list.length === 1 ? (list[0] as MotionTemplateInfo) : `导入过 ${list.length} 个模板，template 写模板键：${list.map((t) => `${t.key}（${t.name}）`).join('、')}`
  const lower = want.toLowerCase()
  const hit = list.find((t) => t.key === lower) ?? list.find((t) => t.templateId.toLowerCase() === lower) ?? list.find((t) => t.name === want) ?? list.find((t) => t.name.includes(want) || t.key.includes(lower))
  return hit ?? `没有模板「${want}」。导入过的：${list.map((t) => `${t.key}（${t.name}）`).join('、')}`
}

const brief = (t: MotionTemplateInfo): Raw => ({
  模板键: t.key,
  名字: t.name,
  版本: t.version,
  包类型: t.kind === 'personal' ? '官网个人包（随包官方助手执行）' : '作者包（直接跑入口）',
  运行方式: t.profile,
  核心: t.protection === 'protected' ? '加密（第一次制作要联网解锁，先问用户再带 allowNetwork:true）' : t.protection === 'open' ? '公开（可离线）' : '作者源码'
})

/** 截一段长文本：offset 起 maxChars 字，告诉模型还剩多少 */
function page(text: string, offset: number, maxChars: number): Raw {
  const start = Math.max(0, Math.min(text.length, offset))
  const end = Math.min(text.length, start + maxChars)
  return { 内容: text.slice(start, end), 字数: text.length, ...(end < text.length ? { 还有: `${text.length - end} 字没显示，offset:${end} 接着读` } : {}) }
}

// ── 字幕：转写 → SRT（模板的 compose 认 SRT：每条一行中文，双语时第二行英文）─────────────────

const srtTime = (ms: number): string => {
  const t = Math.max(0, Math.round(ms))
  const h = Math.floor(t / 3600000)
  const m = Math.floor((t % 3600000) / 60000)
  const s = Math.floor((t % 60000) / 1000)
  const pad = (n: number, w = 2): string => String(n).padStart(w, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(t % 1000, 3)}`
}

function transcriptSrt(asset: Asset): string | null {
  const tr = asset.transcript
  if (!tr?.words?.length) return null
  type Cue = { a: number; b: number; text: string }
  let cues: Cue[] = (tr.segments ?? []).filter((s) => s.text.trim()).map((s) => ({ a: s.startMs, b: s.endMs, text: s.text.trim() }))
  if (!cues.length) {
    // 没有分句：按词攒成一条条（中文 14 字 / 遇到句末标点断开）
    let cur: Cue | null = null
    for (const w of tr.words) {
      if (!cur) cur = { a: w.startMs, b: w.endMs, text: '' }
      cur.text += w.word
      cur.b = w.endMs
      if (cur.text.length >= 14 || /[。！？!?.,，；;]$/.test(w.word)) {
        cues.push(cur)
        cur = null
      }
    }
    if (cur) cues.push(cur)
  }
  cues = cues.map((c) => ({ ...c, text: c.text.replace(/\s+/g, ' ').trim() }))
  return cues.map((c, i) => `${i + 1}\n${srtTime(c.a)} --> ${srtTime(Math.max(c.b, c.a + 300))}\n${c.text}\n`).join('\n')
}

// ── 执行 ───────────────────────────────────────────────────────────────

async function run(t: MotionTemplateInfo, operation: string, extra: { instance?: string; args?: string[]; allowNetwork?: boolean }): Promise<MotionRunResult> {
  const runId = `m${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
  const stop = window.desktop.onMotionProgress((p) => {
    if (p.runId === runId) useEditor.getState().setStatus(`.motion「${t.name}」${operation}：${p.line.slice(0, 120)}`)
  })
  const signal = toolSignal()
  const onAbort = (): void => void window.desktop.motionCancel(runId)
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    return await window.desktop.motionRun({ key: t.key, operation, runId, ...extra })
  } finally {
    signal?.removeEventListener('abort', onAbort)
    stop()
  }
}

/** 输出太长时压短（plan / compose 的 JSON 动辄几万字，镜头说明那段最长） */
function trimOutput(output: unknown, max = 14000): unknown {
  if (output === undefined) return undefined
  const text = typeof output === 'string' ? output : JSON.stringify(output)
  if (text.length <= max) return output
  return `${text.slice(0, max)}…（还有 ${text.length - max} 字，太长截断了；要看全的就用 motion_template_read 读对应文件）`
}

export async function runMotionTemplateTool(name: string, args: Raw, deps: MotionToolDeps): Promise<AgentToolResult | null> {
  if (!MOTION_TEMPLATE_TOOL_NAMES.has(name)) return null
  try {
    if (name === 'motion_template_import') {
      const path = str(args.path)
      if (!path) return fail('path 写 .motion 文件的完整路径')
      useEditor.getState().setStatus('正在导入 .motion 模板…')
      const r = await window.desktop.motionImport(path)
      if (!r.ok) return fail(r.message)
      const host = await window.desktop.motionStatus()
      useEditor.getState().setStatus(`已导入 .motion 模板「${r.info.name}」`)
      return json({
        ok: true,
        message: `已导入「${r.info.name}」`,
        ...brief(r.info),
        提醒: r.warnings,
        本机环境: { 能跑: host.ok, 说明: host.message, 细节: host.notes },
        先读: r.info.startHere,
        下一步:
          '照上面「先读」的说明走：motion_template_read 读 guide.json（必要时再读镜头库 SHOTS.md、params.schema.json）→ motion_template_new 新建实例 → ' +
          'motion_template_stage 放口播视频 / 字幕 / 配乐 / 图片 → motion_template_run 跑模板自己的命令（film-kit：compose 出草稿 → 改好 film.json 用 motion_template_write 写回 → check-params → plan → preview 看图 → render）'
      })
    }
    if (name === 'motion_template_list') {
      const list = await window.desktop.motionList()
      const host = await window.desktop.motionStatus()
      return json({ ok: true, 模板: list.map(brief), 本机环境: { 能跑: host.ok, 说明: host.message, 细节: host.notes } })
    }
    const t = await resolveTemplate(args)
    if (typeof t === 'string') return fail(t)

    if (name === 'motion_template_read') {
      const path = str(args.path) || 'guide.json'
      const r = await run(t, 'read', { args: [path] })
      if (!r.ok) return fail(r.message, { stderr: r.stderr })
      const out = r.output as Raw | string | undefined
      // 个人包助手回的是 { path, currentTemplate, content… }：content 才是文件正文
      const body = typeof out === 'string' ? out : out && typeof out === 'object' && 'content' in out ? (out as Raw).content : out
      const text = typeof body === 'string' ? body : JSON.stringify(body, null, 1)
      const offset = typeof args.offset === 'number' ? args.offset : 0
      const maxChars = typeof args.maxChars === 'number' ? Math.max(1000, Math.min(40000, args.maxChars)) : 16000
      const meta = out && typeof out === 'object' && 'currentTemplate' in (out as Raw) ? { 当前模板: (out as Raw).currentTemplate } : {}
      return json({ ok: true, 模板: t.name, 文件: path, ...meta, ...page(text, offset, maxChars) })
    }

    if (name === 'motion_template_new') {
      const r = await run(t, 'new', {})
      if (!r.ok || !r.instance) return fail(r.ok ? '实例建好了但没拿到目录' : r.message, { stderr: r.stderr, 输出: trimOutput(r.output, 2000) })
      return json({
        ok: true,
        message: `已新建「${t.name}」的制作实例`,
        instance: r.instance,
        说明: '素材用 motion_template_stage 放进实例（相对路径，如 media/talk.mp4），参数文件用 motion_template_write 写；命令里的路径都写实例里的相对路径'
      })
    }

    const instance = str(args.instance)

    if (name === 'motion_template_stage') {
      if (!instance) return fail('instance 写 motion_template_new 返回的实例 id')
      const dest = str(args.as) || str(args.dest)
      if (!dest) return fail('as 写放进实例里的相对路径，如 media/talk.mp4、media/bgm.mp3、media/shot1.png')
      const state = useEditor.getState()
      const project = state.project
      let asset: Asset | undefined
      let source = str(args.path)
      if (str(args.assetId)) {
        asset = project.assets.find((a) => a.id === str(args.assetId))
        if (!asset) return fail(`素材库里没有 ${str(args.assetId)}`)
        source = asset.path
      } else if (str(args.clipId)) {
        const clip = getTimeline(project).clips.find((c) => c.id === str(args.clipId))
        asset = clip ? project.assets.find((a) => a.id === clip.assetId) : undefined
        if (!asset) return fail(`时间线上没有片段 ${str(args.clipId)}`)
        source = asset.path
      }
      if (!source) return fail('给 assetId（素材库里的）或 path（磁盘上的完整路径）')
      const r = await window.desktop.motionStage({ key: t.key, instance, source, dest })
      if (!r.ok) return fail(r.message)
      const extra: Raw = {}
      // 口播视频：同时把转写写成 SRT、量一下人脸位置（模板靠浏览器的人脸检测，本机 Chrome 常常没有，量好的填进 presenter.focus）
      const srtPath = str(args.srt)
      if (asset && srtPath) {
        const srt = transcriptSrt(asset)
        if (srt) {
          const w = await window.desktop.motionWrite({ key: t.key, instance, path: srtPath, content: srt })
          extra.字幕 = w.ok ? `转写写成了 ${srtPath}（${srt.split('\n\n').length} 条；双语模板要在每条中文下面补一行英文）` : w.message
        } else extra.字幕 = '这条素材还没有转写：先 transcribe_media，再调一次这个工具带 srt'
      }
      if (asset && asset.kind === 'video' && args.face !== false) {
        const clip: Clip | undefined = getTimeline(project).clips.find((c) => c.assetId === asset!.id)
        const face = clip ? await detectFace(asset, clip, project.fps).catch(() => null) : null
        if (face) {
          const focus = { x: Math.round((face.x + face.w / 2) * 1000) / 1000, y: Math.round((face.y + face.h / 2) * 1000) / 1000 }
          extra.人脸 = { focus, 用法: '模板的人物取景要人脸中心时，写进参数（film-kit：film.json 的 presenter.focus），浏览器检测不到人脸时它会退回居中猜测' }
        }
      }
      return json({ ok: true, message: r.message, ...extra })
    }

    if (name === 'motion_template_write') {
      if (!instance) return fail('instance 写 motion_template_new 返回的实例 id')
      const path = str(args.path)
      if (!path) return fail('path 写实例里的相对路径，如 film.json')
      const content = typeof args.content === 'string' ? args.content : args.json !== undefined ? JSON.stringify(args.json, null, 1) : ''
      if (!content) return fail('content（文本）或 json（对象）要给一个')
      const r = await window.desktop.motionWrite({ key: t.key, instance, path, content })
      return json(r)
    }

    if (name === 'motion_template_run') {
      const operation = str(args.operation)
      if (!operation) return fail('operation 写模板的命令名：doctor / compose / check-params / plan / preview / render…（以模板 guide.json 为准）')
      const cmdArgs = Array.isArray(args.args) ? args.args.map((a) => String(a)) : []
      useEditor.getState().setStatus(`.motion「${t.name}」${operation}…`)
      const r = await run(t, operation, { instance: instance || undefined, args: cmdArgs, allowNetwork: args.allowNetwork === true })
      useEditor.getState().setStatus(r.ok ? `.motion「${t.name}」${operation} 完成` : `.motion「${t.name}」${operation} 失败`)
      if (!r.ok) {
        return fail(r.message, {
          输出: trimOutput(r.output, 6000),
          stderr: r.stderr,
          提示: /UNLOCK|PROTECTED|NETWORK|offline|离线/i.test(`${r.message} ${r.stderr ?? ''}`) ? '可能要联网（加密核心解锁 / 下载依赖）：先问用户，同意了再带 allowNetwork:true' : undefined
        })
      }
      const images: AgentImagePart[] = r.contactSheet ? [{ mime: 'image/jpeg', data: r.contactSheet }] : []
      let placed: Raw | undefined
      let assetId: string | undefined
      if (r.video) {
        const fps = Math.max(1, useEditor.getState().project.fps)
        const raw = await window.desktop.importMediaPaths([r.video], fps)
        const imported = await completeAssets(raw.assets, fps)
        if (imported[0]) {
          const asset = { ...imported[0], synthesized: 'video' as const }
          useEditor.getState().addAssets([asset])
          assetId = asset.id
          const place = str(args.place) || 'none'
          if (place !== 'none') {
            placed = parse(await deps.runTool('place_asset', JSON.stringify({ assetId: asset.id, mode: place === 'append' ? 'append' : 'playhead' })))
          }
        }
      }
      return {
        content: JSON.stringify({
          ok: true,
          message: r.message,
          用时秒: Math.round(r.ms / 1000),
          输出: trimOutput(r.output),
          ...(r.stderr ? { 日志尾: r.stderr.slice(-1200) } : {}),
          ...(images.length ? { 联系表: '预览联系表已附图：逐张看文字有没有溢出、素材位有没有空、人物取景对不对；静帧不代表动作没问题，出片后再抽查' } : {}),
          ...(r.video
            ? {
              成片: r.video,
              素材: assetId ?? '导入素材库失败',
              ...(placed ? { 放上时间线: placed.ok === false ? `失败：${String(placed.message ?? '')}` : '已放上时间线', 片段: placed.clipId } : { 说明: '已导入素材库；要上时间线用 place_asset（或这一步带 place:"playhead"）' })
            }
            : {})
        }),
        ...(images.length ? { images } : {})
      }
    }
    return null
  } catch (error) {
    return fail(`出错了：${error instanceof Error ? error.message : String(error)}`)
  }
}
