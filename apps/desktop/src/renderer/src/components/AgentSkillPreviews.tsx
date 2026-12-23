import { selectionLine } from '../lib/craft/selection'
import { matchesOption, optionsOf, type Scope } from '../lib/craft/recipe'
import { filmProfile, utilityProfile, formatLabel } from '../lib/craft/profiles'
/**
 * 对话窗口「技能与任务」页按 lib/skillCategory.ts 分类展示技能样片（素材\技能预览，见 main/skillPreview.ts）。
 *
 * 只在看得见时才加载海报；鼠标移上去（或键盘聚焦）才放视频，静音循环。
 * 点画面（或回车 / 空格）打开预览窗口：这个技能每种风格各一段（SkillStyleGallery）。
 * 点「用这个技能」= 和技能列表里点一下一样（锁定这个技能的流程，切回对话页）；
 * 「复制」把这个技能的用法写成一段话拿去豆包等接了 MCP 连接器的 AI 工具（lib/skillCopy.ts）。
 * 自定义技能没有样片，显示占位。
 */
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import type { SkillPreviewItem, SkillPreviewList, SkillPreviewStyle } from '../../../shared/skillPreview'
import type { AgentSkill } from '../lib/agentSkills'
import { pluginPreviewItem, usePluginAi } from '../lib/pluginTools'
import { SKILL_CATEGORY_LABEL, skillCategory, type SkillCategory } from '../lib/skillCategory'
import { shortSkillName, skillCopyText } from '../lib/skillCopy'
import { uiFail } from '../lib/uiLog'
import { useAgent } from '../store/agentStore'
import { SkillCopyButton } from './SkillCopyButton'
import { SkillStyleGallery, galleryStyles, styleLine } from './SkillStyleGallery'

/**
 * 「用这个风格」：锁定技能（已经锁着就不动，selectSkill 再点一次是取消）、回到对话页，
 * 输入框第一行写上「风格：…」（原来有一行「风格：」就换掉，别的字留着），光标放到最后等着补内容。
 */
function applyStyleToChat(skill: AgentSkill, style: SkillPreviewStyle, scope?: Scope): void {
  const agent = useAgent.getState()
  const line = (skill.source === 'builtin' && selectionLine(skill.slug, style.id, scope)) || styleLine(style)
  const rest = agent.draft.replace(/^风格：[^\n]*\n?/, '')
  agent.setDraft(rest.trim() ? `${line}\n${rest}` : `${line}\n`)
  if (agent.selectedSkillId === skill.id) agent.setSideTab('chats')
  else agent.selectSkill(skill.id)
  requestAnimationFrame(() => {
    const input = document.querySelector<HTMLTextAreaElement>('.agent-composer__row textarea')
    if (!input) return
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  })
}

/**
 * 每次打开效果预览页都问一次主进程（主进程按目录修改时间缓存，没变就直接返回），
 * 这样重新生成样片后切一下标签页就能看到，不用重启软件。同一时刻的几次调用合并成一次。
 */
let listPromise: Promise<SkillPreviewList> | null = null
function loadList(): Promise<SkillPreviewList> {
  listPromise ??= window.desktop
    .skillPreviewList()
    .catch((error: unknown) => {
      uiFail('skills', '读技能预览目录失败', error)
      return { dir: null, items: [], looked: [] } as SkillPreviewList
    })
    .finally(() => {
      listPromise = null
    })
  return listPromise
}

function PreviewCard({
  skill,
  item,
  selected,
  onSelect,
  onOpen
}: {
  skill: AgentSkill
  item?: SkillPreviewItem
  selected: boolean
  onSelect: () => void
  onOpen: () => void
}): ReactElement {
  const hostRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [active, setActive] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true)
        observer.disconnect()
      }
    }, { rootMargin: '160px' })
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  // 视频只在播放时挂着（autoPlay），移开就卸掉：一屏几十个 <video> 同时解码会拖慢对话窗口
  useEffect(() => {
    if (!active) setPlaying(false)
  }, [active])

  // 有样片才放视频；没有样片但分了风格（新风格还没做样片）照样能点开，里面是每种风格的占位框
  const hasVideo = Boolean(item?.video) && !failed
  const styleCount = useMemo(() => galleryStyles(skill, item).length, [skill, item])
  const profile = skill.source === 'builtin' ? filmProfile(skill.slug) : undefined
  const task = skill.source === 'builtin' ? utilityProfile(skill.slug) : undefined
  const managed = !!(profile || task)
  const usable = hasVideo || styleCount > 0 || managed
  const poster = item?.poster && visible ? window.desktop.toMediaUrl(item.poster) : undefined
  return (
    <li data-craft={profile ? profile.form : task ? 'tool' : undefined} className={`skill-preview${selected ? ' is-on' : ''}`}>
      <div
        ref={hostRef}
        className="skill-preview__media"
        tabIndex={usable ? 0 : -1}
        role={usable ? 'button' : undefined}
        aria-label={usable ? `打开「${skill.name}」的效果预览${styleCount ? `（${styleCount} 种风格）` : ''}` : undefined}
        title={usable ? (styleCount ? `点开看 ${styleCount} 种风格各自的样片` : '点开放大看') : undefined}
        onMouseEnter={() => setActive(true)}
        onMouseLeave={() => setActive(false)}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
        onClick={() => {
          if (usable) onOpen()
        }}
        onKeyDown={(event) => {
          if (!usable || (event.key !== 'Enter' && event.key !== ' ')) return
          event.preventDefault()
          onOpen()
        }}
      >
        {item?.video && !failed ? (
          <>
            {poster ? <img className="skill-preview__poster" src={poster} alt="" loading="lazy" /> : null}
            {visible && active ? (
              <video
                className={`skill-preview__video${playing ? ' is-playing' : ''}`}
                src={window.desktop.toMediaUrl(item.video)}
                muted
                loop
                playsInline
                autoPlay
                preload="auto"
                onPlaying={() => setPlaying(true)}
                onError={() => setFailed(true)}
              />
            ) : null}
            {styleCount ? <span className="skill-preview__count">{styleCount} {task ? '个选项' : '种风格'}</span> : null}
            {!playing ? <span className="skill-preview__play" aria-hidden="true">▶</span> : null}
          </>
        ) : (
          <span className="skill-preview__none">{failed ? '预览放不出来' : styleCount ? `暂无预览 · 点开看 ${styleCount} 种风格` : '暂无预览'}</span>
        )}
      </div>
      <div className="skill-preview__meta">
        {(profile || task) && <span className="craft-kind">{profile ? formatLabel(profile) : task?.[0]}</span>}
        <strong title={skill.name}>
          {selected ? '✓ ' : ''}
          {managed ? shortSkillName(skill.name.split('：')[0], 22) : skill.name}
        </strong>
        <em title={skill.description}>{profile ? profile.acts[1] : task ? task[1] : skill.description}</em>
        <div className="skill-preview__acts">
          {managed && styleCount > 0 && <button type="button" className="btn btn--mini craft-browse" onClick={onOpen}>
            {profile ? '选风格' : '选用法'}
          </button>}
          <button type="button" className="btn btn--mini" onClick={onSelect} title={selected ? '再点一次取消锁定' : '锁定按这个技能的流程走（切回对话页）'}>
            {selected ? '取消使用' : managed && styleCount > 0 ? '直接用' : '用这个技能'}
          </button>
          <SkillCopyButton text={() => skillCopyText(skill, styleCount)} what={shortSkillName(skill.name)} />
        </div>
      </div>
    </li>
  )
}

const CATEGORY_HINT: Record<SkillCategory, string> = {
  industry: '按行业和工作场景查找剪辑技能，点开样片查看对应的剪辑风格。',
  tool: '按交付结果选择工具。可直接使用，也可点开查看具体用法，复制给已连接 MCP 的助手。',
  style: '点开样片选择风格。支持成片编排的技能也可以单独使用，按需要选一种用法。'
}

export function AgentSkillPreviews({
  category,
  skills,
  selectedSkillId,
  onSelect
}: {
  /** 只列当前分类的技能 */
  category: SkillCategory
  skills: AgentSkill[]
  selectedSkillId: string | null
  onSelect: (id: string | null) => void
}): ReactElement {
  const [list, setList] = useState<SkillPreviewList | null>(null)
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void loadList().then((value) => {
      if (alive) setList(value)
    })
    return () => {
      alive = false
    }
  }, [])

  // 插件技能的样片来自插件自己（plugin.json 的 contributes.styles），不在随包的 styles.json 里
  const pluginStyles = usePluginAi((state) => state.styles)
  const bySlug = useMemo(() => {
    const map = new Map((list?.items ?? []).map((item) => [item.slug, item]))
    for (const skill of skills) {
      if (skill.source !== 'plugin') continue
      const item = pluginPreviewItem(skill.slug)
      if (item) map.set(skill.slug, item)
    }
    return map
    // pluginStyles 变了（插件重载）要重算
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, skills, pluginStyles])
  const key = query.trim().toLowerCase()
  const shown = useMemo(
    () =>
      skills
        .filter((skill) => skillCategory(skill) === category)
        .filter((skill) => {
          if (!key || [skill.name, skill.slug, skill.description, ...skill.scenarios].some(v => v.toLowerCase().includes(key))) return true
          if (skill.source !== 'builtin') return false
          const profile = filmProfile(skill.slug)
          const terms = profile ? [formatLabel(profile), ...profile.acts] : utilityProfile(skill.slug)
          return !!terms?.some(t => t.toLowerCase().includes(key)) || optionsOf(skill.slug).some(o => matchesOption(o, key))
        })
        // 有样片的排前面（内置技能都有），自定义技能的占位放后面
        .sort((a, b) => Number(Boolean(bySlug.get(b.slug)?.video)) - Number(Boolean(bySlug.get(a.slug)?.video))),
    // pluginStyles：插件重载后插件技能可能换了类别（登记 / 撤掉了风格）
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bySlug, category, key, skills, pluginStyles]
  )
  const label = SKILL_CATEGORY_LABEL[category]

  if (category === 'industry' && !key && !shown.length) {
    return (
      <div className="agent-empty">
        <h3>暂无{label}</h3>
        <p>这里将按行业和工作场景展示剪辑技能与风格。</p>
      </div>
    )
  }
  if (!list) return <p className="agent-side__hint">正在读效果预览…</p>
  const openSkill = openId ? skills.find((skill) => skill.id === openId) : undefined
  // 目录里一段样片都没有的技能也能点开（风格全是占位框）
  const openItem = openSkill ? (bySlug.get(openSkill.slug) ?? { slug: openSkill.slug, styles: [] }) : undefined
  return (
    <>
      <p className="agent-side__hint">{CATEGORY_HINT[category]}</p>
      <input
        className="agent-side__search"
        type="search"
        value={query}
        placeholder={`搜索${label}、名称、用途或编号`}
        aria-label={`搜索${label}`}
        onChange={(event) => setQuery(event.target.value)}
      />
      {key && !shown.length ? <p className="agent-side__hint">没有匹配的{label}。</p> : null}
      {!list.dir ? (
        <p className="agent-side__hint" title={list.looked.join('\n')}>
          没找到技能预览视频（应该在「素材\技能预览」里）。技能照常能用，只是看不到样片。
        </p>
      ) : null}
      <ul className="skill-previews">
        {shown.map((skill) => (
          <PreviewCard
            key={skill.id}
            skill={skill}
            item={bySlug.get(skill.slug)}
            selected={skill.id === selectedSkillId}
            onSelect={() => onSelect(skill.id)}
            onOpen={() => setOpenId(skill.id)}
          />
        ))}
      </ul>
      {list.credits ? (
        <details className="skill-previews__credits">
          <summary>样片素材说明</summary>
          <pre>{list.credits}</pre>
        </details>
      ) : null}
      {openSkill && openItem ? (
        <SkillStyleGallery
          skill={openSkill}
          initialSearch={openSkill.source === 'builtin' ? query : ''}
          item={openItem}
          selected={openSkill.id === selectedSkillId}
          onSelect={() => onSelect(openSkill.id)}
          onUseStyle={(style, scope) => applyStyleToChat(openSkill, style, scope)}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </>
  )
}
