/**
 * 一键任务「AI 剪辑大测评」的设置窗口：选原片、参赛客户端、参赛模型（从豆包的模型菜单里读）、提示词、每位最多等多久、测评片画幅和配音，
 * 「直接开跑」不经过 AI 对话（lib/aiEvalOneClick.ts），「交给 AI 对话」走原来的一键任务（AI 按 load_skill 的流程一步步做）。
 * 实验功能「鼠标键盘操控」关着时不能直接开跑，给一个去打开的按钮。上次选的存在本机（localStorage）。
 */
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { AI_CLIENTS, AI_EVAL_STOP_KEYS_LABEL } from '../../../shared/aiClients'
import { DEFAULT_PROMPT } from '../lib/aiEvalRun'
import { runAiEvalOneClick } from '../lib/aiEvalOneClick'
import { useAiEvalProgress } from '../lib/aiEvalProgress'
import { openExperimentalSettings, useExperimental } from '../lib/experimental'
import { useEditor } from '../store'
import { useAgent } from '../store/agentStore'
import './AiEvalPanel.css'

const KEY = 'kb.aiEval.setup.v1'
type Saved = { models?: string[]; prompt?: string; client?: string; timeoutMin?: number; aspect?: string; voice?: string; recordAudio?: boolean; exportAfter?: boolean }
const load = (): Saved => {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved) ?? {}
  } catch {
    return {}
  }
}

export function AiEvalSetupDialog(): ReactElement | null {
  const open = useAiEvalProgress((s) => s.setupOpen)
  const running = useAiEvalProgress((s) => s.running)
  const enabled = useExperimental('desktopControl')
  const assets = useEditor((s) => s.project.assets)
  const videos = useMemo(() => assets.filter((a) => a.kind === 'video'), [assets])
  const saved = useMemo(load, [open])
  const [source, setSource] = useState('')
  const [topic, setTopic] = useState('')
  const [client, setClient] = useState(saved.client ?? 'doubao-desktop')
  const [options, setOptions] = useState<string[]>(saved.models ?? [])
  const [picked, setPicked] = useState<string[]>(saved.models ?? [])
  const [prompt, setPrompt] = useState(saved.prompt ?? DEFAULT_PROMPT)
  const [timeoutMin, setTimeoutMin] = useState(saved.timeoutMin ?? 40)
  const [aspect, setAspect] = useState(saved.aspect ?? '3:4')
  const [voice, setVoice] = useState(saved.voice ?? '')
  const [narrate, setNarrate] = useState(saved.voice !== undefined)
  const [recordAudio, setRecordAudio] = useState(saved.recordAudio ?? true)
  const [exportAfter, setExportAfter] = useState(saved.exportAfter ?? true)
  const [reading, setReading] = useState(false)
  const [note, setNote] = useState('')
  const [checking, setChecking] = useState(false)
  const [check, setCheck] = useState<{ ok: boolean; text: string } | null>(null)
  useEffect(() => {
    if (open && !source && videos[0]) setSource(videos[0].path)
  }, [open, videos, source])
  if (!open) return null
  const close = (): void => useAiEvalProgress.getState().closeSetup()
  const readModels = async (): Promise<void> => {
    setReading(true)
    setNote('正在读豆包电脑版的模型菜单（没开会先打开它）…')
    const r = await window.desktop.aiEvalDoubaoModels({ launch: true })
    setReading(false)
    if (!r.ok || !r.options.length) {
      setNote(`没读到：${r.message ?? '模型菜单是空的'}`)
      return
    }
    const list = r.options.filter((o) => o !== '自动')
    setOptions(list)
    setNote(`读到 ${list.length} 个模型（当前选着「${r.current}」）`)
  }
  const toggle = (m: string): void => setPicked((p) => (p.includes(m) ? p.filter((x) => x !== m) : [...p, m]))
  const ready = AI_CLIENTS.find((c) => c.id === client)?.ready === true
  const problem = !enabled
    ? '实验功能「鼠标键盘操控（AI 对话）」没开：关着时不会自动操作鼠标键盘'
    : !ready
      ? '这个客户端还没接（计划中），现在只能用豆包电脑版'
      : !source
        ? '先选原片'
        : picked.length < 1
          ? '至少选择 1 个模型'
          : running
            ? '上一次测评还在跑'
            : ''
  const start = (): void => {
    const opts = { models: picked, prompt: prompt.trim() || DEFAULT_PROMPT, client, timeoutMin, aspect, voice: narrate ? voice.trim() : undefined, recordAudio, exportAfter }
    localStorage.setItem(KEY, JSON.stringify(opts))
    close()
    void runAiEvalOneClick({ ...opts, source, topic: topic.trim() })
  }
  const viaChat = (): void => {
    close()
    useAgent.getState().runWorkflow('wf-ai-eval')
  }
  return (
    <div
      className="music-dialog__backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className="settings-dialog ai-eval-setup" role="dialog" aria-modal="true" aria-label="AI 剪辑大测评">
        <header className="music-dialog__head settings-dialog__head">
          <strong>AI 剪辑大测评</strong>
          <span className="dialog-spacer" />
          <button type="button" className="btn" onClick={close}>
            关闭
          </button>
        </header>
        <div className="settings-page">
          {!enabled ? (
            <div className="ai-eval-setup__warn">
              全自动要先在「设置 → 实验功能」里打开「鼠标键盘操控（AI 对话）」。{' '}
              <button type="button" className="btn" onClick={() => openExperimentalSettings()}>
                去打开
              </button>
            </div>
          ) : null}
          <div className="story-grid">
            <label className="music-dialog__field">
              <span>原片（考题）</span>
              <div className="ai-eval-setup__row">
                <select value={source} onChange={(e) => setSource(e.target.value)}>
                  {!videos.some((v) => v.path === source) && source ? <option value={source}>{source}</option> : null}
                  {videos.map((v) => (
                    <option key={v.id} value={v.path}>
                      {v.name}
                    </option>
                  ))}
                  {!videos.length && !source ? <option value="">素材库里没有视频</option> : null}
                </select>
                <button
                  type="button"
                  className="btn"
                  onClick={async () => {
                    const p = await window.desktop.pickPath({ type: 'file', title: '选原片', filters: [{ name: '视频', extensions: ['mp4', 'mov', 'mkv', 'webm', 'm4v'] }] })
                    if (p) setSource(p)
                  }}
                >
                  选文件…
                </button>
              </div>
            </label>
            <label className="music-dialog__field">
              <span>原片主题（一句话，测评片的原片介绍里念；不填就念「一段口播」）</span>
              <input type="text" value={topic} onChange={(e) => setTopic(e.target.value)} />
            </label>
            <label className="music-dialog__field">
              <span>参赛客户端</span>
              <select value={client} onChange={(e) => setClient(e.target.value)}>
                {AI_CLIENTS.map((c) => (
                  <option key={c.id} value={c.id} disabled={!c.ready}>
                    {c.label}
                    {c.ready ? '' : '（计划中）'}
                  </option>
                ))}
              </select>
            </label>
            <div className="music-dialog__field">
              <span>参赛模型（按勾选顺序上场）</span>
              <div className="ai-eval-setup__row">
                <button type="button" className="btn" disabled={reading} onClick={() => void readModels()}>
                  {reading ? '读取中…' : '读取豆包里的模型'}
                </button>
                <span>{note}</span>
              </div>
              <div className="ai-eval-setup__models">
                {options.map((m) => (
                  <label key={m}>
                    <input type="checkbox" checked={picked.includes(m)} onChange={() => toggle(m)} />
                    {m}
                    {picked.includes(m) ? ` #${picked.indexOf(m) + 1}` : ''}
                  </label>
                ))}
              </div>
            </div>
            <label className="music-dialog__field">
              <span>发给每个模型的提示词（一个字都不改）</span>
              <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} />
            </label>
            <label className="music-dialog__field">
              <span>每位最多等（分钟）</span>
              <input type="number" min={5} max={120} value={timeoutMin} onChange={(e) => setTimeoutMin(Math.max(5, Math.min(120, Math.round(Number(e.target.value) || 40))))} />
            </label>
            <label className="music-dialog__field">
              <span>测评片画幅</span>
              <select value={aspect} onChange={(e) => setAspect(e.target.value)}>
                <option value="3:4">3:4（默认）</option>
                <option value="9:16">9:16 竖屏</option>
                <option value="16:9">16:9 横屏</option>
                <option value="1:1">1:1</option>
                <option value="4:3">4:3</option>
              </select>
            </label>
            <label className="music-dialog__field">
              <span><input type="checkbox" checked={narrate} onChange={(e) => setNarrate(e.target.checked)} /> 为模型介绍配音（可选音色 ID，留空使用设置中的语音服务）</span>
              <input type="text" disabled={!narrate} value={voice} onChange={(e) => setVoice(e.target.value)} />
            </label>
            <label className="music-dialog__field">
              <span>
                <input type="checkbox" checked={recordAudio} onChange={(e) => setRecordAudio(e.target.checked)} /> 录屏配上系统声音（会录进这段时间电脑上放的所有声音）
              </span>
            </label>
            <label className="music-dialog__field">
              <span>
                <input type="checkbox" checked={exportAfter} onChange={(e) => setExportAfter(e.target.checked)} /> 测评片做好后直接导出
              </span>
            </label>
          </div>
          <div className="ai-eval-setup__warn">
            开跑后会自动打开豆包电脑版（要已经登录）、检查连接器 kb-clip-open、一位一位地切模型剪片，每位几分钟到几十分钟；这期间会抢键盘鼠标，别动电脑。
            右下角有进度面板，点「停止」或按 {AI_EVAL_STOP_KEYS_LABEL} 随时停。当前工程有没保存的修改要先保存。
          </div>
          {problem ? <p className="agent-note is-error">{problem}</p> : null}
          {check ? <p className={check.ok ? 'agent-side__hint' : 'agent-note is-error'}>{check.text}</p> : null}
          <div className="ai-eval-setup__foot">
            <button
              type="button"
              className="btn"
              disabled={!enabled || !ready || checking || running}
              title="打开豆包电脑版（没开的话）、看连接器 kb-clip-open 连没连上这一份剪辑高手9527，没连上就去豆包设置里重新启动"
              onClick={async () => {
                setChecking(true)
                setCheck({ ok: true, text: '正在检查（会动一下豆包的界面）…' })
                const r = await window.desktop.aiEvalPreflight({ client, launch: true })
                setChecking(false)
                setCheck({ ok: r.ok, text: `${r.ok ? '✓' : '✗'} ${r.message}${r.lines.length ? `（${r.lines.join('；')}）` : ''}` })
              }}
            >
              {checking ? '检查中…' : '检查豆包和连接器'}
            </button>
            <button type="button" className="btn" onClick={viaChat} title="交给 AI 对话：AI 按技能流程一步步做，会先问你缺的信息（要配好模型 API）">
              交给 AI 对话
            </button>
            <button type="button" className="btn is-primary" disabled={Boolean(problem)} onClick={start}>
              直接开跑
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
