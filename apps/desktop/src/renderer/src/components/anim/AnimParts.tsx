import { memo, useEffect, useRef, useState } from 'react'
import {
  ANIM_BUILTIN_CHARACTERS,
  animCelItems,
  animUnionBounds,
  paintAnimFrame,
  registeredAnimDocs,
  type AnimDoc,
  type AnimPart,
  type AnimPartVariant
} from '@kb/preview-engine'
import { useAnimStudio } from '../../store/animStudioStore'

/** 部件变体的小缩略图（红点 = 部件原点） */
const PartThumb = memo(function PartThumb({ parts, part, variant, size }: { parts: AnimPart[]; part: AnimPart; variant: AnimPartVariant; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(size * dpr)
    canvas.height = Math.round(size * dpr)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const stub = { parts } as AnimDoc
    const b = animUnionBounds(stub, variant.items) ?? [-10, -10, 10, 10]
    const x0 = Math.min(b[0], 0)
    const y0 = Math.min(b[1], 0)
    const x1 = Math.max(b[2], 0)
    const y1 = Math.max(b[3], 0)
    const s = Math.min((size * dpr - 6) / Math.max(1, x1 - x0), (size * dpr - 6) / Math.max(1, y1 - y0), 3 * dpr)
    const box = (size * dpr) / s
    const temp = {
      schema: 1,
      id: 'thumb',
      name: '',
      width: box,
      height: box,
      fps: 24,
      bg: '',
      loop: true,
      parts,
      characters: [],
      boil: { amp: 0, fps: 8 },
      camera: [],
      tracks: [],
      layers: [{ id: 'L', name: 'L', visible: true, locked: false, opacity: 1, shared: true, items: [{ t: 'i', id: 'x', part: part.id, x: box / 2 - (x0 + x1) / 2, y: box / 2 - (y0 + y1) / 2, v: variant.name }] }],
      frames: [{ id: 'F', hold: 1, cels: {} }]
    } as AnimDoc
    ctx.setTransform(s, 0, 0, s, 0, 0)
    paintAnimFrame(ctx, temp, 0, { noBg: true })
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#e5484d'
    ctx.beginPath()
    ctx.arc((box / 2 - (x0 + x1) / 2) * s, (box / 2 - (y0 + y1) / 2) * s, 2 * dpr, 0, Math.PI * 2)
    ctx.fill()
  }, [parts, part, variant, size])
  return <canvas ref={ref} className="ans-part__thumb" style={{ width: size, height: size }} />
})

type Anchor = 'center' | 'bottom' | 'top' | 'left' | 'right'
const ANCHORS: Array<{ id: Anchor; label: string }> = [
  { id: 'center', label: '中心' },
  { id: 'top', label: '顶边中点（脖子 / 手腕在上面）' },
  { id: 'bottom', label: '底边中点（站在地上的东西）' },
  { id: 'left', label: '左边中点' },
  { id: 'right', label: '右边中点' }
]

/**
 * 部件 / 角色面板：选中几笔「存为部件」（可以作为已有部件的新变体：嘴型、眼睛、手势），
 * 点缩略图把部件放进当前帧；导入内置原创角色或别的动画里的部件，「摆进来」一次放出整个角色。
 */
export function AnimParts() {
  const doc = useAnimStudio((s) => s.doc)
  const frame = useAnimStudio((s) => s.frame)
  const selection = useAnimStudio((s) => s.selection)
  const layerId = useAnimStudio((s) => s.layerId)
  const [open, setOpen] = useState<string | null>(null)
  const [form, setForm] = useState<{ target: string; name: string; variant: string; anchor: Anchor } | null>(null)
  const sel = selection && selection.frame === frame ? selection : null
  const st = (): ReturnType<typeof useAnimStudio.getState> => useAnimStudio.getState()

  const importable = [
    ...ANIM_BUILTIN_CHARACTERS.map((c) => ({ value: `builtin:${c.id}`, label: `内置角色：${c.name}` })),
    ...registeredAnimDocs()
      .filter((d) => d.id !== doc.id && d.parts.length)
      .map((d) => ({ value: d.id, label: `${d.name}（${d.parts.length} 个部件）` }))
  ]

  const doImport = (value: string): void => {
    let src: Parameters<ReturnType<typeof useAnimStudio.getState>['importParts']>[0] | null = null
    if (value.startsWith('builtin:')) {
      const pack = ANIM_BUILTIN_CHARACTERS.find((c) => `builtin:${c.id}` === value)
      if (pack) src = { parts: pack.parts, characters: [pack.character] }
    } else {
      const other = registeredAnimDocs().find((d) => d.id === value)
      if (other) src = { parts: other.parts, characters: other.characters }
    }
    if (!src) return
    const r = st().importParts(src)
    st().setStatus(`导入了 ${r.added} 个部件、${r.characters} 个角色${r.skipped ? `（${r.skipped} 个已经有了）` : ''}`)
  }

  const save = (): void => {
    if (!form || !sel) return
    const layer = doc.layers.find((l) => l.id === sel.layerId)
    if (!layer) return
    const ids = new Set(sel.ids)
    const b = animUnionBounds(doc, animCelItems(doc, sel.frame, layer).filter((i) => ids.has(i.id)))
    if (!b) return
    const cx = (b[0] + b[2]) / 2
    const cy = (b[1] + b[3]) / 2
    const anchor: [number, number] =
      form.anchor === 'top' ? [cx, b[1]] : form.anchor === 'bottom' ? [cx, b[3]] : form.anchor === 'left' ? [b[0], cy] : form.anchor === 'right' ? [b[2], cy] : [cx, cy]
    const r = st().savePart({
      ids: sel.ids,
      frame: sel.frame,
      layerId: sel.layerId,
      ...(form.target ? { part: form.target } : { name: form.name }),
      variant: form.variant,
      anchor
    })
    st().setStatus(r.message)
    if (r.ok) {
      setForm(null)
      if (r.partId) setOpen(r.partId)
    }
  }

  const place = (part: AnimPart, variant: AnimPartVariant): void => {
    const r = st().placePart({ part: part.id, variant: variant.name, x: doc.width / 2, y: doc.height / 2, layerId })
    st().setStatus(r.ok ? `${r.message}（放在画面中间，用选择工具拖到要的位置）` : r.message)
  }

  return (
    <section className="ans-parts">
      <div className="ans-side__head">
        <span>部件</span>
        <span className="icv-gap" />
        <button
          type="button"
          className="btn btn--mini"
          disabled={!sel}
          title={sel ? '把选中的几笔存成部件（或已有部件的一个新变体）' : '先用选择工具选中要存的几笔'}
          onClick={() => setForm({ target: '', name: '', variant: '', anchor: 'center' })}
        >
          存为部件
        </button>
        <select
          className="ans-parts__import"
          value=""
          onChange={(e) => {
            if (e.target.value) doImport(e.target.value)
          }}
          title="导入内置原创角色，或别的动画里的部件"
        >
          <option value="">导入…</option>
          {importable.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
      {form && sel ? (
        <div className="ans-parts__form">
          <label>
            存到
            <select value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })}>
              <option value="">新部件</option>
              {doc.parts.map((p) => (
                <option key={p.id} value={p.id}>
                  给「{p.name}」加变体
                </option>
              ))}
            </select>
          </label>
          {form.target ? null : (
            <label>
              名字 <input value={form.name} placeholder="嘴 / 右手 / 水杯…" onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
          )}
          <label>
            变体 <input value={form.variant} placeholder="默认 / A / O / closed…" onChange={(e) => setForm({ ...form, variant: e.target.value })} />
          </label>
          <label title="部件的原点：旋转、缩放都绕它；同一部件的各个变体要对齐同一个原点">
            原点
            <select value={form.anchor} onChange={(e) => setForm({ ...form, anchor: e.target.value as Anchor })}>
              {ANCHORS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <div className="ans-parts__form-actions">
            <button type="button" className="btn btn--mini btn--primary" onClick={save}>
              存
            </button>
            <button type="button" className="btn btn--mini" onClick={() => setForm(null)}>
              取消
            </button>
          </div>
        </div>
      ) : null}
      <div className="ans-parts__list">
        {doc.characters.map((c) => (
          <div key={c.id} className="ans-part ans-part--char">
            <span className="ans-part__name" title={c.note}>
              角色「{c.name}」
            </span>
            <em>{new Set(c.rig.map((s) => s.g)).size} 个部位</em>
            <button
              type="button"
              className="btn btn--mini"
              title="按默认站姿把整个角色放进当前帧（之后按「角色名·部位」分组做动作）"
              onClick={() => {
                const r = st().placeCharacter({ character: c.id, x: doc.width / 2, y: doc.height * 0.42, scale: Math.min(1.2, doc.height / 1080), layerId })
                st().setStatus(r.message)
              }}
            >
              摆进来
            </button>
          </div>
        ))}
        {doc.parts.map((p) => (
          <div key={p.id} className="ans-part">
            <div className="ans-part__row" onClick={() => setOpen(open === p.id ? null : p.id)}>
              <PartThumb parts={doc.parts} part={p} variant={p.variants[0]} size={30} />
              <span className="ans-part__name">{p.name}</span>
              <em>{p.variants.length > 1 ? `${p.variants.length} 个变体` : ''}</em>
              <button
                type="button"
                className="btn btn--mini"
                title="删除这个部件（画里用到它的地方一起删，可以撤销）"
                onClick={(e) => {
                  e.stopPropagation()
                  if (!window.confirm(`删除部件「${p.name}」？画里用到它的地方会一起删掉（可以撤销）。`)) return
                  st().setStatus(st().deletePart(p.id).message)
                }}
              >
                ×
              </button>
            </div>
            {open === p.id ? (
              <div className="ans-part__variants">
                {p.variants.map((v) => (
                  <button key={v.id} type="button" className="ans-part__variant" title={`把「${p.name} · ${v.name}」放进当前帧`} onClick={() => place(p, v)}>
                    <PartThumb parts={doc.parts} part={p} variant={v} size={44} />
                    <span>{v.name}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ))}
        {!doc.parts.length && !doc.characters.length ? <div className="ans-parts__empty">还没有部件：选中几笔点「存为部件」，或者「导入…」内置角色</div> : null}
      </div>
    </section>
  )
}
