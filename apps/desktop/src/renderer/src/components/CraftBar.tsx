import type { ReactElement } from 'react'
import type { Scope } from '../lib/craft/recipe'
import type { Profile } from '../lib/craft/profiles'

type Props = {
  profile?: Profile
  task?: [string, string]
  scope: Scope
  onScope: (value: Scope) => void
  search: string
  onSearch: (value: string) => void
  group: string
  groups: string[]
  onGroup: (value: string) => void
  count: number
  total: number
}

function SymbolIcon({ kind }: { kind: Scope | 'search' }): ReactElement {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="none"
      stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
      {kind === 'film' ? <><rect x="2" y="3.5" width="16" height="13" rx="2"/><path d="M2 7h16M6 4l2 3m3-3 2 3M8 10l3 1.7-3 1.7z"/></> :
        kind === 'single' ? <><rect x="3" y="3" width="14" height="14" rx="3"/><path d="m10 6 1.1 2.9L14 10l-2.9 1.1L10 14l-1.1-2.9L6 10l2.9-1.1z"/></> :
        <><circle cx="8.5" cy="8.5" r="5.6"/><path d="m13 13 4.4 4.4"/></>}
    </svg>
  )
}

export function CraftBar(p: Props): ReactElement {
  return (
    <div className="craft-bar">
      <div className="craft-bar__controls">
        {p.profile ? (
          <div role="group" aria-label="应用范围" className="craft-bar__modes">
            {(['film', 'single'] as const).map(k =>
              <button type="button" key={k} aria-pressed={p.scope === k} onClick={() => p.onScope(k)}>
                <SymbolIcon kind={k} />{k === 'film' ? '成片编排' : '单独使用'}
              </button>
            )}
          </div>
        ) : <strong>{p.task?.[0]}</strong>}
        <span aria-live="polite" className="craft-bar__count">{p.total > 0 ? p.count + ' / ' + p.total : ''}</span>
        {p.groups.length > 1 ? (
          <select aria-label="选择风格分组" value={p.group} onChange={e => p.onGroup(e.target.value)}>
            <option value="">全部分组</option>
            {p.groups.map(group => <option key={group} value={group}>{group}</option>)}
          </select>
        ) : null}
        {p.total >= 5 ? (
          <label className="craft-bar__search">
            <SymbolIcon kind="search" />
            <input type="search" placeholder="搜索名称、画面或编号" value={p.search}
              aria-label="搜索风格" onChange={e => p.onSearch(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Escape' && p.search) {
                  e.stopPropagation()
                  e.preventDefault()
                  p.onSearch('')
                }
              }}/>
          </label>
        ) : null}
      </div>
      {p.task ? <p>{p.task[1]}</p> : p.scope === 'film' && p.profile ? (
        <div className="craft-bar__story">
          {p.profile.acts.map((act, i) => (
            <div key={i}><strong>{['开场', '展开', '收尾'][i]}</strong><span>{act}</span></div>
          ))}
        </div>
      ) : <p>只调用所选效果的原有工具。可在对话中指定要处理的片段和时间范围。</p>}
    </div>
  )
}
