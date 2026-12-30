import { isMattingEffectId } from '../../../shared/matting'
import { legacyBallTitle } from '../lib/ballLayers'
import { bookHasStill } from '../lib/bookTiming'
import { timelineElements } from '../lib/timelineElements'
import { ElementEdit } from './ElementEdit'
import { GraphicEdit } from './GraphicEdit'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  canDetachClipAudio,
  canRestoreAudio,
  clipDurationFrames,
  clipEndFrame,
  clipIsPreviewHidden,
  compoundChildOfClip,
  compoundContentFrames,
  getTimeline,
  isEffectChainAsset,
  pictureFields,
  type PictureKey,
  transitionShortfall,
  type Asset,
  type Clip,
  type TransitionAlign
} from '@kb/project-schema'
import {
  EFFECT_PARAM_GROUPS,
  hasPictureControls,
  hasOpacityControl,
  MOTION_PARAM_GROUPS,
  STICKER_PARAM_GROUPS,
  TRANSITION_PARAM_GROUPS,
  effectAssetById,
  usesBeatTrack,
  effectBeats,
  effectControls,
  effectIdFromPath,
  isPluginEffectId,
  pluginEffectOwner,
  pluginIdOfEffect,
  effectSupportsKeyframe,
  formatMotionValue,
  isMaterialSlot,
  mergeEffectParams,
  mergeMotionParams,
  mergeStickerParams,
  motionAssetById,
  CURSOR_FLEET_ID,
  type MotionAssetDef,
  motionControls,
  paramNumberBounds,
  sameMotionValue,
  motionIdFromPath,
  stickerAssetById,
  type StickerAssetDef,
  stickerControls,
  stickerIdFromPath,
  attachedTransition,
  findTransitionJunction,
  mergeTransitionParams,
  transitionAssetById,
  transitionCapacityFrames,
  transitionControls,
  transitionRoom,
  usesStrokePath,
  TRACK_IDS,
  FACE_MESH_IDS,
  type MotionParamDef,
  type MotionParamValue,
  type MotionValues
  , fontOptions
  , paramApplies
  , SUBTITLE_ANIM_PRESETS
} from '@kb/preview-engine'
import {
  applyParamTracks,
  clipOpacityAt,
  paramTrackAt,
  assignMaterialSlots,
  hasParamKeyframeAt,
  isMaterialAsset,
  materialClipsFor,
  materialClipIdOf,
  parseSpeedCurve,
  resolveSpeedCurve,
  type MaterialPick,
  type TimelineContext
} from '@kb/composition-graph'
import { assetKindLabel } from '../lib/assetKind'
import { DoodleEditor } from './DoodleEditor'
import { SpeedCurveEditor } from './SpeedCurveEditor'
import { ColorCurveEditor } from './ColorCurveEditor'
import { ColorInput } from './ColorInput'
import { TrackPanel } from './TrackPanel'
import { FacePanel } from './FacePanel'
import { captureImportTarget, ingestImported } from '../lib/ingestMedia'
import { dissolveCompoundClip, enterCompoundClip } from '../lib/timelineNav'
import { openScene3dForClip } from '../lib/scene3dActions'
import { experimentalOffMessage, useExperimental } from '../lib/experimental'
import { clipSoundCues, clipSoundState, detachClipSound, motionSoundReport, restoreClipSound, setClipSoundEnabled } from '../lib/motionSound'
import { formatTimecode } from '../lib/time'
import { desktopCall, uiAction, uiFail, uiWarn } from '../lib/uiLog'
import { withShortcut } from '../lib/shortcuts/dispatcher'
import { useInstalledFontsRev } from '../lib/fontInstall'
import { useShortcuts } from '../store/shortcutStore'
import { maxOutFrameOf, playheadOf, useEditor, visualPatch } from '../store'
import { GsStageEdit } from './GsStageEdit'
import { useCover } from '../store/coverStore'
import { COVER_KIND_LABEL, coverSize } from '../lib/coverDraw'
import { CoverCommonProps, CoverLayerProps } from './CoverLayerProps'
import { SaasMgSceneSection } from './SaasMgSceneSection'

/**
 * 参数面板里的「导入图片」：选一张图入库，再把它的路径写回参数。
 *
 * 原来这里是裸的 `void (async () => {…})()`，importMedia 或入库一旦抛异常
 * 就变成未处理的 Promise 拒绝 —— 用户点了按钮之后界面毫无反应，日志里也没有痕迹。
 */
function importImageParam(
  cat: string,
  paramKey: string,
  fps: number,
  addAssets: (assets: Asset[]) => void,
  apply: (path: string) => void
): void {
  const current = captureImportTarget(useEditor.getState().project.activeTimelineId)
  uiAction(cat, '导入图片参数', { 参数: paramKey })
  void (async () => {
    try {
      const picked = await desktopCall(cat, 'importMedia', () => window.desktop.importMedia(fps), {
        data: { 参数: paramKey }
      })
      const imported = await ingestImported(picked, fps, addAssets, useEditor.getState().setStatus, undefined, current)
      if (!current()) return
      const picture = imported.find((item) => item.kind === 'image') ?? imported[0]
      if (picture?.kind === 'image') {
        apply(picture.path)
        uiAction(cat, '图片参数已设置', { 参数: paramKey, 素材: picture.name })
        return
      }
      // 选了文件但没有一张能当图片用：参数不会变，界面上等于「点了没反应」
      uiWarn(cat, '导入的素材里没有图片，参数未改动', {
        参数: paramKey,
        入库数: imported.length,
        类型: imported.map((item) => item.kind)
      })
      useEditor.getState().setStatus('没有可用的图片')
    } catch (error) {
      if (current()) useEditor.getState().setStatus(uiFail(cat, '导入图片失败', error, { 参数: paramKey }))
    }
  })()
}

/** 「进入 3D合成」。3D合成是实验功能：没在「设置 → 实验功能」里打开时灰掉、点不动 */
function EnterScene3dButton({ clipId }: { clipId: string }) {
  const enabled = useExperimental('scene3d')
  return (
    // 灰掉的按钮自己不出悬停提示，提示挂在外面这一层上
    <span className="btn-tip-wrap" title={enabled ? undefined : experimentalOffMessage('scene3d')}>
      <button
        type="button"
        className="btn"
        style={{ marginTop: 8 }}
        disabled={!enabled}
        onClick={() => useEditor.getState().setStatus(openScene3dForClip(clipId).message)}
      >
        {enabled ? '进入 3D合成' : '进入 3D合成（实验功能未开启）'}
      </button>
    </span>
  )
}

function Field({ label, value, title }: { label: string; value: string; title?: string }) {
  return (
    <div className="field">
      <label>{label}</label>
      <span title={title}>{value}</span>
    </div>
  )
}

/** 小数位 → 量化精度。把浮点误差（0.30000000000000004）压掉 */
function quantize(value: number, decimals: number): number {
  const factor = 10 ** Math.max(0, Math.min(6, decimals))
  return Math.round(value * factor) / factor
}

/** 去掉小数末尾多余的 0，用于把数值写进输入框 */
function plainNumber(value: number, decimals: number): string {
  const fixed = value.toFixed(Math.max(0, Math.min(6, decimals)))
  return fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed
}

/**
 * 可拖拽、可双击输入的数值读数。
 *
 * 为什么不用 `<input type="number">`：
 * - number 输入框只能点小箭头或键入，**拖不动**。而参数面板里绝大多数调整是「试一下看效果」，
 *   拖着看实时预览比输入数字快得多，这也是所有剪辑软件的默认交互。
 * - 受控 number 输入框每敲一个字符就 clamp + round，`-12`、`0.125` 这种中间态会被吞掉 ——
 *   表现就是「输不进负数 / 输不了小数」。
 *
 * 所以这里分两个态：
 * - **读数态**：一段只读文本（带单位/百分比格式）。左右拖动改值，整个 soft 区间约 220px 拖完，
 *   落点对齐到 step；按住 Shift 快四倍、按住 Alt 精十倍（细调能落在两格之间，
 *   这是「只能整数调节」的解法）。
 * - **输入态**：双击切成纯文本框，可以输出**滑杆区间之外**的值，只受 hard 边界约束
 *   （见 `paramNumberBounds`）。回车/失焦提交，Esc 取消。
 *
 * 拖动期间不进 React 状态，只把值往外抛一次一次地提交 —— store 侧这些 action 都带
 * coalesceKey，连续写入会合并成一步撤销。
 */
function ScrubNumber({
  value,
  display,
  step,
  softMin,
  softMax,
  hardMin,
  hardMax,
  decimals,
  onChange,
  title,
  wide
}: {
  value: number
  display: string
  step: number
  softMin: number
  softMax: number
  hardMin: number
  hardMax: number
  decimals: number
  onChange: (value: number) => void
  title?: string
  /** 没有滑杆的行（帧号一类）：读数占满主列 */
  wide?: boolean
}) {
  const [editing, setEditing] = useState<string | null>(null)
  const dragRef = useRef<{ x: number; base: number; moved: boolean } | null>(null)

  const commit = (raw: string): void => {
    setEditing(null)
    const text = raw.trim().replace(/[%°xX×]+$/, '')
    if (!text) return
    const next = Number(text)
    if (!Number.isFinite(next)) {
      useEditor.getState().setStatus(`「${raw}」不是数字`)
      return
    }
    const clamped = Math.max(hardMin, Math.min(hardMax, next))
    if (Math.abs(clamped - next) > 1e-9) {
      useEditor.getState().setStatus(`超出可取范围，已按 ${plainNumber(clamped, decimals)} 处理`)
    }
    onChange(quantize(clamped, decimals))
  }

  if (editing !== null) {
    return (
      <input
        className={`param-input${wide ? ' param-input--wide' : ''}`}
        // 受控用局部状态：这里存的是**用户正在敲的字符串**，不是数值，
        // 否则 "-"、"0." 这种中间态会被 Number() 吃掉
        value={editing}
        autoFocus
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setEditing(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit((event.target as HTMLInputElement).value)
            return
          }
          if (event.key === 'Escape') {
            event.preventDefault()
            setEditing(null)
            return
          }
          // 上下箭头在输入态也能微调，和常规数值框一致
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault()
            const dir = event.key === 'ArrowUp' ? 1 : -1
            const base = Number((event.target as HTMLInputElement).value)
            const from = Number.isFinite(base) ? base : value
            const unit = event.shiftKey ? step * 10 : event.altKey ? step / 10 : step
            const next = Math.max(hardMin, Math.min(hardMax, from + dir * unit))
            setEditing(plainNumber(quantize(next, decimals), decimals))
          }
        }}
      />
    )
  }

  return (
    <em
      className={`param-value param-value--scrub${wide ? ' param-value--wide' : ''}`}
      role="spinbutton"
      tabIndex={0}
      aria-valuenow={value}
      aria-valuemin={hardMin}
      aria-valuemax={hardMax}
      title={
        title ??
        `左右拖动调节（Shift 快 / Alt 细），双击直接输入。滑杆范围 ${plainNumber(softMin, decimals)} ~ ${plainNumber(softMax, decimals)}，手输可到 ${plainNumber(hardMin, decimals)} ~ ${plainNumber(hardMax, decimals)}`
      }
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        dragRef.current = { x: event.clientX, base: value, moved: false }
      }}
      onPointerMove={(event) => {
        const drag = dragRef.current
        if (!drag) return
        const dx = event.clientX - drag.x
        // 起手 3px 内不算拖动：否则双击的第一下会被当成一次微小拖动，值被改掉
        if (!drag.moved && Math.abs(dx) < 3) return
        drag.moved = true
        const span = Math.max(step, softMax - softMin)
        // 整个滑杆区间约 220px 拖完，和滑杆手感接近
        const perPx = (span / 220) * (event.shiftKey ? 4 : event.altKey ? 0.125 : 1)
        const unit = event.altKey ? step / 10 : step
        const raw = drag.base + dx * perPx
        const snapped = Math.round(raw / unit) * unit
        const clamped = Math.max(softMin, Math.min(softMax, snapped))
        const next = quantize(clamped, decimals)
        if (Math.abs(next - value) > 1e-9) onChange(next)
      }}
      onPointerUp={(event) => {
        event.currentTarget.releasePointerCapture(event.pointerId)
        dragRef.current = null
      }}
      onPointerCancel={() => {
        dragRef.current = null
      }}
      onDoubleClick={() => setEditing(plainNumber(value, decimals))}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === 'F2') {
          event.preventDefault()
          setEditing(plainNumber(value, decimals))
          return
        }
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
          event.preventDefault()
          const dir = event.key === 'ArrowUp' ? 1 : -1
          const unit = event.shiftKey ? step * 10 : event.altKey ? step / 10 : step
          onChange(quantize(Math.max(softMin, Math.min(softMax, value + dir * unit)), decimals))
        }
      }}
    >
      {display}
    </em>
  )
}

/**
 * 属性面板里所有数值参数的唯一一行。
 *
 * 统一提供：滑杆（有 soft 区间时）· ∓ 精确微调 · 可拖拽可双击输入的读数 · 秒表（关键帧）
 * · ↺ 重置。以前这三件事分散在 `ClipNumber`（只能整数、无拖拽、无重置）、
 * `ClipSlider`（只有滑杆，连数值都看不到具体值）、`MotionControl`（只读数值）三套控件里，
 * 所以同一个面板上不同参数的可操作性完全不一样。
 *
 * 列数固定 7 列（见 styles.css 的 .param-row），缺的格子渲染空占位，保证上下对齐。
 */
function NumberRow({
  label,
  title,
  value,
  softMin,
  softMax,
  hardMin,
  hardMax,
  step,
  decimals,
  display,
  fallback,
  slider = true,
  aside,
  onChange,
  keyframe
}: {
  label: string
  title?: string
  value: number
  softMin: number
  softMax: number
  hardMin?: number
  hardMax?: number
  step: number
  decimals?: number
  display: string
  /** 有默认值才显示重置按钮 */
  fallback?: number
  /** 没有 soft 区间可言的量（帧号、起点）不画滑杆 */
  slider?: boolean
  /** 不画滑杆时主列右侧的附加说明（例如时间码） */
  aside?: string
  onChange: (value: number) => void
  keyframe?: KeyframeSlot
}) {
  const digits = decimals ?? Math.min(4, (String(step).split('.')[1] ?? '').length + 1)
  const lo = hardMin ?? softMin
  const hi = hardMax ?? softMax
  const nudge = (dir: number, fine: boolean): void => {
    const unit = fine ? step / 10 : step
    onChange(quantize(Math.max(softMin, Math.min(softMax, value + dir * unit)), digits))
  }
  const dirty = fallback !== undefined && Math.abs(value - fallback) > step / 2
  return (
    <div className={`param-row${slider ? '' : ' param-row--noslider'}`}>
      <span className="param-name" title={title ?? label}>
        {label}
      </span>
      {slider ? (
        <input
          type="range"
          className="param-slider"
          min={softMin}
          max={softMax}
          // 必须用兜底后的 step：直接传定义里可能缺失的 step，HTML 会退化成 step=1，
          // 于是 0~1 的参数在滑杆上只有 0 和 1 两个位置，而 ∓ 按钮却按 0.01 走
          step={step}
          value={Math.max(softMin, Math.min(softMax, value))}
          onChange={(event) => onChange(quantize(Number(event.target.value), digits))}
        />
      ) : (
        <ScrubNumber
          wide
          value={value}
          display={display}
          step={step}
          softMin={softMin}
          softMax={softMax}
          hardMin={lo}
          hardMax={hi}
          decimals={digits}
          onChange={onChange}
        />
      )}
      <button
        type="button"
        className="param-nudge"
        title={`−${plainNumber(step, digits)}（按住 Alt 精十倍）`}
        onClick={(event) => nudge(-1, event.altKey)}
      >
        −
      </button>
      <button
        type="button"
        className="param-nudge"
        title={`+${plainNumber(step, digits)}（按住 Alt 精十倍）`}
        onClick={(event) => nudge(1, event.altKey)}
      >
        +
      </button>
      {slider ? (
        <ScrubNumber
          value={value}
          display={display}
          step={step}
          softMin={softMin}
          softMax={softMax}
          hardMin={lo}
          hardMax={hi}
          decimals={digits}
          onChange={onChange}
        />
      ) : (
        <em className="param-value">{aside ?? ''}</em>
      )}
      {keyframe ? (
        <button
          type="button"
          className={`param-kf${keyframe.active ? ' is-on' : ''}${keyframe.onKey ? ' is-key' : ''}`}
          title={
            keyframe.active
              ? `已有 ${keyframe.count} 个关键帧：点秒表取消全部关键帧（回到静态值）`
              : '开启关键帧：在播放头处建第一个关键帧，之后改滑块就是打关键帧'
          }
          onClick={keyframe.onToggle}
        >
          <StopwatchIcon />
        </button>
      ) : (
        <span className="param-slot" aria-hidden />
      )}
      {fallback !== undefined ? (
        <button
          type="button"
          className="param-reset"
          disabled={!dirty}
          title={`重置为 ${plainNumber(fallback, digits)}（不动关键帧）`}
          onClick={() => onChange(fallback)}
        >
          ↺
        </button>
      ) : (
        <span className="param-slot" aria-hidden />
      )}
    </div>
  )
}

/** 帧数参数（起点/入点/出点/淡入淡出）：没有 soft 区间，读数就是主编辑器，右侧给时间码 */
function ClipNumber({
  label,
  value,
  min,
  max,
  onChange,
  fps,
  fallback,
  title
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
  fps?: number
  fallback?: number
  title?: string
}) {
  return (
    <NumberRow
      slider={false}
      label={label}
      title={title}
      value={value}
      softMin={min}
      softMax={max}
      step={1}
      decimals={0}
      display={String(Math.round(value))}
      aside={fps ? formatTimecode(value, fps) : ''}
      fallback={fallback}
      onChange={(next) => onChange(Math.max(min, Math.min(max, Math.round(next))))}
    />
  )
}

function ClipSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
  fallback,
  hardMin,
  hardMax,
  title,
  keyframe
}: {
  keyframe?: KeyframeSlot
  label: string
  value: number
  min: number
  max: number
  step: number
  display: string
  onChange: (value: number) => void
  /** 有默认值才显示重置按钮 */
  fallback?: number
  hardMin?: number
  hardMax?: number
  title?: string
}) {
  return (
    <NumberRow
      label={label}
      title={title}
      value={value}
      softMin={min}
      softMax={max}
      keyframe={keyframe}
      hardMin={hardMin}
      hardMax={hardMax}
      step={step}
      display={display}
      fallback={fallback}
      onChange={onChange}
    />
  )
}

function ImageField({
  label,
  value,
  images,
  onChange,
  onImport
}: {
  label: string
  value: string
  images: Asset[]
  onChange: (value: string) => void
  onImport: () => void
}) {
  const name = value ? value.split(/[/\\]/).pop() ?? value : ''
  return (
    <div className="prop-image">
      <span>{label}</span>
      <div className="prop-image-row">
        {value ? (
          <img className="prop-image-thumb" src={window.desktop.toMediaUrl(value)} alt="" />
        ) : (
          <div className="prop-image-empty">占位</div>
        )}
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">占位图</option>
          {images.map((asset) => (
            <option key={asset.id} value={asset.path}>
              {asset.name}
            </option>
          ))}
          {value && !images.some((asset) => asset.path === value) ? <option value={value}>{name}</option> : null}
        </select>
      </div>
      <div className="prop-image-actions">
        <button type="button" className="btn" onClick={onImport}>
          导入图片
        </button>
        {value ? (
          <button type="button" className="prop-clear" onClick={() => onChange('')}>
            清除
          </button>
        ) : null}
      </div>
    </div>
  )
}

type MaterialSlotView = { spec: MotionParamDef; legacy: string; pick: MaterialPick | null }

/** 包装片段（效果 / 动效 / 贴纸）的素材位。分屏不算：它自己收所有重叠画面（和引擎 imageParamsOf 一致） */
function materialHostOf(
  clip: Clip,
  asset: Asset | undefined
): { name: string; specs: MotionParamDef[]; stored: Record<string, unknown> | undefined } | null {
  if (asset?.kind === 'effect') {
    const id = clip.effect?.id ?? effectIdFromPath(asset.path)
    const def = id && !id.startsWith('fx-split-') ? effectAssetById(id) : undefined
    return def ? { name: def.name, specs: effectControls(def).filter(isMaterialSlot), stored: clip.effect?.params } : null
  }
  if (asset?.kind === 'motion') {
    const id = motionIdFromPath(asset.path)
    const def = id ? motionAssetById(id) : undefined
    return def ? { name: def.name, specs: motionControls(def).filter(isMaterialSlot), stored: clip.motion?.params } : null
  }
  if (asset?.kind === 'sticker') {
    const id = clip.sticker?.id ?? stickerIdFromPath(asset.path)
    const def = id ? stickerAssetById(id) : undefined
    return def ? { name: def.name, specs: stickerControls(def).filter(isMaterialSlot), stored: clip.sticker?.params } : null
  }
  return null
}

function materialSlotViews(
  specs: MotionParamDef[],
  stored: Record<string, unknown> | undefined,
  picks: MaterialPick[]
): MaterialSlotView[] {
  const assigned = assignMaterialSlots(
    specs.map((spec) => spec.key),
    stored,
    picks
  )
  return specs.map((spec) => {
    const raw = stored?.[spec.key]
    return { spec, legacy: typeof raw === 'string' && !materialClipIdOf(raw) ? raw.trim() : '', pick: assigned.get(spec.key) ?? null }
  })
}

/**
 * 素材位：画面从时间线上来，和多轨分屏一样 —— 不在这里选图。
 * 和这段包装时间重叠的图片 / 视频片段（口播主画面除外）按轨道从下到上、同一条轨按先后依次填进来。
 * 参数里直接写了图片路径的（旧工程、AI 填的）照样生效，列出来、能清掉改用轨道素材。
 * 空位只列第一个，后面的空位合成一句，不然 6 个位的效果会排出一长串「空」。
 */
function MaterialSlots({ slots, onClear }: { slots: MaterialSlotView[]; onClear: (key: string) => void }) {
  const firstEmpty = slots.findIndex((slot) => !slot.legacy && !slot.pick)
  const shown = slots.filter((slot, index) => slot.legacy || slot.pick || index === firstEmpty)
  const rest = slots.length - shown.length
  return (
    <>
      <p className="hint">
        把图片或视频放到口播上方的轨道、和这段时间重叠：按轨道从下到上（同一条轨按先后）依次填进下面的位置。播到这段时它们只出现在包装里，声音照常。
      </p>
      {shown.map(({ spec, legacy, pick }) => {
        const thumb = legacy || (pick?.asset.kind === 'image' ? pick.asset.proxyPath ?? pick.asset.path : '')
        const name = legacy ? legacy.split(/[/\\]/).pop() ?? legacy : pick?.asset.name ?? ''
        return (
          <div key={spec.key} className="prop-image">
            <span>{spec.label}</span>
            <div className="prop-image-row">
              {thumb ? (
                <img className="prop-image-thumb" src={window.desktop.toMediaUrl(thumb)} alt="" />
              ) : (
                <div className="prop-image-empty">{pick ? assetKindLabel(pick.asset) : '空'}</div>
              )}
              <span className="prop-material-name" title={legacy || pick?.asset.path}>
                {legacy ? `${name}（参数里写的图）` : pick ? `${pick.track.name} · ${name}` : '还没有素材'}
              </span>
            </div>
            {legacy ? (
              <div className="prop-image-actions">
                <button type="button" className="prop-clear" onClick={() => onClear(spec.key)}>
                  清除，改用轨道素材
                </button>
              </div>
            ) : null}
          </div>
        )
      })}
      {rest > 0 ? <p className="hint">另有 {rest} 个位置空着，素材多了依次往后填。</p> : null}
    </>
  )
}

/**
 * 字幕参数的默认值。
 *
 * 以前这些数字散落在每个控件的 `?? 0.72` 里，于是重置按钮**没有依据**（控件不知道
 * 默认值是多少），只能靠分组级的「重置字幕样式」一次清空全部。集中一份之后每个参数
 * 都能单独重置，`?? ` 兜底也不会出现两处写成不同值的情况。
 */
const SUBTITLE_DEFAULTS = {
  strokeWidth: 0.12,
  bgOpacity: 0.72,
  letterSpacing: 0,
  lineHeight: 1.18,
  maxWidth: 0.92,
  x: 0.5,
  secondScale: 0.7,
  secondGap: 0.35,
  accentScale: 1.25,
  rollDim: 0.78,
  rollBlur: 0.55,
  scale: 1,
  y: 0.86,
  animSec: 0.35,
  outSec: 0.25
}


/** 秒表图标（关键帧开关） */
function StopwatchIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 1.5h6v2.4H9z" fill="currentColor" />
      <path d="M12 4.6a8.4 8.4 0 1 0 0 16.8 8.4 8.4 0 0 0 0-16.8Zm0 2.2a6.2 6.2 0 1 1 0 12.4 6.2 6.2 0 0 1 0-12.4Z" fill="currentColor" />
      <path d="M12.9 8.4h-1.8v5.1l3.9 2.3.9-1.5-3-1.8z" fill="currentColor" />
    </svg>
  )
}

type KeyframeSlot = {
  /** 这个参数已经有（数值型）关键帧 */
  active: boolean
  count: number
  /** 播放头正好落在某个关键帧上 */
  onKey: boolean
  onToggle: () => void
}

/**
 * 一组参数按 section 分节（排版 / 分屏的「元件」组：每个元件 / 图片格一节，可折叠）；没有 section 的照常一行行排。
 * 节默认收起，这一节里有参数改过（和默认值不同）时默认展开、标题后面标「已改」。收起的节不渲染里面的控件。
 */
function ParamSections({
  specs,
  values,
  scope,
  render
}: {
  specs: MotionParamDef[]
  values: MotionValues
  /** 换了效果要重建折叠状态：节的 key 带上它 */
  scope: string
  render: (spec: MotionParamDef) => ReactNode
}) {
  const blocks: Array<{ section?: string; specs: MotionParamDef[] }> = []
  for (const spec of specs) {
    const last = blocks[blocks.length - 1]
    if (last && last.section === spec.section) last.specs.push(spec)
    else blocks.push({ section: spec.section, specs: [spec] })
  }
  return (
    <>
      {blocks.map((block, index) =>
        block.section ? (
          <ParamSection
            key={`${scope}:${index}:${block.section}`}
            title={block.section}
            changed={block.specs.some((spec) => !sameMotionValue(values[spec.key] ?? spec.default, spec.default))}
          >
            {block.specs.map(render)}
          </ParamSection>
        ) : (
          <Fragment key={`${scope}:${index}`}>{block.specs.map(render)}</Fragment>
        )
      )}
    </>
  )
}

function ParamSection({ title, changed, children }: { title: string; changed: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(changed)
  return (
    <details className="prop-section" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="prop-section-title">
        {title}
        {changed ? <span className="prop-section-mark">已改</span> : null}
      </summary>
      {open ? <div className="prop-section-body">{children}</div> : null}
    </details>
  )
}

function MotionControl({
  spec,
  value,
  images,
  onChange,
  onImportImage,
  keyframe
}: {
  spec: MotionParamDef
  value: MotionParamValue
  images: Asset[]
  onChange: (value: MotionParamValue) => void
  onImportImage: () => void
  keyframe?: KeyframeSlot
}) {
  if (spec.type === 'image') {
    return (
      <ImageField
        label={spec.label}
        value={String(value ?? '')}
        images={images}
        onChange={onChange}
        onImport={onImportImage}
      />
    )
  }
  if (spec.type === 'text') {
    /**
     * 文本参数一律用 textarea：贴纸 / 动效 / 视频效果的文案都可能要分行（标题两行、清单一行一条）。
     *
     * 以前是 `<input type="text">`：不光敲不出换行，还会**丢数据** —— input 设置 value 时会删掉里面的换行符，
     * 默认文案本来就带 \n 的（例如网感字幕的 lines、排版的清单），用户改一个字，整串去掉换行写回参数，分行全没了。
     * 行数跟着内容长（1~8 行），一行字时和原来的单行框一样高；Enter 就是换行（渲染端按 \n 分行画）。
     */
    const text = String(value ?? '')
    const rows = Math.min(8, Math.max(1, text.split('\n').length))
    return (
      <div className="prop-text prop-text--multi">
        <span>{spec.label}</span>
        <textarea
          rows={rows}
          value={text}
          spellCheck={false}
          placeholder="沿用默认文案（Enter 换行）"
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className="param-reset"
          disabled={String(value ?? '') === String(spec.default ?? '')}
          title="重置这个参数（不动关键帧）"
          onClick={() => onChange(spec.default)}
        >
          ↺
        </button>
      </div>
    )
  }
  if (spec.type === 'color') {
    const hex = String(value || '')
    return (
      <div className="prop-row">
        <span>{spec.label}</span>
        <ColorInput value={/^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#ffe14a'} onChange={onChange} />
        <button type="button" className="prop-clear" onClick={() => onChange('')}>
          原色
        </button>
        <button
          type="button"
          className="param-reset"
          disabled={String(value) === String(spec.default)}
          title="重置这个参数（不动关键帧）"
          onClick={() => onChange(spec.default)}
        >
          ↺
        </button>
      </div>
    )
  }
  if (spec.type === 'toggle') {
    return (
      <div className="prop-check">
        <span>{spec.label}</span>
        <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
        <button
          type="button"
          className="param-reset"
          disabled={Boolean(value) === Boolean(spec.default)}
          title="重置这个参数（不动关键帧）"
          onClick={() => onChange(spec.default)}
        >
          ↺
        </button>
      </div>
    )
  }
  if (spec.type === 'select') {
    return (
      <div className="prop-text">
        <span>{spec.label}</span>
        <select value={String(value)} onChange={(event) => onChange(event.target.value)}>
          {(spec.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="param-reset"
          disabled={String(value) === String(spec.default)}
          title="重置这个参数（不动关键帧）"
          onClick={() => onChange(spec.default)}
        >
          ↺
        </button>
      </div>
    )
  }
  const n = typeof value === 'number' ? value : Number(spec.default)
  // soft / hard 两套边界 + step 兜底全部收口在 paramNumberBounds 里，
  // 这样动效、效果、贴纸、转场四套参数表的口径只有一份
  const bounds = paramNumberBounds(spec)
  const fallback = typeof spec.default === 'number' ? spec.default : bounds.softMin
  return (
    <NumberRow
      label={spec.label}
      title={spec.unit ? `${spec.label}（${spec.unit}）` : spec.label}
      value={n}
      softMin={bounds.softMin}
      softMax={bounds.softMax}
      hardMin={bounds.hardMin}
      hardMax={bounds.hardMax}
      step={bounds.step}
      decimals={bounds.decimals}
      display={formatMotionValue(spec, n)}
      fallback={fallback}
      onChange={onChange}
      keyframe={keyframe}
    />
  )
}

export function Inspector() {
  /**
   * 渲染时读的几份模块级数据，改了不会自己触发重渲染，要订阅各自的版本号：
   * - 动效 / 效果 / 贴纸 / 转场注册表（自制资产晚装载完、「更新」覆盖保存、插件装卸）→ customAssetsRev；
   * - 按钮提示里的快捷键（改键）→ 快捷键覆盖表；
   * - 字体下拉的「（需下载）」→ 字体注册版本号。
   * 原来靠 App 每次状态栏变化把停靠区整体重画一遍顺带刷新，停靠区不再跟着 App 重画之后要自己订阅。
   */
  useEditor((s) => s.customAssetsRev)
  const shortcutOverrides = useShortcuts((s) => s.overrides)
  useInstalledFontsRev()
  const project = useEditor((s) => s.project)
  const selectedClipId = useEditor((s) => s.selectedClipId)
  const selectedAssetId = useEditor((s) => s.selectedAssetId)
  const unlinkSelectedAudio = useEditor((s) => s.unlinkSelectedAudio)
  const relinkSelectedAudio = useEditor((s) => s.relinkSelectedAudio)
  const toggleSelectedClipHidden = useEditor((s) => s.toggleSelectedClipHidden)
  const patchClip = useEditor((s) => s.patchClip)
  const setMotionParam = useEditor((s) => s.setMotionParam)
  const resetMotionParams = useEditor((s) => s.resetMotionParams)
  const setEffectParam = useEditor((s) => s.setEffectParam)
  const resetEffectParams = useEditor((s) => s.resetEffectParams)
  const setDoodleDraw = useEditor((s) => s.setDoodleDraw)
  const doodleDrawClipId = useEditor((s) => s.doodleDrawClipId)
  const setPlayhead = useEditor((s) => s.setPlayhead)
  const setStickerParam = useEditor((s) => s.setStickerParam)
  const resetStickerParams = useEditor((s) => s.resetStickerParams)
  const setTransitionParam = useEditor((s) => s.setTransitionParam)
  const resetTransitionParams = useEditor((s) => s.resetTransitionParams)
  const selectedTransition = useEditor((s) => s.selectedTransition)
  const setTransitionDuration = useEditor((s) => s.setTransitionDuration)
  const concedeTransitionRoom = useEditor((s) => s.concedeTransitionRoom)
  const setTransitionAlign = useEditor((s) => s.setTransitionAlign)
  const removeTransition = useEditor((s) => s.removeTransition)
  const setSubtitleParam = useEditor((s) => s.setSubtitleParam)
  const resetSubtitleParams = useEditor((s) => s.resetSubtitleParams)
  const setSubtitleText = useEditor((s) => s.setSubtitleText)
  const toggleParamKeyframe = useEditor((s) => s.toggleParamKeyframe)
  const addAssets = useEditor((s) => s.addAssets)
  const imageAssets = project.assets.filter((item) => item.kind === 'image')
  const timeline = getTimeline(project)
  /**
   * 选中的片段 + 它所在的时间线，一次遍历同时得到。
   *
   * 原来是 `project.timelines.flatMap(t => t.clips).find(...)` 再 `find` 一遍找时间线：
   * flatMap 每次渲染都要把**全部时间线的全部片段**拷进一个新数组，而有关键帧时这个组件
   * 是跟着播放头每帧重渲染的 —— 播放一条 200 片段的工程就是每秒六十次全量拷贝 + 两遍线性扫。
   */
  const located = useMemo(() => {
    if (!selectedClipId) return null
    for (const item of project.timelines) {
      const found = item.clips.find((entry) => entry.id === selectedClipId)
      if (found) return { clip: found, timeline: item }
    }
    return null
  }, [project.timelines, selectedClipId])
  const clip = located?.clip ?? null
  const clipTimeline = located?.timeline ?? timeline
  const clipAsset = clip ? project.assets.find((item) => item.id === clip.assetId) : null
  const paramTracks = clip?.paramTracks
  const hasParamTracks = Boolean(paramTracks && Object.keys(paramTracks).length > 0)
  /**
   * 有关键帧时属性面板要跟着播放头刷新（看当前帧的值）。
   * 没有任何关键帧时选择器固定返回 0，避免播放时整块面板每帧重渲染。
   */
  const keyframePlayhead = useEditor((s) => (hasParamTracks ? playheadOf(s, clipTimeline.id) : 0))
  const localFrame = clip ? Math.max(0, Math.round(keyframePlayhead - clip.startFrame)) : 0
  /** 效果参数在这一帧的生效值（关键帧覆盖静态值） */
  const elementKeys = (key: string, value: MotionParamValue): KeyframeSlot | undefined =>
    clip && typeof value === 'number' ? {
      active: !!paramTracks?.[key]?.length,
      count: paramTracks?.[key]?.length ?? 0,
      onKey: hasParamKeyframeAt(paramTracks?.[key], localFrame),
      onToggle: () => toggleParamKeyframe(clip.id, key, value, clipTimeline.id)
    } : undefined
  const effectParamsNow = clip
    ? (applyParamTracks(
      (clip.effect?.params ?? {}) as Record<string, unknown>,
      paramTracks,
      localFrame
    ) as Record<string, MotionParamValue>)
    : {}
  /**
   * 音频属性（音速 / 音调 / 音像 / 淡入淡出 + 修声效果），缺省即不处理。
   * 每一项的「关位」都是 0（噪声门是 -100dB、响度是 0 LUFS），所以重置按钮的
   * fallback 就是这些值，不需要另外一张默认值表。
   */
  const audio = {
    speed: clip?.audio?.speed ?? 1,
    pitch: clip?.audio?.pitch ?? 0,
    pan: clip?.audio?.pan ?? 0,
    fadeInFrames: clip?.audio?.fadeInFrames ?? 0,
    fadeOutFrames: clip?.audio?.fadeOutFrames ?? 0,
    denoise: clip?.audio?.denoise ?? 0,
    gateDb: clip?.audio?.gateDb ?? -100,
    highpassHz: clip?.audio?.highpassHz ?? 0,
    lowpassHz: clip?.audio?.lowpassHz ?? 0,
    eqLowDb: clip?.audio?.eqLowDb ?? 0,
    eqMidDb: clip?.audio?.eqMidDb ?? 0,
    eqHighDb: clip?.audio?.eqHighDb ?? 0,
    deEss: clip?.audio?.deEss ?? 0,
    compress: clip?.audio?.compress ?? 0,
    reverb: clip?.audio?.reverb ?? 0,
    loudnessLufs: clip?.audio?.loudnessLufs ?? 0
  }
  const patchAudio = (patch: Partial<typeof audio>) => {
    if (!clip) return
    patchClip(clip.id, { audio: { ...audio, ...patch } })
  }
  /** 一键把全部修声效果归零（音速/音调/音像/淡入淡出不动，它们不是「效果」） */
  const resetAudioFx = (): void => {
    patchAudio({
      denoise: 0,
      gateDb: -100,
      highpassHz: 0,
      lowpassHz: 0,
      eqLowDb: 0,
      eqMidDb: 0,
      eqHighDb: 0,
      deEss: 0,
      compress: 0,
      reverb: 0,
      loudnessLufs: 0
    })
  }
  /** 口播常用预设：轻降噪 + 去低频隆隆 + 中频提亮 + 去齿音 + 轻压缩 + 响度对齐 */
  const applyVoicePreset = (): void => {
    patchAudio({
      denoise: 0.35,
      gateDb: -100,
      highpassHz: 90,
      lowpassHz: 0,
      eqLowDb: -2,
      eqMidDb: 2.5,
      eqHighDb: 1.5,
      deEss: 0.35,
      compress: 0.45,
      reverb: 0,
      loudnessLufs: -16
    })
  }
  const compoundChild = clip ? compoundChildOfClip(project, clip) : null
  const isEffectChain = isEffectChainAsset(clipAsset)
  /**
   * 选中的交接点转场。
   *
   * 转场不是片段，它挂在两段画面的交接点上（片段的 transitionOut / transitionIn），
   * 所以这里走的是独立的 selectedTransition，而不是 selectedClipId。
   */
  const transitionCarrier = selectedTransition
    ? project.timelines.flatMap((item) => item.clips).find((item) => item.id === selectedTransition.clipId) ??
    null
    : null
  const transitionTimeline =
    (transitionCarrier
      ? project.timelines.find((item) => item.clips.some((entry) => entry.id === transitionCarrier.id))
      : null) ?? timeline
  const transitionEdge =
    selectedTransition && transitionCarrier
      ? attachedTransition(transitionCarrier, selectedTransition.edge) ?? null
      : null
  const transitionJunction =
    selectedTransition && transitionEdge
      ? findTransitionJunction(transitionTimeline.clips, project.assets, selectedTransition)
      : null
  /** 转场的素材余量：够不够撑满它当前的长度 */
  const transitionFit =
    transitionJunction && transitionEdge
      ? transitionRoom(transitionJunction, transitionEdge, project.fps)
      : null
  const transitionMaxFrames =
    transitionJunction && transitionEdge
      ? transitionCapacityFrames(transitionJunction, transitionEdge.align ?? 'center')
      : 0
  /**
   * 要让窗口严格落在选定的对齐位置上、且两侧都用真实帧，两段各还需让出多少帧。
   * 只用来决定那个「裁出余量」按钮要不要出现、以及按下去的代价 ——
   * 真正执行是 `concedeTransitionRoom`，那是唯一会改片段长度的入口。
   */
  const transitionConcession =
    transitionJunction && transitionEdge
      ? (() => {
        const need = transitionShortfall({
          wanted: transitionEdge.durationFrames,
          align: transitionEdge.align ?? 'center',
          fps: project.fps,
          out: transitionJunction.out,
          inn: transitionJunction.inn
        })
        return { need, total: Math.max(0, need.out) + Math.max(0, need.inn) }
      })()
      : null
  /** 效果链的叠加顺序：子时间线自下而上 */
  const chainOrder =
    isEffectChain && compoundChild
      ? (() => {
        const order = new Map(compoundChild.tracks.map((track, index) => [track.id, index]))
        return [...compoundChild.clips]
          .sort((a, b) => (order.get(b.trackId) ?? 0) - (order.get(a.trackId) ?? 0))
          .map((item) => project.assets.find((asset) => asset.id === item.assetId)?.name ?? '效果')
      })()
      : []
  const asset = clipAsset ?? project.assets.find((item) => item.id === selectedAssetId) ?? null
  const motionId =
    clip?.motion?.id ?? (clipAsset?.kind === 'motion' ? motionIdFromPath(clipAsset.path) : null)
  const fleetOn = useExperimental('cursorFleet')
  const motionLocked = motionId === CURSOR_FLEET_ID && !fleetOn
  const motionDef = motionId && !motionLocked ? motionAssetById(motionId) : undefined
  const motionValues = motionDef ? mergeMotionParams(motionDef, applyParamTracks(clip?.motion?.params ?? {}, paramTracks, localFrame) as Record<string, MotionParamValue>) : null
  const motionSpecs = motionDef ? motionControls(motionDef) : []
  const effectId =
    clip?.effect?.id ?? (clipAsset?.kind === 'effect' ? effectIdFromPath(clipAsset.path) : null)
  const effectDef = effectId ? effectAssetById(effectId) : undefined
  const effectValues = effectDef ? mergeEffectParams(effectDef, effectParamsNow) : null
  const bookWithoutStill = effectId === 'fx-book-open' && clip && !bookHasStill(project,timeline,clip)
  const effectSpecs = effectDef ? effectControls(effectDef).filter(item=>!bookWithoutStill || item.key!=='lead') : []
  /** 素材位从时间线上收的素材（只看时间线，和播放头无关；规则和引擎是同一个函数） */
  const materialCtx: TimelineContext = {
    fps: project.fps,
    assets: project.assets,
    tracks: clipTimeline.tracks,
    clips: clipTimeline.clips
  }
  const materialHost = clip ? materialHostOf(clip, clipAsset ?? undefined) : null
  const materialSlotsView =
    clip && materialHost?.specs.length
      ? materialSlotViews(materialHost.specs, materialHost.stored, materialClipsFor(materialCtx, clip))
      : []
  const materialSlotKeys = new Set(materialSlotsView.map((view) => view.spec.key))
  /** 选中的是图片 / 视频片段时：哪些包装把它收进了素材位（播到那段它只出现在包装里） */
  const materialUsers =
    clip && clipAsset && isMaterialAsset(clipAsset)
      ? clipTimeline.clips.flatMap((other) => {
        if (other.id === clip.id || other.startFrame >= clipEndFrame(clip) || clipEndFrame(other) <= clip.startFrame) return []
        const otherAsset = project.assets.find((item) => item.id === other.assetId)
        // 隐藏了的包装不画，也就不收素材（和引擎一致）
        if (clipIsPreviewHidden(other, clipTimeline.tracks.find((track) => track.id === other.trackId), otherAsset)) return []
        const host = materialHostOf(other, otherAsset)
        if (!host?.specs.length) return []
        const views = materialSlotViews(host.specs, host.stored, materialClipsFor(materialCtx, other))
        return views.some((view) => view.pick?.clip.id === clip.id) ? [host.name] : []
      })
      : []
  /**
   * 「要在预览里画」的效果到底有没有输入。
   *
   * 每种效果的数据存在不同的参数里：四角变形是 `corners`、网格拖拽是 `gridPoints`、
   * 其余（涂鸦/路径/文字路径/画笔抠像）是 `strokes`。空字符串或空数组都算没有。
   * `fx-mesh-warp` 只有 mesh / custom 两种模式需要拖，别的模式（波浪、膨胀…）开箱就有效果。
   */
  const drawInputMissing = ((): boolean => {
    const id = clip?.effect?.id
    if (!id || !usesStrokePath(id)) return false
    const params = (clip?.effect?.params ?? {}) as Record<string, unknown>
    const empty = (key: string): boolean => {
      const raw = String(params[key] ?? '').trim()
      return raw === '' || raw === '[]' || raw === '{}'
    }
    if (id === 'fx-corner-warp') return empty('corners')
    // 自定义抠像：框选、前景 / 背景笔、智能遮罩，有一样就算有输入
    if (id === 'fx-brush-matte') {
      return empty('strokes') && empty('bgStrokes') && empty('smartMask') && params.useBox !== true
    }
    if (id === 'fx-mesh-warp') {
      const mode = String(params.mode ?? 'wave')
      if (mode === 'mesh') return empty('gridPoints')
      if (mode === 'custom') return empty('strokes')
      return false
    }
    return empty('strokes')
  })()
  const stickerId =
    clip?.sticker?.id ?? (clipAsset?.kind === 'sticker' ? stickerIdFromPath(clipAsset.path) : null)
  const stickerDef = stickerId ? stickerAssetById(stickerId) : undefined
  const stickerValues = stickerDef ? mergeStickerParams(stickerDef, applyParamTracks(clip?.sticker?.params ?? {}, paramTracks, localFrame) as Record<string, MotionParamValue>) : null
  const stickerSpecs = stickerDef ? stickerControls(stickerDef) : []
  const transitionDef = transitionEdge ? transitionAssetById(transitionEdge.id) : undefined
  const transitionValues = transitionDef
    ? mergeTransitionParams(transitionDef, transitionEdge?.params as MotionValues | undefined)
    : null
  const transitionSpecs = transitionDef ? transitionControls(transitionDef) : []
  // 封面元素（封面画布上选中的贴纸/动效）：不依赖时间线选中，随时可调
  const coverKey = useCover((state) => state.selectedKey)
  const coverLayers = useCover((state) => state.layers)
  /**
   * 选了时间线上的片段 / 素材库里的素材 = 用户的注意力回到剪辑上了，封面图层的选中就该让出属性面板。
   * 不清掉的话，封面窗口早关了，属性面板顶上还一直挂着那个封面元素。
   */
  const lastPickRef = useRef({ clip: selectedClipId, asset: selectedAssetId })
  useEffect(() => {
    const last = lastPickRef.current
    lastPickRef.current = { clip: selectedClipId, asset: selectedAssetId }
    const pickedClip = selectedClipId && selectedClipId !== last.clip
    const pickedAsset = selectedAssetId && selectedAssetId !== last.asset
    if ((pickedClip || pickedAsset) && useCover.getState().selectedKey) useCover.getState().select(null)
  }, [selectedClipId, selectedAssetId])
  const coverAspect = useCover((state) => state.aspect)
  const coverEditMode = useCover((state) => state.editMode)
  const setCoverParam = useCover((state) => state.setParam)
  const resetCoverParams = useCover((state) => state.resetParams)
  const removeCoverLayer = useCover((state) => state.remove)
  const coverLayer = coverLayers.find((item) => item.key === coverKey) ?? null
  // 贴纸 / 动效图层走下面那套参数控件；图片、文字、形状、画笔走 CoverLayerProps
  const coverAsset = coverLayer && (coverLayer.kind === 'sticker' || coverLayer.kind === 'motion') ? coverLayer : null
  const coverCanvas = coverSize(coverAspect, project.width, project.height)
  const coverDef = coverAsset
    ? coverAsset.kind === 'sticker'
      ? stickerAssetById(coverAsset.id)
      : motionAssetById(coverAsset.id)
    : undefined
  const coverValues =
    coverAsset && coverDef
      ? coverAsset.kind === 'sticker'
        ? mergeStickerParams(coverDef as StickerAssetDef, coverAsset.params)
        : mergeMotionParams(coverDef as MotionAssetDef, coverAsset.params)
      : null
  const coverSpecs = coverDef
    ? coverAsset?.kind === 'sticker'
      ? stickerControls(coverDef as StickerAssetDef)
      : motionControls(coverDef as MotionAssetDef)
    : []
  const coverGroups = coverAsset?.kind === 'sticker' ? STICKER_PARAM_GROUPS : MOTION_PARAM_GROUPS
  const coverDefaults: MotionValues = {}
  for (const spec of coverSpecs) coverDefaults[spec.key] = spec.default
  const subtitleParams = applyParamTracks(
    (clip?.subtitle?.params ?? {}) as Record<string, unknown>, paramTracks, localFrame
  )
  const opacityNow = clip ? clipOpacityAt(clip, keyframePlayhead) : 1
  const adjustPicture = (key: PictureKey | 'clipOpacity', value: number): void => {
    if (!clip) return
    const state = useEditor.getState()
    const current = state.project.timelines.find(t => t.id === clipTimeline.id)?.clips.find(c => c.id === clip.id)
    if (current) patchClip(clip.id, visualPatch(current, { [key]: value }, playheadOf(state, clipTimeline.id)), clipTimeline.id)
  }

  // 只选中了封面图层（时间线上什么都没选）也要显示它的属性，不能在这里提前返回
  if (!clip && !asset && !coverLayer) {
    return (
      <div className="properties">
        <div className="panel-title">属性</div>
        <p className="hint">
          当前时间线：{timeline.name}。画幅 {project.width}×{project.height}。选中素材或片段后显示参数。
        </p>
      </div>
    )
  }

  return (
    <div className="properties">
      <div className="panel-title">
        {coverLayer
          ? `封面元素 · ${coverDef?.name ?? coverLayer.name ?? COVER_KIND_LABEL[coverLayer.kind]}`
          : clip
            ? clipAsset?.name ?? '片段'
            : asset?.name ?? '素材'}
      </div>
      {coverLayer && !coverAsset ? (
        <>
          <div className="panel-subtitle">
            封面图层 · {coverLayer.name || COVER_KIND_LABEL[coverLayer.kind]}
          </div>
          <div className="sub-topbar">
            <button type="button" className="sub-mini" onClick={() => removeCoverLayer(coverLayer.key)}>
              从封面删除
            </button>
          </div>
          <CoverLayerProps
            layer={coverLayer}
            canvasW={coverCanvas.W}
            canvasH={coverCanvas.H}
            // 图像编辑模式下封面窗口右侧有同一份属性，焦点给那边
            focusable={!coverEditMode}
          />
        </>
      ) : null}
      {coverAsset && coverDef && coverValues ? (
        <>
          <div className="panel-subtitle">封面元素 · {coverDef.name}</div>
          <div className="sub-topbar">
            <button
              type="button"
              className="sub-mini"
              onClick={() => resetCoverParams(coverAsset.key, coverDefaults)}
            >
              重置参数
            </button>
            <button type="button" className="sub-mini" onClick={() => removeCoverLayer(coverAsset.key)}>
              从封面删除
            </button>
          </div>
          {coverGroups.map((group) => {
            const specs = coverSpecs.filter((item) => item.group === group.id)
            if (!specs.length) return null
            return (
              <div key={group.id} className="prop-group">
                <div className="prop-group-title">{group.label}</div>
                {specs.map((spec) => (
                  <MotionControl
                    key={spec.key}
                    spec={spec}
                    value={coverValues[spec.key] ?? spec.default}
                    images={imageAssets}
                    onChange={(value) => setCoverParam(coverAsset.key, spec.key, value)}
                    onImportImage={() => undefined}
                  />
                ))}
              </div>
            )
          })}
          <CoverCommonProps layer={coverAsset} />
        </>
      ) : null}
      {clip && clipAsset ? (
        <>
          <div className="panel-subtitle">片段</div>
          {materialUsers.length ? (
            <p className="hint">
              这段画面被「{[...new Set(materialUsers)].join('」「')}」收进了素材位：和它重叠的那段时间里只出现在包装里，不单独铺满画面（声音照常）。
            </p>
          ) : null}
          <ClipNumber
            label="起点"
            title="片段在时间线上的起始帧。双击数字直接输入，或按住左右拖动"
            value={clip.startFrame}
            min={0}
            /**
             * 上限按 fps 折算成 24 小时，而不是原来那个凭空的 999999
             * （30fps 下 999999 帧 ≈ 9.2 小时，60fps 下就只剩 4.6 小时 —— 同一个数字
             * 在不同帧率下含义完全不同，属于把内部实现细节暴露成了功能上限）。
             */
            max={Math.round(Math.max(1, project.fps) * 3600 * 24)}
            fps={project.fps}
            onChange={(startFrame) => useEditor.getState().moveClip(clip.id, startFrame, clipTimeline.id)}
          />
          <ClipNumber
            label="入点"
            value={clip.inFrame}
            min={0}
            max={Math.max(0, clip.outFrame - 1)}
            fps={project.fps}
            onChange={(inFrame) => useEditor.getState().trimClip(clip.id, 'in', clip.startFrame + inFrame - clip.inFrame, clipTimeline.id)}
          />
          <ClipNumber
            label="出点"
            value={clip.outFrame}
            min={clip.inFrame + 1}
            max={Math.max(clip.inFrame + 1, maxOutFrameOf(clip, clipAsset, project.fps))}
            fps={project.fps}
            onChange={(outFrame) => useEditor.getState().trimClip(clip.id, 'out', clip.startFrame + outFrame - clip.inFrame, clipTimeline.id)}
          />
          <Field label="时长" value={formatTimecode(clipDurationFrames(clip), project.fps)} />
          {hasOpacityControl(clip, clipAsset) ? (
            <ClipSlider
              label="不透明度"
              keyframe={elementKeys('clipOpacity', opacityNow)}
              value={opacityNow}
              min={0}
              max={1}
              step={0.01}
              fallback={1}
              display={`${Math.round(opacityNow * 100)}%`}
              onChange={(opacity) => adjustPicture('clipOpacity', opacity)}
            />
          ) : null}
          {hasPictureControls(clip, clipAsset) && (
            <ParamSection title="画面变换" changed={pictureFields.some(f =>
              Boolean(paramTracks?.[f.key]?.length) || (clip.picture?.[f.key] ?? f.default) !== f.default
            )}>
              {pictureFields.map(f => {
                const value = paramTrackAt(paramTracks?.[f.key], localFrame) ?? clip.picture?.[f.key] ?? f.default
                const rotation = f.key === 'pictureRotate'
                const offset = f.key === 'pictureX' || f.key === 'pictureY'
                return <ClipSlider
                  key={f.key} label={f.label} value={value}
                  min={rotation ? -180 : offset ? -1 : f.min}
                  max={rotation ? 180 : offset ? 1 : 3}
                  hardMin={f.min} hardMax={f.max} step={f.step} fallback={f.default}
                  display={rotation ? Number(value.toFixed(1)) + '°' : Number((value * 100).toFixed(1)) + '%'}
                  keyframe={elementKeys(f.key, value)}
                  onChange={next => adjustPicture(f.key, next)}
                />
              })}
            </ParamSection>
          )}
          {clip.hasAudio ? (
            <>
              <ClipSlider
                label="音量"
                value={clip.volume}
                min={0}
                max={2}
                step={0.01}
                fallback={1}
                display={`${Math.round(clip.volume * 100)}%`}
                onChange={(volume) => patchClip(clip.id, { volume })}
              />
              <div className="panel-subtitle">音频属性</div>
              <ClipSlider
                label="音速"
                value={audio.speed}
                min={0.25}
                max={4}
                step={0.01}
                fallback={1}
                display={`${audio.speed.toFixed(2)}x`}
                onChange={(speed) => patchAudio({ speed })}
              />
              <ClipSlider
                label="音调"
                title="音调（半音）。0.5 半音 = 50 音分，可以双击数字输入更细的值"
                value={audio.pitch}
                min={-12}
                max={12}
                step={0.5}
                fallback={0}
                display={
                  Math.abs(audio.pitch) < 0.01
                    ? '原调'
                    : `${audio.pitch > 0 ? '+' : ''}${Number(audio.pitch.toFixed(2))} 半音`
                }
                onChange={(pitch) => patchAudio({ pitch })}
              />
              <ClipSlider
                label="音像"
                value={audio.pan}
                min={-1}
                max={1}
                step={0.01}
                fallback={0}
                display={
                  Math.abs(audio.pan) < 0.01
                    ? '居中'
                    : `${audio.pan < 0 ? '左' : '右'} ${Math.round(Math.abs(audio.pan) * 100)}%`
                }
                onChange={(pan) => patchAudio({ pan })}
              />
              <ClipNumber
                label="淡入"
                value={audio.fadeInFrames}
                min={0}
                max={clipDurationFrames(clip)}
                fps={project.fps}
                fallback={0}
                onChange={(fadeInFrames) => patchAudio({ fadeInFrames })}
              />
              <ClipNumber
                label="淡出"
                value={audio.fadeOutFrames}
                min={0}
                max={clipDurationFrames(clip)}
                fps={project.fps}
                fallback={0}
                onChange={(fadeOutFrames) => patchAudio({ fadeOutFrames })}
              />
              <p className="hint">
                音速只改时长、音调只改音调，两者独立；音调走颗粒移调，人声会有轻微颗粒感。
                {clip.hasVideo
                  ? '这段同时带画面：音速/音调只作用于它的音频流，画面变速请用「变速」效果，否则音画会错开。'
                  : ''}
                淡入淡出与音量曲线叠加计算。
              </p>

              {/*
                修声效果。顺序就是实际的处理顺序（预览与导出两条链都按这个顺序），
                所以面板从上往下读下来就是这段声音被怎么处理的。
              */}
              <div className="panel-subtitle">音频效果</div>
              <div className="prop-actions">
                <button
                  type="button"
                  className="btn"
                  title="套用一套口播常用参数：轻降噪 + 去低频隆隆 + 中高频提亮 + 去齿音 + 轻压缩 + 响度对齐 -16 LUFS"
                  onClick={applyVoicePreset}
                >
                  口播人声预设
                </button>
                <button type="button" className="btn prop-reset" onClick={resetAudioFx}>
                  全部关闭
                </button>
              </div>
              <ClipSlider
                label="降噪"
                title="频域降噪（afftdn）。清底噪、空调声、电流声。只在导出时生效"
                value={audio.denoise}
                min={0}
                max={1}
                step={0.01}
                fallback={0}
                display={audio.denoise < 0.005 ? '关' : `${Math.round(audio.denoise * 100)}%`}
                onChange={(denoise) => patchAudio({ denoise })}
              />
              <ClipSlider
                label="噪声门"
                title="低于这个电平的段落压掉，用来清句子之间的底噪。-100dB = 关。只在导出时生效"
                value={audio.gateDb}
                min={-100}
                max={0}
                step={1}
                fallback={-100}
                display={audio.gateDb <= -99.5 ? '关' : `${Math.round(audio.gateDb)} dB`}
                onChange={(gateDb) => patchAudio({ gateDb })}
              />
              <ClipSlider
                label="低频滚降"
                title="高通滤波。去空调声、桌面震动、喷麦低频。人声一般 80~120Hz"
                value={audio.highpassHz}
                min={0}
                max={400}
                step={5}
                fallback={0}
                display={audio.highpassHz < 0.5 ? '关' : `${Math.round(audio.highpassHz)} Hz`}
                onChange={(highpassHz) => patchAudio({ highpassHz })}
              />
              <ClipSlider
                label="高频滚降"
                title="低通滤波。压掉嘶嘶声与高频毛刺。0 = 关"
                value={audio.lowpassHz}
                min={0}
                max={20000}
                step={100}
                fallback={0}
                display={audio.lowpassHz < 0.5 ? '关' : `${Math.round(audio.lowpassHz)} Hz`}
                onChange={(lowpassHz) => patchAudio({ lowpassHz })}
              />
              <ClipSlider
                label="低频 180Hz"
                title="低架 EQ。厚度与胸腔感；轰隆就往下拉"
                value={audio.eqLowDb}
                min={-18}
                max={18}
                step={0.5}
                fallback={0}
                display={`${audio.eqLowDb > 0 ? '+' : ''}${Number(audio.eqLowDb.toFixed(1))} dB`}
                onChange={(eqLowDb) => patchAudio({ eqLowDb })}
              />
              <ClipSlider
                label="中频 1.2k"
                title="中频钟形 EQ。人声清晰度/存在感；发闷往上提，发尖往下压"
                value={audio.eqMidDb}
                min={-18}
                max={18}
                step={0.5}
                fallback={0}
                display={`${audio.eqMidDb > 0 ? '+' : ''}${Number(audio.eqMidDb.toFixed(1))} dB`}
                onChange={(eqMidDb) => patchAudio({ eqMidDb })}
              />
              <ClipSlider
                label="高频 5k"
                title="高架 EQ。空气感与通透度；齿音刺耳就往下压或用去齿音"
                value={audio.eqHighDb}
                min={-18}
                max={18}
                step={0.5}
                fallback={0}
                display={`${audio.eqHighDb > 0 ? '+' : ''}${Number(audio.eqHighDb.toFixed(1))} dB`}
                onChange={(eqHighDb) => patchAudio({ eqHighDb })}
              />
              <ClipSlider
                label="去齿音"
                title="压 6.5kHz 附近的 s / sh 刺耳峰"
                value={audio.deEss}
                min={0}
                max={1}
                step={0.01}
                fallback={0}
                display={audio.deEss < 0.005 ? '关' : `${Math.round(audio.deEss * 100)}%`}
                onChange={(deEss) => patchAudio({ deEss })}
              />
              <ClipSlider
                label="压缩"
                title="把大小声拉齐，口播最常用的一项。内部同时调阈值与压缩比，并补回增益"
                value={audio.compress}
                min={0}
                max={1}
                step={0.01}
                fallback={0}
                display={audio.compress < 0.005 ? '关' : `${Math.round(audio.compress * 100)}%`}
                onChange={(compress) => patchAudio({ compress })}
              />
              <ClipSlider
                label="混响"
                title="空间感。口播一般 0~15%，超过就开始听不清字"
                value={audio.reverb}
                min={0}
                max={1}
                step={0.01}
                fallback={0}
                display={audio.reverb < 0.005 ? '关' : `${Math.round(audio.reverb * 100)}%`}
                onChange={(reverb) => patchAudio({ reverb })}
              />
              <ClipSlider
                label="响度标准化"
                title="把整段响度对齐到目标 LUFS（抖音/B站一般 -16 ~ -14）。0 = 关。只在导出时生效"
                value={audio.loudnessLufs}
                min={-40}
                max={0}
                step={0.5}
                fallback={0}
                display={audio.loudnessLufs > -0.5 ? '关' : `${Number(audio.loudnessLufs.toFixed(1))} LUFS`}
                onChange={(loudnessLufs) => patchAudio({ loudnessLufs })}
              />
              <p className="hint">
                处理顺序就是上面的排列：降噪 → 噪声门 → 滚降 → 三段 EQ → 去齿音 → 压缩 → 混响 → 响度。
                <strong>降噪、噪声门、响度标准化只在导出时生效</strong>
                ——浏览器没有对应的原生音频节点，用滤波器拼一个假的只会让你按着预览调出错误的参数。
                其余各项预览里实时可听。
              </p>
            </>
          ) : null}
          {clipAsset.kind === 'effect' ? (
            <Field label="作用" value="下层最近的一段画面" />
          ) : (
            <Field
              label="轨道流"
              value={clip.hasVideo && clip.hasAudio ? '视频 + 音频' : clip.hasAudio ? '仅音频' : '仅视频'}
            />
          )}
          {/* 动效 / 贴纸自带的声音（动效文档 sounds 设计的音效，合成后挂在片段上） */}
          {!clip.hasAudio && clipSoundState(clip) !== 'none'
            ? (() => {
              const state = clipSoundState(clip)
              const cueCount = clipSoundCues(clip)?.length ?? 0
              const status =
                state === 'on'
                  ? `${cueCount} 个音效点，跟着片段走`
                  : state === 'off'
                    ? '已关掉'
                    : state === 'detached'
                      ? '已分离到音效轨（那条音效片段可以单独调）'
                      : state === 'failed'
                        ? `没合成出来：${motionSoundReport(clip.id)?.message ?? '音效 id 可能写错了'}`
                        : '合成中…'
              return (
                <>
                  <div className="panel-subtitle">自带声音</div>
                  <Field label="状态" value={status} />
                  {state === 'on' ? (
                    <ClipSlider
                      label="音量"
                      value={clip.volume}
                      min={0}
                      max={2}
                      step={0.01}
                      fallback={1}
                      display={`${Math.round(clip.volume * 100)}%`}
                      onChange={(volume) => patchClip(clip.id, { volume })}
                    />
                  ) : null}
                  <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                    {state === 'detached' ? (
                      <button
                        type="button"
                        className="btn"
                        title={withShortcut('删掉音效轨上分离出去的那条，动效重新自带声音', 'edit.relinkAudio', shortcutOverrides)}
                        onClick={() => useEditor.getState().setStatus(restoreClipSound(clip.id).message)}
                      >
                        恢复成自带声音
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => useEditor.getState().setStatus(setClipSoundEnabled(clip.id, state === 'off' || state === 'failed').message)}
                      >
                        {state === 'off' ? '打开声音' : state === 'failed' ? '重试' : '关掉声音'}
                      </button>
                    )}
                    {state === 'on' ? (
                      <button
                        type="button"
                        className="btn"
                        title={withShortcut('把这段声音放到音效轨上，变成可以单独挪、裁、换的音效片段', 'edit.unlinkAudio', shortcutOverrides)}
                        onClick={() => void detachClipSound(clip.id).then((result) => useEditor.getState().setStatus(result.message))}
                      >
                        分离成音效片段
                      </button>
                    ) : null}
                  </div>
                </>
              )
            })()
            : null}
          {canDetachClipAudio(clip, clipAsset) ? (
            <button type="button" className="btn" style={{ marginTop: 8 }} onClick={unlinkSelectedAudio}>
              分离音频
            </button>
          ) : null}
          {canRestoreAudio(clip, clipAsset, clipTimeline.clips) ? (
            <button type="button" className="btn" style={{ marginTop: 8 }} onClick={relinkSelectedAudio}>
              恢复音频（重新复原）
            </button>
          ) : null}
          {(() => {
            const isMattingEffect = isMattingEffectId(clip.effect?.id)
            const matted = isMattingEffect && Boolean(clip.effect?.params?.applied)
            const mattedBy = clipTimeline.clips.some(
              (item) =>
                isMattingEffectId(item.effect?.id) &&
                String(item.effect?.params?.mattedAssetId ?? '') === clip.assetId
            )
            return matted || mattedBy ? (
              <button
                type="button"
                className="btn"
                style={{ marginTop: 8 }}
                onClick={() => useEditor.getState().restoreMatting(clip.id)}
              >
                恢复抠像（还原原素材）
              </button>
            ) : null
          })()}
          {clip.hasAudio && (clip.volumeKeyframes?.length ?? 0) > 0 ? (
            <button
              type="button"
              className="btn"
              style={{ marginTop: 8 }}
              onClick={() => useEditor.getState().clearVolumeKeyframes(clip.id)}
            >
              清除音量曲线
            </button>
          ) : null}
          <button type="button" className="btn" style={{ marginTop: 8 }} onClick={() => toggleSelectedClipHidden(clip.id)}>
            {clip.hidden ? '显示此片段' : '隐藏此片段'}
          </button>
          {clipAsset.kind === 'compound' ? (
            <>
              <div className="panel-subtitle">{isEffectChain ? '效果链' : compoundChild?.scene3d ? '3D合成' : '复合片段'}</div>
              <Field
                label="内容"
                value={
                  compoundChild
                    ? isEffectChain
                      ? `${compoundChild.clips.length} 个效果`
                      : `${compoundChild.clips.length} 段 / ${compoundChild.tracks.length} 轨`
                    : '子时间线已丢失'
                }
                title={compoundChild?.name}
              />
              <Field
                label={isEffectChain ? '链长度' : compoundChild?.scene3d ? '3D合成长度' : '子时间线长度'}
                value={
                  compoundChild
                    ? formatTimecode(
                      // 3D合成的长度是它自己的（在 3D合成页传输条上改），不按里面的内容算
                      compoundChild.scene3d ? clipAsset.durationFrames : compoundContentFrames(compoundChild),
                      project.fps
                    )
                    : '—'
                }
              />
              {isEffectChain && chainOrder.length ? (
                <Field label="叠加顺序" value={chainOrder.join(' → ')} title="自下而上：后一个作用在前一个的结果上" />
              ) : null}
              <p className="hint" style={{ marginTop: 6 }}>
                {isEffectChain
                  ? '这组效果作用在下层画面上，链内自下而上依次叠加：上面的效果吃到的是下面效果处理后的画面。'
                  : compoundChild?.scene3d
                    ? '在 3D合成页里摆平面、转视角、打关键帧；挂在这条片段上的效果作用于 3D 渲染后的整体。'
                    : '进去可以对整组画面单独加效果；挂在这条片段上的效果作用于合成后的整体。'}
              </p>
              {compoundChild?.scene3d ? <EnterScene3dButton clipId={clip.id} /> : null}
              <button
                type="button"
                className="btn"
                style={{ marginTop: 8 }}
                disabled={!compoundChild}
                title={compoundChild?.scene3d ? '进子时间线细剪每一层（3D 摆位在 3D合成页里改）' : undefined}
                onClick={() => useEditor.getState().setStatus(enterCompoundClip(clip.id).message)}
              >
                {compoundChild?.scene3d ? '打开内部时间线' : '进入复合片段'}
              </button>
              <button
                type="button"
                className="btn"
                style={{ marginTop: 8 }}
                disabled={!compoundChild}
                onClick={() => useEditor.getState().setStatus(dissolveCompoundClip(clip.id).message)}
              >
                解散复合片段（放回上级）
              </button>
            </>
          ) : null}
          {/* 三维 MG 模板（3D 产品镜头）渲染出的视频：改字 / 外观 / 时长后重新渲染（不是这类场景时不出东西） */}
          {clipAsset.kind === 'video' && clipAsset.mgScene ? <SaasMgSceneSection key={clipAsset.mgScene.id} asset={clipAsset} /> : null}
        </>
      ) : null}
      {clip && clipAsset && clipAsset.kind === 'subtitle' ? (
        <>
          <div className="panel-subtitle">字幕</div>
          <button type="button" className="btn prop-reset" onClick={() => resetSubtitleParams(clip.id)}>
            重置字幕样式
          </button>
          <label className="prop-text">
            <span>字幕文字</span>
            <textarea
              key={`${clip.id}:${clipAsset.name}`}
              rows={3}
              defaultValue={clipAsset.name}
              onBlur={(event) => setSubtitleText(clip.id, event.target.value)}
            />
          </label>
          <label className="prop-text">
            <span>样式</span>
            <select
              value={String(subtitleParams.style ?? 'default')}
              onChange={(event) => setSubtitleParam(clip.id, 'style', event.target.value)}
            >
              <option value="default">默认（底部黑条）</option>
              <option value="outline">描边白字</option>
              <option value="bar">黑底条</option>
              <option value="block">黄底黑字</option>
              <option value="pop">大字标题</option>
              <option value="shadow">投影白字</option>
              <option value="gradient">渐变字</option>
              <option value="neon">霓虹发光</option>
              <option value="card">圆角卡片</option>
              <option value="underline">下划线</option>
              <option value="minimal">极简小字</option>
              <option value="vhs">VHS 复古</option>
              <option value="pill">胶囊底</option>
              <option value="glass">玻璃</option>
            </select>
          </label>
          <label className="prop-text">
            <span>动画</span>
            <select
              value={String(subtitleParams.anim ?? 'none')}
              onChange={(event) => setSubtitleParam(clip.id, 'anim', event.target.value)}
            >
              {/* 选项来自 preview-engine 的字幕动画注册表，和字幕窗口同一份（原来手写的漏了 flipBig） */}
              {SUBTITLE_ANIM_PRESETS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="prop-text">
            <span>字体</span>
            {/* 选项从 fontKit 的注册表派生，见 SubtitlePanel 里同一处的说明 */}
            <select
              value={String(subtitleParams.font ?? 'sans')}
              onChange={(event) => setSubtitleParam(clip.id, 'font', event.target.value)}
            >
              {fontOptions().map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="prop-text">
            <span>对齐</span>
            <select
              value={String(subtitleParams.align ?? 'center')}
              onChange={(event) => setSubtitleParam(clip.id, 'align', event.target.value)}
            >
              <option value="center">居中</option>
              <option value="left">左对齐</option>
              <option value="right">右对齐</option>
            </select>
          </label>
          <label className="prop-text">
            <span>缓动</span>
            <select
              value={String(subtitleParams.ease ?? 'easeOut')}
              onChange={(event) => setSubtitleParam(clip.id, 'ease', event.target.value)}
            >
              <option value="linear">线性</option>
              <option value="easeOut">缓出</option>
              <option value="easeIn">缓入</option>
              <option value="easeInOut">缓入缓出</option>
              <option value="back">回弹</option>
              <option value="bounce">弹跳</option>
              <option value="expo">指数</option>
              <option value="elastic">弹性</option>
            </select>
          </label>
          <label className="prop-text">
            <span>出场方式</span>
            <select
              value={String(subtitleParams.outMode ?? 'fade')}
              onChange={(event) => setSubtitleParam(clip.id, 'outMode', event.target.value)}
            >
              <option value="fade">淡出</option>
              <option value="up">上移淡出</option>
              <option value="down">下移淡出</option>
              <option value="shrink">缩小消失</option>
              <option value="none">直接消失</option>
            </select>
          </label>
          <label className="prop-text">
            <span>关键词强调</span>
            <input
              type="text"
              key={`kw-${clip.id}-${String(subtitleParams.keyword ?? '')}`}
              defaultValue={String(subtitleParams.keyword ?? '')}
              placeholder="要高亮的词"
              onBlur={(event) => setSubtitleParam(clip.id, 'keyword', event.target.value)}
            />
          </label>
          <label className="prop-text">
            <span>强调方式</span>
            <select
              value={String(subtitleParams.accentMode ?? 'color')}
              onChange={(event) => setSubtitleParam(clip.id, 'accentMode', event.target.value)}
            >
              <option value="color">变色</option>
              <option value="block">底色块</option>
              <option value="underline">下划线</option>
              <option value="scale">放大</option>
            </select>
          </label>
          <label className="prop-text">
            <span>主色</span>
            <ColorInput
              value={/^#[0-9a-fA-F]{6}$/.test(String(subtitleParams.color ?? '')) ? String(subtitleParams.color) : '#ffffff'}
              onChange={(color) => setSubtitleParam(clip.id, 'color', color)}
            />
          </label>
          <label className="prop-text">
            <span>强调色</span>
            <ColorInput
              value={/^#[0-9a-fA-F]{6}$/.test(String(subtitleParams.accentColor ?? '')) ? String(subtitleParams.accentColor) : '#ffd400'}
              onChange={(color) => setSubtitleParam(clip.id, 'accentColor', color)}
            />
          </label>
          {subtitleParams.accentMode === 'block' && <label className="prop-text">
            <span>色块内字色</span>
            <ColorInput value={String(subtitleParams.blockTextColor || subtitleParams.color || '#ffffff')}
              onChange={(color) => setSubtitleParam(clip.id, 'blockTextColor', color)} />
          </label>}
          <ClipSlider
            label="描边粗细"
            keyframe={elementKeys('strokeWidth', Number(subtitleParams.strokeWidth ?? SUBTITLE_DEFAULTS.strokeWidth))}
            value={Number(subtitleParams.strokeWidth ?? SUBTITLE_DEFAULTS.strokeWidth)}
            min={0}
            max={0.5}
            hardMax={1.5}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.strokeWidth}
            display={Number(subtitleParams.strokeWidth ?? SUBTITLE_DEFAULTS.strokeWidth).toFixed(2)}
            onChange={(strokeWidth) => setSubtitleParam(clip.id, 'strokeWidth', strokeWidth)}
          />
          <ClipSlider
            label="背景不透明度"
            keyframe={elementKeys('bgOpacity', Number(subtitleParams.bgOpacity ?? SUBTITLE_DEFAULTS.bgOpacity))}
            value={Number(subtitleParams.bgOpacity ?? SUBTITLE_DEFAULTS.bgOpacity)}
            min={0}
            max={1}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.bgOpacity}
            display={`${Math.round(Number(subtitleParams.bgOpacity ?? SUBTITLE_DEFAULTS.bgOpacity) * 100)}%`}
            onChange={(bgOpacity) => setSubtitleParam(clip.id, 'bgOpacity', bgOpacity)}
          />
          <ClipSlider
            label="字距"
            keyframe={elementKeys('letterSpacing', Number(subtitleParams.letterSpacing ?? SUBTITLE_DEFAULTS.letterSpacing))}
            value={Number(subtitleParams.letterSpacing ?? SUBTITLE_DEFAULTS.letterSpacing)}
            min={0}
            max={0.4}
            hardMax={2}
            step={0.005}
            fallback={SUBTITLE_DEFAULTS.letterSpacing}
            display={Number(subtitleParams.letterSpacing ?? SUBTITLE_DEFAULTS.letterSpacing).toFixed(3)}
            onChange={(letterSpacing) => setSubtitleParam(clip.id, 'letterSpacing', letterSpacing)}
          />
          <ClipSlider
            label="行距"
            keyframe={elementKeys('lineHeight', Number(subtitleParams.lineHeight ?? SUBTITLE_DEFAULTS.lineHeight))}
            value={Number(subtitleParams.lineHeight ?? SUBTITLE_DEFAULTS.lineHeight)}
            min={0.8}
            max={2.2}
            hardMin={0.4}
            hardMax={6}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.lineHeight}
            display={Number(subtitleParams.lineHeight ?? SUBTITLE_DEFAULTS.lineHeight).toFixed(2)}
            onChange={(lineHeight) => setSubtitleParam(clip.id, 'lineHeight', lineHeight)}
          />
          <ClipSlider
            label="最大宽度"
            keyframe={elementKeys('maxWidth', Number(subtitleParams.maxWidth ?? SUBTITLE_DEFAULTS.maxWidth))}
            value={Number(subtitleParams.maxWidth ?? SUBTITLE_DEFAULTS.maxWidth)}
            min={0.3}
            max={1}
            hardMin={0.05}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.maxWidth}
            display={`${Math.round(Number(subtitleParams.maxWidth ?? SUBTITLE_DEFAULTS.maxWidth) * 100)}%`}
            onChange={(maxWidth) => setSubtitleParam(clip.id, 'maxWidth', maxWidth)}
          />
          <label className="prop-check">
            <span>英文整词换行</span>
            <input type="checkbox" checked={subtitleParams.wordWrap !== false} onChange={(event) => setSubtitleParam(clip.id, 'wordWrap', event.target.checked)} />
          </label>
          <ClipSlider
            label="水平位置"
            keyframe={elementKeys('x', Number(subtitleParams.x ?? SUBTITLE_DEFAULTS.x))}
            value={Number(subtitleParams.x ?? SUBTITLE_DEFAULTS.x)}
            min={0}
            max={1}
            step={0.005}
            fallback={SUBTITLE_DEFAULTS.x}
            display={`${Number((Number(subtitleParams.x ?? SUBTITLE_DEFAULTS.x) * 100).toFixed(1))}%`}
            onChange={(x) => setSubtitleParam(clip.id, 'x', x)}
          />
          <label className="prop-text prop-text--multi">
            <span>副行（双语/翻译）</span>
            {/* 和「字幕文字」一样用 textarea：翻译常常比原文长，要能自己断行 */}
            <textarea
              key={`sub2-${clip.id}-${String(subtitleParams.secondText ?? '')}`}
              rows={Math.min(4, Math.max(1, String(subtitleParams.secondText ?? '').split('\n').length))}
              defaultValue={String(subtitleParams.secondText ?? '')}
              placeholder="第二行文本（Enter 换行）"
              onBlur={(event) => setSubtitleParam(clip.id, 'secondText', event.target.value)}
            />
          </label>
          <ClipSlider
            label="副行字号"
            keyframe={elementKeys('secondScale', Number(subtitleParams.secondScale ?? SUBTITLE_DEFAULTS.secondScale))}
            value={Number(subtitleParams.secondScale ?? SUBTITLE_DEFAULTS.secondScale)}
            min={0.35}
            max={1.6}
            hardMin={0.05}
            hardMax={4}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.secondScale}
            display={`${Number(subtitleParams.secondScale ?? SUBTITLE_DEFAULTS.secondScale).toFixed(2)}×`}
            onChange={(secondScale) => setSubtitleParam(clip.id, 'secondScale', secondScale)}
          />
          <label className="prop-text">
            <span>副行颜色</span>
            <ColorInput
              value={/^#[0-9a-fA-F]{6}$/.test(String(subtitleParams.secondColor ?? '')) ? String(subtitleParams.secondColor) : '#e5e7eb'}
              onChange={(color) => setSubtitleParam(clip.id, 'secondColor', color)}
            />
          </label>
          <ClipSlider
            label="副行间距"
            keyframe={elementKeys('secondGap', Number(subtitleParams.secondGap ?? SUBTITLE_DEFAULTS.secondGap))}
            value={Number(subtitleParams.secondGap ?? SUBTITLE_DEFAULTS.secondGap)}
            min={0}
            max={1.2}
            hardMax={4}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.secondGap}
            display={Number(subtitleParams.secondGap ?? SUBTITLE_DEFAULTS.secondGap).toFixed(2)}
            onChange={(secondGap) => setSubtitleParam(clip.id, 'secondGap', secondGap)}
          />
          <ClipSlider
            label="强调放大"
            keyframe={elementKeys('accentScale', Number(subtitleParams.accentScale ?? SUBTITLE_DEFAULTS.accentScale))}
            value={Number(subtitleParams.accentScale ?? SUBTITLE_DEFAULTS.accentScale)}
            min={1}
            max={2}
            hardMin={0.2}
            hardMax={5}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.accentScale}
            display={`${Number(subtitleParams.accentScale ?? SUBTITLE_DEFAULTS.accentScale).toFixed(2)}×`}
            onChange={(accentScale) => setSubtitleParam(clip.id, 'accentScale', accentScale)}
          />
          <ClipSlider
            label="滚动变暗"
            keyframe={elementKeys('rollDim', Number(subtitleParams.rollDim ?? SUBTITLE_DEFAULTS.rollDim))}
            value={Number(subtitleParams.rollDim ?? SUBTITLE_DEFAULTS.rollDim)}
            min={0}
            max={1}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.rollDim}
            display={Number(subtitleParams.rollDim ?? SUBTITLE_DEFAULTS.rollDim).toFixed(2)}
            onChange={(rollDim) => setSubtitleParam(clip.id, 'rollDim', rollDim)}
          />
          <ClipSlider
            label="滚动模糊"
            keyframe={elementKeys('rollBlur', Number(subtitleParams.rollBlur ?? SUBTITLE_DEFAULTS.rollBlur))}
            value={Number(subtitleParams.rollBlur ?? SUBTITLE_DEFAULTS.rollBlur)}
            min={0}
            max={1.5}
            hardMax={6}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.rollBlur}
            display={Number(subtitleParams.rollBlur ?? SUBTITLE_DEFAULTS.rollBlur).toFixed(2)}
            onChange={(rollBlur) => setSubtitleParam(clip.id, 'rollBlur', rollBlur)}
          />
          <ClipSlider
            label="字号比例"
            keyframe={elementKeys('scale', Number(subtitleParams.scale ?? SUBTITLE_DEFAULTS.scale))}
            value={Number(subtitleParams.scale ?? SUBTITLE_DEFAULTS.scale)}
            min={0.5}
            max={2.5}
            hardMin={0.05}
            hardMax={8}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.scale}
            display={`${Number(subtitleParams.scale ?? SUBTITLE_DEFAULTS.scale).toFixed(2)}×`}
            onChange={(scale) => setSubtitleParam(clip.id, 'scale', scale)}
          />
          <ClipSlider
            label="垂直位置"
            keyframe={elementKeys('y', Number(subtitleParams.y ?? SUBTITLE_DEFAULTS.y))}
            value={Number(subtitleParams.y ?? SUBTITLE_DEFAULTS.y)}
            min={0.1}
            max={1}
            hardMin={-0.5}
            hardMax={1.5}
            step={0.005}
            fallback={SUBTITLE_DEFAULTS.y}
            display={`${Number((Number(subtitleParams.y ?? SUBTITLE_DEFAULTS.y) * 100).toFixed(1))}%`}
            onChange={(y) => setSubtitleParam(clip.id, 'y', y)}
          />
          <ClipSlider
            label="入场最低不透明度"
            keyframe={elementKeys('subStartOpacity', Number(subtitleParams.subStartOpacity ?? 0))}
            value={Number(subtitleParams.subStartOpacity ?? 0)}
            min={0}
            max={1}
            step={0.01}
            fallback={0}
            display={Math.round(Number(subtitleParams.subStartOpacity ?? 0) * 100) + '%'}
            onChange={(subStartOpacity) => setSubtitleParam(clip.id, 'subStartOpacity', subStartOpacity)}
          />
          <ClipSlider
            label="进场时长"
            keyframe={elementKeys('animSec', Number(subtitleParams.animSec ?? SUBTITLE_DEFAULTS.animSec))}
            value={Number(subtitleParams.animSec ?? SUBTITLE_DEFAULTS.animSec)}
            min={0}
            max={2}
            hardMax={20}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.animSec}
            display={`${Number(subtitleParams.animSec ?? SUBTITLE_DEFAULTS.animSec).toFixed(2)}s`}
            onChange={(animSec) => setSubtitleParam(clip.id, 'animSec', animSec)}
          />
          <ClipSlider
            label="出场时长"
            keyframe={elementKeys('outSec', Number(subtitleParams.outSec ?? SUBTITLE_DEFAULTS.outSec))}
            value={Number(subtitleParams.outSec ?? SUBTITLE_DEFAULTS.outSec)}
            min={0}
            max={2}
            hardMax={20}
            step={0.01}
            fallback={SUBTITLE_DEFAULTS.outSec}
            display={`${Number(subtitleParams.outSec ?? SUBTITLE_DEFAULTS.outSec).toFixed(2)}s`}
            onChange={(outSec) => setSubtitleParam(clip.id, 'outSec', outSec)}
          />
        </>
      ) : null}
      {clip&&clipAsset&&(clip.sticker||clipAsset.mgScene||clip.transitionStrip||clipAsset.ballRig||legacyBallTitle(clipAsset))&&<ElementEdit clip={clip} asset={clipAsset}/>}
      {clip && motionLocked && <div className="panel-subtitle">{experimentalOffMessage('cursorFleet')}</div>}
      {clip && motionDef && motionValues ? (
        <>
          <div className="panel-subtitle">动效 · {motionDef.name}</div>
          {clipAsset && <ElementEdit clip={clip} asset={clipAsset}/>}
          {clipAsset?.graphic && <GraphicEdit key={clipAsset.id} asset={clipAsset} clip={clip}/>}
          {clipAsset?.gsDesign && (!clipAsset.stagePart || clipAsset.stagePart==='object') && <GsStageEdit key={clip.id} asset={clipAsset} clip={clip}/>}
          <button type="button" className="btn prop-reset" onClick={() => resetMotionParams(clip.id)}>
            重置动效参数
          </button>
          {MOTION_PARAM_GROUPS.map((group) => {
            const specs = motionSpecs.filter((item) => {
              if (item.group !== group.id) return false
              if (item.key === 'amount' && !motionValues.lockAmount) return false
              // 当前取值下用不上的参数（MotionParamDef.when）收起来
              if (!paramApplies(item, motionValues)) return false
              return true
            })
            if (!specs.length) return null
            const slots = materialSlotsView.filter((view) => view.spec.group === group.id)
            return (
              <div key={group.id} className="prop-group">
                <div className="prop-group-title">{group.label}</div>
                {slots.length ? <MaterialSlots slots={slots} onClear={(key) => setMotionParam(clip.id, key, '')} /> : null}
                {/* 自制动效的「元件」组：每个带 id 的图层一节（可折叠），见 ParamSections / motionDocElements */}
                <ParamSections
                  specs={specs.filter((spec) => !materialSlotKeys.has(spec.key))}
                  values={motionValues}
                  scope={`${clip.id}:${motionId ?? ''}`}
                  render={(spec) => (
                    <MotionControl
                      key={spec.key}
                      spec={spec}
                      value={motionValues[spec.key] ?? spec.default}
                      keyframe={spec.type==='range' ? elementKeys(spec.key, motionValues[spec.key] ?? spec.default) : undefined}
                      images={imageAssets}
                      onChange={(value) => setMotionParam(clip.id, spec.key, value)}
                      onImportImage={() => {
                        importImageParam('inspector:motion', spec.key, project.fps, addAssets, (path) =>
                          setMotionParam(clip.id, spec.key, path)
                        )
                      }}
                    />
                  )}
                />
              </div>
            )
          })}
        </>
      ) : null}
      {clip && effectId && !effectDef && isPluginEffectId(effectId) ? (
        <>
          <div className="panel-subtitle">视频效果 · 缺少插件</div>
          <p className="hint hint--warn">
            这个效果来自插件
            {clipAsset?.plugin?.name ? `「${clipAsset.plugin.name}」` : ''}
            {pluginIdOfEffect(effectId) ?? effectId}
            {clipAsset?.plugin?.version ? ` ${clipAsset.plugin.version}` : ''}
            ，这台电脑上没装（或已停用）。画面暂时原样通过，参数都还在，装回插件（设置 → 插件）就恢复。
          </p>
        </>
      ) : null}
      {clip && effectDef && effectValues ? (
        <>
          <div className="panel-subtitle">视频效果 · {effectDef.name}</div>
          {clipAsset && <ElementEdit clip={clip} asset={clipAsset}/>}
          {effectId && isPluginEffectId(effectId) ? (
            <p className="hint">
              {(() => {
                const owner = pluginEffectOwner(effectId)
                return owner
                  ? `来自第三方插件「${owner.pluginName}」${owner.version}（${owner.pluginId}），开发者未经验证。`
                  : '来自第三方插件，开发者未经验证。'
              })()}
              需要 GPU（WebGL2），拿不到时画面原样通过。
            </p>
          ) : null}
          <p className="hint">
            {effectId?.startsWith('fx-split-head-')
              ? effectId?.includes('-multi-') ||
                effectId?.includes('-named-') ||
                effectId?.includes('-march-') ||
                effectId?.includes('-turn-')
                ? '间距、口播占比、标题字号 / 最多行数 / 间距都会改画面。标题按素材宽度自动换行，最多行数 0 为自动（能一行就不占两行）。关键词可改文案。'
                : effectId?.includes('-slide-') || effectId?.includes('-push-') || effectId?.includes('-insert-') || effectId?.includes('-cover-') || effectId?.includes('-dock-') || effectId?.includes('-swap-') || effectId?.includes('-wipe-') || effectId?.includes('-peek-') || effectId?.includes('-rise-')
                  ? '硬切滑入/推入：人物整块平移让位，素材从画外推进，没有渐隐叠化。默认最下层做人脸，可改头像轨道。入场时长控制推移速度；在「动画」里选别的动画，素材格就按选的动画进场。面板只列出这个版式用得上的参数。'
                  : '默认最下层视频轨进圆形头像，上面重叠的视频/图片填空白格。面板只列出这个版式用得上的参数（头像位置 / 大小、间距、圆角、适配等）。'
              : effectId?.startsWith('fx-split')
                ? '分屏收集重叠视频轨（V1 起）。面板只列出这个版式用得上的参数。展示时长 0 = 跟随效果条；大于 0 则全部入场后展示这么久就出场，之后回到原画面。'
                : effectDef?.category === 'list'
                  ? '并列句：作用在口播主画面上（有声音的最低一层画面，抠像那份优先），效果条放在哪条轨都行。每个词的画面看下面「素材」，从轨道上来；没填出现时刻时，词跟着各自素材片段的起点出现。'
                  : effectDef?.category === 'motion'
                    ? '入场从效果条起点开始、出场在效果条终点走完（效果条跨过剪切点时只在两头做）。展示时长 0 = 跟随效果条；大于 0 则入场后展示这么久就出场。'
                    : effectDef?.category === 'viral'
                      ? '抖音/短视频热门效果，随片段时间变化。淡入 / 淡出时长默认 0（直接出现 / 消失），调大可让效果渐强 / 渐弱。卡点类把片段对齐鼓点更好看。'
                      : '播放头落在这段上才生效，作用最近一条重叠的画面。'}
          </p>
          <button type="button" className="btn prop-reset" onClick={() => resetEffectParams(clip.id)}>
            重置效果参数
          </button>
          {usesStrokePath(clip.effect?.id) ? (
            <>
              {/*
                这一类效果的**唯一有效输入是在预览窗口里画/拖出来的**，参数面板里只有一个
                空的文本框（四角控制点 / 网格控制点 / 笔迹）。没画之前它是彻底的空操作 ——
                加上去画面一点变化都没有，用户只能得出「这个效果失效了」的结论，
                而那个「在预览窗口中绘制」按钮长得和「重置效果参数」一样，根本不像前提条件。
                所以在没有数据时把这件事直接说出来。
              */}
              {drawInputMissing ? (
                <p className="hint hint--warn" style={{ marginTop: 8 }}>
                  ⚠ 这个效果还没有输入，所以画面看不出变化。它不是靠滑块调的
                  {clip.effect?.id === 'fx-corner-warp'
                    ? '——要点下面的按钮，然后在预览窗口里拖四个角。'
                    : clip.effect?.id === 'fx-mesh-warp'
                      ? '——要点下面的按钮，然后在预览窗口里拖网格控制点（或把「变形方式」换成波浪/膨胀等不需要拖的模式）。'
                      : '——要点下面的按钮，然后在预览窗口里画出路径/笔迹。'}
                </p>
              ) : null}
              <button
                type="button"
                className={`btn${doodleDrawClipId === clip.id ? ' btn--primary' : drawInputMissing ? ' btn--primary' : ''}`}
                style={{ marginTop: 8 }}
                onClick={() => {
                  if (doodleDrawClipId === clip.id) {
                    setDoodleDraw(null)
                    return
                  }
                  setDoodleDraw(clip.id)
                  if (clip.effect?.id === 'fx-brush-matte') {
                    // 自定义抠像画在「这一帧」上（智能分割按这一帧的画面算）：播放头在片段上就别动它
                    const here = playheadOf(useEditor.getState(), clipTimeline.id)
                    if (here < clip.startFrame || here >= clip.startFrame + clipDurationFrames(clip)) setPlayhead(clip.startFrame)
                    return
                  }
                  setPlayhead(clip.startFrame + Math.max(1, clipDurationFrames(clip)) - 1)
                }}
              >
                {doodleDrawClipId === clip.id
                  ? '退出预览绘制'
                  : clip.effect?.id === 'fx-brush-matte'
                    ? '在预览里框选 / 画笔'
                    : '在预览窗口中绘制'}
              </button>
            </>
          ) : null}
          {TRACK_IDS.has(clip.effect?.id ?? '') || clip.effect?.id === 'fx-brush-matte' ? <TrackPanel clip={clip} /> : null}
          {FACE_MESH_IDS.has(clip.effect?.id ?? '') ? <FacePanel clip={clip} /> : null}
          {EFFECT_PARAM_GROUPS.map((group) => {
            // 基础调色的 20 个曲线控制点用可视化曲线编辑器代替一排滑块
            if (effectId === 'fx-color' && group.id === 'curve' && effectValues) {
              return (
                <ColorCurveEditor
                  key={group.id}
                  values={effectValues}
                  onChange={(key, value) => setEffectParam(clip.id, key, value)}
                />
              )
            }
            const specs = effectSpecs.filter(
              (item) =>
                item.group === group.id &&
                // 内部数据（跟踪逐帧数据、智能遮罩、笔迹）不是给人调的
                !item.hidden &&
                // 当前取值下用不上的参数（MotionParamDef.when）收起来
                paramApplies(item, effectValues ?? undefined) &&
                !(usesStrokePath(effectId) && item.key === 'strokes') &&
                !(usesBeatTrack(effectId) && item.key === 'audioTrackId')
            )
            if (!specs.length) return null
            const slots = materialSlotsView.filter((view) => view.spec.group === group.id)
            return (
              <div key={group.id} className="prop-group">
                <div className="prop-group-title">{group.label}</div>
                {slots.length ? <MaterialSlots slots={slots} onClear={(key) => setEffectParam(clip.id, key, '')} /> : null}
                {/* 「元件」组每个元件 / 图片格一节（可折叠），见 ParamSections */}
                <ParamSections
                  specs={specs.filter((spec) => !materialSlotKeys.has(spec.key))}
                  values={effectValues}
                  scope={`${clip.id}:${effectId ?? ''}`}
                  render={(spec) => (
                    <MotionControl
                      key={spec.key}
                      spec={spec}
                      value={
                        effectId === 'fx-speed' && spec.key === 'smooth'
                          ? // 平滑度没显式设过时引擎用的是预设自带的值，这里显示同一个值
                          resolveSpeedCurve((clip.effect?.params ?? {}) as Record<string, unknown>).smooth
                          : (effectValues[spec.key] ?? spec.default)
                      }
                      images={imageAssets}
                      keyframe={
                        // 只有数值型参数能打关键帧（滑块那类）
                        effectDef &&
                          effectSupportsKeyframe(effectDef) &&
                          !(effectId === 'fx-book-open' && (spec.key === 'lead' || spec.key === 'flips')) &&
                          typeof spec.min === 'number' &&
                          typeof spec.max === 'number'
                          ? {
                            active: (paramTracks?.[spec.key]?.length ?? 0) > 0,
                            count: paramTracks?.[spec.key]?.length ?? 0,
                            onKey: hasParamKeyframeAt(paramTracks?.[spec.key], localFrame),
                            onToggle: () =>
                              toggleParamKeyframe(
                                clip.id,
                                spec.key,
                                typeof effectValues[spec.key] === 'number'
                                  ? (effectValues[spec.key] as number)
                                  : Number(spec.default) || 0
                              )
                          }
                          : undefined
                      }
                      onChange={(value) => {
                        setEffectParam(clip.id, spec.key, value)
                        // 换预设就丢掉自定义曲线，否则预设看起来「点了没反应」
                        if (effectId === 'fx-speed' && spec.key === 'preset') setEffectParam(clip.id, 'curve', '')
                      }}
                      onImportImage={() => {
                        importImageParam('inspector:effect', spec.key, project.fps, addAssets, (path) =>
                          setEffectParam(clip.id, spec.key, path)
                        )
                      }}
                    />
                  )}
                />
              </div>
            )
          })}
          {effectId === 'fx-speed' ? (
            <SpeedCurveEditor
              // 用片段里存的原始参数（引擎就是按它算的），保证画出来的曲线和实际播放一致
              points={resolveSpeedCurve((clip.effect?.params ?? {}) as Record<string, unknown>).points}
              smooth={resolveSpeedCurve((clip.effect?.params ?? {}) as Record<string, unknown>).smooth}
              custom={
                parseSpeedCurve((clip.effect?.params as Record<string, unknown> | undefined)?.curve) !== null
              }
              clipStartFrame={clip.startFrame}
              clipFrames={clipDurationFrames(clip)}
              timelineId={clipTimeline.id}
              onChange={(points) => {
                setEffectParam(
                  clip.id,
                  'curve',
                  JSON.stringify(points.map((point) => [Number(point.t.toFixed(4)), Number(point.v.toFixed(3))]))
                )
                // 编辑器里画的是乘过「整体强度」的曲线：手改后的点已经含了强度，强度归 1，免得再乘一遍
                const amount = (clip.effect?.params as Record<string, unknown> | undefined)?.amount
                if (typeof amount === 'number' && Math.abs(amount - 1) > 1e-6) setEffectParam(clip.id, 'amount', 1)
              }}
              onReset={() => setEffectParam(clip.id, 'curve', '')}
            />
          ) : null}
          {usesBeatTrack(clip.effect?.id) ? (
            <div className="prop-group">
              <div className="prop-group-title">卡点音频轨</div>
              <select
                className="prop-select"
                value={String(effectValues.audioTrackId ?? '')}
                onChange={(event) => setEffectParam(clip.id, 'audioTrackId', event.target.value)}
              >
                <option value="">使用效果默认时序</option>
                {clipTimeline.tracks
                  .filter((track) => track.kind === 'audio' || track.kind === 'mixed')
                  .map((track, index) => (
                    <option key={track.id} value={track.id}>
                      {`${track.kind === 'mixed' ? '混合轨' : '音频轨'} ${index + 1}`}
                    </option>
                  ))}
              </select>
              <p className="hint">
                {(() => {
                  const trackId = String(effectValues.audioTrackId ?? '')
                  if ('timingMode' in effectValues && effectValues.timingMode !== 'beats') return '当前按固定时长播放。将时间来源切换到「跟随音频卡点」即可使用所选轨道。'
                  if (!trackId) return '选择轨道后，效果会跟随该轨上的标记。'
                  const count = effectBeats(clipTimeline, clip, trackId, project.fps).length
                  return count > 0
                    ? `当前效果使用此轨道上的 ${count} 个卡点。`
                    : '效果范围内没有标记，已使用默认时序。可用「标记」或「音频节拍检测」打点。'
                })()}
              </p>
            </div>
          ) : null}
          {usesStrokePath(clip.effect?.id) ? (
            <div className="prop-group">
              <div className="prop-group-title">涂鸦画布（也可在预览窗口直接画）</div>
              <DoodleEditor
                value={String(effectValues.strokes ?? '[]')}
                onChange={(json) => setEffectParam(clip.id, 'strokes', json)}
                defaultColor={String(effectValues.color ?? '#ffe14a')}
                defaultBrush={String(effectValues.brush ?? 'round')}
                defaultSize={Number(effectValues.brushSize ?? 6)}
                onSizeChange={(size) => setEffectParam(clip.id, 'brushSize', size)}
                projectWidth={project.width}
                projectHeight={project.height}
              />
            </div>
          ) : null}
        </>
      ) : null}
      {selectedTransition && transitionEdge && transitionDef && transitionValues ? (
        <>
          <div className="panel-subtitle">转场 · {transitionDef.name}</div>
          <p className="hint">
            转场挂在两段画面的交接点上，不占轨道空间。时间线上拖它的两侧也能改时长。导出请用「完整合成」。
            {transitionEdge.paired
              ? '把其中一段删掉或挪开，这条转场会跟着删掉（Ctrl+Z 可撤销）。'
              : ''}
          </p>
          <Field
            label="位置"
            value={
              !transitionJunction
                ? '交接点已不存在'
                : !transitionJunction.out
                  ? '进场（从下层画面 / 黑场来）'
                  : !transitionJunction.inn
                    ? '出场（淡向下层画面 / 黑场）'
                    : `两段之间（第 ${transitionJunction.cutFrame} 帧）`
            }
          />
          {/*
            上限取「容量」和「当前值」的较大者。
            只用容量的话，片段被裁短之后滑块会停在容量上、显示的秒数却是存着的长度，
            等于把「已经超出上限」这件事藏起来。
            hardMax 再放宽一截：容量会随裁剪变化，用户想先设好时长再去裁出余量是合理的顺序。
          */}
          <ClipSlider
            label="时长"
            title="转场跨过剪切点的帧数。双击数字可以直接输入（能超过当前容量，之后用下面的「裁出余量」补）"
            value={transitionEdge.durationFrames}
            min={2}
            max={Math.max(3, transitionMaxFrames, transitionEdge.durationFrames)}
            hardMax={Math.max(3, transitionMaxFrames, transitionEdge.durationFrames) * 4}
            step={1}
            display={`${transitionEdge.durationFrames}f · ${(transitionEdge.durationFrames / Math.max(1, project.fps)).toFixed(2)}s`}
            onChange={(frames) => setTransitionDuration(selectedTransition, Math.round(frames))}
          />
          {transitionEdge.durationFrames > transitionMaxFrames && transitionMaxFrames > 0 ? (
            <p className="hint" style={{ marginTop: 6 }}>
              两侧片段现在只放得下 {(transitionMaxFrames / Math.max(1, project.fps)).toFixed(2)} 秒，
              超出的部分不会生效。拖一下滑块就会收到上限。
            </p>
          ) : null}
          {transitionJunction?.out && transitionJunction.inn ? (
            <div className="prop-group">
              <div className="prop-group-title">对齐</div>
              <div className="seg">
                {(
                  [
                    { key: 'center', label: '横跨剪切点' },
                    { key: 'start', label: '后一段' },
                    { key: 'end', label: '前一段' }
                  ] as Array<{ key: TransitionAlign; label: string }>
                ).map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    className={`seg-btn${(transitionEdge.align ?? 'center') === option.key ? ' is-on' : ''}`}
                    onClick={() => setTransitionAlign(selectedTransition, option.key)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {transitionFit ? (
            <>
              <Field
                label="实际过渡"
                value={
                  transitionFit.effective <= 0
                    ? '无（两侧片段太短）'
                    : `${(transitionFit.effective / project.fps).toFixed(2)} 秒${transitionFit.stalled
                      ? '（有重复帧）'
                      : transitionFit.effective < transitionFit.wanted
                        ? '（两侧片段太短，已缩短）'
                        : ''
                    }`
                }
                title="转场不占时间线长度，过渡帧来自两侧片段没用到的源帧（handles）"
              />
              {/*
                窗口的真实落位。转场不改片段长度，所以余量不够时窗口会整体挪进可用余量里 ——
                这件事必须如实写出来，不能让用户对着一条没落在剪切点上的条子猜原因。
              */}
              {transitionFit.bothSides && transitionFit.effective > 0 ? (
                <Field
                  label="落位"
                  value={`剪切点前 ${transitionFit.beforeCut} 帧 / 后 ${transitionFit.afterCut} 帧`}
                  title="窗口实际覆盖的范围。余量不够时它会整体挪动，以保证两侧都用真实帧"
                />
              ) : null}
              {transitionFit.bothSides && transitionFit.effective > 0 ? (
                <Field
                  label="可用余量"
                  value={`左段尾部 ${transitionFit.tailRoom} 帧 / 右段头部 ${transitionFit.headRoom} 帧`}
                  title="余量 = 片段 in/out 点之外没被用到的源帧。过渡越过剪切点的部分必须由左段的尾部余量供帧"
                />
              ) : null}
              {transitionFit.stalled ? (
                <p className="hint" style={{ marginTop: 6 }}>
                  两侧余量加起来不够 {(transitionFit.wanted / Math.max(1, project.fps)).toFixed(2)} 秒，
                  过渡里会出现重复帧（画面短暂定格）。无论把窗口摆在哪儿都避不开 ——
                  只能缩短转场，或者用下面那个按钮裁出余量。
                </p>
              ) : transitionFit.shift !== 0 ? (
                <p className="hint" style={{ marginTop: 6 }}>
                  过渡窗口已整体{transitionFit.shift < 0 ? '往左' : '往右'}挪了 {Math.abs(transitionFit.shift)} 帧，
                  所以它没落在「{(transitionEdge.align ?? 'center') === 'center'
                    ? '横跨剪切点'
                    : (transitionEdge.align ?? 'center') === 'start'
                      ? '后一段'
                      : '前一段'}」这个位置上。
                  原因是{transitionFit.tailRoom < transitionFit.afterCut + Math.abs(transitionFit.shift)
                    ? `左边片段只有 ${transitionFit.tailRoom} 帧尾部余量`
                    : `右边片段只有 ${transitionFit.headRoom} 帧头部余量`}，
                  挪位置是为了让两侧**都用真实帧**（不挪就会出现重复帧、播放时画面发抖）。
                  想让它严格落在选的位置上，用下面的按钮裁出余量。
                </p>
              ) : transitionFit.effective < transitionFit.wanted ? (
                <p className="hint" style={{ marginTop: 6 }}>
                  两侧片段本身放不下这么长的过渡，已经缩短到放得下的长度。
                </p>
              ) : null}
              {/*
                显式的「裁出余量」。这是唯一会改片段长度和时间线总长的入口 ——
                加转场、改时长、改对齐都不会碰片段，所以这件事必须由用户主动点。
              */}
              {transitionConcession && transitionConcession.total > 0 ? (
                <button
                  type="button"
                  className="btn"
                  style={{ marginTop: 8, width: '100%' }}
                  title="把两段各裁掉一点变成余量，过渡窗口就能落在选定位置且两侧都用真实帧。会缩短时间线总长，可撤销"
                  onClick={() => concedeTransitionRoom(selectedTransition)}
                >
                  裁出余量让它居中（左段 -{transitionConcession.need.out} 帧 / 右段 -
                  {transitionConcession.need.inn} 帧，总时长 -
                  {(transitionConcession.total / Math.max(1, project.fps)).toFixed(2)} 秒）
                </button>
              ) : null}
            </>
          ) : null}
          <button
            type="button"
            className="btn prop-reset"
            onClick={() => resetTransitionParams(selectedTransition)}
          >
            重置转场参数
          </button>
          <button type="button" className="btn" title="保留当前剪切及素材余量，转场的起止和参数可独立改动"
            onClick={()=>{void timelineElements({action:'transitions',clipId:selectedTransition.clipId,edge:selectedTransition.edge})
              .then(result=>{if(!result.ok&&'message' in result)useEditor.setState({status:result.message})})
              .catch(error=>useEditor.setState({status:String(error)}))}}>转场独立成轨</button>
          <button type="button" className="btn prop-reset" onClick={() => removeTransition(selectedTransition)}>
            删除转场
          </button>
          {TRANSITION_PARAM_GROUPS.map((group) => {
            const specs = transitionSpecs.filter((item) => item.group === group.id)
            if (!specs.length) return null
            return (
              <div key={group.id} className="prop-group">
                <div className="prop-group-title">{group.label}</div>
                {specs.map((spec) => (
                  <MotionControl
                    key={spec.key}
                    spec={spec}
                    value={transitionValues[spec.key] ?? spec.default}
                    images={imageAssets}
                    onChange={(value) => setTransitionParam(selectedTransition, spec.key, value)}
                    onImportImage={() => undefined}
                  />
                ))}
              </div>
            )
          })}
        </>
      ) : null}
      {clip && stickerDef && stickerValues ? (
        <>
          <div className="panel-subtitle">贴纸 · {stickerDef.name}</div>
          {/**
           * 说「它会怎么动」，不说格式。
           *
           * 原来这里按 `format` 描述内置贴纸的动作节奏（弹出 / 呼吸 / 循环），
           * 那套内置画法已随内置贴纸一起删除；现在每张贴纸都自带画法，动作由它自己决定。
           */}
          <p className="hint">
            {stickerDef.category === 'custom'
              ? '自制贴纸：动作写在它自己的文档里，这里调的是它声明的参数。'
              : (stickerDef.note ?? '贴纸的动作由它自己的画法决定，这里调的是它声明的参数。')}
          </p>
          <button type="button" className="btn prop-reset" onClick={() => resetStickerParams(clip.id)}>
            重置贴纸参数
          </button>
          {STICKER_PARAM_GROUPS.map((group) => {
            const specs = stickerSpecs.filter((item) => item.group === group.id && !item.hidden && paramApplies(item, stickerValues ?? undefined))
            if (!specs.length) return null
            const slots = materialSlotsView.filter((view) => view.spec.group === group.id)
            return (
              <div key={group.id} className="prop-group">
                <div className="prop-group-title">{group.label}</div>
                {slots.length ? <MaterialSlots slots={slots} onClear={(key) => setStickerParam(clip.id, key, '')} /> : null}
                {/* 自制贴纸的「元件」组：每个带 id 的图层一节（可折叠），见 ParamSections / motionDocElements */}
                <ParamSections
                  specs={specs.filter((spec) => !materialSlotKeys.has(spec.key))}
                  values={stickerValues}
                  scope={`${clip.id}:${stickerId ?? ''}`}
                  render={(spec) => (
                    <MotionControl
                      key={spec.key}
                      spec={spec}
                      value={stickerValues[spec.key] ?? spec.default}
                      keyframe={spec.type==='range' ? elementKeys(spec.key, stickerValues[spec.key] ?? spec.default) : undefined}
                      images={imageAssets}
                      onChange={(value) => setStickerParam(clip.id, spec.key, value)}
                      onImportImage={() => undefined}
                    />
                  )}
                />
              </div>
            )
          })}
        </>
      ) : null}
      {asset ? (
        <>
          <div className="panel-subtitle">素材</div>
          <Field label="文件" value={asset.name} title={asset.path} />
          <Field label="类型" value={assetKindLabel(asset)} />
          <Field label="时长" value={formatTimecode(asset.durationFrames, project.fps)} />
          {asset.width && asset.height ? (
            <Field
              label="画面"
              value={`${asset.width}×${asset.height}${asset.nativeFps ? ` · ${asset.nativeFps.toFixed(2)}fps` : ''}`}
            />
          ) : null}
        </>
      ) : null}
    </div>
  )
}
