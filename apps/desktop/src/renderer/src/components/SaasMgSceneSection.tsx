/**
 * 属性面板 · 三维 MG 模板出的那段视频（三维动效 风格6 的 3D 产品镜头）：改文字 / 外观 / 时长，点「重新渲染」原位换掉。
 *
 * 只在选中的视频片段来自 MG 场景、而且这个场景是 5 个三维 MG 模板之一时出现（认法见 lib/saasMgEdit.ts 的 saasMgTemplateOfScene）。
 * 字段改了不会马上变：画面是离屏渲染出来的视频，要重新渲染（几十秒）。整次替换算一步撤销。
 */
import { useEffect, useState } from 'react'
import type { Asset } from '@kb/project-schema'
import type { SaasMgTemplate } from '@kb/preview-engine'
import { ColorInput } from './ColorInput'
import { rerenderSaasMgScene } from '../lib/saasMg'
import {
  SAAS_MG_FIELDS,
  getParamPath,
  listFromText,
  saasMgChanged,
  saasMgDraft,
  saasMgDurationRange,
  saasMgTemplateOfScene,
  setParamPath,
  textFromList,
  type SaasMgField
} from '../lib/saasMgEdit'
import { uiAction } from '../lib/uiLog'

type Raw = Record<string, unknown>
type Loaded = { sceneId: string; template: SaasMgTemplate; saved: Raw; duration: number }

function FieldControl({ field, value, onChange }: { field: SaasMgField; value: unknown; onChange: (value: unknown) => void }) {
  if (field.kind === 'select') {
    const current = String(value ?? '')
    const known = field.options.some(([v]) => v === current)
    return (
      <label className="prop-text">
        <span>{field.label}</span>
        <select value={current} onChange={(event) => onChange(event.target.value)}>
          {known ? null : <option value={current}>{current || '（模板默认）'}</option>}
          {field.options.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      </label>
    )
  }
  if (field.kind === 'color') {
    const hex = String(value ?? '')
    return (
      <div className="prop-row">
        <span>{field.label}</span>
        <ColorInput value={/^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#ffffff'} onChange={(v) => onChange(v)} />
      </div>
    )
  }
  if (field.kind === 'list') {
    const text = textFromList(value)
    return (
      <div className="prop-text prop-text--multi">
        <span>{field.label}</span>
        <ListArea text={text} rows={Math.min(field.max, Math.max(2, text.split('\n').length))} placeholder={field.placeholder} onCommit={(t) => onChange(listFromText(t, field.max))} />
      </div>
    )
  }
  return (
    <label className="prop-text">
      <span>{field.label}</span>
      <input type="text" value={String(value ?? '')} spellCheck={false} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

/** 一行一个的列表：边打字边存原文（不然打到一半的空行会被吞掉），失焦时再整理成数组 */
function ListArea({ text, rows, placeholder, onCommit }: { text: string; rows: number; placeholder?: string; onCommit: (text: string) => void }) {
  const [local, setLocal] = useState(text)
  useEffect(() => setLocal(text), [text])
  return (
    <textarea
      rows={rows}
      value={local}
      spellCheck={false}
      placeholder={placeholder ?? '一行一个'}
      onChange={(event) => setLocal(event.target.value)}
      onBlur={() => onCommit(local)}
    />
  )
}

export function SaasMgSceneSection({ asset }: { asset: Asset }) {
  const sceneId = asset.mgScene?.id ?? ''
  const version = asset.mgScene?.version ?? 0
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [draft, setDraft] = useState<Raw>({})
  const [duration, setDuration] = useState(0)
  const [rendering, setRendering] = useState(false)

  useEffect(() => {
    let alive = true
    setLoaded(null)
    if (!sceneId) return undefined
    void window.desktop
      .mgSceneRead(sceneId)
      .then((res) => {
        if (!alive || !res.ok) return
        const t = saasMgTemplateOfScene(res.meta)
        if (!t) return
        const saved = saasMgDraft(t, res.meta.params)
        setLoaded({ sceneId, template: t, saved, duration: res.meta.duration })
        setDraft(saved)
        setDuration(res.meta.duration)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [sceneId, version])

  if (!loaded) return null
  const t = loaded.template
  const fields = SAAS_MG_FIELDS[t.key] ?? []
  const range = saasMgDurationRange(t)
  const changed = saasMgChanged(t, loaded.saved, draft)
  const durationChanged = Math.abs(duration - loaded.duration) > 0.04
  const dirty = changed.length > 0 || durationChanged
  const estimate = Math.round(duration * 30 * 0.05 + 8)

  const rerender = (): void => {
    uiAction('inspector', '3D 产品镜头 · 重新渲染', { 场景: loaded.sceneId, 模板: t.example, 改了: changed, 时长: durationChanged ? duration : undefined })
    setRendering(true)
    void rerenderSaasMgScene(loaded.sceneId, t, draft, durationChanged ? duration : undefined).finally(() => setRendering(false))
  }

  return (
    <>
      <div className="panel-subtitle">3D 产品镜头 · {t.cn}</div>
      <p className="hint">改完点「重新渲染」才生效（约 {estimate} 秒），会原位换掉这段视频，可以撤销。换截图在 AI 对话里说。</p>
      {fields.map((field) => (
        <FieldControl key={field.path} field={field} value={getParamPath(draft, field.path)} onChange={(value) => setDraft((d) => setParamPath(d, field.path, value))} />
      ))}
      <label className="prop-text">
        <span>
          时长（秒，{range.min}–{range.max}，整体变速）
        </span>
        <input
          type="number"
          min={range.min}
          max={range.max}
          step={0.1}
          value={Number(duration.toFixed(2))}
          onChange={(event) => {
            const v = Number(event.target.value)
            if (Number.isFinite(v)) setDuration(Math.min(range.max, Math.max(range.min, v)))
          }}
        />
      </label>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button type="button" className="btn" disabled={!dirty || rendering} onClick={rerender}>
          {rendering ? '正在重新渲染…' : '重新渲染'}
        </button>
        <button
          type="button"
          className="btn"
          disabled={!dirty || rendering}
          onClick={() => {
            setDraft(loaded.saved)
            setDuration(loaded.duration)
          }}
        >
          还原改动
        </button>
      </div>
    </>
  )
}
