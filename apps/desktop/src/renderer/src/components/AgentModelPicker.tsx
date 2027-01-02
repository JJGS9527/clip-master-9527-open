import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  agentProvider, agentSelection, builtInModels, canEnterModel, isAcp, isAgentProvider, validAgentModel,
  type AgentSource, type AgentModels
} from '../../../shared/localAgents'

type OnSelect = (provider: string, model: string) => void
type Snapshot = { list?: AgentModels; busy?: boolean; error?: string }
const pref = (id: string) => 'jjgs.cli.model.' + id
const supportsList = (agent: AgentSource) => agent.protocol === 'codex' || isAcp(agent.protocol)
const refresh = '#refresh-models'
const other = '#manual-model'

function previous(id: string): string {
  try {
    const value = localStorage.getItem(pref(id))
    if (validAgentModel(value)) return value
  } catch { /* Private browsing can disable storage. */ }
  return ''
}

function chooseModel(id: string, value: string, select: OnSelect) {
  try {
    if (value) localStorage.setItem(pref(id), value)
    else localStorage.removeItem(pref(id))
  } catch { /* The chat also persists the selected pair. */ }
  select(agentProvider(id), value)
}

// Keep results scoped to the scanned executable, including out-of-order replies.
// A rescan, an app restart or opening an old chat must never spawn a program.
export function useAgentModels(select: OnSelect) {
  const [snapshots, update] = useState<Record<string, Snapshot>>({})
  const pending = useRef(new Set<string>())
  const load = async (agent: AgentSource) => {
    if (!agent.available || !supportsList(agent) || pending.current.has(agent.id)) return
    const id = agent.id
    pending.current.add(id)
    update(all => ({ ...all, [id]: { list: all[id]?.list, busy: true } }))
    try {
      const list = await window.desktop.connectionModels(id)
      update(all => ({ ...all, [id]: { list } }))
    } catch (error) {
      const message = error instanceof Error ? error.message : '无法读取模型列表。'
      update(all => ({ ...all, [id]: { list: all[id]?.list, error: message } }))
    } finally {
      pending.current.delete(id)
    }
  }
  const connect = (provider: string, model: string, agents: AgentSource[]) => {
    if (!isAgentProvider(provider)) { select(provider, model); return }
    const { id } = agentSelection(provider, model)
    const agent = agents.find(m => m.id === id && m.available)
    if (!agent) return
    select(agentProvider(id), canEnterModel(agent.protocol) || isAcp(agent.protocol) ? previous(id) : '')
    void load(agent)
  }
  return { snapshots, load, connect }
}

function ManualModel({ agent, current, apply, close }: {
  agent: AgentSource; current: string; apply: (value: string) => void; close: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [value, change] = useState(current)
  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])
  return createPortal(
    <dialog className="agent-connections" ref={dialog} onCancel={close} aria-label="填写 CLI 模型" onKeyDown={e => e.stopPropagation()}>
      <header><h2>{agent.name} · 自定义模型</h2><button className="btn" type="button" onClick={close}>取消</button></header>
      <main>
        <p>填写此命令行工具支持的模型 ID。只用于所选连接，不修改工具的全局设置。</p>
        <form className="agent-connections__row" onSubmit={e => {
          e.preventDefault()
          if (validAgentModel(value.trim())) apply(value.trim())
        }}>
          <input aria-label="模型 ID" maxLength={200} value={value} placeholder="输入模型 ID" autoFocus
            onChange={e => change(e.target.value)} />
          <button type="submit" className="btn" disabled={!validAgentModel(value.trim())}>使用模型</button>
        </form>
      </main>
    </dialog>, document.body)
}

export function AgentModelPicker({ agent, value, running, models, select }: {
  agent?: AgentSource; value: string; running: boolean; models: ReturnType<typeof useAgentModels>; select: OnSelect
}) {
  const [manual, setManual] = useState(false)
  if (!agent) return <select aria-label="对话模型" disabled><option>连接不可用</option></select>
  const { list, busy, error } = models.snapshots[agent.id] ?? {}
  const items = list?.items ?? builtInModels(agent.protocol)
  const query = supportsList(agent)
  const editable = canEnterModel(agent.protocol)
  const choose = (id: string) => {
    if (!running) chooseModel(agent.id, id, select)
    setManual(false)
  }
  const hint = busy ? '正在读取模型…' : error || list?.note ||
    (editable ? '可选择或手动输入模型 ID' : query ? '在列表中读取可用模型' : '由此工具管理模型')
  return <>
    <select aria-label="对话模型" value={value} disabled={running || (!editable && !query)}
      title={agent.name + ' · ' + (value || '跟随默认') + '\n' + hint}
      onPointerDown={() => { if (!list && !error && !busy) void models.load(agent) }}
      onChange={e => {
        const id = e.target.value
        if (id === refresh) void models.load(agent)
        else if (id === other) setManual(true)
        else choose(id)
      }}>
      <option value="">{busy ? '正在读取模型…' : '跟随默认' + (list?.current ? ' · ' + list.current : '')}</option>
      {value && !items.some(m => m.id === value) && <option value={value}>{value}</option>}
      {items.map(m => <option key={m.id} value={m.id} title={m.id}>
        {items.some(o => o.id !== m.id && o.name === m.name) ? m.name + ' · ' + m.id : m.name}
      </option>)}
      {editable && <option value={other}>输入模型 ID…</option>}
      {query && <option value={refresh} disabled={busy}>{list || error ? '刷新模型列表' : '读取模型列表'}</option>}
      {(error || (list && !items.length)) && <option disabled value="#message">{hint}</option>}
    </select>
    {manual && editable && !running && <ManualModel current={value} agent={agent} close={() => setManual(false)} apply={choose}/>}
  </>
}
