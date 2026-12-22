/**
 * 自定义技能编辑弹窗：新建 / 编辑 / 从内置技能另存为我的技能。
 *
 * 表单字段一一对应 SKILL.md（agentskills 规范 + 我们的 metadata），右侧实时显示校验结果：
 * 有错误不让存，警告只提示。引用文档（references/*.md）在下面逐份编辑。
 */

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { GENRE_PRESETS } from '../lib/genrePresets'
import { lintDraft, saveCustomSkill, type SkillDraft } from '../lib/customSkills'
import { SKILL_BODY_SOFT_MAX, SKILL_DESCRIPTION_MAX } from '../../../shared/skillFiles'

export type SkillEditorMode = 'new' | 'edit' | 'fork'

const splitList = (value: string, separators: RegExp): string[] =>
  value
    .split(separators)
    .map((item) => item.trim())
    .filter(Boolean)

export function SkillEditorDialog({
  mode,
  initial,
  onClose,
  onSaved
}: {
  mode: SkillEditorMode
  initial: SkillDraft
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const [draft, setDraft] = useState<SkillDraft>(initial)
  const [scenarioText, setScenarioText] = useState(initial.scenarios.join('，'))
  const [toolText, setToolText] = useState(initial.tools.join(' '))
  const [checkpointText, setCheckpointText] = useState(initial.checkpoints.join('\n'))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const firstField = useRef<HTMLInputElement>(null)
  const previousSlug = mode === 'edit' ? initial.name : undefined

  const current: SkillDraft = useMemo(
    () => ({
      ...draft,
      scenarios: splitList(scenarioText, /[,，、;；\n]/),
      tools: splitList(toolText, /[\s,，;；]+/),
      checkpoints: splitList(checkpointText, /\n/)
    }),
    [draft, scenarioText, toolText, checkpointText]
  )
  const lint = useMemo(() => lintDraft(current), [current])
  const dirty = JSON.stringify(current) !== JSON.stringify(initial)

  useEffect(() => {
    firstField.current?.focus()
  }, [])

  const requestClose = async (): Promise<void> => {
    if (saving) return
    if (dirty) {
      const choice = await window.desktop.confirmDialog({
        title: '放弃修改？',
        message: '这个技能改过但还没保存，关掉就丢了。',
        buttons: ['继续编辑', '放弃修改'],
        defaultId: 0,
        cancelId: 0,
        type: 'question'
      })
      if (choice !== 1) return
    }
    onClose()
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        void requestClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const patch = (next: Partial<SkillDraft>): void => setDraft((prev) => ({ ...prev, ...next }))
  const patchRef = (index: number, next: Partial<{ name: string; body: string }>): void =>
    setDraft((prev) => ({ ...prev, refs: prev.refs.map((ref, i) => (i === index ? { ...ref, ...next } : ref)) }))

  const save = async (): Promise<void> => {
    if (lint.errors.length || saving) return
    setSaving(true)
    setMessage('')
    try {
      const result = await saveCustomSkill(current, { previousSlug, noOverwrite: mode !== 'edit' })
      if (result.ok) {
        onSaved(result.message)
        onClose()
      } else {
        setMessage(result.message)
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  const title = mode === 'new' ? '新建技能' : mode === 'fork' ? '另存为我的技能' : `编辑技能：${initial.title || initial.name}`

  // 挂到 body 上：对话窗口可能是浮动 / 停靠在某个带 transform 的容器里，fixed 定位会被困在里面
  return createPortal(
    <div className="music-dialog__backdrop">
      <div className="music-dialog skill-editor" role="dialog" aria-modal="true" aria-label={title}>
        <header className="music-dialog__head">
          <strong>{title}</strong>
          <span className="skill-editor__hint">存到资产目录「技能」，格式兼容 agentskills.io 的 SKILL.md，可以拿去别的 agent 里用</span>
        </header>
        <div className="skill-editor__grid">
          <div className="skill-editor__form">
            <div className="skill-editor__row">
              <label>
                <span>英文名（slug）</span>
                <input
                  ref={firstField}
                  value={draft.name}
                  placeholder="例如 my-beauty-style"
                  spellCheck={false}
                  onChange={(event) => patch({ name: event.target.value.trim().toLowerCase() })}
                />
              </label>
              <label>
                <span>中文名</span>
                <input value={draft.title} placeholder="例如 我的美妆种草风格" onChange={(event) => patch({ title: event.target.value })} />
              </label>
              <label className="skill-editor__narrow">
                <span>题材</span>
                <select value={draft.genre ?? ''} onChange={(event) => patch({ genre: event.target.value || undefined })}>
                  <option value="">不限</option>
                  {GENRE_PRESETS.map((preset) => (
                    <option key={preset.id} value={preset.id}>
                      {preset.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              <span>
                描述（做什么 + 用户说什么时用它）
                <em>
                  {draft.description.length}/{SKILL_DESCRIPTION_MAX}
                </em>
              </span>
              <textarea
                rows={2}
                value={draft.description}
                placeholder="例如：按我的美妆种草风格包装口播：玫红强调、产品卡、价格签、回购印章。用户说「按我的风格包装」「美妆种草」时用它。"
                onChange={(event) => patch({ description: event.target.value })}
              />
            </label>
            <div className="skill-editor__row">
              <label>
                <span>触发词（逗号分隔）</span>
                <input value={scenarioText} placeholder="美妆，种草，测评" onChange={(event) => setScenarioText(event.target.value)} />
              </label>
              <label>
                <span>主要工具（空格分隔）</span>
                <input
                  value={toolText}
                  spellCheck={false}
                  placeholder="get_transcript plan_packaging batch_edit capture_preview"
                  onChange={(event) => setToolText(event.target.value)}
                />
              </label>
            </div>
            <label>
              <span>确认节点（每行一条：必须停下来问用户的地方）</span>
              <textarea rows={2} value={checkpointText} onChange={(event) => setCheckpointText(event.target.value)} />
            </label>
            <label className="skill-editor__body">
              <span>
                正文（Markdown：目标 / 步骤 / 检查；细节放下面的引用文档）
                <em className={draft.body.length > SKILL_BODY_SOFT_MAX ? 'is-warn' : ''}>
                  {draft.body.length}/{SKILL_BODY_SOFT_MAX}
                </em>
              </span>
              <textarea value={draft.body} spellCheck={false} onChange={(event) => patch({ body: event.target.value })} />
            </label>
            <section className="skill-editor__refs">
              <header>
                <strong>引用文档（按需加载：模型走到那一步才用 load_skill(name, ref) 取）</strong>
                <button
                  type="button"
                  className="btn btn--mini"
                  onClick={() => patch({ refs: [...draft.refs, { name: `ref-${draft.refs.length + 1}`, body: '' }] })}
                >
                  ＋ 添加引用
                </button>
              </header>
              {draft.refs.length ? null : <p className="skill-editor__hint">没有引用文档。内核超过 5000 字时，把具体数值 / 对照表 / 示例拆到这里。</p>}
              {draft.refs.map((ref, index) => (
                <div key={index} className="skill-editor__ref">
                  <div className="skill-editor__row">
                    <label>
                      <span>引用名（不含 .md）</span>
                      <input value={ref.name} spellCheck={false} onChange={(event) => patchRef(index, { name: event.target.value.trim() })} />
                    </label>
                    <button
                      type="button"
                      className="btn btn--mini"
                      title="删除这份引用"
                      onClick={() => patch({ refs: draft.refs.filter((_, i) => i !== index) })}
                    >
                      删除
                    </button>
                  </div>
                  <textarea rows={6} value={ref.body} spellCheck={false} onChange={(event) => patchRef(index, { body: event.target.value })} />
                </div>
              ))}
            </section>
          </div>
          <aside className="skill-editor__lint" aria-live="polite">
            <strong>校验</strong>
            {!lint.errors.length && !lint.warnings.length ? <p className="is-ok">✓ 没有问题</p> : null}
            {lint.errors.map((item) => (
              <p key={`e-${item}`} className="is-error">
                ✗ {item}
              </p>
            ))}
            {lint.warnings.map((item) => (
              <p key={`w-${item}`} className="is-warn">
                ! {item}
              </p>
            ))}
            <p className="skill-editor__hint">
              写好技能的要点：描述里写清「什么时候用」；正文按目标 / 步骤 / 检查分段；确认节点写清哪里要停下来问人；工具名必须是真实工具。
            </p>
          </aside>
        </div>
        <footer className="music-dialog__foot">
          {message ? <span className="skill-editor__msg">{message}</span> : <span />}
          <div className="skill-editor__actions">
            <button type="button" className="btn" disabled={saving} onClick={() => void requestClose()}>
              取消
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={saving || lint.errors.length > 0}
              title={lint.errors.length ? `先修好 ${lint.errors.length} 处错误` : '保存到资产目录「技能」'}
              onClick={() => void save()}
            >
              {saving ? '保存中…' : '保存'}
            </button>
          </div>
        </footer>
      </div>
    </div>,
    document.body
  )
}
