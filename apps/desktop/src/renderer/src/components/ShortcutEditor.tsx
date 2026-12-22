import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CATEGORIES,
  COMMANDS,
  bindingsOf,
  buildKeymap,
  commandById,
  ownerOf,
  type CommandCategory,
  type CommandDef
} from '../lib/shortcuts/commands'
import { RESERVED_CHORDS, chordFromEvent, formatChord } from '../lib/shortcuts/keys'
import { REFERENCE, type ReferenceGroup } from '../lib/shortcuts/reference'
import { uiAction } from '../lib/uiLog'
import { MAX_BINDINGS, useShortcuts } from '../store/shortcutStore'

/**
 * 快捷键查看 / 自定义。「帮助 → 快捷键」弹窗和「设置 → 快捷键」页共用这一个编辑器。
 *
 * - 点「＋」或已有的键位 → 录制：按下新的组合键就生效（Esc 取消）；
 * - 新键位已经属于别的命令 → 行内问「替换 / 取消」，替换会把它从那条命令上摘掉；
 * - 保留键（Tab、界面缩放、开发者工具…）直接说原因，不让绑；
 * - 「按键查找」：按一下组合键，列出它现在是哪条命令。
 */

type Filter = 'all' | CommandCategory | ReferenceGroup['id']

/** 正在录制：给哪条命令（replaceIndex = 替换第几个键位，不给 = 追加）；search = 按键查找 */
type Recording = { kind: 'bind'; id: string; replaceIndex?: number } | { kind: 'search' }

type Pending = { id: string; chord: string; replaceIndex?: number; owner: string }

type Note = { id: string; text: string; tone: 'ok' | 'warn' }

/** 录制时按住的修饰键（还没按主键），实时显示成「Ctrl+Shift+…」 */
function heldModifiers(event: KeyboardEvent): string {
  const mods: string[] = []
  if (event.ctrlKey || event.metaKey) mods.push('Ctrl')
  if (event.altKey) mods.push('Alt')
  if (event.shiftKey) mods.push('Shift')
  return mods.join('+')
}

/** 搜索用的归一：小写、去空格（「ctrl + k」也能搜到 Ctrl+K） */
function squash(text: string): string {
  return text.toLowerCase().replace(/\s+/g, '')
}

function labelOf(id: string): string {
  return commandById(id)?.label ?? id
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, i) => item === b[i])
}

export function ShortcutEditor({ variant = 'dialog' }: { variant?: 'dialog' | 'embedded' }) {
  const overrides = useShortcuts((s) => s.overrides)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [onlyChanged, setOnlyChanged] = useState(false)
  const [keyFilter, setKeyFilter] = useState<string | null>(null)
  const [recording, setRecording] = useState<Recording | null>(null)
  const [held, setHeld] = useState('')
  const [pending, setPending] = useState<Pending | null>(null)
  const [note, setNote] = useState<Note | null>(null)
  const [confirmResetAll, setConfirmResetAll] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  const conflicts = useMemo(() => buildKeymap(overrides).conflicts, [overrides])
  const changedCount = Object.keys(overrides).length

  // 全局分发器在录制时让开（弹窗开着时它本来也不动，这里是双保险）
  useEffect(() => {
    useShortcuts.getState().setRecording(recording?.kind === 'bind' ? recording.id : recording ? '__search__' : null)
    return () => useShortcuts.getState().setRecording(null)
  }, [recording])

  // 提示几秒后自己消失
  useEffect(() => {
    if (!note) return
    const timer = window.setTimeout(() => setNote(null), 5000)
    return () => window.clearTimeout(timer)
  }, [note])

  // 「恢复全部默认」的二次确认几秒内不点就收回
  useEffect(() => {
    if (!confirmResetAll) return
    const timer = window.setTimeout(() => setConfirmResetAll(false), 4000)
    return () => window.clearTimeout(timer)
  }, [confirmResetAll])

  const stopRecording = (): void => {
    setRecording(null)
    setHeld('')
  }

  const apply = (id: string, chord: string, replaceIndex?: number): void => {
    const result = useShortcuts.getState().assignChord(id, chord, replaceIndex)
    if (!result.ok) {
      setNote({ id, text: result.message, tone: 'warn' })
      return
    }
    uiAction('shortcut', '改键', { 命令: id, 键位: chord, 替换第几个: replaceIndex, 从这条命令摘下: result.tookFrom })
    setNote({
      id,
      text: result.tookFrom
        ? `已设为 ${formatChord(chord)}，「${labelOf(result.tookFrom)}」不再用这个键`
        : `已设为 ${formatChord(chord)}`,
      tone: 'ok'
    })
  }

  const submit = (target: Recording, chord: string): void => {
    if (target.kind === 'search') {
      setKeyFilter(chord)
      setFilter('all')
      stopRecording()
      return
    }
    const { id, replaceIndex } = target
    const reserved = RESERVED_CHORDS.get(chord)
    if (reserved) {
      // 继续录：直接再按一个就行
      setHeld('')
      setNote({ id, text: `${formatChord(chord)} 是系统保留键（${reserved}），换一个`, tone: 'warn' })
      return
    }
    stopRecording()
    const own = bindingsOf(id, overrides)
    if (own.includes(chord)) {
      setNote({ id, text: `${formatChord(chord)} 已经是这条命令的快捷键`, tone: 'ok' })
      return
    }
    const owner = ownerOf(chord, overrides, id)
    if (owner) {
      setPending({ id, chord, replaceIndex, owner })
      return
    }
    apply(id, chord, replaceIndex)
  }

  // 监听只按 recording 重挂；submit 每次渲染都换新（它读最新的 overrides），从 ref 取
  const submitRef = useRef(submit)
  submitRef.current = submit

  /**
   * 录制：捕获阶段挂在 window 上、一律拦掉，按键不会落到弹窗（Esc 关弹窗）或任何面板上。
   * Electron 会吞掉单独的 Alt 键（见 main/editMenu.ts 的 hideMenuBar），所以按住 Alt 时预览里看不到它，
   * 但 Alt+X 这样的组合照常录得到。
   */
  useEffect(() => {
    if (!recording) return
    const onKeyDown = (event: KeyboardEvent): void => {
      event.preventDefault()
      event.stopImmediatePropagation()
      const bare = !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey
      if (event.key === 'Escape' && bare) {
        stopRecording()
        return
      }
      const chord = chordFromEvent(event)
      if (!chord) {
        setHeld(heldModifiers(event))
        return
      }
      submitRef.current(recording, chord)
    }
    const onKeyUp = (event: KeyboardEvent): void => {
      event.preventDefault()
      event.stopImmediatePropagation()
      setHeld(heldModifiers(event))
    }
    const onPointer = (event: PointerEvent): void => {
      if (event.target instanceof Element && event.target.closest('.kbs-chip.is-recording')) return
      stopRecording()
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('keyup', onKeyUp, true)
    window.addEventListener('pointerdown', onPointer, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('keyup', onKeyUp, true)
      window.removeEventListener('pointerdown', onPointer, true)
    }
  }, [recording])

  const startRecording = (id: string, replaceIndex?: number): void => {
    setPending(null)
    setNote(null)
    setHeld('')
    setRecording({ kind: 'bind', id, replaceIndex })
  }

  const q = squash(query)
  const visibleCommands = useMemo(() => {
    return COMMANDS.filter((command) => {
      const bindings = bindingsOf(command.id, overrides)
      if (keyFilter) return bindings.includes(keyFilter)
      if (filter !== 'all' && filter !== command.category) return false
      if (onlyChanged && !(command.id in overrides)) return false
      if (!q) return true
      const category = CATEGORIES.find((item) => item.id === command.category)?.label ?? ''
      const haystack = [command.label, command.hint ?? '', command.id, category, ...bindings, ...bindings.map(formatChord)]
      return haystack.some((text) => squash(text).includes(q))
    })
  }, [filter, keyFilter, onlyChanged, overrides, q])

  const showReference = !keyFilter && !onlyChanged
  const visibleReference = useMemo(() => {
    if (!showReference) return []
    return REFERENCE.filter((group) => filter === 'all' || filter === group.id)
      .map((group) => ({
        ...group,
        sections: group.sections
          .map((section) => ({
            ...section,
            items: q
              ? section.items.filter((entry) => squash(`${entry.keys}${entry.desc}${section.title}`).includes(q))
              : section.items
          }))
          .filter((section) => section.items.length)
      }))
      .filter((group) => group.sections.length)
  }, [filter, q, showReference])

  const groups = CATEGORIES.map((category) => ({
    ...category,
    commands: visibleCommands.filter((command) => command.category === category.id)
  })).filter((group) => group.commands.length)

  const counts = useMemo(() => {
    const map = new Map<Filter, number>()
    for (const command of COMMANDS) map.set(command.category, (map.get(command.category) ?? 0) + 1)
    return map
  }, [])

  const keyFilterInfo = keyFilter
    ? RESERVED_CHORDS.get(keyFilter)
      ? `${formatChord(keyFilter)} 是系统保留键（${RESERVED_CHORDS.get(keyFilter)}）`
      : visibleCommands.length
        ? ''
        : `${formatChord(keyFilter)} 还没有分配给任何命令`
    : ''

  const renderRow = (command: CommandDef) => {
    const bindings = bindingsOf(command.id, overrides)
    const modified = command.id in overrides && !sameList(bindings, command.defaults)
    const recordingHere = recording?.kind === 'bind' && recording.id === command.id ? recording : null
    const rowPending = pending?.id === command.id ? pending : null
    const rowNote = note?.id === command.id ? note : null
    const recordingChip = (
      <span key="__recording" className="kbs-chip is-recording" role="status" aria-live="polite">
        {held ? `${held}+…` : '按下新的快捷键…'}
        <small>Esc 取消</small>
      </span>
    )
    return (
      <div key={command.id} className={`kbs-row${modified ? ' is-modified' : ''}`}>
        <div className="kbs-row__name">
          <span className="kbs-row__label">
            {command.label}
            {modified ? <em className="kbs-tag">已改</em> : null}
          </span>
          {command.hint ? <span className="kbs-row__hint">{command.hint}</span> : null}
        </div>
        <div className="kbs-row__keys">
          {bindings.map((chord, index) =>
            recordingHere?.replaceIndex === index ? (
              recordingChip
            ) : (
              <span key={chord} className="kbs-chip">
                <button
                  type="button"
                  className="kbs-chip__key"
                  title="点一下重新录制这个快捷键"
                  aria-label={`重新录制「${command.label}」的快捷键 ${formatChord(chord)}`}
                  onClick={() => startRecording(command.id, index)}
                >
                  {formatChord(chord)}
                </button>
                <button
                  type="button"
                  className="kbs-chip__x"
                  title="删掉这个快捷键"
                  aria-label={`删掉「${command.label}」的快捷键 ${formatChord(chord)}`}
                  onClick={() => {
                    setPending(null)
                    useShortcuts.getState().removeChord(command.id, chord)
                    uiAction('shortcut', '删键', { 命令: command.id, 键位: chord })
                  }}
                >
                  ×
                </button>
              </span>
            )
          )}
          {recordingHere && recordingHere.replaceIndex === undefined ? recordingChip : null}
          {!bindings.length && !recordingHere ? <span className="kbs-none">未设置</span> : null}
          <button
            type="button"
            className="kbs-add"
            title={bindings.length >= MAX_BINDINGS ? `最多 ${MAX_BINDINGS} 个快捷键` : '添加一个快捷键'}
            aria-label={`给「${command.label}」添加快捷键`}
            disabled={bindings.length >= MAX_BINDINGS}
            onClick={() => startRecording(command.id)}
          >
            ＋
          </button>
        </div>
        <div className="kbs-row__actions">
          {modified ? (
            <button
              type="button"
              className="kbs-link"
              title={`默认：${command.defaults.length ? command.defaults.map(formatChord).join(' / ') : '不绑键'}`}
              onClick={() => {
                setPending(null)
                useShortcuts.getState().resetBinding(command.id)
                uiAction('shortcut', '恢复这条命令的默认键位', { 命令: command.id })
                setNote({ id: command.id, text: '已恢复默认', tone: 'ok' })
              }}
            >
              恢复默认
            </button>
          ) : null}
        </div>
        {rowPending ? (
          <div className="kbs-row__note is-warn" role="alert">
            <span>
              {formatChord(rowPending.chord)} 现在是「{labelOf(rowPending.owner)}」的快捷键，换给这条命令吗？
            </span>
            <button
              type="button"
              className="btn btn--mini btn--primary"
              onClick={() => {
                setPending(null)
                apply(rowPending.id, rowPending.chord, rowPending.replaceIndex)
              }}
            >
              替换
            </button>
            <button type="button" className="btn btn--mini" onClick={() => setPending(null)}>
              取消
            </button>
          </div>
        ) : rowNote ? (
          <div className={`kbs-row__note is-${rowNote.tone}`} role="status">
            {rowNote.text}
          </div>
        ) : null}
      </div>
    )
  }

  const filters: Array<{ id: Filter; label: string; count?: number }> = [
    { id: 'all', label: '全部' },
    ...CATEGORIES.map((category) => ({ id: category.id, label: category.label, count: counts.get(category.id) })),
    ...REFERENCE.map((group) => ({ id: group.id, label: group.label }))
  ]

  return (
    <div className={`kbs kbs--${variant}`}>
      <div className="kbs-toolbar">
        <input
          ref={searchRef}
          className="kbs-search"
          type="search"
          value={query}
          autoFocus={variant === 'dialog'}
          placeholder="搜索命令或按键，比如「分割」「ctrl+k」"
          aria-label="搜索快捷键"
          onChange={(event) => {
            setQuery(event.target.value)
            setKeyFilter(null)
          }}
          onKeyDown={(event) => {
            // 有内容时 Esc 先清空搜索，不关弹窗
            if (event.key === 'Escape' && query) {
              event.preventDefault()
              setQuery('')
            }
          }}
        />
        {recording?.kind === 'search' ? (
          <span className="kbs-chip is-recording" role="status" aria-live="polite">
            {held ? `${held}+…` : '按下要查的组合键…'}
            <small>Esc 取消</small>
          </span>
        ) : keyFilter ? (
          <span className="kbs-chip">
            <button
              type="button"
              className="kbs-chip__key"
              title="点一下换一个组合键查"
              onClick={() => {
                setPending(null)
                setRecording({ kind: 'search' })
              }}
            >
              按键：{formatChord(keyFilter)}
            </button>
            <button
              type="button"
              className="kbs-chip__x"
              aria-label="清除按键查找"
              onClick={() => {
                setKeyFilter(null)
                searchRef.current?.focus()
              }}
            >
              ×
            </button>
          </span>
        ) : (
          <button
            type="button"
            className="btn"
            title="按一下组合键，看看它现在是哪条命令"
            onClick={() => {
              setPending(null)
              setRecording({ kind: 'search' })
            }}
          >
            按键查找
          </button>
        )}
        <label className="kbs-toggle">
          <input type="checkbox" checked={onlyChanged} onChange={(event) => setOnlyChanged(event.target.checked)} />
          只看改过的{changedCount ? `（${changedCount}）` : ''}
        </label>
        <button
          type="button"
          className={`btn${confirmResetAll ? ' btn--danger' : ''}`}
          disabled={!changedCount}
          onClick={() => {
            if (!confirmResetAll) {
              setConfirmResetAll(true)
              return
            }
            setConfirmResetAll(false)
            setPending(null)
            useShortcuts.getState().resetAll()
            uiAction('shortcut', '恢复全部默认键位', { 原来改过: changedCount })
          }}
        >
          {confirmResetAll ? `确定恢复全部 ${changedCount} 条？` : '恢复全部默认'}
        </button>
      </div>
      <div className="kbs-cats" role="group" aria-label="快捷键分类">
        {filters.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`kbs-cat${filter === item.id && !keyFilter ? ' is-on' : ''}`}
            aria-pressed={filter === item.id && !keyFilter}
            onClick={() => {
              setFilter(item.id)
              setKeyFilter(null)
            }}
          >
            {item.label}
            {item.count ? <span className="kbs-cat__count">{item.count}</span> : null}
          </button>
        ))}
      </div>
      <p className="hint kbs-note">
        剪辑类快捷键（分割、删除、播放、换工具…）在 AI 对话、画布、音乐、故事板、动效设计、手绘动画、封面这些窗口里不生效，
        免得在那边按 Delete 删掉时间线上的片段；文件、撤销、全选、帮助在哪都能用。正在输入框里打字时，只有 Ctrl+S、F1 这几个照常生效。
      </p>
      {conflicts.length ? (
        <p className="hint hint--warn kbs-note">
          存档里有重复的键位：
          {conflicts
            .map((item) => `${formatChord(item.chord)} 同时绑在${item.ids.map((id) => `「${labelOf(id)}」`).join('')}上，现在只有「${labelOf(item.ids[0])}」生效`)
            .join('；')}
          。重新给其中一条录一次就能理顺。
        </p>
      ) : null}
      <div className="kbs-list">
        {keyFilterInfo ? <p className="kbs-empty">{keyFilterInfo}</p> : null}
        {groups.map((group) => (
          <section key={group.id} className="kbs-group" aria-label={group.label}>
            <h4 className="kbs-group__title">{group.label}</h4>
            {group.commands.map(renderRow)}
          </section>
        ))}
        {visibleReference.map((group) => (
          <section key={group.id} className="kbs-group kbs-ref" aria-label={group.label}>
            <h4 className="kbs-group__title">
              {group.label}
              <span className="kbs-group__note">{group.note}</span>
            </h4>
            {group.sections.map((section) => (
              <div key={section.title} className="kbs-ref__section">
                <div className="kbs-ref__title">
                  {section.title}
                  {section.note ? <span className="kbs-group__note">{section.note}</span> : null}
                </div>
                {section.items.map((entry) => (
                  <div key={entry.keys + entry.desc} className="kbs-ref__item">
                    <span className="kbs-ref__keys">{entry.keys}</span>
                    <span className="kbs-ref__desc">{entry.desc}</span>
                  </div>
                ))}
              </div>
            ))}
          </section>
        ))}
        {!keyFilterInfo && !groups.length && !visibleReference.length ? (
          <p className="kbs-empty">{onlyChanged ? '还没有改过任何快捷键' : '没有匹配的命令或按键'}</p>
        ) : null}
      </div>
    </div>
  )
}
