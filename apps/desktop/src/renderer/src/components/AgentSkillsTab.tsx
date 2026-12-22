/**
 * 对话窗口「技能与任务」页的「技能」分页：所有分类的文字总列表（内置 + 自定义）、搜索、
 * 新建 / 导入 / 导出 / 编辑 / 删除、另存为我的技能、复制用法（拿去豆包等 AI 工具，见 lib/skillCopy.ts）。
 * 各分类的预览分页在 AgentSkillPreviews.tsx。
 *
 * 自定义技能校验不过的也列出来（标红、写原因），但不能选中 —— 它们没有交给模型。
 */

import { useEffect, useMemo, useState } from 'react'
import type { AgentSkill } from '../lib/agentSkills'
import {
  blankSkillDraft,
  customSkillRecords,
  deleteCustomSkill,
  draftFromRecord,
  exportCustomSkill,
  importCustomSkills,
  loadCustomSkills,
  openCustomSkillsDir,
  subscribeCustomSkills,
  uniqueSkillSlug,
  type CustomSkillRecord,
  type SkillDraft
} from '../lib/customSkills'
import { SkillEditorDialog, type SkillEditorMode } from './SkillEditorDialog'
import { SkillCopyButton } from './SkillCopyButton'
import { skillCategory, SKILL_CATEGORY_LABEL } from '../lib/skillCategory'
import { shortSkillName, skillCopyText } from '../lib/skillCopy'
import { uiFail } from '../lib/uiLog'

function matches(query: string, fields: string[]): boolean {
  const key = query.trim().toLowerCase()
  if (!key) return true
  return fields.some((field) => field.toLowerCase().includes(key))
}

export function AgentSkillsTab({
  skills,
  selectedSkillId,
  onSelect,
  notify
}: {
  skills: AgentSkill[]
  selectedSkillId: string | null
  onSelect: (id: string | null) => void
  notify: (message: string) => void
}) {
  const [records, setRecords] = useState<CustomSkillRecord[]>(() => customSkillRecords())
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [editor, setEditor] = useState<{ mode: SkillEditorMode; initial: SkillDraft } | null>(null)

  useEffect(() => subscribeCustomSkills(() => setRecords(customSkillRecords())), [])

  const run = async (job: () => Promise<string>): Promise<void> => {
    setBusy(true)
    try {
      notify(await job())
    } catch (error) {
      notify(uiFail('skills', '技能操作失败', error))
    } finally {
      setBusy(false)
    }
  }

  const builtins = useMemo(
    () =>
      skills.filter(
        // 插件技能在「设置 → 插件」里管，不混进内置列表
        (skill) => skill.source === 'builtin' && matches(query, [skill.name, skill.slug, skill.description, ...skill.scenarios])
      ),
    [skills, query]
  )
  const customs = useMemo(
    () =>
      records.filter((record) =>
        matches(query, [record.doc.title, record.slug, record.doc.description, ...record.doc.scenarios])
      ),
    [records, query]
  )

  const fork = (skill: AgentSkill): void => {
    setEditor({
      mode: 'fork',
      initial: {
        name: uniqueSkillSlug(`my-${skill.slug}`),
        title: `${skill.name}（我的）`,
        description: skill.description,
        scenarios: [...skill.scenarios],
        tools: [...skill.tools],
        checkpoints: [...skill.checkpoints],
        genre: skill.genre,
        body: skill.body,
        refs: (skill.refs ?? []).map((ref) => ({ name: ref.name, body: ref.body }))
      }
    })
  }

  const remove = async (record: CustomSkillRecord): Promise<string> => {
    const choice = await window.desktop.confirmDialog({
      title: '删除技能',
      message: `把技能「${record.doc.title || record.slug}」移到回收站？`,
      detail: '整个技能文件夹（SKILL.md 和引用文档）会进系统回收站，需要时可以从回收站还原。',
      buttons: ['取消', '移到回收站'],
      defaultId: 0,
      cancelId: 0,
      type: 'warning'
    })
    if (choice !== 1) return ''
    if (selectedSkillId === `custom-${record.slug}`) onSelect(null)
    return (await deleteCustomSkill(record.slug)).message
  }

  /** 自定义技能（我的技能）在 allSkills 里的那一份：复制用法要用它的名字和 slug */
  const customSkill = (record: CustomSkillRecord): AgentSkill | undefined => skills.find((skill) => skill.id === `custom-${record.slug}`)

  return (
    <>
      <p className="agent-side__hint">
        <strong>可选。</strong>不选也能直接说需求，AI 会自己判断用哪个技能。点一下 = <em>锁定</em>按这套流程走并切回对话页（再点一次取消）。
        「复制」把用法写成一段话，拿去豆包等接了 MCP 连接器的 AI 工具里用。
        「我的技能」存在资产目录，可以新建、导入别人的 SKILL.md，也能把内置技能另存一份改成自己的。
      </p>
      <div className="agent-skill-tools">
        <button type="button" className="btn btn--mini" disabled={busy} onClick={() => setEditor({ mode: 'new', initial: blankSkillDraft() })}>
          新建
        </button>
        <button
          type="button"
          className="btn btn--mini"
          disabled={busy}
          title="选择一个或多个技能文件夹（里面有 SKILL.md）；选技能合集文件夹会导入它的每个子文件夹"
          onClick={() => void run(() => importCustomSkills('dir'))}
        >
          导入文件夹
        </button>
        <button type="button" className="btn btn--mini" disabled={busy} title="选择 SKILL.md 或任意 .md 文件" onClick={() => void run(() => importCustomSkills('file'))}>
          导入 .md
        </button>
        <button type="button" className="btn btn--mini" disabled={busy} title="在资源管理器里打开技能目录" onClick={() => void run(openCustomSkillsDir)}>
          打开目录
        </button>
        <button
          type="button"
          className="btn btn--mini"
          disabled={busy}
          title="手动改过目录里的文件后点这里重读"
          onClick={() => void run(async () => `已重读：${(await loadCustomSkills()).length} 个自定义技能`)}
        >
          刷新
        </button>
      </div>
      <input
        className="agent-side__search"
        type="search"
        value={query}
        placeholder="搜索技能（名字 / 描述 / 触发词）"
        aria-label="搜索技能"
        onChange={(event) => setQuery(event.target.value)}
      />
      <h4 className="agent-side__group">我的技能（{records.length}）</h4>
      {customs.length ? (
        <ul className="agent-list">
          {customs.map((record) => {
            const id = `custom-${record.slug}`
            const broken = record.lint.errors.length > 0
            return (
              <li key={record.slug} className={`${id === selectedSkillId ? 'is-on' : ''}${broken ? ' is-broken' : ''}`}>
                <button
                  type="button"
                  className="agent-list__main"
                  disabled={broken}
                  title={
                    broken
                      ? `这个技能有错误，没有交给 AI：\n${record.lint.errors.join('\n')}`
                      : `${record.doc.title}（${record.slug}）\n${record.doc.description}${record.lint.warnings.length ? `\n\n建议：\n${record.lint.warnings.join('\n')}` : ''}`
                  }
                  onClick={() => onSelect(id)}
                >
                  <strong>
                    {id === selectedSkillId ? '✓ ' : ''}
                    <i className="agent-list__tag">{broken ? '有错误' : '我的'}</i>
                    {record.doc.title || record.slug}
                    {record.refs.length ? <small> · {record.refs.length} 份引用</small> : null}
                  </strong>
                  <em>{broken ? record.lint.errors[0] : record.doc.description}</em>
                </button>
                <div className="agent-list__acts">
                  <button type="button" disabled={busy} title="编辑" onClick={() => setEditor({ mode: 'edit', initial: draftFromRecord(record) })}>
                    改
                  </button>
                  <button type="button" disabled={busy} title="导出到一个文件夹（发给别人 / 放进别的 agent）" onClick={() => void run(() => exportCustomSkill(record.slug))}>
                    出
                  </button>
                  <button type="button" disabled={busy} title="移到回收站" onClick={() => void run(() => remove(record))}>
                    删
                  </button>
                  {!broken && customSkill(record) ? (
                    <SkillCopyButton
                      className=""
                      text={() => skillCopyText(customSkill(record) as AgentSkill)}
                      what={shortSkillName(record.doc.title || record.slug)}
                    />
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="agent-side__hint">
          {records.length ? '没有匹配的技能。' : '还没有自己的技能。可以新建、导入，或者在学习复刻里让 AI 把学到的风格存成技能。'}
        </p>
      )}
      <h4 className="agent-side__group">内置技能（{builtins.length}）</h4>
      <ul className="agent-list">
        {builtins.map((item) => (
          <li key={item.id} className={item.id === selectedSkillId ? 'is-on' : ''}>
            <button
              type="button"
              className="agent-list__main"
              title={`${item.name}（${item.slug}）\n${item.description}${item.refs?.length ? `\n\n引用文档：${item.refs.map((ref) => ref.name).join('、')}` : ''}`}
              onClick={() => onSelect(item.id)}
            >
              <strong>
                {item.id === selectedSkillId ? '✓ ' : ''}
                <i className={`agent-list__tag agent-list__tag--${skillCategory(item)}`}>{SKILL_CATEGORY_LABEL[skillCategory(item)]}</i>
                {item.name}
                {item.refs?.length ? <small> · {item.refs.length} 份引用</small> : null}
              </strong>
              <em>{item.description}</em>
            </button>
            <div className="agent-list__acts">
              <button type="button" disabled={busy} title="另存为我的技能（复制一份改成自己的流程）" onClick={() => fork(item)}>
                存
              </button>
              <SkillCopyButton className="" text={() => skillCopyText(item)} what={shortSkillName(item.name)} />
            </div>
          </li>
        ))}
      </ul>
      {editor ? (
        <SkillEditorDialog
          mode={editor.mode}
          initial={editor.initial}
          onClose={() => setEditor(null)}
          onSaved={(message) => notify(message)}
        />
      ) : null}
    </>
  )
}
