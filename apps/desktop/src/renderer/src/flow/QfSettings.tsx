/**
 * 快捷工作流窗口右栏：选中节点的选项。风格节点按工作流的主画面过滤风格（能力表见 shared/quickFlowStyles.ts），
 * 直接放技能效果预览的样片挑；音色节点从音色库选。
 */
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { NODE_SPECS, flowMainKind, optionShown, type QfFlow, type QfNode, type QfOption, type QfValue, type QfVoiceInfo } from '../../../shared/quickFlow'
import { QF_STYLE_SKILLS, parseStyleRef, styleCap, styleFits } from '../../../shared/quickFlowStyles'
import type { SkillPreviewItem } from '../../../shared/skillPreview'

let previewCache: SkillPreviewItem[] | null = null
let loading: Promise<SkillPreviewItem[]> | null = null
export function flowPreviews(): Promise<SkillPreviewItem[]> {
  return loading ??= window.desktop.skillPreviewList().then(list => {
    previewCache = list.items ?? []
    return previewCache
  }).catch(() => { loading = null; return [] })
}

function StylePicker({ flow, value, onPick }: { flow: QfFlow; value: string; onPick: (v: string) => void }): ReactElement {
  const [items, setItems] = useState<SkillPreviewItem[]>(previewCache ?? [])
  const [hover, setHover] = useState('')
  const [filter,setFilter] = useState('')
  const query=filter.trim().toLowerCase()
  useEffect(() => {
    if (previewCache) return
    void flowPreviews().then(setItems)
  }, [])
  const main = flowMainKind(flow)
  const picked = parseStyleRef(value)
  return (
    <div className="qf-styles">
      <input type="search" placeholder="搜索剪辑师、风格名或编号" aria-label="搜索剪辑风格" value={filter} onChange={e=>setFilter(e.target.value)} />
      <button type="button" className={`qf-style${!picked ? ' picked' : ''}`} style={{ width: '100%', marginBottom: 4 }} onClick={() => onPick('')}>
        通用：画面设计 + 包装（不选风格）
      </button>
      {QF_STYLE_SKILLS.map((skill) => {
        const item = items.find((i) => i.slug === skill.slug)
        const styles = (item?.styles ?? []).filter((st) => (!skill.groups || skill.groups.includes(st.group ?? '')) && (!skill.only || skill.only.includes(st.id)))
        const list = (styles.length ? styles : [{ id: '', name: '默认', video: item?.video, poster: item?.poster }])
          .filter(st => !query || [skill.label,skill.slug,st.id,st.name].join(' ').toLowerCase().includes(query))
        if (!list.length) return null
        const fits = list.map((st) => styleFits(styleCap(skill.slug, st.id), main))
        const anyOk = fits.some((f) => f.ok)
        return (
          <details key={skill.slug} className={`qf-skill${anyOk ? '' : ' off'}`} open={Boolean(query)||picked?.slug === skill.slug}>
            <summary>
              {skill.label}
              {anyOk ? '' : '（这条工作流用不了）'}
            </summary>
            <div className="qf-style-grid" role="group">
              {list.map((st, i) => {
                const fit = fits[i]
                const ref = `${skill.slug}::${st.id}`
                const cap = styleCap(skill.slug, st.id)
                const key = `${skill.slug}-${st.id}`
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={!fit.ok}
                    title={fit.ok ? (cap?.note ?? st.name) : fit.why}
                    className={`qf-style${picked && picked.slug === skill.slug && picked.styleId === st.id ? ' picked' : ''}`}
                    onClick={() => onPick(ref)}
                    onMouseEnter={() => setHover(key)}
                    onMouseLeave={() => setHover('')}
                  >
                    {hover === key && st.video ? (
                      <video src={window.desktop.toMediaUrl(st.video)} autoPlay muted loop playsInline />
                    ) : st.poster ? (
                      <img src={window.desktop.toMediaUrl(st.poster)} alt="" loading="lazy" />
                    ) : (
                      <div style={{ aspectRatio: '16 / 9', display: 'grid', placeItems: 'center', background: '#000', borderRadius: 4 }}>暂无样片</div>
                    )}
                    <div>{st.name}</div>
                    {cap?.note && fit.ok ? <div className="muted">{cap.note}</div> : null}
                  </button>
                )
              })}
            </div>
          </details>
        )
      })}
    </div>
  )
}

function VoicePicker({ voices, value, defaultVoice, onPick }: { voices: QfVoiceInfo[]; value: string; defaultVoice?: string; onPick: (v: string) => void }): ReactElement {
  const [q, setQ] = useState('')
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase()
    return (k ? voices.filter((v) => `${v.name} ${v.code} ${v.engine} ${v.tags.join(' ')}`.toLowerCase().includes(k)) : voices).slice(0, 120)
  }, [q, voices])
  const cur = voices.find((v) => v.code === value)
  return (
    <div>
      <input type="text" placeholder="搜音色：名字、标签、引擎、编号" value={q} onChange={(e) => setQ(e.target.value)} />
      <select size={8} value={value} onChange={(e) => onPick(e.target.value)} style={{ marginTop: 4 }}>
        <option value="">默认音色{defaultVoice ? `（${voices.find((v) => v.code === defaultVoice)?.name ?? defaultVoice}）` : '（没设就自动挑）'}</option>
        {shown.map((v) => (
          <option key={v.code} value={v.code}>
            {v.name} · {v.engine} · {v.code}
          </option>
        ))}
      </select>
      <div className="hint">{cur ? `已选：${cur.name}（${cur.code}）` : '用默认音色'}</div>
    </div>
  )
}

function Field({ flow, opt, settings, voices, defaultVoice, set }: { flow: QfFlow; opt: QfOption; settings: Record<string, QfValue>; voices: QfVoiceInfo[]; defaultVoice?: string; set: (k: string, v: QfValue) => void }): ReactElement | null {
  if (!optionShown(opt, settings)) return null
  const v = settings[opt.key] ?? opt.default
  let input: ReactElement
  if (opt.type === 'toggle') {
    input = (
      <label>
        <input type="checkbox" checked={v === true} onChange={(e) => set(opt.key, e.target.checked)} /> {opt.label}
      </label>
    )
    return (
      <div className="qf-field">
        {input}
        {opt.hint ? <div className="hint">{opt.hint}</div> : null}
      </div>
    )
  }
  if (opt.type === 'select') {
    input = (
      <select value={String(v)} onChange={(e) => set(opt.key, e.target.value)}>
        {opt.choices.map(([val, label]) => (
          <option key={val} value={val}>
            {label}
          </option>
        ))}
      </select>
    )
  } else if (opt.type === 'number') {
    input = (
      <input type="number" min={opt.min} max={opt.max} step={opt.step} value={Number(v)} onChange={(e) => set(opt.key, Math.min(opt.max, Math.max(opt.min, Number(e.target.value) || opt.min)))} />
    )
  } else if (opt.type === 'text') {
    input = opt.multiline ? (
      <textarea value={String(v)} placeholder={opt.placeholder} onChange={(e) => set(opt.key, e.target.value)} />
    ) : (
      <input type="text" value={String(v)} placeholder={opt.placeholder} onChange={(e) => set(opt.key, e.target.value)} />
    )
  } else if (opt.type === 'voice') {
    input = <VoicePicker voices={voices} value={String(v)} defaultVoice={defaultVoice} onPick={(x) => set(opt.key, x)} />
  } else {
    input = <StylePicker flow={flow} value={String(v)} onPick={(x) => set(opt.key, x)} />
  }
  return (
    <div className="qf-field">
      <label>
        {opt.label}
        {opt.type === 'number' && opt.unit ? `（${opt.unit}）` : ''}
      </label>
      {input}
      {opt.hint ? <div className="hint">{opt.hint}</div> : null}
    </div>
  )
}

export function QfSettings(props: { flow: QfFlow; node: QfNode | null; voices: QfVoiceInfo[]; defaultVoice?: string; onChange: (node: QfNode) => void }): ReactElement {
  const { flow, node } = props
  if (!node) return <div className="muted">点一个节点看它的选项</div>
  const spec = NODE_SPECS[node.kind]
  const set = (k: string, v: QfValue): void => props.onChange({ ...node, settings: { ...node.settings, [k]: v } })
  return (
    <div>
      <h2>{spec.label}</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        {spec.desc}
        <br />
        {spec.mode === 'ai' ? '交给 AI 做' : '程序直接做'} · 调用：{spec.uses}
      </p>
      {spec.required ? null : (
        <div className="qf-field">
          <label>
            <input type="checkbox" checked={node.enabled} onChange={(e) => props.onChange({ ...node, enabled: e.target.checked })} /> 启用这一步
          </label>
        </div>
      )}
      {spec.checkpoint ? (
        <div className="qf-field">
          <label>做完停下来让我看</label>
          <select value={node.checkpoint} onChange={(e) => props.onChange({ ...node, checkpoint: e.target.value as QfNode['checkpoint'] })}>
            <option value="off">不停</option>
            <option value="first">只在第一条停（看效果，确认后其余照着做）</option>
            <option value="all">每条都停</option>
          </select>
        </div>
      ) : null}
      {spec.options
        .filter((o) => !(node.kind === 'input' && o.key === 'source'))
        .map((opt) => (
          <Field key={opt.key} flow={flow} opt={opt} settings={node.settings} voices={props.voices} defaultVoice={props.defaultVoice} set={set} />
        ))}
    </div>
  )
}
