import { CraftBar } from './CraftBar'
import { matchesOption, optionsOf, type Scope } from '../lib/craft/recipe'
import { filmProfile, utilityProfile } from '../lib/craft/profiles'
import { selectionLine } from '../lib/craft/selection'
/**
 * 技能效果预览 → 点开一个技能：这个技能每种风格各一段小样片，铺成一屏一起放（静音循环）。
 * 没分风格的技能（口播清理、自检导出这类只有一套流程的）就把卡片上那段放大了放。
 *
 * 视频只在格子滚进视野时才挂上（autoPlay），滚出去就卸掉：风格多的技能（MG 动画 14 种）一次解十几路也不卡。
 * 挂到 body 上：对话窗口可能浮动 / 停靠在带 transform 的容器里，fixed 定位会被困在里面（同 SkillEditorDialog）。
 */
import { useEffect, useRef, useState, type ReactElement } from 'react'
import { createPortal } from 'react-dom'
import type { SkillPreviewItem, SkillPreviewStyle } from '../../../shared/skillPreview'
import type { AgentSkill } from '../lib/agentSkills'
import { shortSkillName, skillCopyText, styleCopyText } from '../lib/skillCopy'
import { MaximizeButton, useMaximized } from './MaximizeButton'
import { SkillCopyButton } from './SkillCopyButton'

type Clip = { key: string; name: string; desc?: string; hint?: string; video?: string; poster?: string; pending?: boolean }

/** 配方引用的标题「第九种：动效卡片（…）」「第四十五种剪辑风格完整配方：GitHub 项目推荐（…）」→ 风格名 */
function refStyleName(title: string): string {
  const after = title.includes('：') ? title.slice(title.indexOf('：') + 1) : title
  return after.split(/[（(]/)[0].trim().slice(0, 40)
}
const styleNo = (id: string): number | undefined => {
  const m = /^style(\d+)/.exec(id)
  return m ? Number(m[1]) : undefined
}

/**
 * 预览窗口里要排的全部风格：styles.json 里的（有样片的、写了没样片的）+ 技能配方里有、清单里还没写的 styleN。
 * 没样片的不隐藏，显示占位框（新风格做完忘了补样片、或者还在开发的风格，一眼就看得出来）。
 * 配方里补进来的按编号插到前一个编号的后面。
 */
export function galleryStyles(skill: AgentSkill, item?: SkillPreviewItem): SkillPreviewStyle[] {
  const list: SkillPreviewStyle[] = [...(item?.styles ?? [])]
  if (skill.source === 'builtin') {
    const maintained = optionsOf(skill.slug)
    if (maintained.length) {
      const media = new Map(list.map(row => [row.id, row]))
      const declared = new Set(maintained.map(o => o.id))
      return [...maintained.map(o => skill.slug === 'character-host'
        ? { ...media.get(o.id), ...o } // An older preview index may still call the boy a collection.
        : { ...o, ...media.get(o.id) }), ...list.filter(s => !declared.has(s.id))]
    }
  }
  for (const ref of skill.refs ?? []) {
    if (!/^style\d+$/.test(ref.name) || list.some((s) => s.id === ref.name)) continue
    const n = styleNo(ref.name) ?? 0
    let at = 0
    list.forEach((s, i) => {
      const m = styleNo(s.id)
      if (m !== undefined && m <= n) at = i + 1
    })
    list.splice(at, 0, { id: ref.name, name: refStyleName(ref.title) || ref.name })
  }
  return list
}

/**
 * 「用这个风格」往输入框里填的那一行：风格名 +（工具认的参数，没有就附一句说明）。
 * 按配方编号的风格（id = styleN）在括号开头带上编号：AI 那边按编号直接认配方和编排工具（见 lib/pickedStyle.ts），
 * 只靠中文名会认错（「背后素材」的配方标题里没有这四个字）。
 */
export function styleLine(style: { id?: string; name: string; hint?: string; desc?: string }): string {
  const extra = style.hint || style.desc
  // 插件风格的编号是 style-<风格 id>（见 lib/pluginTools.ts 的 pluginStyleRef），一样带上
  const id = !style.hint && style.id && /^style(\d+|-[a-z0-9][a-z0-9_-]*)$/.test(style.id) ? style.id : ''
  const inner = [id, extra].filter(Boolean).join(' · ')
  return `风格：${style.name}${inner ? `（${inner}）` : ''}`
}

function GalleryTile({
  clip,
  root,
  single,
  useLabel,
  useHint,
  audio,
  onUse,
  copy
}: {
  clip: Clip
  root: HTMLElement | null
  single: boolean
  useLabel?: string
  useHint?: string
  audio?: { enabled: boolean; change: (key: string) => void }
  onUse?: () => void
  /** 「复制」：这种风格的用法（拿去豆包等 AI 工具） */
  copy?: { text: () => string; what: string }
}): ReactElement {
  const hostRef = useRef<HTMLDivElement>(null)
  const player = useRef<HTMLVideoElement>(null)
  const [visible, setVisible] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (audio?.enabled && (failed || !visible)) audio.change('')
  }, [visible, failed, audio])

  useEffect(() => {
    const host = hostRef.current
    if (!host || !root) return
    const observer = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), { root, rootMargin: '80px' })
    observer.observe(host)
    return () => observer.disconnect()
  }, [root])

  useEffect(() => {
    if (!visible) setPlaying(false)
  }, [visible])


  const poster = clip.poster ? window.desktop.toMediaUrl(clip.poster) : undefined
  return (
    <figure className={`skill-gallery__tile${single ? ' is-single' : ''}${clip.video ? '' : ' is-empty'}`}>
      <div ref={hostRef} className="skill-gallery__media">
        {!clip.video ? (
          // 还没有样片的风格：占位框，不隐藏
          <span className="skill-gallery__placeholder">
            <b aria-hidden="true">▢</b>
            <span>{clip.pending ? '风格开发中' : '暂无预览视频'}</span>
            <small>{clip.pending ? '做完后补上样片' : '样片还没做，风格照常能用'}</small>
          </span>
        ) : failed ? (
          <span className="skill-preview__none">预览放不出来</span>
        ) : (
          <>
            {poster ? <img className="skill-preview__poster" src={poster} alt="" loading="lazy" /> : null}
            {visible ? (
              <video
                className={`skill-preview__video${playing ? ' is-playing' : ''}`}
                src={window.desktop.toMediaUrl(clip.video)}
                ref={player}
                muted={!audio?.enabled}
                loop
                playsInline
                autoPlay
                preload="auto"
                aria-label={`「${clip.name}」的效果预览`}
                onPlaying={() => setPlaying(true)}
                onError={() => setFailed(true)}
              />
            ) : null}
          </>
        )}
      </div>
      {single ? null : (
        <figcaption className="skill-gallery__caption">
          <strong title={clip.name}>{clip.name}</strong>
          {clip.desc ? <em title={clip.desc}>{clip.desc}</em> : null}
          {onUse || copy ? (
            <div className="skill-gallery__acts">
              {audio && clip.video && !failed && (
                <button type="button" className="btn btn--mini" aria-pressed={audio.enabled}
                  title={audio.enabled ? '关闭配音' : '从头试听' + clip.name + '的配音'}
                  onClick={() => {
                    if (player.current && !audio.enabled) player.current.currentTime = 0
                    audio.change(audio.enabled ? '' : clip.key)
                  }}>
                  {audio.enabled ? '静音' : '听配音'}
                </button>
              )}
              {onUse ? (
                <button type="button" className="btn btn--mini" onClick={onUse} title={useHint || `锁定这个技能，并在输入框里填上「${styleLine({ ...clip, id: clip.key })}」，切回对话页，补上要做的内容再发送`}>
                  {useLabel ?? '用这个风格'}
                </button>
              ) : null}
              {copy ? <SkillCopyButton text={copy.text} what={copy.what} /> : null}
            </div>
          ) : null}
        </figcaption>
      )}
    </figure>
  )
}

export function SkillStyleGallery({
  skill,
  item,
  selected,
  onSelect,
  onUseStyle,
  initialSearch,
  onClose
}: {
  skill: AgentSkill
  item: SkillPreviewItem
  selected: boolean
  onSelect: () => void
  /** 用某一种风格：锁定技能 + 往输入框里填风格（回到对话页） */
  initialSearch?: string
  onUseStyle: (style: SkillPreviewStyle, scope?: Scope) => void
  onClose: () => void
}): ReactElement {
  const closeRef = useRef<HTMLButtonElement>(null)
  const [body, setBody] = useState<HTMLDivElement | null>(null)
  const [listening, setListening] = useState('')
  const [maximized, toggleMaximized] = useMaximized('dialog:skill-gallery')

  useEffect(() => {
    // 关掉以后焦点回到点开它的那张卡片
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus({ preventScroll: true })
    return () => opener?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const profile = skill.source === 'builtin' ? filmProfile(skill.slug) : undefined
  const task = skill.source === 'builtin' ? utilityProfile(skill.slug) : undefined
  const [scope, setScope] = useState<Scope>('film')
  const [search, setSearch] = useState(() => {
    const key = initialSearch?.trim().toLowerCase()
    const options = optionsOf(skill.slug)
    return key && options.length >= 5 && options.some(o => matchesOption(o, key)) ? initialSearch!.trim() : ''
  })
  const [category, setCategory] = useState('')
  useEffect(() => { if (body) body.scrollTop = 0 }, [body, search, category])
  useEffect(() => { setListening('') }, [skill.slug, search, category])
  const choices = galleryStyles(skill, item)
  const query = search.trim().toLowerCase()
  const styles = choices.filter(s => (!category || s.group === category) && (!query ||
    matchesOption(s, query)))
  const groups = Array.from(new Set(choices.flatMap(s => s.group ? [s.group] : [])))
  const clips: Clip[] = choices.length
    ? styles.map((style) => ({ key: style.id, name: style.name, desc: style.desc, hint: style.hint, video: style.video, poster: style.poster, pending: style.pending }))
    : [{ key: '', name: skill.name, video: item.video, poster: item.poster }]
  const single = !choices.length
  const portrait = choices.some((s) => s.portrait) && choices.every((s) => s.portrait || !s.video)
  const missing = choices.filter((s) => !s.video).length
  const grouped = new Set(styles.map((s) => s.group ?? '')).size > 1
  const titleId = `skill-gallery-title-${skill.slug}`

  return createPortal(
    <div
      className="music-dialog__backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className={`music-dialog skill-gallery${profile || task ? ' has-craft' : ''}${maximized ? ' is-max' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header
          className="music-dialog__head"
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest('button')) toggleMaximized()
          }}
        >
          <div className="skill-gallery__title">
            <strong id={titleId} className={profile || task ? 'craft-heading' : undefined} title={skill.name}>
              {selected ? '✓ ' : ''}
              {profile || task ? shortSkillName(skill.name.split('：')[0], 32) : skill.name}
            </strong>
            <span>
              {profile || task
                ? single ? '工作流预览' : choices.length + ' 种选择 · ' + (portrait ? '竖屏' : '画面') + '预览'
                : single
                ? '这个技能只有一套做法，没有风格之分'
                : `${clips.length} 种风格${missing ? `（${missing} 种还没有样片）` : ''} · ${portrait ? '竖屏原速预览' : '效果预览'}${skill.slug === 'character-host' ? '，二维头像可点「听配音」单独试听' : '（静音循环）'} · 点「用这个风格」会锁定技能并把风格填进输入框`}
            </span>
          </div>
          <span className="win-head-tools">
            <MaximizeButton maximized={maximized} onToggle={toggleMaximized} />
            <button ref={closeRef} type="button" className="btn" onClick={onClose}>
              关闭
            </button>
          </span>
        </header>
        {(profile || task) && (
          <CraftBar profile={profile} task={task} scope={scope} onScope={setScope}
            search={search} onSearch={setSearch} group={category} onGroup={setCategory} groups={groups}
            count={styles.length} total={choices.length} />
        )}
        <div ref={setBody} className={`skill-gallery__body${single ? ' is-single' : portrait ? ' is-portrait' : ''}`}>
          {!clips.length && <div className="craft-empty">
            <span>没有匹配的风格</span>
            <button type="button" className="btn" onClick={() => { setSearch(''); setCategory('') }}>查看全部</button>
          </div>}
          {clips.map((clip, index) => {
            const style = styles.find((s) => s.id === clip.key)
            // 一个技能有几层选项（题材模板 / 装饰风格…）时，每层前面一行小标题
            const group = style?.group ?? ''
            const prevGroup = index > 0 ? styles.find((s) => s.id === clips[index - 1]?.key)?.group ?? '' : ''
            const heading = grouped && group && group !== prevGroup ? (
              <h3 key={`g-${group}`} className="skill-gallery__group">
                {group}
                <span>{styles.filter((s) => s.group === group).length} 种</span>
              </h3>
            ) : null
            const tile = (
              <GalleryTile
                key={clip.key || 'main'}
                clip={clip}
                root={body}
                single={single}
                useHint={style && skill.source === 'builtin' ? selectionLine(skill.slug, style.id, scope) : undefined}
                audio={skill.slug === 'character-host' && clip.key.startsWith('avatar-')
                  ? { enabled: listening === clip.key, change: setListening } : undefined}
                useLabel={task ? '使用此选项' : profile ? scope === 'film' ? '用它做成片' : '单独使用' : undefined}
                onUse={
                  style && (!style.pending || (!profile && !task))
                    ? () => {
                      onUseStyle(style, scope)
                      onClose()
                    }
                    : undefined
                }
                copy={style && (!style.pending || (!profile && !task)) ? { text: () => styleCopyText(skill, style, scope), what: `${shortSkillName(skill.name)} · ${style.name}` } : undefined}
              />
            )
            return heading ? [heading, tile] : tile
          })}
        </div>
        <footer className="music-dialog__foot">
          <span className="music-dialog__msg" title={skill.description}>
            {profile || task
              ? '点击卡片下方的按钮把所选方案带入对话，也可以复制给已连接 MCP 的助手。'
              : '样片是示意，实际效果按你的素材和要求来。「复制」把用法拿去豆包等接了 MCP 连接器的 AI 工具里用。'}
          </span>
          <SkillCopyButton className="btn" text={() => skillCopyText(skill, choices.length, scope)} what={shortSkillName(skill.name)} />
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              onSelect()
              onClose()
            }}
            title={selected ? '取消锁定这个技能' : '锁定按这个技能的流程走（切回对话页）'}
          >
            {selected ? '取消使用' : '用这个技能'}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  )
}
