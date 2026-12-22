/**
 * 快捷工作流窗口（实验功能）：左边工作流列表，中间节点链，右边节点选项，下面输入 / 任务表 / 进度。
 * 这里只改工作流、发动作；拆任务、执行都在主窗口（见 lib/quickFlow/bridge.ts、runner.ts）。
 */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import {
  NODE_SPECS,
  REMAKE_TAILS,
  buildFlow,
  defaultSettings,
  flowProblems,
  type QfAction,
  type QfFlow,
  type QfInputSource,
  type QfNode,
  type QfNodeKind,
  type QfRemakeTail,
  type QfWindowState
} from '../../../shared/quickFlow'
import { parseStyleRef } from '../../../shared/quickFlowStyles'
import { QfSettings } from './QfSettings'
import { QfRun } from './QfRun'

const act = (a: QfAction): void => void window.desktop.quickFlowAct(a)
const SOURCE_LABEL: Record<QfInputSource, string> = { folders: '素材库文件夹', text: '文字', links: '视频链接' }
const ADDABLE: QfNodeKind[] = ['transcribe', 'terms', 'cleanup', 'restructure', 'source', 'article', 'script', 'voice', 'presenterFit', 'lipsync', 'character', 'subtitles', 'broll', 'style', 'grade', 'music', 'cover', 'review', 'export']

function nodeSub(node: QfNode): string {
  const st = node.settings
  if (node.kind === 'style') return parseStyleRef(String(st.style ?? ''))?.styleId ? String(st.style).split('::').join(' · ') : '通用'
  if (node.kind === 'voice' || node.kind === 'character') return st.voice ? String(st.voice) : st.character ? String(st.character) : '默认音色'
  if (node.kind === 'lipsync') return String(st.engine ?? '')
  if (node.kind === 'article') return String(st.genre ?? '')
  if (node.kind === 'script') return String(st.mode ?? '')
  return ''
}

export function QuickFlowApp(): ReactElement {
  const [state, setState] = useState<QfWindowState | null>(null)
  const [flowId, setFlowId] = useState('qf-talk')
  const [nodeId, setNodeId] = useState('')
  const [local, setLocal] = useState<QfFlow | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    void window.desktop.quickFlowState().then((s) => s && setState(s))
    return window.desktop.onQuickFlowState((s) => setState(s))
  }, [])

  const stored = state?.flows.find((f) => f.id === flowId) ?? state?.flows[0]
  const flow = local && local.id === stored?.id ? local : (stored ?? null)
  const node = flow?.nodes.find((n) => n.id === nodeId) ?? null
  const problems = useMemo(() => (flow ? flowProblems(flow) : []), [flow])
  const running = state?.batch && (state.batch.status === 'running' || state.batch.status === 'pausing')

  if (!state) return <div className="qf-off muted">正在连主窗口…</div>
  if (!state.enabled) return <div className="qf-off">「快捷工作流」是实验功能，还没开启：到主窗口「设置 → 实验功能」里打开。</div>
  if (!flow) return <div className="qf-off muted">没有工作流</div>

  /** 改动：内置的先另存一份「我的」，自己的直接存（节流） */
  const edit = (next: QfFlow): void => {
    if (next.builtin) {
      const copy: QfFlow = { ...next, id: `my-${Date.now().toString(36)}`, name: `${next.name}（我的）`, builtin: false }
      setLocal(copy)
      setFlowId(copy.id)
      act({ kind: 'saveFlow', flow: copy })
      return
    }
    setLocal(next)
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => act({ kind: 'saveFlow', flow: next }), 500)
  }
  const setNode = (n: QfNode): void => edit({ ...flow, nodes: flow.nodes.map((x) => (x.id === n.id ? n : x)) })
  const move = (i: number, d: number): void => {
    const nodes = [...flow.nodes]
    const j = i + d
    if (j < 1 || j >= nodes.length) return
    ;[nodes[i], nodes[j]] = [nodes[j], nodes[i]]
    edit({ ...flow, nodes })
  }
  const remove = (i: number): void => edit({ ...flow, nodes: flow.nodes.filter((_, k) => k !== i) })
  const insert = (i: number, kind: QfNodeKind): void => {
    const n: QfNode = { id: `n-${Date.now().toString(36)}-${kind}`, kind, enabled: true, checkpoint: 'off', settings: defaultSettings(kind) }
    const nodes = [...flow.nodes]
    nodes.splice(i + 1, 0, n)
    edit({ ...flow, nodes })
    setNodeId(n.id)
  }
  const copyFlow = (): void => {
    const copy: QfFlow = { ...flow, id: `my-${Date.now().toString(36)}`, name: `${flow.name}（副本）`, builtin: false }
    act({ kind: 'saveFlow', flow: copy })
    setLocal(copy)
    setFlowId(copy.id)
  }
  const exportFlow = (): void => {
    const blob = new Blob([JSON.stringify(flow, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${flow.name}.quickflow.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }
  const importFlow = (file: File): void => {
    void file.text().then((t) => {
      try {
        const raw = JSON.parse(t) as QfFlow
        act({ kind: 'saveFlow', flow: { ...raw, id: `my-${Date.now().toString(36)}`, builtin: false } })
      } catch {
        // 主窗口会提示格式不对
      }
    })
  }
  const setTail = (tail: QfRemakeTail): void => {
    const rebuilt = buildFlow('remake', tail)
    edit({ ...rebuilt, id: flow.id, name: flow.name, builtin: flow.builtin, desc: flow.desc })
  }

  const builtins = state.flows.filter((f) => f.builtin)
  const mine = state.flows.filter((f) => !f.builtin)

  return (
    <div className="qf">
      <header className="qf-head">
        <h1>快捷工作流</h1>
        <span className="muted">实验功能 · AI 步骤用的模型：{state.model}</span>
        {state.message ? <span className="qf-msg">{state.message}</span> : null}
      </header>
      <aside className="qf-list">
        <h2>内置工作流</h2>
        {builtins.map((f) => (
          <button key={f.id} type="button" className={`qf-flow${f.id === flow.id ? ' active' : ''}`} onClick={() => (setFlowId(f.id), setNodeId(''), setLocal(null))}>
            {f.name}
            <small>{f.sources.map((s) => SOURCE_LABEL[s]).join(' / ')}</small>
          </button>
        ))}
        <h2>我的工作流</h2>
        {mine.length ? null : <div className="muted">改内置工作流会自动另存一份到这里</div>}
        {mine.map((f) => (
          <button key={f.id} type="button" className={`qf-flow${f.id === flow.id ? ' active' : ''}`} onClick={() => (setFlowId(f.id), setNodeId(''), setLocal(null))}>
            {f.name}
            <small>{f.sources.map((s) => SOURCE_LABEL[s]).join(' / ')}</small>
          </button>
        ))}
        <div className="qf-row" style={{ marginTop: 8 }}>
          <button type="button" onClick={copyFlow}>复制</button>
          <button type="button" onClick={exportFlow}>导出</button>
          <label>
            <span style={{ border: '1px solid var(--border)', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }}>导入</span>
            <input type="file" accept=".json" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && importFlow(e.target.files[0])} />
          </label>
          {flow.builtin ? null : (
            <button type="button" className="danger" onClick={() => (act({ kind: 'deleteFlow', flowId: flow.id }), setFlowId('qf-talk'), setLocal(null))}>
              删除
            </button>
          )}
        </div>
      </aside>
      <main className="qf-main">
        <div className="qf-row">
          {flow.builtin ? (
            <h2 style={{ margin: 0, fontSize: 15, color: 'var(--text)' }}>{flow.name}</h2>
          ) : (
            <input type="text" value={flow.name} style={{ maxWidth: 320 }} onChange={(e) => edit({ ...flow, name: e.target.value })} />
          )}
          {flow.scenario === 'remake' ? (
            <select value={flow.tail ?? 'voiceOnly'} style={{ maxWidth: 320 }} onChange={(e) => setTail(e.target.value as QfRemakeTail)}>
              {REMAKE_TAILS.map(([v, l]) => (
                <option key={v} value={v}>
                  后半段：{l}
                </option>
              ))}
            </select>
          ) : null}
        </div>
        <p className="qf-desc">{flow.desc}</p>
        <div className="qf-chain">
          {flow.nodes.map((n, i) => {
            const spec = NODE_SPECS[n.kind]
            return (
              <div key={n.id} style={{ display: 'contents' }}>
                {i ? <span className="qf-arrow">→</span> : null}
                <div className={`qf-node${n.id === nodeId ? ' selected' : ''}${n.enabled ? '' : ' off'}`} onClick={() => setNodeId(n.id)}>
                  <div className="qf-node__title">
                    {spec.label}
                    <span className={`qf-node__tag${spec.mode === 'ai' ? ' ai' : ''}`}>{spec.mode === 'ai' ? 'AI' : '程序'}</span>
                  </div>
                  <div className="qf-node__sub">
                    {nodeSub(n)}
                    {n.checkpoint !== 'off' ? `${nodeSub(n) ? ' · ' : ''}${n.checkpoint === 'all' ? '每条停' : '首条停'}` : ''}
                  </div>
                  {flow.builtin || spec.required ? null : (
                    <div className="qf-node__bar" onClick={(e) => e.stopPropagation()}>
                      <button type="button" title="往前挪" onClick={() => move(i, -1)}>←</button>
                      <button type="button" title="往后挪" onClick={() => move(i, 1)}>→</button>
                      <button type="button" title="删掉这一步" onClick={() => remove(i)}>✕</button>
                    </div>
                  )}
                  {flow.builtin ? null : (
                    <div className="qf-node__bar" onClick={(e) => e.stopPropagation()}>
                      <select value="" onChange={(e) => e.target.value && insert(i, e.target.value as QfNodeKind)} style={{ fontSize: 11, padding: '0 4px' }}>
                        <option value="">＋ 在后面加一步</option>
                        {ADDABLE.map((k) => (
                          <option key={k} value={k}>
                            {NODE_SPECS[k].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        {problems.length ? (
          <div className="qf-problems">
            {problems.map((p) => (
              <div key={p}>⚠ {p}</div>
            ))}
          </div>
        ) : null}
        {flow.builtin ? <p className="muted">内置工作流：改任何一处都会自动另存成「我的工作流」，之后可以加步骤、删步骤、换顺序。</p> : null}
      </main>
      <aside className="qf-side">
        <QfSettings flow={flow} node={node} voices={state.voices} defaultVoice={state.defaultVoice} onChange={setNode} />
      </aside>
      <section className="qf-bottom">
        <QfRun state={state} flow={flow} problems={problems} running={Boolean(running)} act={act} />
      </section>
    </div>
  )
}
