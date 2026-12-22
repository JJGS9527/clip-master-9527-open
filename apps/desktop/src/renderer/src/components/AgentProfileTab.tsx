/**
 * 对话窗口侧栏「画像」页：创作者画像的同意开关、暂停、默认题材、按层查看 / 确认 / 修改 / 删除 / 手动添加、撤销、导出、清空。
 */

import { useState, useSyncExternalStore } from 'react'
import {
  PROFILE_LAYERS,
  PROFILE_TEXT_MAX,
  canUndoProfile,
  clearProfile,
  confirmEntry,
  forgetEntry,
  getProfile,
  profileMarkdown,
  rememberEntry,
  setProfileEnabled,
  setProfileGenre,
  setProfilePaused,
  subscribeProfile,
  undoProfile,
  updateEntry,
  type ProfileEntry,
  type ProfileLayer
} from '../lib/creatorProfile'
import { GENRE_PRESETS, isGenreId } from '../lib/genrePresets'

function EntryRow({ entry, notify }: { entry: ProfileEntry; notify: (message: string) => void }) {
  const [editing, setEditing] = useState(false)
  return (
    <li className={entry.status === 'hypothesis' ? 'is-guess' : ''}>
      {editing ? (
        <input
          className="agent-profile__edit"
          defaultValue={entry.text}
          maxLength={PROFILE_TEXT_MAX}
          autoFocus
          aria-label="修改这一条"
          onBlur={(event) => {
            const value = event.target.value.trim()
            setEditing(false)
            if (value && value !== entry.text) notify(updateEntry(entry.id, { text: value }).message)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') {
              event.currentTarget.value = entry.text
              event.currentTarget.blur()
            }
          }}
        />
      ) : (
        <span
          className="agent-profile__text"
          title={`${entry.source === 'user' ? '你说的' : 'AI 推测'}${entry.evidence ? `\n依据：${entry.evidence}` : ''}\n双击修改`}
          onDoubleClick={() => setEditing(true)}
        >
          <i className={`agent-profile__src${entry.status === 'hypothesis' ? ' is-guess' : ''}`}>
            {entry.status === 'hypothesis' ? '推测' : entry.source === 'user' ? '你说的' : '已确认'}
          </i>
          {entry.text}
        </span>
      )}
      <span className="agent-profile__acts">
        {entry.status === 'hypothesis' ? (
          <button type="button" title="确认：这条是对的" onClick={() => notify(confirmEntry(entry.id, '用户在画像页点了确认').message)}>
            ✓
          </button>
        ) : null}
        <button type="button" title="修改" onClick={() => setEditing(true)}>
          改
        </button>
        <button type="button" title="删除" onClick={() => notify(forgetEntry({ id: entry.id }).message)}>
          删
        </button>
      </span>
    </li>
  )
}

export function AgentProfileTab({ notify }: { notify: (message: string) => void }) {
  const profile = useSyncExternalStore(subscribeProfile, getProfile)
  const [layer, setLayer] = useState<ProfileLayer>('style')
  const [text, setText] = useState('')

  const add = (): void => {
    const value = text.trim()
    if (!value) return
    const result = rememberEntry({ layer, text: value, source: 'user' }, { fromUi: true })
    notify(result.message)
    if (result.ok) setText('')
  }

  const clear = async (): Promise<void> => {
    const choice = await window.desktop.confirmDialog({
      title: '清空创作者画像',
      message: `把画像里的 ${profile.entries.length} 条全部删掉？`,
      detail: '清空后可以点「撤销」恢复（重启软件之前）。',
      buttons: ['取消', '清空'],
      defaultId: 0,
      cancelId: 0,
      type: 'warning'
    })
    if (choice === 1) {
      clearProfile()
      notify('画像已清空')
    }
  }

  const exportMd = async (): Promise<void> => {
    const result = await window.desktop.saveTextFile({ title: '导出创作者画像', defaultName: '创作者画像.md', content: profileMarkdown() })
    if (result.message) notify(result.message)
  }

  return (
    <div className="agent-profile">
      <p className="agent-side__hint">
        记住你长期的账号定位、受众、风格和禁忌，AI 每次剪辑都会参考。<strong>只存在这台电脑上</strong>，
        但会和对话内容一起发给你选的模型厂商。AI 推断的只记成「推测」，你确认了才算数。
      </p>
      <label className="agent-profile__switch">
        <input type="checkbox" checked={profile.enabled} onChange={(event) => setProfileEnabled(event.target.checked)} />
        <span>{profile.enabled ? '已开启画像记忆' : '开启画像记忆（同意 AI 记住我的长期偏好）'}</span>
      </label>
      {profile.enabled ? (
        <label className="agent-profile__switch">
          <input type="checkbox" checked={profile.paused} onChange={(event) => setProfilePaused(event.target.checked)} />
          <span>暂停（保留画像，但这段时间不读不写）</span>
        </label>
      ) : null}
      <label className="agent-profile__genre">
        <span>默认题材</span>
        <select
          value={profile.genre ?? ''}
          onChange={(event) => setProfileGenre(isGenreId(event.target.value) ? event.target.value : undefined)}
          title="会话里没选题材时，按这个题材的包装习惯走"
        >
          <option value="">不限</option>
          {GENRE_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.name}
            </option>
          ))}
        </select>
      </label>
      {PROFILE_LAYERS.map((item) => {
        const entries = profile.entries.filter((entry) => entry.layer === item.id)
        return (
          <section key={item.id} className="agent-profile__layer">
            <h4 className="agent-side__group" title={item.hint}>
              {item.label}（{entries.length}）<small>{item.hint}</small>
            </h4>
            {entries.length ? (
              <ul className="agent-profile__list">
                {entries.map((entry) => (
                  <EntryRow key={entry.id} entry={entry} notify={notify} />
                ))}
              </ul>
            ) : null}
          </section>
        )
      })}
      <div className="agent-profile__add">
        <select value={layer} aria-label="加到哪一层" onChange={(event) => setLayer(event.target.value as ProfileLayer)}>
          {PROFILE_LAYERS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
        <input
          value={text}
          maxLength={PROFILE_TEXT_MAX}
          placeholder={profile.enabled ? '手动加一条，例如「字幕一律白字黑边」' : '先开启画像记忆'}
          disabled={!profile.enabled}
          aria-label="手动添加一条画像"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') add()
          }}
        />
        <button type="button" className="btn btn--mini" disabled={!profile.enabled || !text.trim()} onClick={add}>
          添加
        </button>
      </div>
      <div className="agent-skill-tools">
        <button type="button" className="btn btn--mini" disabled={!canUndoProfile()} onClick={() => notify(undoProfile() ? '已撤销' : '没有可撤销的')}>
          撤销
        </button>
        <button type="button" className="btn btn--mini" disabled={!profile.entries.length} onClick={() => void exportMd()}>
          导出
        </button>
        <button type="button" className="btn btn--mini" disabled={!profile.entries.length} onClick={() => void clear()}>
          清空
        </button>
      </div>
    </div>
  )
}
