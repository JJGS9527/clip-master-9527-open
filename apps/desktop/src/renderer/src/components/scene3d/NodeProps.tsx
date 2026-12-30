import { matteSignature } from '../../../../shared/matting'
import { useSettings as useMattingSettings } from '../../store/settingsStore'
import {
  BLEND_MODES,
  CAMERA_TRACK_DEFAULTS,
  CHARACTER_EMOTIONS,
  XIAOJU_EMOTIONS,
  XIAOJU_MOVES,
  parseRigCues,
  LAYER_DEFAULTS,
  boolOf,
  colorOf,
  curveSpecAt,
  curveToFree,
  decodeMaskPath,
  effectFontOptions,
  encodeCurvePoints,
  encodeMaskPath,
  fontOptions,
  layerParamKey,
  layerTracks,
  decodeTrack,
  maskKeyOf,
  maskShapeAt,
  maskShapeKindOf,
  modelAsset,
  modelError,
  modelPart,
  numAt,
  onScene3dAssetsChanged,
  reloadModelAsset,
  scene3dAssetsVersion,
  strOf,
  textSplitUnitsOf,
  trackStats,
  type Vec3
} from '@kb/preview-engine'
import type { Scene3d, Scene3dNode } from '@kb/project-schema'
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore, type JSX, type PointerEvent as ReactPointerEvent } from 'react'
import { beginDraft, cancelDraft, commitDraft, editGraph, updateDraft } from '../../lib/scene3dActions'
import { applyFileMaterial, prepareModelFile } from '../../lib/scene3dModel'
import { planCharacterMouth } from '../../lib/characterLipsync'
import {
  autoWireCameraTrackWithStatus,
  cameraTrackAlignOf,
  cameraTrackKey,
  cameraTrackModeLabel,
  cameraTrackOf,
  cameraTrackStale,
  cancelCameraTrack,
  clearCameraTrack,
  clearTrackGround,
  clearTrackUserPoints,
  colmapEngineKind,
  colmapEngineMb,
  downloadColmapEngine,
  refreshColmapEngine,
  startCameraTrack,
  useCameraTrackJobs,
  useColmapEngine
} from '../../lib/scene3dCameraTrack'
import {
  boolValue,
  cameraTrackWiring,
  categoryColor,
  CATEGORIES,
  clampParam,
  clearKeys,
  colorDefault,
  connect,
  isAnimated,
  keysOf,
  layerParamDefs,
  layersOf,
  linkInto,
  mergeToLayers,
  moveLayer,
  nodeDef,
  nodeLabel,
  numberDefault,
  numberValue,
  removeLayer,
  renameNode,
  roundTo,
  selectValue,
  isXiaoju,
  setCharacterEmotion,
  setParam,
  setTimeSpan,
  shownNumber,
  storedNumber,
  TIMED_TYPES,
  timeSpanOf,
  toggleKeyAt,
  groupPorts,
  ungroup,
  wireSplitToCurve,
  wrapTargetOf,
  writeNumber,
  type ColorParam,
  type FileParam,
  type FontParam,
  type ModelPartParam,
  type ModelTextureParam,
  type NumberParam,
  type ParamDef,
  type SizeCtx,
  type TextParam
} from '../../lib/scene3dGraph'
import {
  cancelFootageJob,
  clearMatte,
  clearMattePrompt,
  clearPlanarTrack,
  footageClipOf,
  footageJobKey,
  hasMattePrompt,
  mattePromptKey,
  mattePromptOf,
  planarRegionOf,
  rotoCoverageProblem,
  rotoOf,
  startAiMatte,
  startCustomMatteTrack,
  startPlanarTrack,
  useCustomMatteSync,
  useFootageJobs,
  type FootageJobStatus
} from '../../lib/scene3dFootage'
import { downloadSamModel, SAM_DOWNLOAD_MB, useSamModel } from '../../lib/cv/samClient'
import { useEditor } from '../../store'
import { useScene3d } from '../../store/scene3dStore'
import { ColorInput } from '../ColorInput'
import { useScene3dCtx, useScene3dStatic } from './context'

function formatNumber(value: number, def: NumberParam): string {
  const text = String(roundTo(value, def.decimals))
  return def.unit ? `${text}${def.unit === '%' || def.unit === '°' ? '' : ' '}${def.unit}` : text
}

/** 参数现在是不是默认值（↺ 按钮亮不亮）：数字有关键帧时看这一帧的值 */
function isDefault(node: Scene3dNode, def: ParamDef, size: SizeCtx, frame: number): boolean {
  if (def.kind === 'track') return true
  const raw = node.params?.[def.key]
  if (raw === undefined) return true
  if (def.kind === 'modelPart' || def.kind === 'modelTexture') return false
  if (def.kind === 'number') {
    const fallback = numberDefault(def, node, size, frame)
    const now = numberValue(def, node, size, frame)
    return Math.abs(now - fallback) < 0.5 * 10 ** -def.decimals
  }
  if (def.kind === 'color') return raw === colorDefault(def, node)
  return raw === def.default
}

/**
 * 恢复默认（Alt+点参数名 / 数值，或点 ↺）。
 * 数字打了关键帧：只把这一帧的值设回默认（记一个关键帧，和剪辑页属性面板的 ↺ 一样不动其它关键帧）；
 * 没打关键帧：去掉这个参数，回到默认（摄像机位置 Y 这种跟着画面尺寸算的默认值也就跟着算）。
 */
function resetParam(timelineId: string, node: Scene3dNode, def: ParamDef, size: SizeCtx, frame: number): void {
  if (def.kind === 'track' || isDefault(node, def, size, frame)) return
  const label = `${nodeLabel(node)} 的${def.label}恢复默认`
  if (def.kind === 'number' && isAnimated(node.params?.[def.key])) {
    const fallback = clampParam(def, numberDefault(def, node, size, frame))
    editGraph(timelineId, label, (g) => writeNumber(g, node.id, def.key, fallback, frame, false))
    return
  }
  editGraph(timelineId, label, (g) => setParam(g, node.id, def.key, undefined))
}

/** 参数名：Alt+点 = 恢复默认 */
function ParamLabel({ node, def }: { node: Scene3dNode; def: ParamDef }) {
  const { timelineId, size } = useScene3dStatic()
  return (
    <span
      className="s3d-prop-label"
      title={def.kind === 'track' ? def.label : `${def.label}（Alt+点击：恢复默认）`}
      onClick={(event) => {
        if (!event.altKey) return
        event.preventDefault()
        resetParam(timelineId, node, def, size, useScene3d.getState().frame)
      }}
    >
      {def.label}
    </span>
  )
}

/**
 * 这个参数在不同帧上显示的值会不会不一样：数字打了关键帧，或者默认值跟着帧变（摄像机默认距离跟着变焦走，
 * 这种默认值函数带第三个参数 frame）。开关、选项、颜色、没打关键帧的数字都和帧无关。
 */
function frameDependent(node: Scene3dNode, def: ParamDef): boolean {
  if (def.kind !== 'number') return false
  if (isAnimated(node.params?.[def.key])) return true
  const fallback = def.default
  return typeof fallback === 'function' && (fallback.length >= 3 || fallback.length === 0)
}

/**
 * 参数行显示用的帧号：值跟帧有关的行才订阅帧号，其余的行固定给 0 ——
 * 播放时帧号每帧都变，原来属性面板里每一行（水果角色五六十行）每帧都整体重渲染一遍。
 * 点按钮、拖数值写进工程时用的帧号一律现读（useScene3d.getState().frame），不用这个。
 */
function useRowFrame(node: Scene3dNode, def: ParamDef): number {
  const dependent = frameDependent(node, def)
  return useScene3d((s) => (dependent ? s.frame : 0))
}

/** 写进工程时用的帧号：现读，不跟着渲染走 */
const liveFrame = (): number => useScene3d.getState().frame

/** ↺ 恢复默认；不是默认值时才亮 */
function ResetButton({ node, def }: { node: Scene3dNode; def: ParamDef }) {
  const { timelineId, size } = useScene3dStatic()
  const frame = useRowFrame(node, def)
  if (def.kind === 'track') return <span className="s3d-reset-gap" />
  const clean = isDefault(node, def, size, frame)
  const animated = def.kind === 'number' && isAnimated(node.params?.[def.key])
  return (
    <button
      type="button"
      className="s3d-reset"
      disabled={clean}
      title={clean ? '已经是默认值' : animated ? '恢复默认：在这一帧把值设回默认（记一个关键帧，别的关键帧不动）' : '恢复默认（也可以 Alt+点参数名或数值）'}
      onClick={() => resetParam(timelineId, node, def, size, liveFrame())}
    >
      ↺
    </button>
  )
}

/**
 * 数字输入：左右拖动改值（Shift 慢、Ctrl 快），点一下直接打字。
 * 拖动只改草稿（3D 页里实时看效果），松手写进工程算一步撤销。
 */
function NumberField({
  value,
  def,
  onScrubStart,
  onScrub,
  onScrubEnd,
  onType,
  onReset
}: {
  value: number
  def: NumberParam
  onScrubStart: () => boolean
  onScrub: (value: number) => void
  onScrubEnd: (commit: boolean) => void
  onType: (value: number) => void
  /** Alt+点：恢复默认 */
  onReset: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const drag = useRef<{ x: number; start: number; active: boolean } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  if (editing) {
    const done = (commit: boolean): void => {
      setEditing(false)
      if (!commit) return
      const parsed = Number.parseFloat(text)
      if (Number.isFinite(parsed)) onType(parsed)
    }
    return (
      <input
        ref={inputRef}
        className="s3d-num editing"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={() => done(true)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') done(true)
          else if (event.key === 'Escape') done(false)
          else return
          event.preventDefault()
          event.stopPropagation()
        }}
      />
    )
  }
  /**
   * 拖动在 window 上跟（不靠 setPointerCapture）：鼠标拖出这个小格子、或者拖动中整块面板重画时都不会断。
   * 回调按按下那一刻的取（拖动中节点、参数、帧号都不变）。
   */
  const onDown = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    if (event.altKey) {
      onReset()
      return
    }
    const d = { x: event.clientX, start: value, active: false }
    drag.current = d
    const startValue = value
    const move = (e: PointerEvent): void => {
      const dx = e.clientX - d.x
      if (!d.active) {
        if (Math.abs(dx) < 3) return
        if (!onScrubStart()) {
          stop()
          return
        }
        d.active = true
      }
      const speed = e.shiftKey ? 0.1 : e.ctrlKey ? 10 : 1
      onScrub(clampParam(def, d.start + dx * def.step * speed))
    }
    const up = (): void => {
      stop()
      if (d.active) {
        onScrubEnd(true)
        return
      }
      setText(String(roundTo(startValue, def.decimals)))
      setEditing(true)
    }
    const cancel = (): void => {
      stop()
      if (d.active) onScrubEnd(false)
    }
    const stop = (): void => {
      drag.current = null
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
  }
  return (
    <div className="s3d-num" title="左右拖动改值（Shift 慢、Ctrl 快），点一下直接输入，Alt+点恢复默认" onPointerDown={onDown}>
      {formatNumber(value, def)}
    </div>
  )
}

/** 跳到这个参数的上一个 / 下一个关键帧（和 AE 参数旁边的 ◀ ▶ 一样） */
function jumpTo(frame: number): void {
  const ui = useScene3d.getState()
  if (ui.playing) ui.setPlaying(false)
  ui.setFrame(frame)
}

function NumberRow({ node, def }: { node: Scene3dNode; def: NumberParam }) {
  const { timelineId, size } = useScene3dStatic()
  // 没打关键帧、默认值也不跟着帧变的行不订阅帧号（播放时不跟着每帧重渲染），见 useRowFrame
  const frame = useRowFrame(node, def)
  // 输入框里拖 / 打的是显示的值（按 Blender 轴向，可能是存的值取反），写进工程前换回存的值
  const stored = numberValue(def, node, size, frame)
  const value = shownNumber(def, stored)
  const keys = keysOf(node, def.key)
  const atKey = keys.some((key) => key.frame === frame)
  const prev = [...keys].reverse().find((key) => key.frame < frame)
  const next = keys.find((key) => key.frame > frame)
  const label = `调整 ${nodeLabel(node)} 的${def.label}`
  const write = (to: number) => (g: Parameters<typeof writeNumber>[0]) =>
    writeNumber(g, node.id, def.key, storedNumber(def, to), liveFrame(), !def.noKeys && useScene3d.getState().autoKey)
  const field = (
    <NumberField
      value={value}
      def={def}
      onScrubStart={() => Boolean(beginDraft(timelineId))}
      onScrub={(to) => updateDraft(write(to))}
      onScrubEnd={(commit) => (commit ? commitDraft(label) : cancelDraft())}
      onType={(to) => editGraph(timelineId, label, write(clampParam(def, to)))}
      onReset={() => resetParam(timelineId, node, def, size, liveFrame())}
    />
  )
  if (def.noKeys) {
    return (
      <div className="s3d-prop-row">
        <ParamLabel node={node} def={def} />
        {field}
        <RowTail node={node} def={def} />
      </div>
    )
  }
  return (
    <div className="s3d-prop-row">
      <ParamLabel node={node} def={def} />
      {field}
      <span className="s3d-keynav">
        <button
          type="button"
          className="s3d-keynav-btn"
          disabled={!prev}
          title={prev ? `上一个关键帧（第 ${prev.frame} 帧）` : '前面没有关键帧'}
          onClick={() => prev && jumpTo(prev.frame)}
        >
          ◀
        </button>
        <button
          type="button"
          className={`s3d-key${keys.length ? ' has' : ''}${atKey ? ' at' : ''}`}
          title={
            keys.length
              ? atKey
                ? '这一帧有关键帧：点一下删掉它（右键 = 删掉这个参数的全部关键帧）'
                : `有 ${keys.length} 个关键帧：点一下在这一帧再记一个（右键 = 全部删掉）`
              : '在这一帧记一个关键帧'
          }
          onClick={() => {
            // 帧号现读：没打关键帧的行不订阅帧号，渲染时的 frame 是 0
            const at = liveFrame()
            const hit = keys.some((key) => key.frame === at)
            const now = roundTo(numberValue(def, node, size, at), def.decimals)
            editGraph(timelineId, hit ? '删除关键帧' : '记关键帧', (g) => toggleKeyAt(g, node.id, def.key, at, now))
          }}
          onContextMenu={(event) => {
            event.preventDefault()
            const now = roundTo(numberValue(def, node, size, liveFrame()), def.decimals)
            if (keys.length) editGraph(timelineId, '删除全部关键帧', (g) => clearKeys(g, node.id, def.key, now))
          }}
        />
        <button
          type="button"
          className="s3d-keynav-btn"
          disabled={!next}
          title={next ? `下一个关键帧（第 ${next.frame} 帧）` : '后面没有关键帧'}
          onClick={() => next && jumpTo(next.frame)}
        >
          ▶
        </button>
      </span>
      <ResetButton node={node} def={def} />
    </div>
  )
}

/** 不能打关键帧的参数（开关、选项、颜色…）：◀ ◆ ▶ 那一格留空，和数字行上下对齐 */
function RowTail({ node, def }: { node: Scene3dNode; def: ParamDef }) {
  return (
    <>
      <span className="s3d-keynav-gap" />
      <ResetButton node={node} def={def} />
    </>
  )
}

/** 颜色选择器只认 #rrggbb：#rgb 展开、带透明度的去掉透明度、rgb() 换算 */
function toHex6(value: string): string {
  const v = value.trim()
  if (/^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase()
  if (/^#[0-9a-f]{8}$/i.test(v)) return v.slice(0, 7).toLowerCase()
  if (/^#[0-9a-f]{3,4}$/i.test(v)) return `#${[...v.slice(1, 4)].map((c) => c + c).join('')}`.toLowerCase()
  const rgb = /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/i.exec(v)
  if (rgb) return `#${rgb.slice(1, 4).map((n) => Math.max(0, Math.min(255, Math.round(Number(n)))).toString(16).padStart(2, '0')).join('')}`
  return '#000000'
}

/**
 * 颜色：拖着选的时候只改草稿（3D 页的视口和输出画面跟着变，工程、剪辑页、撤销都不动，节流到每帧最多一次），
 * 取色弹窗关掉才写进工程，算一步撤销。
 *
 * 原来每个 input 事件都直接写工程：剪辑页压在下面的时间线、属性面板这些订阅整份工程的面板每一下都整体重渲染，
 * 开发模式实测拖 2 秒色板要卡 5 秒多（每一下 40ms 上下），取色弹窗跟着一顿一顿的。
 */
function ColorRow({ node, def }: { node: Scene3dNode; def: ColorParam }) {
  const { timelineId } = useScene3dStatic()
  const hex = toHex6(colorOf(node, def.key, colorDefault(def, node)))
  const label = `改 ${nodeLabel(node)} 的${def.label}`
  const write = (to: string) => (g: Scene3d) => setParam(g, node.id, def.key, to)
  return (
    <div className="s3d-prop-row">
      <ParamLabel node={node} def={def} />
      <label className="s3d-color" title="点一下选颜色">
        <ColorInput
          value={hex}
          onPreview={(to) => {
            if (!useScene3d.getState().draft && !beginDraft(timelineId)) return
            updateDraft(write(to))
          }}
          onPreviewCancel={cancelDraft}
          onChange={(to) => {
            if (useScene3d.getState().draft) {
              updateDraft(write(to))
              commitDraft(label)
            } else {
              editGraph(timelineId, label, write(to), `color:${node.id}:${def.key}`)
            }
          }}
        />
        <span>{hex}</span>
      </label>
      <RowTail node={node} def={def} />
    </div>
  )
}

/**
 * 多行文字：边打边看（改的是草稿，3D 页的画面跟着变），离开输入框才写进工程算一步撤销。
 * Esc 放弃这次改的，Ctrl+回车 = 写好了。
 */
function TextRow({ node, def }: { node: Scene3dNode; def: TextParam }) {
  const { timelineId } = useScene3dStatic()
  const stored = strOf(node, def.key, def.default)
  const [text, setText] = useState(stored)
  const editing = useRef(false)
  useEffect(() => {
    if (!editing.current) setText(stored)
  }, [stored])
  const label = `改 ${nodeLabel(node)} 的${def.label}`
  return (
    <div className="s3d-prop-row s3d-prop-row--block">
      <span className="s3d-prop-line">
        <ParamLabel node={node} def={def} />
        <span className="s3d-head-spacer" />
        <ResetButton node={node} def={def} />
      </span>
      <textarea
        className="s3d-textarea"
        value={text}
        spellCheck={false}
        rows={Math.min(6, Math.max(2, text.split('\n').length))}
        onFocus={() => {
          editing.current = true
          beginDraft(timelineId)
        }}
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          if (!useScene3d.getState().draft) beginDraft(timelineId)
          updateDraft((g) => setParam(g, node.id, def.key, next))
        }}
        onBlur={() => {
          editing.current = false
          commitDraft(label)
        }}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Escape') {
            setText(stored)
            cancelDraft()
            event.currentTarget.blur()
          } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            event.currentTarget.blur()
          }
        }}
      />
    </div>
  )
}

/** 字体：内置字体（随软件带，换台电脑也一样）在前，系统字体档位在后 */
function FontRow({ node, def }: { node: Scene3dNode; def: FontParam }) {
  const { timelineId } = useScene3dStatic()
  const value = strOf(node, def.key, def.default)
  const builtIn = effectFontOptions()
  const system = fontOptions()
  const known = builtIn.some(([key]) => `kb:${key}` === value) || system.some((item) => item.value === value)
  return (
    <div className="s3d-prop-row">
      <ParamLabel node={node} def={def} />
      <select
        className="s3d-select"
        value={value}
        onChange={(event) => editGraph(timelineId, `改 ${nodeLabel(node)} 的字体`, (g) => setParam(g, node.id, def.key, event.target.value))}
      >
        {known ? null : <option value={value}>{value}（不认识，按黑体画）</option>}
        <optgroup label="内置字体（换台电脑也一样）">
          {builtIn.map(([key, label]) => (
            <option key={key} value={`kb:${key}`}>
              {label}
            </option>
          ))}
        </optgroup>
        <optgroup label="系统字体（跟着本机装的字体）">
          {system.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </optgroup>
      </select>
      <RowTail node={node} def={def} />
    </div>
  )
}

/** 模型 / 贴图读完会通知：订阅版本号，读完了属性面板跟着刷新 */
function useAssetsVersion(): number {
  return useSyncExternalStore(onScene3dAssetsChanged, scene3dAssetsVersion)
}

function fileName(path: string): string {
  return path.split(/[\\/]/).pop() || path
}

/** 本机文件（模型、纹理图片）：显示文件名，点「选择…」挑；模型文件选了 .blend 先转成 GLB */
function FileRow({ node, def }: { node: Scene3dNode; def: FileParam }) {
  const { timelineId } = useScene3dStatic()
  const value = strOf(node, def.key, '')
  const [busy, setBusy] = useState(false)
  const status = (text: string): void => useEditor.getState().setStatus(text)
  const pick = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      let path: string | null
      if (def.role === 'model') {
        path = await window.desktop.scene3dPickModel()
        if (path) {
          const prepared = await prepareModelFile(path, status)
          if (!prepared.ok) {
            status(prepared.message)
            return
          }
          path = prepared.path
        }
      } else {
        path = await window.desktop.pickPath({ type: 'file', title: def.title, filters: def.filters.map((item) => ({ ...item, extensions: [...item.extensions] })) })
      }
      if (!path) return
      const picked = path
      editGraph(timelineId, `改${def.label}`, (g) => setParam(g, node.id, def.key, picked))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="s3d-prop-row">
      <ParamLabel node={node} def={def} />
      <button type="button" className="s3d-file" title={value || '还没选'} onClick={() => void pick()} disabled={busy}>
        {busy ? '…' : value ? fileName(value) : '选择…'}
      </button>
      <RowTail node={node} def={def} />
    </div>
  )
}

/** 模型文件里的哪一块（文件读完才列得出来） */
function ModelPartRow({ node, def }: { node: Scene3dNode; def: ModelPartParam }) {
  const { timelineId } = useScene3dStatic()
  useAssetsVersion()
  const file = strOf(node, def.fileKey, '')
  const asset = file ? modelAsset(file) : null
  const value = strOf(node, def.key, asset?.partOrder[0] ?? '')
  const known = Boolean(asset?.parts.has(value))
  return (
    <div className="s3d-prop-row">
      <ParamLabel node={node} def={def} />
      <select
        className="s3d-select"
        value={value}
        disabled={!asset}
        onChange={(event) => editGraph(timelineId, `改${def.label}`, (g) => setParam(g, node.id, def.key, event.target.value))}
      >
        {!asset ? <option value={value}>{file ? (modelError(file) ? '（文件读不出来）' : '读取中…') : '（先选模型文件）'}</option> : null}
        {asset && !known ? <option value={value}>{value ? `（找不到「${value}」，用第一块）` : '（第一块）'}</option> : null}
        {asset?.partOrder.map((id) => (
          <option key={id} value={id}>
            {asset.parts.get(id)?.name ?? id}
          </option>
        ))}
      </select>
      <RowTail node={node} def={def} />
    </div>
  )
}

/** 模型自带的第几张图 */
function ModelTextureRow({ node, def }: { node: Scene3dNode; def: ModelTextureParam }) {
  const { timelineId } = useScene3dStatic()
  useAssetsVersion()
  const file = strOf(node, def.fileKey, '')
  const asset = file ? modelAsset(file) : null
  const value = Math.round(numAt(node, def.key, 0, -1))
  const sizeOf = (index: number): string => {
    const image = asset?.textures[index]?.image as { width?: number; height?: number } | undefined
    return image?.width && image?.height ? `${image.width}×${image.height}` : ''
  }
  return (
    <div className="s3d-prop-row">
      <ParamLabel node={node} def={def} />
      <select
        className="s3d-select"
        value={String(value)}
        disabled={!asset}
        onChange={(event) => editGraph(timelineId, `改${def.label}`, (g) => setParam(g, node.id, def.key, Number(event.target.value)))}
      >
        {value < 0 || !asset ? <option value={String(value)}>{asset ? '（未选）' : file ? '读取中…' : '（先选模型文件）'}</option> : null}
        {asset?.textures.map((texture, i) => (
          <option key={i} value={String(i)}>
            {`图 ${i + 1}${texture.name ? ` · ${texture.name}` : ''}${sizeOf(i) ? `（${sizeOf(i)}）` : ''}`}
          </option>
        ))}
      </select>
      <RowTail node={node} def={def} />
    </div>
  )
}

type RowProps = { node: Scene3dNode; def: ParamDef }

/**
 * 参数行要不要重渲染：只看这一行画出来的东西用到的参数。
 *
 * 拖数值、拖取色、拖操纵器时草稿每一下都换一份节点（改的那个参数），原来属性面板的每一行都跟着整体重渲染
 * （水果角色五六十行，开发模式实测每一下 30–40ms，拖着卡）。
 * - 默认值是固定值的行只读自己那个参数（模型部件 / 贴图行另外读模型文件那个参数）；
 * - 默认值是函数的（跟着水果、灯的种类、曲线形状、画面尺寸算）可能读到节点别的参数：节点的任何参数变了都重渲染；
 * - 名字、类型、换了节点，照常重渲染。
 * 行里点按钮 / 拖数值写工程时用的都是 editGraph / updateDraft 拿到的最新节点图，不会用旧的节点写回去。
 */
function sameRowInput(a: RowProps, b: RowProps): boolean {
  if (a.def !== b.def) return false
  const n = a.node
  const m = b.node
  if (n === m) return true
  if (n.id !== m.id || n.type !== m.type || n.name !== m.name) return false
  const p = n.params ?? {}
  const q = m.params ?? {}
  const def = a.def
  if (typeof (def as { default?: unknown }).default === 'function') {
    const keys = new Set([...Object.keys(p), ...Object.keys(q)])
    for (const key of keys) if (p[key] !== q[key]) return false
    return true
  }
  if (p[def.key] !== q[def.key]) return false
  if ((def.kind === 'modelPart' || def.kind === 'modelTexture') && p[def.fileKey] !== q[def.fileKey]) return false
  return true
}

const ParamRow = memo(function ParamRow({ node, def }: RowProps) {
  const { timelineId, child } = useScene3dStatic()
  const assets = useEditor((s) => s.project.assets)
  if (def.kind === 'number') return <NumberRow node={node} def={def} />
  if (def.kind === 'color') return <ColorRow node={node} def={def} />
  if (def.kind === 'text') return <TextRow node={node} def={def} />
  if (def.kind === 'font') return <FontRow node={node} def={def} />
  if (def.kind === 'file') return <FileRow node={node} def={def} />
  if (def.kind === 'modelPart') return <ModelPartRow node={node} def={def} />
  if (def.kind === 'modelTexture') return <ModelTextureRow node={node} def={def} />
  if (def.kind === 'bool') {
    const on = boolValue(def, node)
    return (
      <div className="s3d-prop-row">
        <ParamLabel node={node} def={def} />
        <label className="s3d-switch">
          <input
            type="checkbox"
            checked={on}
            onChange={(event) => editGraph(timelineId, `${event.target.checked ? '打开' : '关掉'}${def.label}`, (g) => setParam(g, node.id, def.key, event.target.checked))}
          />
          <span>{on ? '开' : '关'}</span>
        </label>
        <RowTail node={node} def={def} />
      </div>
    )
  }
  if (def.kind === 'select') {
    return (
      <div className="s3d-prop-row">
        <ParamLabel node={node} def={def} />
        <select
          className="s3d-select"
          value={selectValue(def, node)}
          onChange={(event) => editGraph(timelineId, `改${def.label}`, (g) => setParam(g, node.id, def.key, event.target.value))}
        >
          {def.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <RowTail node={node} def={def} />
      </div>
    )
  }
  // 素材输入接哪一层：子时间线里能当一层画面的轨（带上第一个片段的素材名，好认）
  const current = typeof node.params?.trackId === 'string' ? node.params.trackId : ''
  const options = layerTracks(child, assets)
  if (current && !options.includes(current)) options.unshift(current)
  const labelOf = (trackId: string): string => {
    const track = child.tracks.find((item) => item.id === trackId)
    if (!track) return `（轨道已删除）`
    const first = child.clips.find((clip) => clip.trackId === trackId)
    const name = assets.find((asset) => asset.id === first?.assetId)?.name
    return name ? `${track.name} · ${name}` : track.name
  }
  return (
    <div className="s3d-prop-row">
      <ParamLabel node={node} def={def} />
      <select
        className="s3d-select"
        value={current}
        onChange={(event) => editGraph(timelineId, '改素材输入接的画面层', (g) => setParam(g, node.id, 'trackId', event.target.value || undefined))}
      >
        <option value="">（未选）</option>
        {options.map((trackId) => (
          <option key={trackId} value={trackId}>
            {labelOf(trackId)}
          </option>
        ))}
      </select>
      <RowTail node={node} def={def} />
    </div>
  )
}, sameRowInput)

/** 摄像机跟踪节点：开始 / 取消 / 清除，进度，结果摘要；素材挪过位置时提示重新跟踪；COLMAP 没装时提示要下载 */
function CameraTrackPanel({ node }: { node: Scene3dNode }) {
  const { timelineId, size, graph } = useScene3dCtx()
  const key = cameraTrackKey(timelineId, node.id)
  const status = useCameraTrackJobs((s) => s.jobs[key])
  const project = useEditor((s) => s.project)
  const engine = useColmapEngine()
  const data = cameraTrackOf(node)
  const align = cameraTrackAlignOf(node)
  const wiring = cameraTrackWiring(graph, node.id)
  // 处理过的数据里：前 userFrom 个是跟踪出来的点（清理之后），后面是手动加的
  const userFrom = data ? (data.userFrom ?? data.points.length / 3) : 0
  const userCount = data ? data.points.length / 3 - userFrom : 0
  // 变焦的跟踪：每帧焦距的范围
  const zoomRange = useMemo((): [number, number] | null => {
    if (!data?.focals || !data.focals.length) return null
    let lo = Infinity
    let hi = -Infinity
    for (const v of data.focals) {
      lo = Math.min(lo, v)
      hi = Math.max(hi, v)
    }
    return [lo, hi]
  }, [data])
  const smoothed = boolOf(node, 'smooth', CAMERA_TRACK_DEFAULTS.smooth) && numAt(node, 'smoothStrength', 0, CAMERA_TRACK_DEFAULTS.smoothStrength) > 0
  const colmap = strOf(node, 'solver', CAMERA_TRACK_DEFAULTS.solver) !== 'builtin'
  useEffect(() => {
    if (colmap && useColmapEngine.getState().installed === null) void refreshColmapEngine()
  }, [colmap])
  // 对不上的提示：只在工程 / 数据变了时重算（要在内部时间线里找片段、取三帧的素材时间）
  const stale = useMemo(
    () => (data ? cameraTrackStale(project, timelineId, node.id, data, useScene3d.getState().frame) : null),
    [data, project, timelineId, node.id]
  )
  const busy = status?.busy ?? false
  const pct = Math.round((status?.progress ?? 0) * 100)
  const needEngine = colmap && engine.installed === false
  const kind = colmapEngineKind(engine.status)
  // 有 N 卡、CPU 版能用、加速版还没齐：提一句可以装加速版（不强求，CPU 版照样能跟）
  const offerGpu = colmap && !needEngine && Boolean(engine.status?.nvidia.ok) && engine.status?.gpuReady === false
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <div className="s3d-camtrack-actions">
        {busy ? (
          <button type="button" className="s3d-camtrack-btn" onClick={() => cancelCameraTrack(timelineId, node.id)}>
            取消
          </button>
        ) : (
          <button
            type="button"
            className="s3d-camtrack-btn primary"
            title={
              needEngine
                ? kind === 'gpu'
                  ? `先下载 COLMAP N 卡加速版（约 ${colmapEngineMb('gpu')} MB，含 NVIDIA 官方 cuDNN / CUDA 运行库，只下这一次，sha256 校验），下载完接着跟踪`
                  : `先下载 COLMAP 摄像机跟踪引擎（约 ${colmapEngineMb('cpu')} MB，只下这一次，官方 GitHub 发布包、sha256 校验），下载完接着跟踪`
                : '跟踪「素材」口接进来的那段视频（整段片段），解出每一帧的摄像机和场景里的三维点'
            }
            onClick={() => void startCameraTrack(timelineId, node.id, useScene3d.getState().frame, size)}
          >
            {needEngine ? '下载引擎并跟踪' : data ? '重新跟踪' : '开始跟踪'}
          </button>
        )}
        {data && !busy ? (
          <button type="button" className="s3d-camtrack-btn" title="删掉跟踪数据（摄像机回到默认位置）" onClick={() => clearCameraTrack(timelineId, node.id)}>
            清除
          </button>
        ) : null}
        {data && !busy ? (
          <button
            type="button"
            className="s3d-camtrack-btn"
            title={
              data.mode === 'full'
                ? '点云上缺点的地方补一个三维点：视口切到摄像机视角，在画面上点一下，换一帧（摄像机挪开一段的）在同一个东西上再点一下'
                : '点云上缺点的地方补一个点：视口切到摄像机视角，在画面上点一下（这段镜头摄像机没挪地方，点一下就够）'
            }
            onClick={() => useScene3d.getState().requestTrackPointTool(node.id)}
          >
            加一个点
          </button>
        ) : null}
        {align && !busy ? (
          <button
            type="button"
            className="s3d-camtrack-btn"
            title="「设为地面」之前的坐标：参考帧摄像机就是默认摄像机，y=0 的平面和 2D 画面像素对齐"
            onClick={() => clearTrackGround(timelineId, node.id)}
          >
            取消地面对齐
          </button>
        ) : null}
      </div>
      {needEngine && !busy ? (
        <p className="s3d-camtrack-msg">
          {kind === 'gpu'
            ? `这台电脑有 N 卡（${engine.status?.nvidia.name ?? ''}）：点上面的按钮会先下载 COLMAP N 卡加速版（约 ${colmapEngineMb('gpu')} MB，含 cuDNN / CUDA 运行库）再跟踪，找特征点和匹配在显卡上跑，实测比 CPU 版快 2.5～3 倍。`
            : `COLMAP 引擎还没下载（约 ${colmapEngineMb('cpu')} MB）：点上面的按钮会先下载再跟踪。`}
          {kind === 'gpu' ? (
            <>
              {' '}
              <button type="button" className="s3d-camtrack-link" disabled={engine.downloading} onClick={() => void downloadColmapEngine(undefined, 'cpu')}>
                只装 CPU 版（约 {colmapEngineMb('cpu')} MB）
              </button>
            </>
          ) : null}
          不想下载可以把「跟踪器」换成内置（只适合摇镜头 / 固定机位）
        </p>
      ) : null}
      {offerGpu && !busy ? (
        <p className="s3d-camtrack-msg">
          {engine.downloading && engine.downloadingKind === 'gpu'
            ? `正在下载 N 卡加速版：${Math.round(engine.progress * 100)}% ${engine.message}`
            : `这台电脑有 N 卡（${engine.status?.nvidia.name ?? ''}）：装 N 卡加速版（约 ${colmapEngineMb('gpu')} MB，含 cuDNN / CUDA 运行库）后，找特征点和匹配在显卡上跑，实测跟踪快 2.5～3 倍。`}{' '}
          {engine.downloading ? null : (
            <button type="button" className="s3d-camtrack-link" onClick={() => void downloadColmapEngine(undefined, 'gpu')}>
              下载 N 卡加速版
            </button>
          )}
        </p>
      ) : null}
      {!wiring.footage || !wiring.camera || !wiring.plate ? (
        <div className="s3d-camtrack-wire">
          <span>
            {!wiring.footage
              ? '「素材」口还没接要跟踪的素材'
              : !wiring.camera
                ? '摄像机口还没接到渲染3D：视口里看不到点云，成片也不跟着镜头动'
                : '素材还没当背景跟着摄像机：摄像机一动，素材会在画面里滑走（铺素材的平面打开「跟随摄像机」）'}
          </span>
          <button
            type="button"
            className="s3d-camtrack-btn"
            title={
              '素材接到「素材」口，摄像机口接到渲染3D；铺这段素材的平面打开「跟随摄像机」（贴在摄像机上当背景，' +
              '摄像机怎么动素材都正好对在画面上；没有这样的平面就加一张）。一步撤销'
            }
            onClick={() => autoWireCameraTrackWithStatus(timelineId, node.id)}
          >
            一键接好
          </button>
        </div>
      ) : null}
      {busy ? (
        <div className="s3d-camtrack-progress">
          <div className="s3d-camtrack-bar">
            <i style={{ width: `${pct}%` }} />
          </div>
          <span>
            {status?.stage || '准备中…'} {pct}%
          </span>
        </div>
      ) : null}
      {status?.message ? <p className={`s3d-camtrack-msg${status.error ? ' error' : ''}`}>{status.message}</p> : null}
      {data ? (
        <div className="s3d-camtrack-summary">
          <div>
            {cameraTrackModeLabel(data.mode)} · 片段 {data.count} 帧 · {userFrom} 个点
            {userCount ? ` + 手动 ${userCount} 个` : ''}
            {align ? ' · 已设地面' : ''}
            {smoothed ? ' · 已平滑' : ''}
          </div>
          <div>
            {zoomRange ? `焦距 ${zoomRange[0].toFixed(1)}–${zoomRange[1].toFixed(1)} mm（变焦）` : `焦距 ${data.focalMm.toFixed(1)} mm`} · 误差 {data.rms.toFixed(2)} 像素
            {data.k1 !== undefined ? ` · 畸变 k1 ${data.k1.toFixed(3)}` : ''}
          </div>
          {data.removed ? <div>清理离群点去掉了 {data.removed} 个点（原来 {userFrom + data.removed} 个）</div> : null}
          {userCount && !busy ? (
            <div>
              手动加的点（橙色）右键可以删掉一个；{' '}
              <button type="button" className="s3d-camtrack-link" onClick={() => clearTrackUserPoints(timelineId, node.id)}>
                全删掉
              </button>
            </div>
          ) : null}
          {data.points.length ? <div className="s3d-camtrack-tip">视口里在点云上右键：在这里放平面 / 设为地面 / 对焦到这里</div> : null}
          {stale ? <div className="s3d-camtrack-stale">⚠ {stale}</div> : null}
        </div>
      ) : !busy && !status?.message && !needEngine ? (
        <p className="s3d-camtrack-msg">还没跟踪：素材口接好素材输入，点「开始跟踪」</p>
      ) : null}
    </div>
  )
}

/** 自由曲线点坐标的数字格子（毫米，不打关键帧；格子窄，单位写在表头上） */
const POINT_FIELD: NumberParam = { kind: 'number', key: 'point', label: '', group: '', step: 1, decimals: 1, default: 0, noKeys: true }

/**
 * 曲线节点：别的形状点「转成自由曲线」（按这一帧的形状换成一串点）；
 * 自由曲线列出每个点（形状坐标：X、Y 在所在的面里，Z 离开这个面），能拖、能打字、能加删，或者到视口里拖（Tab）
 */
function CurvePanel({ node }: { node: Scene3dNode }) {
  const { timelineId, size } = useScene3dCtx()
  const frame = useScene3d((s) => s.frame)
  const spec = curveSpecAt(node, frame, size)
  const label = nodeLabel(node)
  if (spec.shape !== 'free') {
    const convert = (): void => {
      const free = curveToFree(spec)
      editGraph(timelineId, `${label}转成自由曲线`, (g) => {
        let next = setParam(g, node.id, 'shape', 'free')
        next = setParam(next, node.id, 'points', encodeCurvePoints(free.points))
        next = setParam(next, node.id, 'smooth', free.smooth)
        return setParam(next, node.id, 'closed', free.closed)
      })
    }
    return (
      <div className="s3d-prop-group s3d-camtrack">
        <div className="s3d-camtrack-actions">
          <button
            type="button"
            className="s3d-camtrack-btn"
            title="按这一帧的形状换成一串点（圆、弧、波浪是穿过这些点的平滑曲线，多边形、矩形是折线），之后能一个个点拖着改。一步撤销"
            onClick={convert}
          >
            转成自由曲线
          </button>
        </div>
      </div>
    )
  }
  const points = spec.points
  const write =
    (next: Vec3[]) =>
      (g: Scene3d): Scene3d =>
        setParam(g, node.id, 'points', encodeCurvePoints(next))
  const withValue = (index: number, axis: number, value: number): Vec3[] =>
    points.map((p, i) => (i === index ? (p.map((v, k) => (k === axis ? value : v)) as Vec3) : p))
  const append = (): void => {
    const n = points.length
    const last = points[n - 1] as Vec3
    let added: Vec3
    if (spec.closed && n >= 3) {
      // 闭合的：加在最后一个点和第一个点正中间
      const first = points[0] as Vec3
      added = [(last[0] + first[0]) / 2, (last[1] + first[1]) / 2, (last[2] + first[2]) / 2]
    } else {
      // 不闭合的：顺着最后一段再往前走一段
      const prev: Vec3 = n > 1 ? (points[n - 2] as Vec3) : [last[0] - 200, last[1], last[2]]
      added = [last[0] * 2 - prev[0], last[1] * 2 - prev[1], last[2] * 2 - prev[2]]
    }
    editGraph(timelineId, `${label}加一个点`, write([...points, added]))
  }
  const remove = (index: number): void => {
    if (points.length <= 2) return
    editGraph(timelineId, `${label}删掉第 ${index + 1} 个点`, write(points.filter((_, i) => i !== index)))
  }
  return (
    <div className="s3d-prop-group s3d-camtrack s3d-curve-points">
      <div className="s3d-camtrack-actions">
        <button
          type="button"
          className="s3d-camtrack-btn primary"
          title="视口里拖点挪位置（Shift+拖沿着面的法线挪）、点线上加点、Ctrl+点在末尾加点、右键 / Delete 删点；Tab 或 Esc 退出。快捷键：选中曲线在视口里按 Tab"
          onClick={() => useScene3d.getState().requestCurveTool(node.id)}
        >
          在视口里编辑点
        </button>
        <button type="button" className="s3d-camtrack-btn" title="在末尾接一个点（闭合的加在最后一个点和第一个点中间）。一步撤销" onClick={append}>
          加一个点
        </button>
      </div>
      <div className="s3d-curve-point-head" title="形状坐标（毫米）：X、Y 在曲线所在的面里，Z 是离开这个面多远">
        <span>#</span>
        <span>X</span>
        <span>Y</span>
        <span>Z 离面</span>
        <span>mm</span>
      </div>
      {points.map((p, index) => (
        <div key={index} className="s3d-curve-point">
          <span className="s3d-curve-point-no">{index + 1}</span>
          {[0, 1, 2].map((axis) => (
            <NumberField
              key={axis}
              value={p[axis] ?? 0}
              def={POINT_FIELD}
              onScrubStart={() => Boolean(beginDraft(timelineId))}
              onScrub={(to) => updateDraft(write(withValue(index, axis, to)))}
              onScrubEnd={(commit) => (commit ? commitDraft(`挪${label}的第 ${index + 1} 个点`) : cancelDraft())}
              onType={(to) => editGraph(timelineId, `挪${label}的第 ${index + 1} 个点`, write(withValue(index, axis, to)))}
              onReset={() => editGraph(timelineId, `${label}第 ${index + 1} 个点归零`, write(withValue(index, axis, 0)))}
            />
          ))}
          <button
            type="button"
            className="s3d-curve-point-del"
            disabled={points.length <= 2}
            title={points.length <= 2 ? '至少要留 2 个点' : `删掉第 ${index + 1} 个点`}
            onClick={() => remove(index)}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  )
}

/**
 * 遮罩 / 平面分割：「在视口里画形状」（视口换成正对那张图的画面，钢笔、拖形状都在那里）；
 * 预设形状「转成自定义路径」（按这一帧的形状换成钢笔点，画出来一模一样）；钢笔路径「清空」。
 * 平面分割接了遮罩口时自己的形状不起作用，这里说一声
 */
function MaskPanel({ node }: { node: Scene3dNode }) {
  const { timelineId, size, graph } = useScene3dCtx()
  const frame = useScene3d((s) => s.frame)
  const editing = useScene3d((s) => s.maskEdit) === node.id
  const label = nodeLabel(node)
  const kind = maskShapeKindOf(node)
  const matte = node.type === 'planeSplit' ? linkInto(graph, node.id, 'mask') : undefined
  const matteNode = matte ? graph.nodes.find((item) => item.id === matte.from[0]) : undefined
  const contours = kind === 'path' ? decodeMaskPath(strOf(node, 'path', '')) : []
  const closed = contours.filter((contour) => contour.closed && contour.points.length >= 2).length
  const points = contours.reduce((n, contour) => n + contour.points.length, 0)
  const convert = (): void => {
    const shape = maskShapeAt(node, frame, size)
    if (!shape) return
    editGraph(timelineId, `${label}转成自定义路径`, (g) => {
      let next = setParam(g, node.id, 'shape', 'path')
      next = setParam(next, node.id, 'path', encodeMaskPath(shape.contours))
      return setParam(next, node.id, 'scale', undefined)
    })
  }
  return (
    <div className="s3d-prop-group s3d-camtrack s3d-mask-panel">
      {matte ? (
        <p className="s3d-props-note">
          「遮罩」口接着「{matteNode ? nodeLabel(matteNode) : matte.from[0]}」：按那张图的透明度切，下面的形状参数不起作用
        </p>
      ) : null}
      <div className="s3d-camtrack-actions">
        <button
          type="button"
          className={`s3d-camtrack-btn${editing ? '' : ' primary'}`}
          disabled={Boolean(matte)}
          title={
            matte
              ? '接了遮罩口时按那张图切，自己的形状不起作用'
              : '视口换成正对这张图的画面：钢笔点出尖角、拖出曲线，点回第一个点闭合；预设形状拖里面挪、拖角改大小、拖顶上的圆点转。Enter / Esc 退出'
          }
          onClick={() => useScene3d.getState().setMaskEdit(editing ? null : node.id)}
        >
          {editing ? '画完了' : '在视口里画形状'}
        </button>
        {kind !== 'path' ? (
          <button
            type="button"
            className="s3d-camtrack-btn"
            title="按这一帧的形状换成钢笔的点（画出来一模一样），之后能一个个点、一根根控制柄改。一步撤销"
            onClick={convert}
          >
            转成自定义路径
          </button>
        ) : (
          <button
            type="button"
            className="s3d-camtrack-btn"
            disabled={!points}
            title="去掉画好的全部路径（一步撤销）"
            onClick={() => editGraph(timelineId, `${label}清空路径`, (g) => setParam(g, node.id, 'path', undefined))}
          >
            清空路径
          </button>
        )}
      </div>
      {kind === 'path' ? (
        <p className="s3d-props-note">
          {points ? `${closed} 条闭合路径 · 共 ${points} 个点${closed ? '' : '（还没闭合：闭合了才开始遮）'}` : '还没画：点「在视口里画形状」，在图上点出形状'}
        </p>
      ) : null}
    </div>
  )
}

/**
 * 包裹吸附：两个口接了什么；「模型」口没接时能一键接上图里那个模型（只有一个的时候）；
 * 模型只接在这里（没接进场景）时说一声：它只当形状、成片里看不到
 */
function WrapPanel({ node }: { node: Scene3dNode }) {
  const { graph, timelineId } = useScene3dCtx()
  const scene = linkInto(graph, node.id, 'scene')
  const target = linkInto(graph, node.id, 'target')
  const sceneNode = scene ? graph.nodes.find((item) => item.id === scene.from[0]) : undefined
  const targetNode = target ? graph.nodes.find((item) => item.id === target.from[0]) : undefined
  const guess = target ? null : wrapTargetOf(graph, undefined, [])
  const onlyHere = Boolean(target && !graph.links.some((link) => link.from[0] === target.from[0] && link.to[0] !== node.id))
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <p className="s3d-camtrack-msg">
        {sceneNode ? `包「${nodeLabel(sceneNode)}」里的平面` : '「3D 场景」口还没接：把要包的平面（或一组平面）接过来'}
        {targetNode ? `，包到「${nodeLabel(targetNode)}」的表面上` : ''}
      </p>
      {!target ? (
        <div className="s3d-camtrack-wire">
          <span>「模型」口还没接模型：平面原样不包</span>
          {guess ? (
            <button
              type="button"
              className="s3d-camtrack-btn"
              title="把图里那个模型（导入的一组模型就是最外层那个空物体）接到「模型」口上，一步撤销"
              onClick={() => editGraph(timelineId, `包裹吸附接上「${nodeLabel(guess)}」`, (g) => connect(g, [guess.id, 'scene'], [node.id, 'target']))}
            >
              接上「{nodeLabel(guess)}」
            </button>
          ) : null}
        </div>
      ) : null}
      {onlyHere ? <p className="s3d-props-note">「{targetNode ? nodeLabel(targetNode) : '模型'}」只接在这里：只当形状用，成片里看不到它；要看得到就也接进合并3D</p> : null}
    </div>
  )
}

/** 抠像 / 跟踪的进度条和结果一句话（三个素材节点共用） */
function FootageJobView({ status }: { status: FootageJobStatus | undefined }) {
  const pct = Math.round((status?.progress ?? 0) * 100)
  return (
    <>
      {status?.busy ? (
        <div className="s3d-camtrack-progress">
          <div className="s3d-camtrack-bar">
            <i style={{ width: `${pct}%` }} />
          </div>
          <span>
            {status.message || '准备中…'} {pct}%
          </span>
        </div>
      ) : null}
      {status?.message && !status.busy ? <p className={`s3d-camtrack-msg${status.error ? ' error' : ''}`}>{status.message}</p> : null}
    </>
  )
}

/** 这个节点对着的素材（找不到给原因）：工程变了才重算，播放头只取进来那一刻的（要在内部时间线里找片段、算素材时间范围） */
function useFootageTarget(nodeId: string, kinds?: Array<'video' | 'image'>): ReturnType<typeof footageClipOf> {
  const { timelineId } = useScene3dCtx()
  const project = useEditor((s) => s.project)
  const kindKey = kinds?.join(',') ?? ''
  return useMemo(
    () => footageClipOf(project, timelineId, nodeId, useScene3d.getState().frame, kinds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project, timelineId, nodeId, kindKey]
  )
}

/**
 * AI 抠像：整段素材逐帧推理（MODNet 人像 / BiRefNet 通用主体，主进程 CPU 跑），逐帧遮罩存进工程缓存；
 * 换了模型、片段用到的素材时间超出抠过的范围（拉长了、换了入点）都提示要重新抠
 */
function AiMattePanel({ node }: { node: Scene3dNode }) {
  const { timelineId } = useScene3dCtx()
  const status = useFootageJobs((s) => s.jobs[footageJobKey(timelineId, node.id)])
  const target = useFootageTarget(node.id)
  const roto = rotoOf(node)
  const preference = useMattingSettings(s => s.ai.mattingMethod)
  const quality = useMattingSettings(s => s.ai.customMattingQuality)
  const choice = strOf(node, 'model', 'auto')
  const model = choice === 'auto' ? preference : choice
  const settings = useMattingSettings(s => s.ai.algorithmMatting)
  const signature = matteSignature(model, quality, preference === 'algorithm' ? settings : undefined)
  const busy = Boolean(status?.busy)
  const modelChanged = roto && roto.k !== signature ? '抠像方式或精度已更改，点「重新抠像」应用新设置。' : null
  const coverage = roto && !('error' in target) ? rotoCoverageProblem(roto, target) : null
  const frames = 'error' in target ? 0 : target.asset.kind === 'image' ? 1 : Math.max(1, Math.round((target.hi - target.lo) * (target.asset.nativeFps || 30)) + 1)
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <div className="s3d-camtrack-actions">
        {busy ? (
          <button type="button" className="s3d-camtrack-btn" onClick={() => cancelFootageJob(timelineId, node.id)}>
            取消
          </button>
        ) : (
          <button
            type="button"
            className="s3d-camtrack-btn primary"
            disabled={'error' in target}
            title="把「图像」口接进来的那段素材逐帧抠出主体（片段用到的那一段，变速 / 倒放都算进去），结果存进工程缓存，一步撤销"
            onClick={() => void startAiMatte(timelineId, node.id, useScene3d.getState().frame)}
          >
            {roto ? '重新抠像' : '开始抠像'}
          </button>
        )}
        {roto && !busy ? (
          <button type="button" className="s3d-camtrack-btn" title="去掉抠好的遮罩（画面原样透过去），一步撤销" onClick={() => clearMatte(timelineId, node.id)}>
            清除
          </button>
        ) : null}
      </div>
      <FootageJobView status={status} />
      {'error' in target ? (
        <p className="s3d-camtrack-msg error">{target.error}</p>
      ) : (
        <div className="s3d-camtrack-summary">
          <div>
            素材「{target.asset.name}」
            {target.asset.kind === 'image' ? '（图片）' : ` · 用到 ${target.lo.toFixed(2)}–${target.hi.toFixed(2)} 秒，约 ${frames} 帧`}
          </div>
          {roto ? (
            <div>
              已抠 {roto.n} 帧{roto.lost ? `（${roto.lost} 帧没认出主体）` : ''}
            </div>
          ) : !busy ? (
            <div>点「开始抠像」处理当前片段，长片段可随时取消。</div>
          ) : null}
          {modelChanged ? <div className="s3d-camtrack-stale">⚠ {modelChanged}</div> : null}
          {coverage ? <div className="s3d-camtrack-stale">⚠ {coverage}</div> : null}
        </div>
      )}
    </div>
  )
}

/**
 * 自定义抠像（SAM 2.1）：在视口里框 / 点出主体（参考帧上马上识别），再「跟踪整段」逐帧分割；
 * 要先下载 SAM 模型。提示改过以后跟踪结果先不用（按参考帧那一张），要重新跟踪
 */
function CustomMattePanel({ node }: { node: Scene3dNode }) {
  const { timelineId } = useScene3dCtx()
  const status = useFootageJobs((s) => s.jobs[footageJobKey(timelineId, node.id)])
  const sam = useSamModel()
  const editing = useScene3d((s) => s.maskEdit) === node.id
  const target = useFootageTarget(node.id)
  useCustomMatteSync(timelineId, node)
  const label = nodeLabel(node)
  const prompt = mattePromptOf(node)
  const prompted = hasMattePrompt(prompt)
  const smartMask = strOf(node, 'smartMask', '')
  const recognized = prompted && maskKeyOf(smartMask) === mattePromptKey(prompt)
  const roto = rotoOf(node)
  const rotoFresh = Boolean(roto && smartMask && roto.k === maskKeyOf(smartMask))
  const coverage = roto && rotoFresh && !('error' in target) ? rotoCoverageProblem(roto, target) : null
  const busy = status?.busy === 'samTrack'
  const installed = sam.status?.installed === true
  const missing = sam.status !== null && !installed
  const image = !('error' in target) && target.asset.kind === 'image'
  return (
    <div className="s3d-prop-group s3d-camtrack">
      {missing ? (
        <p className="s3d-camtrack-msg">
          {sam.download
            ? `正在下载 SAM 2.1 智能抠像模型：${Math.round(sam.download.percent)}% ${sam.download.message ?? ''}`
            : `自定义抠像要用 SAM 2.1 智能抠像模型（约 ${SAM_DOWNLOAD_MB} MB，只下这一次，和剪辑页「自定义抠像」共用）。`}{' '}
          {sam.download ? null : (
            <button type="button" className="s3d-camtrack-link" onClick={() => void downloadSamModel()}>
              下载模型
            </button>
          )}
        </p>
      ) : null}
      {sam.error ? <p className="s3d-camtrack-msg error">{sam.error}</p> : null}
      <div className="s3d-camtrack-actions">
        <button
          type="button"
          className={`s3d-camtrack-btn${editing || prompted ? '' : ' primary'}`}
          disabled={'error' in target}
          title="视口换成正对素材的画面：拖一个框框住主体，点一下 = 要这里，Alt+点 / 右键 = 不要这里；改一下马上重新识别。Enter / Esc 退出"
          onClick={() => useScene3d.getState().setMaskEdit(editing ? null : node.id)}
        >
          {editing ? '选好了' : prompted ? '改主体' : '在视口里选主体'}
        </button>
        {busy ? (
          <button type="button" className="s3d-camtrack-btn" onClick={() => cancelFootageJob(timelineId, node.id)}>
            取消
          </button>
        ) : !image ? (
          <button
            type="button"
            className={`s3d-camtrack-btn${prompted && !editing ? ' primary' : ''}`}
            disabled={!prompted || !installed || 'error' in target}
            title="从画提示的那一帧往前、往后逐帧分割主体（SAM 2.1 视频分割，片段用到的整段），结果存进工程缓存，一步撤销"
            onClick={() => void startCustomMatteTrack(timelineId, node.id)}
          >
            {roto && rotoFresh ? '重新跟踪' : '跟踪整段'}
          </button>
        ) : null}
        {roto && !busy ? (
          <button type="button" className="s3d-camtrack-btn" title="去掉逐帧跟踪的遮罩（提示留着，回到只用参考帧那一张），一步撤销" onClick={() => clearMatte(timelineId, node.id)}>
            清除跟踪
          </button>
        ) : null}
        {prompted && !busy ? (
          <button
            type="button"
            className="s3d-camtrack-btn"
            title="提示、识别结果、跟踪过的遮罩一起清掉（一步撤销）"
            onClick={() => editGraph(timelineId, `${label}：重新选主体`, (g) => clearMattePrompt(g, node.id))}
          >
            重新选
          </button>
        ) : null}
      </div>
      <FootageJobView status={status} />
      {'error' in target ? (
        <p className="s3d-camtrack-msg error">{target.error}</p>
      ) : (
        <div className="s3d-camtrack-summary">
          <div>
            素材「{target.asset.name}」{image ? '（图片：选好主体就行，不用跟踪）' : ` · 用到 ${target.lo.toFixed(2)}–${target.hi.toFixed(2)} 秒`}
          </div>
          {prompted ? (
            <div>
              提示画在第 {prompt.refFrame + 1} 帧：{prompt.box ? '一个框' : '没框'}、要 {prompt.points.filter((p) => p.label === 1).length} 个点、不要{' '}
              {prompt.points.filter((p) => p.label === 0).length} 个点 · {recognized ? '已识别' : installed ? '识别中…' : '等模型'}
            </div>
          ) : (
            <div>还没选主体：点「在视口里选主体」</div>
          )}
          {roto ? (
            rotoFresh ? (
              <div>
                已跟踪 {roto.n} 帧{roto.lost ? `（${roto.lost} 帧主体不在画面里）` : ''}
              </div>
            ) : (
              <div className="s3d-camtrack-stale">⚠ 提示改过了：跟踪结果先不用（每一帧都按参考帧那一张抠），点「重新跟踪」</div>
            )
          ) : prompted && !image ? (
            <div>没跟踪时每一帧都按参考帧那一张抠：人在动就点「跟踪整段」</div>
          ) : null}
          {coverage ? <div className="s3d-camtrack-stale">⚠ {coverage}</div> : null}
        </div>
      )}
    </div>
  )
}

const PLANAR_MODEL_LABEL: Record<string, string> = { perspective: '透视', affine: '仿射', similarity: '相似', translation: '只平移' }

/**
 * 平面跟踪（OpenCV：特征点光流 + 单应，和剪辑页一样）：在视口里把四个角对到平面上，「开始跟踪」逐帧跟；
 * 「从这一帧重跟」= 用播放头这一帧（区域先换到这一帧）当新的参考帧
 */
function PlanarTrackPanel({ node }: { node: Scene3dNode }) {
  const { timelineId, graph } = useScene3dCtx()
  const status = useFootageJobs((s) => s.jobs[footageJobKey(timelineId, node.id)])
  const editing = useScene3d((s) => s.maskEdit) === node.id
  const target = useFootageTarget(node.id)
  const { region } = planarRegionOf(node)
  const trackRaw = strOf(node, 'track', '')
  const data = useMemo(() => (trackRaw ? decodeTrack(trackRaw) : null), [trackRaw])
  const stats = data ? trackStats(data) : null
  const busy = status?.busy === 'track'
  const apply = strOf(node, 'apply', 'over')
  const needsPin = apply === 'over' || apply === 'pin'
  const pinLinked = Boolean(linkInto(graph, node.id, 'pin'))
  const video = !('error' in target) && target.asset.kind === 'video'
  const trackAsset = strOf(node, 'trackAsset', '')
  const mismatch = data && !('error' in target) && trackAsset && trackAsset !== target.asset.id
  const start = (fromHere: boolean): void => void startPlanarTrack(timelineId, node.id, useScene3d.getState().frame, { fromHere })
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <div className="s3d-camtrack-actions">
        <button
          type="button"
          className={`s3d-camtrack-btn${editing || region ? '' : ' primary'}`}
          disabled={'error' in target && !region}
          title="视口换成正对素材的画面：拖四个角对到平面的四个角上，拖里面挪，空白处拖 = 重新框。跟踪过的帧上改的是贴在平面上的那块（跟踪留着）。Enter / Esc 退出"
          onClick={() => useScene3d.getState().setMaskEdit(editing ? null : node.id)}
        >
          {editing ? '框好了' : region ? '改区域' : '在视口里框平面'}
        </button>
        {busy ? (
          <button type="button" className="s3d-camtrack-btn" onClick={() => cancelFootageJob(timelineId, node.id)}>
            取消
          </button>
        ) : video ? (
          <>
            <button
              type="button"
              className={`s3d-camtrack-btn${region && !data && !editing ? ' primary' : ''}`}
              disabled={!region}
              title="从框区域的那一帧往前、往后逐帧跟踪这块平面（片段用到的整段），结果写进节点，一步撤销"
              onClick={() => start(false)}
            >
              {data ? '重新跟踪' : '开始跟踪'}
            </button>
            {data ? (
              <button
                type="button"
                className="s3d-camtrack-btn"
                title="用播放头这一帧当新的参考帧重跟（区域先换到这一帧的位置）：前面某一段跟歪了，到跟得准的那一帧上点它"
                onClick={() => start(true)}
              >
                从这一帧重跟
              </button>
            ) : null}
          </>
        ) : null}
        {data && !busy ? (
          <button type="button" className="s3d-camtrack-btn" title="删掉跟踪数据（区域留着，回到参考帧上那四个角不动），一步撤销" onClick={() => clearPlanarTrack(timelineId, node.id)}>
            清除跟踪
          </button>
        ) : null}
      </div>
      <FootageJobView status={status} />
      {'error' in target ? <p className="s3d-camtrack-msg error">{target.error}</p> : null}
      {needsPin && !pinLinked ? (
        <p className="s3d-camtrack-msg">「贴图」口还没接：把要贴上去的图（素材、文字、纯色…）的图像口接过来；只想打码 / 模糊，把「做什么」换成打码 / 模糊</p>
      ) : null}
      <div className="s3d-camtrack-summary">
        {!('error' in target) ? (
          <div>
            素材「{target.asset.name}」{video ? ` · 用到 ${target.lo.toFixed(2)}–${target.hi.toFixed(2)} 秒` : '（图片：框好四个角就是固定的四角贴图）'}
          </div>
        ) : null}
        {!region ? <div>还没框：点「在视口里框平面」</div> : null}
        {stats && data ? (
          <div>
            已跟踪 {stats.frames} 帧（{stats.startSec.toFixed(2)}–{stats.endSec.toFixed(2)} 秒，{PLANAR_MODEL_LABEL[data.model] ?? data.model}）
            {stats.lost ? ` · ${stats.lost} 帧没跟上（沿用相邻帧）` : ' · 全程跟上'}
          </div>
        ) : region && video ? (
          <div>还没跟踪：区域停在原地不动</div>
        ) : null}
        {mismatch ? <div className="s3d-camtrack-stale">⚠ 素材换了：跟踪数据对不上（区域停在原地），点「重新跟踪」</div> : null}
        {stats && !('error' in target) && !mismatch && (target.lo < stats.startSec - 0.05 || target.hi > stats.endSec + 0.05) ? (
          <div className="s3d-camtrack-stale">⚠ 片段现在用到的素材超出跟踪过的范围：超出的部分区域停在最近一帧，要重新跟踪</div>
        ) : null}
      </div>
    </div>
  )
}

/** 模型节点：文件读没读进来、这一块叫什么；按文件里的材质重新填一遍、重新读文件（在 Blender 里改过） */
function ModelPanel({ node }: { node: Scene3dNode }) {
  const { timelineId } = useScene3dCtx()
  useAssetsVersion()
  const file = strOf(node, 'file', '')
  const asset = file ? modelAsset(file) : null
  const error = file ? modelError(file) : null
  const part = asset ? modelPart(asset, strOf(node, 'part', '')) : null
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <p className="s3d-camtrack-status">
        {!file
          ? '还没选模型文件：点下面「模型文件」的「选择…」，或者在素材库「模型」页导入（材质、纹理会替你接好）'
          : error
            ? `模型没读进来：${error}`
            : !asset
              ? '正在读取模型…'
              : `${fileName(file)} · 共 ${asset.partOrder.length} 块、${asset.textures.length} 张图${part ? ` · 这一块：${part.name}` : ''}`}
      </p>
      <div className="s3d-camtrack-actions">
        <button
          type="button"
          className="s3d-camtrack-btn"
          disabled={!asset || !part}
          title="按模型文件里这一块的材质重新填颜色、金属度、粗糙度…，文件里的贴图建成纹理节点接到左边（原来接的纹理换掉）"
          onClick={() => {
            if (!asset || !part) return
            editGraph(timelineId, '按文件里的材质重填', (g) => applyFileMaterial(g, node.id, asset, part.id))
          }}
        >
          用文件里的材质
        </button>
        <button
          type="button"
          className="s3d-camtrack-btn"
          disabled={!file}
          title="在 Blender 里改过、重新导出了同一个文件：重新读一遍"
          onClick={() => {
            void reloadModelAsset(file).then(() => useEditor.getState().setStatus(`已重新读取 ${fileName(file)}`))
          }}
        >
          重新读取文件
        </button>
      </div>
    </div>
  )
}

/**
 * 水果角色：表情按钮（在播放头这一帧切过去，自动记关键帧）；
 * 按口播生成嘴型（转写 + 音量烘焙成「张嘴」「嘴宽」关键帧，一步撤销）、清除嘴型。
 * 嘴型关键帧按片段内帧号记：片段挪了位置、口播改了要重新生成
 */
function XiaojuActions({ node }: { node: Scene3dNode }) {
  const { timelineId, fps } = useScene3dCtx()
  const frame = useScene3d((s) => s.frame)
  const cues = parseRigCues(strOf(node, 'actions', '0 idle'))
  const at = Number((frame / Math.max(1, fps)).toFixed(6))
  const active = cues.filter((cue) => cue.at <= at + 1e-6).pop()?.name ?? 'idle'
  const change = (name: string, label: string): void => {
    const next = cues.filter((cue) => Math.round(cue.at * fps) !== frame)
    if (frame > 0 && !next.some((cue) => cue.at === 0)) next.push({ at: 0, name: 'idle' })
    next.push({ at, name })
    const text = next.sort((a, b) => a.at - b.at).map((cue) => cue.at + ' ' + cue.name).join(' | ')
    editGraph(timelineId, '小桔动作 · ' + label, (g) => setParam(g, node.id, 'actions', text))
  }
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <p className="s3d-camtrack-status">小桔 · 从当前帧开始换动作</p>
      <div className="s3d-emotion-grid s3d-ju-moves">
        {XIAOJU_MOVES.map(([name, label]) => (
          <button key={name} type="button" aria-pressed={active === name}
            className={`s3d-camtrack-btn${active === name ? ' on' : ''}`} onClick={() => change(name, label)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

function CharacterPanel({ node }: { node: Scene3dNode }) {
  return (
    <>
      <CharacterEmotionPanel node={node} />
      {isXiaoju(node) ? <XiaojuActions node={node} /> : null}
      <CharacterLipsyncPanel node={node} />
    </>
  )
}

/** 表情按钮：这一帧哪种表情分量最大（过半）就亮哪个；点了在这一帧切过去（前面 0.2 秒过渡） */
function CharacterEmotionPanel({ node }: { node: Scene3dNode }) {
  const { timelineId, fps } = useScene3dCtx()
  const frame = useScene3d((s) => s.frame)
  let current: string | null = null
  let best = 50
  const emotions = isXiaoju(node) ? XIAOJU_EMOTIONS : CHARACTER_EMOTIONS
  for (const item of emotions) {
    const value = numAt(node, item.key, frame, 0)
    if (value >= best) {
      best = value
      current = item.key
    }
  }
  const options: Array<{ key: string | null; label: string }> = [{ key: null, label: '自然' }, ...emotions]
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <p className="s3d-camtrack-status">
        {isXiaoju(node) ? '小桔 · 专属表情' : '点击表情应用到当前帧'}，提前最多 0.2 秒过渡。已生成的口型优先。
      </p>
      <div className="s3d-emotion-grid">
        {options.map((item) => (
          <button
            key={item.key ?? 'neutral'}
            aria-pressed={current === item.key}
            type="button"
            className={`s3d-camtrack-btn${current === item.key ? ' on' : ''}`}
            title={item.key ? `第 ${frame} 帧起换成「${item.label}」` : `第 ${frame} 帧起回到自然的表情`}
            onClick={() => editGraph(timelineId, `换表情：${item.label}`, (g) => setCharacterEmotion(g, node.id, item.key, frame, fps * 0.2))}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function CharacterLipsyncPanel({ node }: { node: Scene3dNode }) {
  const { timelineId, hostClipId, length } = useScene3dCtx()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const openKeys = isAnimated(node.params?.mouthOpen) ? node.params.mouthOpen.keys.length : 0
  const baked = openKeys > 0
  const generate = async (): Promise<void> => {
    setBusy(true)
    setMessage(null)
    try {
      const result = await planCharacterMouth(useEditor.getState().project, timelineId, hostClipId, length)
      if (!result.ok) {
        setMessage({ text: result.message, error: true })
        return
      }
      const { plan } = result
      editGraph(timelineId, '按口播生成嘴型', (g) => {
        let next = setParam(g, node.id, 'mouthOpen', { keys: plan.open })
        next = setParam(next, node.id, 'mouthWidth', plan.width.length ? { keys: plan.width } : undefined)
        // 嘴型以口播为准：自动一张一合的「说话」关掉，不然两份叠在一起
        return setParam(next, node.id, 'talk', 0)
      })
      const where = plan.where === 'inside' ? '3D合成里面的口播' : '时间线上同一时段的口播'
      const text =
        plan.mode === 'transcript'
          ? `已按${where}对好口型：${plan.syllables} 个字，「张嘴」${plan.open.length} 个关键帧、「嘴宽」${plan.width.length} 个；「说话」已关掉`
          : `${where}还没有转写，先按音量开合（「张嘴」${plan.open.length} 个关键帧）；给口播做一下语音识别再生成，嘴型会按字一张一合、更准`
      setMessage({ text, error: false })
      useEditor.getState().setStatus(text)
    } catch (error) {
      setMessage({ text: `嘴型没生成出来：${error instanceof Error ? error.message : String(error)}`, error: true })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <p className="s3d-camtrack-status">
        {baked
          ? `嘴型已按口播生成（「张嘴」${openKeys} 个关键帧）。3D合成片段在时间线上挪了位置、口播改了，重新生成一次`
          : '按口播对口型：3D合成里面放着口播就用它，没有就用这个片段在时间线上同一时段的口播；有语音识别（转写）的按字一张一合，没有的按音量'}
      </p>
      <div className="s3d-camtrack-actions">
        <button
          type="button"
          className="s3d-camtrack-btn primary"
          disabled={busy}
          title="按口播的字级时间戳和音量，把嘴型写成「张嘴」「嘴宽」关键帧（原来这两条的关键帧换掉），「说话」关掉；一步撤销"
          onClick={() => void generate()}
        >
          {busy ? '正在读口播…' : baked ? '重新生成嘴型' : '按口播生成嘴型'}
        </button>
        {baked && !busy ? (
          <button
            type="button"
            className="s3d-camtrack-btn"
            title="去掉「张嘴」「嘴宽」的关键帧（嘴回到闭着），一步撤销"
            onClick={() => {
              editGraph(timelineId, '清除嘴型', (g) => setParam(setParam(g, node.id, 'mouthOpen', undefined), node.id, 'mouthWidth', undefined))
              setMessage(null)
            }}
          >
            清除嘴型
          </button>
        ) : null}
      </div>
      {message ? <p className={`s3d-camtrack-msg${message.error ? ' error' : ''}`}>{message.text}</p> : null}
    </div>
  )
}

/** 文字拆分：拆出来几块、是哪几个字；一键接到曲线实例 */
function TextSplitPanel({ node }: { node: Scene3dNode }) {
  const { timelineId, graph } = useScene3dCtx()
  const link = graph.links.find((item) => item.to[0] === node.id && item.to[1] === 'text')
  const text = link ? graph.nodes.find((item) => item.id === link.from[0]) : undefined
  const units = textSplitUnitsOf(text, node)
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <p className="s3d-camtrack-status">
        {!text
          ? '文字口还没接：把文字节点的「文字」口（绿色）连到这里'
          : units.length
            ? `拆成 ${units.length} 块：${units
              .slice(0, 24)
              .map((unit) => unit.text)
              .join(' / ')}${units.length > 24 ? ' …' : ''}`
            : '文字是空的'}
      </p>
      <div className="s3d-camtrack-actions">
        <button
          type="button"
          className="s3d-camtrack-btn"
          disabled={!units.length}
          title="每个输出口按顺序接到曲线实例的输入 1、2、3…，数量设成字数、按输入轮流（下游没有曲线实例就新加一个 + 一条圆弧）"
          onClick={() => {
            let count = 0
            editGraph(timelineId, '文字拆分接到曲线实例', (g) => {
              const result = wireSplitToCurve(g, node.id)
              if (!result) return g
              count = result.count
              return result.graph
            })
            if (count) useEditor.getState().setStatus(`已按顺序接好 ${count} 块：字沿着曲线排开（改曲线的形状、曲线实例的「起点 / 终点 / 偏移」调排法）`)
          }}
        >
          一键接到曲线实例
        </button>
      </div>
    </div>
  )
}

/** 图层列表里一层的摘要：混合模式、不透明度（默认的不写） */
function layerSummary(node: Scene3dNode, slot: number, frame: number): string {
  const D = LAYER_DEFAULTS
  const blend = strOf(node, layerParamKey(slot, 'blend'), D.blend)
  const opacity = Math.round(numAt(node, layerParamKey(slot, 'opacity'), frame, D.opacity))
  const parts = [blend === D.blend ? '' : (BLEND_MODES.find((item) => item.value === blend)?.label ?? blend), opacity === D.opacity ? '' : `${opacity}%`]
  return parts.filter(Boolean).join(' · ')
}

/**
 * 图层节点：从上到下列出各层（图层 1 盖在最上面）。拖住 ⋮⋮ 上下挪、或点 ↑ ↓ 改前后顺序（一步撤销），
 * ● 显示 / 隐藏，点名字展开这一层的不透明度、混合模式、偏移、缩放（能打关键帧，跟着层走），× 移出这一层
 */
function LayersPanel({ node }: { node: Scene3dNode }) {
  const { timelineId, graph } = useScene3dCtx()
  const frame = useScene3d((s) => s.frame)
  const layers = layersOf(graph, node.id)
  const [open, setOpen] = useState<number | null>(null)
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null)
  const listRef = useRef<HTMLOListElement>(null)
  // 拖动中按拖到的位置先排给你看（松手才写进工程）
  const shown = drag ? (() => {
    const order = [...layers]
    const [moved] = order.splice(drag.from, 1)
    if (moved) order.splice(drag.to, 0, moved)
    return order
  })() : layers
  /** 排完序插口号重排成 1、2、3…：展开着的那层跟着它走 */
  const follow = (order: typeof layers): void => {
    const openEntry = layers.find((entry) => entry.slot === open)
    const at = openEntry ? order.indexOf(openEntry) : -1
    setOpen(at >= 0 ? at + 1 : null)
  }
  const move = (from: number, to: number): void => {
    if (from === to || to < 0 || to >= layers.length) return
    const order = [...layers]
    const [moved] = order.splice(from, 1)
    if (moved) order.splice(to, 0, moved)
    editGraph(timelineId, '调整图层顺序', (g) => moveLayer(g, node.id, from, to))
    follow(order)
  }
  const onGrip = (event: ReactPointerEvent<HTMLElement>, index: number): void => {
    if (event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    // 按按下那一刻各层的位置算：鼠标在几层（不算自己）的中线下面，就排到第几个
    const items = [...(listRef.current?.querySelectorAll<HTMLElement>(':scope > .s3d-layer') ?? [])]
    const mids = items.map((el) => {
      const rect = el.getBoundingClientRect()
      return rect.top + rect.height / 2
    })
    let current = { from: index, to: index }
    setDrag(current)
    const onMove = (e: PointerEvent): void => {
      let to = 0
      mids.forEach((mid, i) => {
        if (i !== index && e.clientY > mid) to += 1
      })
      if (to !== current.to) {
        current = { from: index, to }
        setDrag(current)
      }
    }
    const stop = (commit: boolean): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      setDrag(null)
      if (commit) move(current.from, current.to)
    }
    const onUp = (): void => stop(true)
    const onCancel = (): void => stop(false)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  }
  return (
    <div className="s3d-prop-group s3d-layers">
      <div className="s3d-prop-group-head">图层（上面的盖住下面的）</div>
      {layers.length ? (
        <ol ref={listRef} className={`s3d-layer-list${drag ? ' dragging' : ''}`}>
          {shown.map((entry) => {
            const index = layers.indexOf(entry)
            const at = shown.indexOf(entry)
            const visible = boolOf(node, layerParamKey(entry.slot, 'visible'), LAYER_DEFAULTS.visible)
            const name = entry.source ? nodeLabel(entry.source) : '（节点不在了）'
            const summary = layerSummary(node, entry.slot, frame)
            const expanded = open === entry.slot && !drag
            return (
              <li key={entry.slot} className={`s3d-layer${expanded ? ' open' : ''}${drag && drag.from === index ? ' held' : ''}${visible ? '' : ' hidden'}`}>
                <div className="s3d-layer-row">
                  <span className="s3d-layer-grip" title="拖着上下挪（改前后顺序）" onPointerDown={(event) => onGrip(event, index)}>
                    ⋮⋮
                  </span>
                  <button
                    type="button"
                    className={`s3d-layer-eye${visible ? ' on' : ''}`}
                    title={visible ? '隐藏这一层' : '显示这一层'}
                    onClick={() =>
                      editGraph(timelineId, `${visible ? '隐藏' : '显示'}图层「${name}」`, (g) =>
                        setParam(g, node.id, layerParamKey(entry.slot, 'visible'), visible ? false : undefined)
                      )
                    }
                  >
                    {visible ? '●' : '○'}
                  </button>
                  <button type="button" className="s3d-layer-name" title={`${name}：点一下展开这一层的设置`} onClick={() => setOpen(expanded ? null : entry.slot)}>
                    <i>{at + 1}</i>
                    <b>{name}</b>
                    {summary ? <span>{summary}</span> : null}
                  </button>
                  <button type="button" className="s3d-layer-btn" disabled={index === 0} title="往上挪一层" onClick={() => move(index, index - 1)}>
                    ↑
                  </button>
                  <button type="button" className="s3d-layer-btn" disabled={index === layers.length - 1} title="往下挪一层" onClick={() => move(index, index + 1)}>
                    ↓
                  </button>
                  <button
                    type="button"
                    className="s3d-layer-btn"
                    title="移出这一层（断开连线，图本身的节点留着）"
                    onClick={() => {
                      editGraph(timelineId, `移出图层「${name}」`, (g) => removeLayer(g, node.id, entry.slot))
                      follow(layers.filter((item) => item !== entry))
                    }}
                  >
                    ×
                  </button>
                </div>
                {expanded ? (
                  <div className="s3d-layer-props">
                    {layerParamDefs(entry.slot)
                      .filter((def) => def.kind !== 'bool')
                      .map((def) => (
                        <ParamRow key={def.key} node={node} def={def} />
                      ))}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
      ) : (
        <p className="s3d-camtrack-status">还没有图层：把素材输入、文字、纯色、渲染3D 这些节点的图像口接到图层节点左边的插口上，接一个多一层</p>
      )}
    </div>
  )
}

/** 2D 合并：一键换成图层节点（画面不变，之后能随时排前后） */
function Merge2dPanel({ node }: { node: Scene3dNode }) {
  const { timelineId } = useScene3dCtx()
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <div className="s3d-camtrack-actions">
        <button
          type="button"
          className="s3d-camtrack-btn"
          title="前景当图层 1、背景当下面一层（背景接的又是合并就一串摊开），混合模式、不透明度、偏移、缩放和关键帧都带过去，画面不变"
          onClick={() => {
            let made: { id: string; layers: number } | null = null
            editGraph(timelineId, '合并转成图层', (g) => {
              const result = mergeToLayers(g, node.id)
              if (!result) return g
              made = { id: result.id, layers: result.layers }
              return result.graph
            })
            const result = made as { id: string; layers: number } | null
            if (!result) {
              useEditor.getState().setStatus('这个合并还没接图，没有可以转的')
              return
            }
            useScene3d.getState().select([result.id], result.id)
            useEditor.getState().setStatus(`已转成图层节点（${result.layers} 层）：属性面板里拖着排前后顺序`)
          }}
        >
          转成图层（能排前后）
        </button>
      </div>
    </div>
  )
}

/** 节点组：里面有几个节点、露出来哪些插口；进入 / 解组 */
function GroupPanel({ node }: { node: Scene3dNode }) {
  const { timelineId, graph } = useScene3dCtx()
  const inside = graph.nodes.filter((item) => item.group === node.id).length
  const ports = groupPorts(graph, node)
  return (
    <div className="s3d-prop-group s3d-camtrack">
      <p className="s3d-camtrack-status">
        {`组里 ${inside} 个节点 · 露出 ${ports.ins.length} 个输入、${ports.outs.length} 个输出`}
        {ports.outs.length ? `（${ports.outs.map((port) => port.label).join('、')}）` : ''}
      </p>
      <div className="s3d-camtrack-actions">
        <button type="button" className="s3d-camtrack-btn" onClick={() => useScene3d.getState().setGroupLevel(node.id)}>
          进入组（Tab）
        </button>
        <button
          type="button"
          className="s3d-camtrack-btn"
          onClick={() => {
            const children = graph.nodes.filter((item) => item.group === node.id).map((item) => item.id)
            editGraph(timelineId, '解组', (g) => ungroup(g, node.id))
            useScene3d.getState().select(children, children[0] ?? null)
          }}
        >
          解组
        </button>
      </div>
    </div>
  )
}

/** 出现时间段（片段内帧号）：从第几帧出现、到第几帧消失；关键帧时间线上的片段条改的也是它 */
function TimeRangePanel({ node }: { node: Scene3dNode }) {
  const { timelineId, length, fps } = useScene3dCtx()
  const span = timeSpanOf(node, length)
  const whole = span.start === 0 && span.end >= length
  const write = (start: number, end: number): void => {
    const s = Math.max(0, Math.min(length - 1, Math.round(start)))
    const e = Math.max(s + 1, Math.min(length, Math.round(end)))
    editGraph(timelineId, '改出现时间', (g) => setTimeSpan(g, node.id, s, e, length), `time:${node.id}`)
  }
  const field = (value: number, onChange: (next: number) => void, max: number): JSX.Element => (
    <input
      type="number"
      className="s3d-time-input"
      min={0}
      max={max}
      value={value}
      onChange={(event) => {
        const next = Number(event.target.value)
        if (Number.isFinite(next)) onChange(next)
      }}
    />
  )
  return (
    <div className="s3d-prop-group">
      <div className="s3d-prop-group-head s3d-time-head">出现时间</div>
      <div className="s3d-prop-row">
        <span className="s3d-prop-label">出现</span>
        {field(span.start, (next) => write(next, span.end), length - 1)}
        <span className="s3d-time-sec">帧 · {(span.start / fps).toFixed(2)} 秒</span>
      </div>
      <div className="s3d-prop-row">
        <span className="s3d-prop-label">消失</span>
        {field(span.end, (next) => write(span.start, next), length)}
        <span className="s3d-time-sec">帧 · {(span.end / fps).toFixed(2)} 秒</span>
      </div>
      {whole ? null : (
        <button type="button" className="s3d-camtrack-btn s3d-time-reset" onClick={() => write(0, length)}>
          从头到尾都在
        </button>
      )}
    </div>
  )
}

/** 右边的节点属性：选中节点的参数，按分组排；参数旁的菱形打关键帧（实心 = 有关键帧） */
export function NodeProps() {
  const { graph, timelineId } = useScene3dCtx()
  const active = useScene3d((s) => s.active)
  const [folded, setFolded] = useState<Set<string>>(new Set())
  const node = graph.nodes.find((item) => item.id === active)
  const def = node ? nodeDef(node.type) : undefined
  const [name, setName] = useState('')
  // 没起名的节点显示的名字跟着内容变（遮罩 · 星形、曲线 · 圆环、文字的第一行）：换了形状这里也跟着换
  const shownLabel = node ? nodeLabel(node) : ''
  useEffect(() => setName(shownLabel), [node?.id, node?.name, shownLabel])

  if (!node) {
    return (
      <section className="s3d-panel s3d-props">
        <header className="s3d-panel-head">
          <span className="s3d-panel-title">节点属性</span>
        </header>
        <div className="s3d-empty-hint">在节点区选中一个节点</div>
      </section>
    )
  }
  const groups: Array<{ name: string; params: ParamDef[] }> = []
  for (const param of def?.params ?? []) {
    if (param.visible && !param.visible(node)) continue
    let group = groups.find((item) => item.name === param.group)
    if (!group) groups.push((group = { name: param.group, params: [] }))
    group.params.push(param)
  }
  const category = def ? CATEGORIES.find((item) => item.id === def.category) : undefined
  return (
    <section className="s3d-panel s3d-props">
      <header className="s3d-panel-head">
        <span className="s3d-panel-title">节点属性</span>
      </header>
      <div className="s3d-props-body">
        <div className="s3d-props-title">
          <i style={{ background: def ? categoryColor(def.category) : '#6d727a' }} />
          <input
            className="s3d-props-name"
            value={name}
            title="节点名字（只在节点区显示）"
            onChange={(event) => setName(event.target.value)}
            onBlur={() => {
              // 没改（文字节点没起名时显示的是内容第一行，原样写回去就再也不跟着内容变了）
              if (name === nodeLabel(node)) return
              editGraph(timelineId, '重命名节点', (g) => renameNode(g, node.id, name === def?.label ? '' : name))
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') (event.target as HTMLInputElement).blur()
              if (event.key === 'Escape') setName(nodeLabel(node))
            }}
          />
          <span className="s3d-props-kind">{def ? `${category?.label ?? ''} · ${def.label}` : node.type}</span>
        </div>
        {!def ? <div className="s3d-empty-hint">这一版不认识「{node.type}」节点，原样保留、不参与渲染</div> : null}
        {node.type === 'cameraTrack' ? <CameraTrackPanel node={node} /> : null}
        {node.type === 'model' ? <ModelPanel node={node} /> : null}
        {node.type === 'character' || isXiaoju(node) ? <CharacterPanel node={node} /> : null}
        {node.type === 'textSplit' ? <TextSplitPanel node={node} /> : null}
        {node.type === 'group' ? <GroupPanel node={node} /> : null}
        {node.type === 'layers2d' ? <LayersPanel node={node} /> : null}
        {node.type === 'merge2d' ? <Merge2dPanel node={node} /> : null}
        {TIMED_TYPES.has(node.type) ? <TimeRangePanel node={node} /> : null}
        {node.type === 'curve' ? <CurvePanel node={node} /> : null}
        {node.type === 'mask' || node.type === 'planeSplit' ? <MaskPanel node={node} /> : null}
        {node.type === 'aiMatte' ? <AiMattePanel node={node} /> : null}
        {node.type === 'customMatte' ? <CustomMattePanel node={node} /> : null}
        {node.type === 'planarTrack' ? <PlanarTrackPanel node={node} /> : null}
        {node.type === 'wrap' ? <WrapPanel node={node} /> : null}
        {node.type === 'plane' && !boolOf(node, 'followCamera', false) ? (
          <div className="s3d-prop-group s3d-camtrack">
            <div className="s3d-camtrack-actions">
              <button
                type="button"
                className="s3d-camtrack-btn"
                title={
                  '视口切到摄像机视角，把这张平面的角拖到画面上对应的地方（墙上的海报、桌面、屏幕），平面自己摆好位置和朝向；' +
                  '换一帧再钉几个，远近和大小也一起解出来。快捷键：视口里按 P'
                }
                onClick={() => useScene3d.getState().requestPinTool(node.id)}
              >
                钉到画面上
              </button>
            </div>
          </div>
        ) : null}
        {groups.map((group) => {
          const closed = folded.has(group.name)
          return (
            <div key={group.name} className="s3d-prop-group">
              <button
                type="button"
                className="s3d-prop-group-head"
                onClick={() => {
                  const next = new Set(folded)
                  if (closed) next.delete(group.name)
                  else next.add(group.name)
                  setFolded(next)
                }}
              >
                {closed ? '▸' : '▾'} {group.name}
              </button>
              {closed ? null : group.params.map((param) => <ParamRow key={param.key} node={node} def={param} />)}
            </div>
          )
        })}
        {isXiaoju(node) ? (
          <p className="s3d-props-note">在「小桔表情」里混合表情，在「五官」里调视线和嘴宽。切回「自然」只重置表情，保留动作和口型。</p>
        ) : def?.note ? <p className="s3d-props-note">{def.note}</p> : null}
        {groups.length ? (
          <p className="s3d-props-note s3d-props-keys">◀ ▶ 跳到这个参数的上一个 / 下一个关键帧 · ◆ 记 / 删关键帧（右键清掉全部）· ↺ 或 Alt+点参数名 / 数值：恢复默认</p>
        ) : null}
      </div>
    </section>
  )
}
