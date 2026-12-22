import { useEffect, useMemo, useRef, useState } from 'react'
import { SFX_MODEL_GROUPS, sfxModel } from '../lib/sfx/models'
import { SFX_PRESET_CATEGORIES } from '../lib/sfx/presets'
import { normalizeParams } from '../lib/sfx/engine'
import { drawPeaks, peaksOf, playRender, renderSfx, unlockAudio } from '../lib/sfx/client'
import { freshSeed } from '../lib/sfx/rng'
import type { NumberParam, ParamDef, Params, SfxCategoryId, SfxLayer, SfxPost, SfxPreset } from '../lib/sfx/types'

/**
 * 音效生成器：把一条音效的每一层、每个参数都摊开来调。
 *
 * 改任何一个值都会在 250ms 后重新渲一遍（Worker 里渲，不卡界面），波形和时长跟着变；
 * 点「试听」听的就是当前这版。存下来进「我的音效」，之后和内置音效一样能拖、能被 AI 用。
 */
export type SfxDraft = {
  preset: SfxPreset
  /** 从「我的音效」打开的：保存时可以覆盖这一条 */
  mineId?: string
}

type Props = {
  draft: SfxDraft
  volume: number
  onClose: () => void
  onSave: (preset: SfxPreset, mode: 'new' | 'update') => void
  onPlace: (preset: SfxPreset, seed: number | undefined) => void
}

const POST_NUMBERS: ReadonlyArray<{ key: keyof SfxPost; label: string; min: number; max: number; step: number; def: number; unit?: string; log?: boolean }> = [
  { key: 'level', label: '电平', min: -24, max: 12, step: 0.5, def: 0, unit: 'dB' },
  { key: 'pitch', label: '音高（变速）', min: -24, max: 24, step: 0.1, def: 0, unit: '半音' },
  { key: 'lowcut', label: '低切', min: 0, max: 2000, step: 5, def: 0, unit: 'Hz' },
  { key: 'highcut', label: '高切', min: 0, max: 19000, step: 50, def: 0, unit: 'Hz', log: false },
  { key: 'drive', label: '饱和', min: 1, max: 8, step: 0.1, def: 1 },
  { key: 'width', label: '立体声宽度', min: 0, max: 2, step: 0.01, def: 1 },
  { key: 'pan', label: '起始声像', min: -1, max: 1, step: 0.01, def: 0 },
  { key: 'panTo', label: '终止声像', min: -1, max: 1, step: 0.01, def: 0 },
  { key: 'space', label: '混响量', min: 0, max: 1, step: 0.01, def: 0 },
  { key: 'room', label: '房间大小', min: 0, max: 1, step: 0.01, def: 0.5 },
  { key: 'decay', label: '混响时长', min: 0.15, max: 8, step: 0.05, def: 1.5, unit: 's' },
  { key: 'passby', label: '驶过（多普勒）', min: 0, max: 1, step: 0.01, def: 0 },
  { key: 'passSpeed', label: '驶过速度', min: 1, max: 300, step: 1, def: 25, unit: 'm/s' },
  { key: 'passDist', label: '最近距离', min: 0.5, max: 200, step: 0.5, def: 5, unit: 'm' },
  { key: 'passAt', label: '最近点位置', min: 0, max: 1, step: 0.01, def: 0.5 }
]

function cloneDraft(preset: SfxPreset): SfxPreset {
  return JSON.parse(JSON.stringify(preset)) as SfxPreset
}

/** 数值滑杆：对数刻度的参数按对数拖（频率、时间） */
function NumberControl({ def, value, onChange }: { def: NumberParam; value: number; onChange: (value: number) => void }) {
  const log = Boolean(def.log) && def.min > 0
  const toPos = (v: number): number => (log ? Math.log(v / def.min) / Math.log(def.max / def.min) : (v - def.min) / (def.max - def.min || 1))
  const fromPos = (pos: number): number => {
    const raw = log ? def.min * Math.pow(def.max / def.min, pos) : def.min + pos * (def.max - def.min)
    const step = def.step ?? (log ? 0 : 0.01)
    const snapped = step > 0 ? Math.round(raw / step) * step : raw
    return Number(Math.min(def.max, Math.max(def.min, snapped)).toPrecision(5))
  }
  const text = Math.abs(value) >= 100 ? value.toFixed(0) : Math.abs(value) >= 10 ? value.toFixed(1) : value.toFixed(2)
  return (
    <label className="sfxe-param" title={def.hint ?? def.label}>
      <span>{def.label}</span>
      <input type="range" min={0} max={1000} step={1} value={Math.round(toPos(value) * 1000)} onChange={(event) => onChange(fromPos(Number(event.target.value) / 1000))} />
      <input
        className="sfxe-num"
        type="number"
        value={text}
        step={def.step ?? 0.01}
        min={def.min}
        max={def.max}
        onChange={(event) => {
          const v = Number(event.target.value)
          if (Number.isFinite(v)) onChange(Math.min(def.max, Math.max(def.min, v)))
        }}
      />
      {def.unit ? <em>{def.unit}</em> : <em />}
    </label>
  )
}

function ParamControl({ def, value, onChange }: { def: ParamDef; value: Params[string]; onChange: (value: Params[string]) => void }) {
  if (def.kind === 'choice') {
    return (
      <label className="sfxe-param sfxe-param--choice" title={def.hint ?? def.label}>
        <span>{def.label}</span>
        <select value={String(value)} onChange={(event) => onChange(event.target.value)}>
          {def.choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      </label>
    )
  }
  if (def.kind === 'bool') {
    return (
      <label className="sfxe-param sfxe-param--bool" title={def.hint ?? def.label}>
        <span>{def.label}</span>
        <input type="checkbox" checked={value === true} onChange={(event) => onChange(event.target.checked)} />
      </label>
    )
  }
  if (def.kind === 'text') {
    return (
      <label className="sfxe-param sfxe-param--text" title={def.hint ?? def.label}>
        <span>{def.label}</span>
        <input type="text" value={String(value ?? '')} placeholder={def.hint} onChange={(event) => onChange(event.target.value)} />
      </label>
    )
  }
  return <NumberControl def={def} value={Number(value)} onChange={onChange} />
}

function LayerEditor({
  layer,
  index,
  count,
  onChange,
  onRemove,
  onMove
}: {
  layer: SfxLayer
  index: number
  count: number
  onChange: (layer: SfxLayer) => void
  onRemove: () => void
  onMove: (delta: number) => void
}) {
  const [open, setOpen] = useState(true)
  const model = sfxModel(layer.model)
  const values = useMemo(() => (model ? normalizeParams(model, layer.params) : {}), [model, layer.params])
  // 「只在某些 mode 下有意义」的参数：看这个模型第一个下拉（mode / kind / material）的当前值
  const switchKey = model?.params.find((def) => def.kind === 'choice')?.key
  const switchValue = switchKey ? String(values[switchKey]) : ''
  const setParam = (key: string, value: Params[string]): void => onChange({ ...layer, params: { ...values, [key]: value } })
  return (
    <section className="sfxe-layer">
      <header>
        <button type="button" className="sfxe-fold" onClick={() => setOpen((v) => !v)}>
          {open ? '▾' : '▸'}
        </button>
        <strong>第 {index + 1} 层</strong>
        <select
          value={layer.model}
          title={model?.note}
          onChange={(event) => onChange({ model: event.target.value, params: {}, gain: layer.gain, at: layer.at, pan: layer.pan })}
        >
          {SFX_MODEL_GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <span className="icv-gap" />
        <button type="button" className="btn btn--mini" disabled={index === 0} onClick={() => onMove(-1)} title="上移">
          ↑
        </button>
        <button type="button" className="btn btn--mini" disabled={index === count - 1} onClick={() => onMove(1)} title="下移">
          ↓
        </button>
        <button type="button" className="btn btn--mini" disabled={count <= 1} onClick={onRemove} title="删掉这一层">
          ✕
        </button>
      </header>
      {open && model ? (
        <div className="sfxe-grid">
          <p className="sfxe-note">{model.note}</p>
          <NumberControl def={{ key: 'gain', label: '本层音量', min: -30, max: 12, step: 0.5, default: 0, unit: 'dB' }} value={layer.gain ?? 0} onChange={(gain) => onChange({ ...layer, gain })} />
          <NumberControl def={{ key: 'at', label: '起点', min: 0, max: 10, step: 0.01, default: 0, unit: 's' }} value={layer.at ?? 0} onChange={(at) => onChange({ ...layer, at })} />
          <NumberControl def={{ key: 'pan', label: '左右位置', min: -1, max: 1, step: 0.01, default: 0 }} value={layer.pan ?? 0} onChange={(pan) => onChange({ ...layer, pan })} />
          {model.params
            .filter((def) => !def.only || def.only.includes(switchValue))
            .map((def) => (
              <ParamControl key={def.key} def={def} value={values[def.key]} onChange={(value) => setParam(def.key, value)} />
            ))}
        </div>
      ) : null}
    </section>
  )
}

export function SfxEditor({ draft, volume, onClose, onSave, onPlace }: Props) {
  const [preset, setPreset] = useState<SfxPreset>(() => cloneDraft(draft.preset))
  const [seed, setSeed] = useState<number | undefined>(draft.preset.seed)
  const [info, setInfo] = useState<{ duration: number; peak: number; busy: boolean; error?: string }>({ duration: 0, peak: 0, busy: true })
  const [postOpen, setPostOpen] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const renderId = useRef(0)

  // 换了要编辑的音效（外面点了另一张卡片的「调」）就整份换掉
  useEffect(() => {
    setPreset(cloneDraft(draft.preset))
    setSeed(draft.preset.seed)
  }, [draft])

  const live = useMemo<SfxPreset>(() => ({ ...preset, ...(seed !== undefined ? { seed } : {}) }), [preset, seed])

  useEffect(() => {
    const id = ++renderId.current
    setInfo((prev) => ({ ...prev, busy: true, error: undefined }))
    const timer = window.setTimeout(() => {
      renderSfx(live, {})
        .then((res) => {
          if (id !== renderId.current) return
          setInfo({ duration: res.duration, peak: res.peak, busy: false })
          const canvas = canvasRef.current
          if (canvas) drawPeaks(canvas, peaksOf(res.l, res.r, canvas.width), '#60a5fa')
        })
        .catch((error: unknown) => {
          if (id !== renderId.current) return
          setInfo({ duration: 0, peak: 0, busy: false, error: error instanceof Error ? error.message : String(error) })
        })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [live])

  const play = async (): Promise<void> => {
    await unlockAudio()
    playRender(await renderSfx(live, {}, true), volume)
  }

  const setLayer = (index: number, layer: SfxLayer): void =>
    setPreset((prev) => ({ ...prev, layers: prev.layers.map((item, i) => (i === index ? layer : item)) }))
  const setPost = (key: keyof SfxPost, value: number | boolean | undefined): void =>
    setPreset((prev) => {
      const post: SfxPost = { ...(prev.post ?? {}) }
      if (value === undefined) delete post[key]
      else (post as Record<string, unknown>)[key] = value
      return { ...prev, post }
    })

  const post = preset.post ?? {}

  return (
    <div className="sfxe">
      <div className="sfxe-head">
        <input className="asset-search sfxe-name" value={preset.name} maxLength={40} onChange={(event) => setPreset({ ...preset, name: event.target.value })} title="名字" />
        <select value={preset.category} onChange={(event) => setPreset({ ...preset, category: event.target.value as SfxCategoryId })} title="分类">
          {SFX_PRESET_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <span className="icv-gap" />
        <button type="button" className="btn" onClick={onClose} title="收起生成器">
          收起
        </button>
      </div>
      <div className="sfxe-preview">
        <canvas ref={canvasRef} width={560} height={64} onClick={() => void play()} title="点波形试听" />
        <div className="sfxe-meta">
          <span>{info.error ? `⚠ ${info.error}` : info.busy ? '渲染中…' : `${info.duration.toFixed(2)} s · 峰值 ${(20 * Math.log10(Math.max(1e-6, info.peak))).toFixed(1)} dB`}</span>
          <span>seed {seed ?? '默认'}</span>
        </div>
        <div className="sfxe-actions">
          <button type="button" className="btn btn--primary" onClick={() => void play()}>
            ▶ 试听
          </button>
          <button type="button" className="btn" onClick={() => setSeed(freshSeed())} title="参数不变，换一版随机（雨点、火星、颗粒的分布都会变）">
            🎲 换一版
          </button>
          <button type="button" className="btn" onClick={() => onPlace(live, seed)} title="放到时间线的播放头位置">
            放到播放头
          </button>
          <button type="button" className="btn" onClick={() => onSave(live, 'new')}>
            存为我的音效
          </button>
          {draft.mineId ? (
            <button type="button" className="btn" onClick={() => onSave({ ...live, id: draft.mineId! }, 'update')}>
              覆盖原来那条
            </button>
          ) : null}
        </div>
      </div>
      <div className="sfxe-body">
        {preset.layers.map((layer, index) => (
          <LayerEditor
            key={index}
            layer={layer}
            index={index}
            count={preset.layers.length}
            onChange={(next) => setLayer(index, next)}
            onRemove={() => setPreset((prev) => ({ ...prev, layers: prev.layers.filter((_, i) => i !== index) }))}
            onMove={(delta) =>
              setPreset((prev) => {
                const layers = [...prev.layers]
                const target = index + delta
                if (target < 0 || target >= layers.length) return prev
                  ;[layers[index], layers[target]] = [layers[target], layers[index]]
                return { ...prev, layers }
              })
            }
          />
        ))}
        <button
          type="button"
          className="btn sfxe-add"
          disabled={preset.layers.length >= 8}
          onClick={() => setPreset((prev) => ({ ...prev, layers: [...prev.layers, { model: 'impact', params: {} }] }))}
        >
          ＋ 叠一层
        </button>
        <section className="sfxe-layer">
          <header>
            <button type="button" className="sfxe-fold" onClick={() => setPostOpen((v) => !v)}>
              {postOpen ? '▾' : '▸'}
            </button>
            <strong>整体后期</strong>
            <em className="sfxe-sub">音高、滤波、饱和、宽度、横移、混响、驶过</em>
          </header>
          {postOpen ? (
            <div className="sfxe-grid">
              <label className="sfxe-param sfxe-param--bool">
                <span>倒放</span>
                <input type="checkbox" checked={post.reverse === true} onChange={(event) => setPost('reverse', event.target.checked || undefined)} />
              </label>
              {POST_NUMBERS.map((item) => (
                <NumberControl
                  key={item.key}
                  def={{ key: item.key, label: item.label, min: item.min, max: item.max, step: item.step, default: item.def, unit: item.unit }}
                  value={typeof post[item.key] === 'number' ? (post[item.key] as number) : item.def}
                  onChange={(value) => setPost(item.key, value === item.def && item.key !== 'room' ? undefined : value)}
                />
              ))}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}

/** 从一个模型新建一条音效（生成器里「新建」用） */
export function blankPreset(modelId: string): SfxPreset {
  const model = sfxModel(modelId)
  return {
    id: `draft-${modelId}`,
    name: model ? `新${model.label}` : '新音效',
    category: 'mood',
    layers: [{ model: modelId, params: {} }]
  }
}
