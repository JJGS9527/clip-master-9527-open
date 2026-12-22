import { useState } from 'react'
import { animDurationSec, animFrameStarts, type AnimCameraKey } from '@kb/preview-engine'
import { useAnimStudio } from '../../store/animStudioStore'
import { useEditor } from '../../store'
import { animTimelineStart, autoBlink, autoLipsync, clearTracks, layoutStoryboard, readScript, setCamera } from '../../lib/animPerform'
import { ColorInput } from '../ColorInput'

/** 自动表演：按配音对口型、自动眨眼（写进表演轨，和帧无关） */
function PerformSection() {
  const doc = useAnimStudio((s) => s.doc)
  const [range, setRange] = useState(() => {
    const start = animTimelineStart(useAnimStudio.getState().doc).sec
    return { from: Math.round(start * 100) / 100, to: Math.round((start + Math.max(1, animDurationSec(useAnimStudio.getState().doc))) * 100) / 100 }
  })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const mouth = doc.tracks.find((t) => t.kind === 'mouth')
  const blink = doc.tracks.find((t) => t.kind === 'blink')
  return (
    <>
      <div className="ans-settings__sec">自动表演（表演轨和帧无关：停住的画嘴照样动、眼睛照样眨）</div>
      <label title="读剪辑时间线上这段口播的字级时间戳（语音识别）和音量，给嘴部件排口型；动画放上时间线时默认放回这一秒">
        对口型 时间线
        <input type="number" step={0.1} min={0} value={range.from} onChange={(e) => setRange({ ...range, from: Number(e.target.value) || 0 })} />
        到
        <input type="number" step={0.1} min={0} value={range.to} onChange={(e) => setRange({ ...range, to: Number(e.target.value) || 0 })} />
        秒
        <button
          type="button"
          className="btn btn--mini"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void autoLipsync({ fromSec: range.from, toSec: range.to })
              .then((r) => setMsg(r.message))
              .finally(() => setBusy(false))
          }}
        >
          {busy ? '分析中…' : '按配音对口型'}
        </button>
      </label>
      <label>
        <button
          type="button"
          className="btn btn--mini"
          title="把这段时间里的字幕（没有字幕就用口播转写的句子）一句一张画铺成帧：停拍 = 这句话的长度，帧上写着台词；每张先复制当前帧的内容"
          onClick={() => {
            const script = readScript(range.from, range.to)
            if (!script.lines.length) {
              setMsg('这段时间里没有字幕，口播也还没做语音识别')
              return
            }
            const st = useAnimStudio.getState()
            const drawn = st.doc.frames.some((f) => Object.values(f.cels).some((items) => items.length))
            if (drawn && !window.confirm(`按字幕铺 ${script.lines.length} 张画会换掉现在的 ${st.doc.frames.length} 帧（每张先复制当前帧的内容，可以撤销）。继续吗？`)) return
            const r = layoutStoryboard(
              script.lines.map((l) => ({ fromSec: l.fromSec, toSec: l.toSec, note: l.text })),
              { template: st.frame, replace: true }
            )
            setMsg(r.ok ? `按${script.source}铺了 ${r.count} 张画（时间线 ${r.t0.toFixed(1)}–${r.t1.toFixed(1)} 秒）` : r.message)
          }}
        >
          按字幕铺帧
        </button>
        <button type="button" className="btn btn--mini" onClick={() => setMsg(autoBlink({}).message)}>
          自动眨眼
        </button>
        <button type="button" className="btn btn--mini" disabled={!mouth} onClick={() => setMsg(clearTracks('mouth') ? '口型轨清掉了' : '')}>
          清除口型
        </button>
        <button type="button" className="btn btn--mini" disabled={!blink} onClick={() => setMsg(clearTracks('blink') ? '眨眼轨清掉了' : '')}>
          清除眨眼
        </button>
        <span className="ans-settings__hint">
          {mouth ? `口型 ${mouth.keys.length} 个关键点${doc.audio?.path === 'timeline' ? `（对的是时间线 ${doc.audio.offsetSec} 秒起）` : ''}` : '还没对口型'}
          {blink ? ` · 眨眼 ${blink.keys.filter((k) => k.v).length} 个关键点` : ''}
        </span>
      </label>
      {msg ? <div className="ans-settings__hint">{msg}</div> : null}
    </>
  )
}

/** 镜头关键帧：第几秒画面中心对准哪、推近几倍（只在播放和成片里生效） */
function CameraSection() {
  const doc = useAnimStudio((s) => s.doc)
  const frame = useAnimStudio((s) => s.frame)
  const keys = doc.camera
  const update = (i: number, patch: Partial<AnimCameraKey>): void => setCamera(keys.map((k, j) => (j === i ? { ...k, ...patch } : k)))
  const num = (v: string, fallback: number): number => (Number.isFinite(Number(v)) && v.trim() !== '' ? Number(v) : fallback)
  return (
    <>
      <div className="ans-settings__sec">镜头（推拉摇移，播放和成片里生效）</div>
      {keys.map((k, i) => (
        <label key={`${k.tick}-${i}`} className="ans-settings__cam">
          <input type="number" step={0.1} min={0} defaultValue={Number((k.tick / doc.fps).toFixed(2))} title="第几秒" onBlur={(e) => update(i, { tick: Math.max(0, Math.round(num(e.target.value, k.tick / doc.fps) * doc.fps)) })} />
          秒 对准
          <input type="number" defaultValue={Math.round(k.x)} title="画面中心对准的 x" onBlur={(e) => update(i, { x: num(e.target.value, k.x) })} />
          <input type="number" defaultValue={Math.round(k.y)} title="画面中心对准的 y" onBlur={(e) => update(i, { y: num(e.target.value, k.y) })} />
          ×
          <input type="number" step={0.05} min={0.1} defaultValue={k.zoom} title="推近倍数（1 = 不推）" onBlur={(e) => update(i, { zoom: Math.max(0.1, num(e.target.value, k.zoom)) })} />
          <select value={k.ease ?? 'ease'} onChange={(e) => update(i, { ease: e.target.value as AnimCameraKey['ease'] })} title="到下一个关键帧怎么过渡">
            <option value="ease">缓入缓出</option>
            <option value="linear">匀速</option>
            <option value="hold">停住再切</option>
          </select>
          <button type="button" className="btn btn--mini" onClick={() => setCamera(keys.filter((_, j) => j !== i))}>
            ×
          </button>
        </label>
      ))}
      <label>
        <button
          type="button"
          className="btn btn--mini"
          onClick={() => {
            const tick = animFrameStarts(doc)[frame] ?? 0
            const prev = [...keys].reverse().find((k) => k.tick <= tick)
            const key: AnimCameraKey = { tick, x: prev?.x ?? doc.width / 2, y: prev?.y ?? doc.height / 2, zoom: prev ? Math.round(prev.zoom * 100) / 100 : 1, ease: 'ease' }
            setCamera([...keys.filter((k) => k.tick !== tick), key])
          }}
        >
          在当前帧加镜头关键帧
        </button>
        {keys.length ? (
          <button type="button" className="btn btn--mini" onClick={() => setCamera([])}>
            清除镜头
          </button>
        ) : (
          <span className="ans-settings__hint">没有关键帧 = 镜头不动</span>
        )}
      </label>
    </>
  )
}

const FPS_CHOICES = [8, 12, 15, 24, 25, 30]

/** 动画设置浮层：画布尺寸、帧率、底色、循环、活线（线条轻抖） */
export function AnimSettings({ onClose }: { onClose: () => void }) {
  const doc = useAnimStudio((s) => s.doc)
  const patchDoc = useAnimStudio((s) => s.patchDoc)
  const resizeDoc = useAnimStudio((s) => s.resizeDoc)
  const project = useEditor((s) => s.project)
  const [w, setW] = useState(doc.width)
  const [h, setH] = useState(doc.height)
  const [scale, setScale] = useState(true)
  const presets: Array<[string, number, number]> = [
    ['跟随工程', ...((): [number, number] => {
      const pw = Math.max(1, project.width)
      const ph = Math.max(1, project.height)
      return pw >= ph ? [1920, Math.round((1920 * ph) / pw / 2) * 2] : [Math.round((1920 * pw) / ph / 2) * 2, 1920]
    })()],
    ['横屏 1920×1080', 1920, 1080],
    ['竖屏 1080×1920', 1080, 1920],
    ['方形 1080×1080', 1080, 1080],
    ['小 1280×720', 1280, 720]
  ]
  return (
    <div className="ans-settings" onPointerDown={(e) => e.stopPropagation()}>
      <div className="ans-settings__head">
        <b>动画设置</b>
        <span className="icv-gap" />
        <button type="button" className="btn btn--mini" onClick={onClose}>
          收起
        </button>
      </div>
      <label>
        画布
        <input type="number" min={64} max={4096} value={w} onChange={(e) => setW(Number(e.target.value) || doc.width)} />×
        <input type="number" min={64} max={4096} value={h} onChange={(e) => setH(Number(e.target.value) || doc.height)} />
        <select
          value=""
          onChange={(e) => {
            const p = presets.find((item) => item[0] === e.target.value)
            if (p) {
              setW(p[1])
              setH(p[2])
            }
          }}
        >
          <option value="">预设…</option>
          {presets.map((p) => (
            <option key={p[0]} value={p[0]}>
              {p[0]}（{p[1]}×{p[2]}）
            </option>
          ))}
        </select>
      </label>
      <label title="勾上：已经画的内容跟着等比缩放、居中；不勾：内容坐标不变（相当于裁切 / 扩展画布）">
        <input type="checkbox" checked={scale} onChange={(e) => setScale(e.target.checked)} /> 内容跟着缩放
        <button type="button" className="btn btn--mini" disabled={w === doc.width && h === doc.height} onClick={() => resizeDoc(w, h, scale)}>
          应用尺寸
        </button>
      </label>
      <label>
        帧率
        <select value={doc.fps} onChange={(e) => patchDoc({ fps: Number(e.target.value) })}>
          {(FPS_CHOICES.includes(doc.fps) ? FPS_CHOICES : [...FPS_CHOICES, doc.fps].sort((a, b) => a - b)).map((f) => (
            <option key={f} value={f}>
              {f} fps
            </option>
          ))}
        </select>
        <span className="ans-settings__hint">讲故事动画常用 24（一拍二 = 每秒 12 张画）</span>
      </label>
      <label>
        底色
        <input type="checkbox" checked={!doc.bg} onChange={(e) => patchDoc({ bg: e.target.checked ? '' : '#ffffff' })} /> 透明（叠在视频上）
        {doc.bg ? <ColorInput value={/^#[0-9a-f]{6}$/i.test(doc.bg) ? doc.bg : '#ffffff'} onChange={(bg) => patchDoc({ bg })} /> : null}
      </label>
      <label>
        <input type="checkbox" checked={doc.loop} onChange={(e) => patchDoc({ loop: e.target.checked })} /> 片段比动画长时循环（不勾 = 停在最后一帧）
      </label>
      <label title="线条按设定的频率轻轻抖动（手绘动画的「活线」），停帧时画面也是活的；只在播放和成片里出现">
        活线
        <input type="range" min={0} max={6} step={0.25} value={doc.boil.amp} onChange={(e) => patchDoc({ boil: { ...doc.boil, amp: Number(e.target.value) } })} />
        <b>{doc.boil.amp ? `${doc.boil.amp} 像素` : '关'}</b>
        <select value={doc.boil.fps} onChange={(e) => patchDoc({ boil: { ...doc.boil, fps: Number(e.target.value) } })} disabled={!doc.boil.amp}>
          {[4, 6, 8, 12].map((f) => (
            <option key={f} value={f}>
              每秒抖 {f} 次
            </option>
          ))}
        </select>
      </label>
      <PerformSection />
      <CameraSection />
    </div>
  )
}
