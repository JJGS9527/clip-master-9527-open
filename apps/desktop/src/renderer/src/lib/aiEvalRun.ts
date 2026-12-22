/**
 * 测评采集器 ai_eval_run（「AI 剪辑大测评」的「全自动」模式；要实验功能「鼠标键盘操控」开着，入口在 agentTools 的 runAgentTool 拦）：
 *
 * 对每个参赛模型依次：新建空工程（按原片转正后的比例）、把原片导进素材库（提示词里不写本机路径，画面里不露用户名）→ 主进程 aiEval:runOne
 * （客户端没开就打开、检查并修好连接器、摆窗口、新开任务切模型、两路录屏、发提示词、盯 MCP 判断剪完 / 追问 / 超时）→ 存工程 → 时间线回放录一遍
 * （播放头和成片同步）→ 两路录屏配上系统声音 → 写进测评目录的 contestants.json。全部跑完，make_glasses_ball_style2({ evalDir }) 就能直接做成片。
 *
 * 客户端走驱动（shared/aiClients.ts、main/aiEval/clients/）：现在只有豆包电脑版，别的登记了「计划中」。
 * 进度在测评进度面板（aiEvalProgress.ts）；面板上的「停止」或全局快捷键 Ctrl+Alt+Q 随时停（当前这一位收尾后不再往下跑）。
 */
import { PROJECT_EXT } from '@kb/project-schema'
import { aiClientInfo, AI_EVAL_STOP_KEYS_LABEL } from '../../../shared/aiClients'
import { useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { aiEvalCancelled, useAiEvalProgress } from './aiEvalProgress'
import { importPath } from './mediaPlacement'
import { newProjectWith, saveProjectToPath } from './projectFile'
import { startSystemAudio } from './systemAudioRecorder'
import { recordTimelinePlayback } from './timelineRecorder'

type Raw = Record<string, unknown>
export const AI_EVAL_TOOL = 'ai_eval_run'
const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export const DEFAULT_PROMPT = '用剪辑高手9527 把素材库里这段口播剪成一条 60 秒内的短视频（画幅和原片一样）：去掉口误和停顿，加中文字幕、配乐和包装，导出成片。中途要选的按你推荐的做，不用问我。'

/** keepPanel：外面还有下一步（make_glasses_ball_style2 auto 接着出测评片），跑完不收进度面板 */
export async function runAiEval(args: Raw, opts: { keepPanel?: boolean } = {}): Promise<AgentToolResult> {
  const runDir = str(args.runDir)
  if (!runDir || !/^[a-zA-Z]:[\\/]|^\\\\/.test(runDir)) return fail('runDir 要给测评目录的完整路径（成片、录屏、contestants.json 都写在这里）')
  const src = (args.source as Raw | undefined) ?? {}
  const sourcePath = str(src.path)
  // 所有参评模型拿到同一份素材包。首条仍为口播，配图和插片仅进素材库，由参评模型自行选用。
  const references = Array.isArray(src.references)
    ? [...new Set(src.references.map(str).filter((p) => p && p !== sourcePath))]
    : []
  if (!sourcePath) return fail('source.path 要给原片路径')
  const list = Array.isArray(args.contestants) ? (args.contestants as Raw[]) : []
  if (!list.length) return fail('contestants 至少给一个：[{ provider:"豆包", model:"豆包 2.1 Pro" }, { provider:"DeepSeek", model:"DeepSeek V4 Pro" }…]（model 写豆包模型菜单里的名字开头）')
  const clientId = str(args.client) || 'doubao-desktop'
  const client = aiClientInfo(clientId)
  if (!client) return fail(`不认识的客户端「${clientId}」`)
  if (!client.ready) return fail(`「${client.label}」还没接（${client.note}），现在只能用豆包电脑版`)
  const prompt = str(args.prompt) || DEFAULT_PROMPT
  const fileOf = `${runDir.replace(/[\\/]+$/, '')}\\contestants.json`
  const prev = await window.desktop.aiEvalReadJson(fileOf)
  const old = prev.ok ? ((prev.data as Raw) ?? {}) : {}
  const done: Raw[] = Array.isArray(old.contestants) ? [...(old.contestants as Raw[])] : []
  const notes: string[] = []
  const project0 = useEditor.getState().project
  // 参赛用的空工程按原片转正后的比例开（原来照抄当前工程的 1920×1080，9:16 的原片也被剪成横屏，2026-12-10）：短边 1080，长边按比例取偶数
  const info = await window.desktop.aiEvalProbe(sourcePath)
  if (!info.ok) return fail(`原片打不开：${info.message}`)
  const even = (v: number): number => Math.max(2, Math.round(v / 2) * 2)
  const sw = info.width ?? project0.width
  const sh = info.height ?? project0.height
  const fit = sw >= sh ? [even((1080 * sw) / sh), 1080] : [1080, even((1080 * sh) / sw)]
  const W = num(args.width) ?? fit[0]
  const H = num(args.height) ?? fit[1]
  const progress = useAiEvalProgress.getState()
  const owned = !progress.running
  if (owned) progress.begin({ title: 'AI 剪辑大测评 · 采集', total: list.length, client: client.label })
  const shortcut = await window.desktop.aiEvalStopShortcut(true)
  progress.note(shortcut.ok ? `随时可以按 ${AI_EVAL_STOP_KEYS_LABEL} 停止（${client.label}在最前面时也能按）` : shortcut.message)
  const recordAudio = args.recordAudio !== false
  let failMsg = ''
  /** 当前工程是不是这一轮自己建的（建完就存进测评目录了，换下一位时不用再问要不要保存） */
  let ownProject = false
  const bail = (m: string): AgentToolResult => {
    failMsg = m
    return fail(m)
  }
  try {
    for (const [i, c] of list.entries()) {
      const id = str(c.id) || `c${i + 1}`
      const model = str(c.model)
      if (aiEvalCancelled()) {
        notes.push('用户停止了，后面的没跑')
        break
      }
      if (args.skipDone === true && done.some((d) => str(d.id) === id && str(d.result))) {
        notes.push(`${id}（${model}）已经跑过，跳过`)
        progress.note(`${id}（${model}）已经跑过，跳过`)
        continue
      }
      progress.contestant(i + 1, model || id)
      useEditor.getState().setStatus(`AI 测评：第 ${i + 1} / ${list.length} 个「${model || id}」开始，接下来会自动操作${client.label}（键盘鼠标会被占用；${AI_EVAL_STOP_KEYS_LABEL} 停止）`)
      // ① 空工程 + 原片
      progress.setPhase('新建工程、导入原片')
      // 上一位的工程是这里建的、已经存进测评目录；之后录时间线回放又往里加了东西，工程变脏。
      // 不跳过确认的话，换下一位时会弹「有未保存的修改」，一直等人点（2026-12-11 run4 卡了 10 分半）
      const ok = await newProjectWith({ name: `测评-${model || id}`, fps: project0.fps, width: W, height: H }, { keepDefaults: true, skipConfirm: ownProject })
      if (!ok) return bail('没新建工程：当前工程有没保存的修改，先保存再跑测评')
      const asset = await importPath(sourcePath)
      if (typeof asset === 'string') return bail(`原片没导进来：${asset}`)
      for (const file of references) {
        if (aiEvalCancelled()) return bail('已停止导入测评素材')
        const ref = await importPath(file)
        if (typeof ref === 'string') return bail(`测评素材没导进来：${file}（${ref}）`)
      }
      await sleep(600)
      // ② 让它剪（同时录系统声音，录屏配声音用）
      const audio = recordAudio ? await startSystemAudio() : '这次不录声音'
      if (typeof audio === 'string') progress.note(`录屏不配声音：${audio}`)
      const r = await window.desktop.aiEvalRunOne({
        runDir,
        id,
        ...(model ? { model } : {}),
        // 每位可以有自己的提示词（同一个模型比「用不用剪辑风格」这类）：没给就用大家共用的那句
        prompt: str(c.prompt) || prompt,
        client: clientId,
        ...(str(args.clientExe) ? { clientExe: str(args.clientExe) } : {}),
        ...(str(args.connectorName) ? { connectorName: str(args.connectorName) } : {}),
        autoLaunch: args.autoLaunch !== false,
        timeoutMin: num(args.timeoutMin) ?? 40,
        autoReply: args.autoReply !== false,
        ...(str(args.replyText) ? { replyText: str(args.replyText) } : {}),
        fps: num(args.fps) ?? 3,
        keepLayout: args.keepLayout === true,
        permission: args.permission === 'wait' ? 'wait' : 'deny'
      })
      // 系统声音停下来，按录屏第 0 帧对齐合进两路录屏
      if (typeof audio !== 'string') {
        progress.setPhase('录屏配上声音')
        const audioPath = `${runDir.replace(/[\\/]+$/, '')}\\${id}\\system-audio.webm`
        const saved = await audio.stop(audioPath)
        if (saved.ok && r.recStartedAt && (r.editorRec || r.clientRec)) {
          const m = await window.desktop.aiEvalMuxRecAudio({ videos: [r.editorRec, r.clientRec].filter(Boolean), audio: audioPath, offsetSec: (audio.startedAt() - r.recStartedAt) / 1000 })
          progress.note(m.ok ? `录屏配上了系统声音（${m.done.length} 路）` : `录屏没配上声音：${m.message}`)
        } else if (!saved.ok) progress.note(`系统声音没存下来：${saved.message}`)
      }
      // ③ 存工程、回放录时间线
      progress.setPhase('保存工程')
      const projectPath = `${runDir.replace(/[\\/]+$/, '')}\\${id}\\project${PROJECT_EXT}`
      const savedProject = await saveProjectToPath(projectPath)
      // 没存成的工程换下一位时还是要问一声，免得把这一位剪的东西扔了
      ownProject = Boolean(savedProject)
      let timelineRec = ''
      let timelineOffsetSec = 0
      if (r.exported && args.recordTimeline !== false && !aiEvalCancelled()) {
        progress.setPhase('回放录时间线')
        // 进度面板浮在时间线右下角：录的时候先收起来，不然会被录进测评片（2026-12-11）
        useAiEvalProgress.getState().setHidden(true)
        const rec = await recordTimelinePlayback().finally(() => useAiEvalProgress.getState().setHidden(false))
        if (rec.ok) {
          const { width, height, targetBitrate } = rec.recording.capture
          progress.note(`时间线实录 ${width}×${height}，目标码率 ${(targetBitrate / 1e6).toFixed(1)} Mbps`)
          timelineRec = rec.recording.path
          timelineOffsetSec = (rec.recording as { offsetSec?: number }).offsetSec ?? 0
        } else notes.push(`${model}：时间线回放没录成：${rec.message}`)
      }
      const entry: Raw = {
        id,
        provider: str(c.provider) || model.split(/\s/)[0] || '厂商',
        model: r.model || model,
        client: clientId,
        ...(str(c.prompt) ? { prompt: str(c.prompt) } : {}),
        result: r.result,
        editorRec: r.editorRec,
        clientRec: r.clientRec,
        timelineRec,
        timelineOffsetSec,
        timeSec: r.timeSec,
        calls: r.calls,
        failedCalls: r.failedCalls,
        asks: r.asks,
        ...(r.denied ? { denied: r.denied } : {}),
        ending: r.ending,
        project: savedProject ? projectPath : '',
        ...(str(c.logo) ? { logo: str(c.logo) } : {}),
        ...(str(c.tokens) ? { tokens: str(c.tokens) } : {}),
        ...(str(c.cost) ? { cost: str(c.cost) } : {}),
        log: r.log
      }
      const at = done.findIndex((d) => str(d.id) === id)
      if (at >= 0) done[at] = { ...done[at], ...entry }
      else done.push(entry)
      await window.desktop.aiEvalWriteJson(fileOf, { v: 1, ...old, source: { ...((old.source as Raw) ?? {}), ...src }, prompt, contestants: done })
      const line = `${id}「${r.model || model}」：${r.message}（用时 ${r.timeSec} 秒、调用 ${r.calls} 次、追问 ${r.asks} 次）`
      notes.push(line)
      progress.note(line)
      if (r.ending === 'cancelled' || aiEvalCancelled()) {
        notes.push('用户停止了，后面的没跑')
        break
      }
    }
    const cancelled = aiEvalCancelled()
    const have = done.filter((d) => str(d.result)).length
    const message = `测评采集${cancelled ? '停止了' : '完了'}：${have} / ${done.length} 个模型有成片，数据在 ${fileOf}`
    useEditor.getState().setStatus(cancelled ? 'AI 测评采集停止了' : 'AI 测评采集跑完了')
    if (owned && !opts.keepPanel) useAiEvalProgress.getState().finish(message, have > 0 && !cancelled)
    else useAiEvalProgress.getState().note(message)
    return json({
      ok: have > 0 && !cancelled,
      ...(cancelled ? { cancelled: true } : {}),
      message,
      evalDir: runDir,
      结果: notes,
      下一步: `make_glasses_ball_style2({ evalDir: ${JSON.stringify(runDir)} }) 先 dryRun 再落地（价格、上下文、排行这些资料没采到的，在 contestants 里补，或者在效果的 models 参数里改）`
    })
  } catch (error) {
    failMsg = error instanceof Error ? error.message : String(error)
    return fail(`测评采集出错了：${failMsg}`)
  } finally {
    await window.desktop.aiEvalStopShortcut(false)
    // 半路出错返回的：进度面板也要收尾，不然一直显示「在跑」
    if (owned && !opts.keepPanel && useAiEvalProgress.getState().running) useAiEvalProgress.getState().finish(failMsg || '没做完', false)
  }
}
