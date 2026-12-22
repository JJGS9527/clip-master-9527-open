import type { ReactElement, ReactNode } from 'react'
import type { Track, TrackKind } from '@kb/project-schema'

type TrackHeadProps = {
  track: Track
  kind: TrackKind
  selected: boolean
  height: number
  onSelect: () => void
  onToggle: (key: 'audioFolded' | 'solo' | 'muted' | 'locked' | 'fxHidden') => void
  onContextMenu: (event: { clientX: number; clientY: number }) => void
}

/**
 * 轨道头按钮的图标：16×16 视框、描边 1.6，画在 10px 的格子里正好一像素线（按钮只有 16×12）。
 * 和 MusicIcons 一样内联 SVG、跟随 currentColor，不引图标库。
 */
function HeadIcon({ children }: { children: ReactNode }): ReactElement {
  return (
    <svg
      width={10}
      height={10}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
    >
      {children}
    </svg>
  )
}

/** 独显：准星（只看这一条） */
function IconSolo(): ReactElement {
  return (
    <HeadIcon>
      <circle cx="8" cy="8" r="5.6" />
      <circle cx="8" cy="8" r="2" fill="currentColor" stroke="none" />
    </HeadIcon>
  )
}

/** 独听：耳机 */
function IconSoloAudio(): ReactElement {
  return (
    <HeadIcon>
      <path d="M2.8 10.5V8a5.2 5.2 0 0 1 10.4 0v2.5" />
      <rect x="2" y="9.5" width="3" height="4.5" rx="1" fill="currentColor" stroke="none" />
      <rect x="11" y="9.5" width="3" height="4.5" rx="1" fill="currentColor" stroke="none" />
    </HeadIcon>
  )
}

/** 静音：喇叭（静音时是喇叭 + 叉） */
function IconSpeaker({ muted }: { muted: boolean }): ReactElement {
  return (
    <HeadIcon>
      <path d="M2 6.2h2.6L8 3.3v9.4L4.6 9.8H2z" fill="currentColor" strokeWidth={1.2} />
      {muted ? <path d="M10.6 6l4 4M14.6 6l-4 4" /> : <path d="M10.6 5.6a3.4 3.4 0 0 1 0 4.8M12.6 3.6a6.2 6.2 0 0 1 0 8.8" />}
    </HeadIcon>
  )
}

/** 隐藏：眼睛（隐藏时是划掉的眼睛） */
function IconEye({ off }: { off: boolean }): ReactElement {
  return (
    <HeadIcon>
      <path d="M1.4 8S3.8 3.6 8 3.6 14.6 8 14.6 8 12.2 12.4 8 12.4 1.4 8 1.4 8z" />
      <circle cx="8" cy="8" r="2" />
      {off ? <path d="M2.6 2.6l10.8 10.8" /> : null}
    </HeadIcon>
  )
}

/** 锁定：锁（没锁时锁梁打开） */
function IconLock({ locked }: { locked: boolean }): ReactElement {
  return (
    <HeadIcon>
      <rect x="3" y="7.2" width="10" height="7" rx="1.4" fill={locked ? 'currentColor' : 'none'} />
      <path d={locked ? 'M5.2 7.2V5a2.8 2.8 0 0 1 5.6 0v2.2' : 'M5.2 7.2V5a2.8 2.8 0 0 1 5.5-.8'} />
    </HeadIcon>
  )
}

function HeadButton({
  icon,
  title,
  active,
  onClick
}: {
  icon: ReactElement
  title: string
  active?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`track-head-btn${active ? ' is-on' : ''}`}
      title={title}
      aria-label={title}
      aria-pressed={Boolean(active)}
      onClick={(event) => {
        event.stopPropagation()
        onClick()
      }}
    >
      {icon}
    </button>
  )
}

export function TrackHead({ track, kind, selected, height, onSelect, onToggle, onContextMenu }: TrackHeadProps) {
  const folded = Boolean(track.audioFolded)
  const canFold = kind === 'mixed'
  const hidden = Boolean(track.fxHidden)
  const muted = Boolean(track.muted)
  const locked = Boolean(track.locked)
  return (
    <div
      className={`track-head track-head--${kind}${selected ? ' is-selected' : ''}${folded ? ' is-folded' : ''}${hidden ? ' is-fx-hidden' : ''
        }`}
      style={{ height }}
      onPointerDown={(event) => {
        event.stopPropagation()
        if (event.button === 0) onSelect()
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        event.stopPropagation()
        onSelect()
        onContextMenu(event)
      }}
    >
      <span className="track-head-tag" aria-hidden />
      {canFold ? (
        <button
          type="button"
          className="track-head-name track-head-name--fold"
          title={folded ? '展开音频' : '折叠音频'}
          onClick={(event) => {
            event.stopPropagation()
            onToggle('audioFolded')
          }}
        >
          <span className="track-head-chevron">{folded ? '▸' : '▾'}</span>
          {track.name}
        </button>
      ) : (
        <span className="track-head-name">{track.name}</span>
      )}
      <div className="track-head-btns">
        {/* 音频轨也要能「独」（只听这一条）：以前只有画面 / 字幕轨有这个按钮，预览里「独音频轨」那条路径永远走不到 */}
        <HeadButton
          icon={kind === 'audio' ? <IconSoloAudio /> : <IconSolo />}
          title={kind === 'audio' ? '独听（只听这条轨）' : kind === 'subtitle' ? '独显（只看这条字幕轨）' : '独显（只看 / 听这条轨）'}
          active={Boolean(track.solo)}
          onClick={() => onToggle('solo')}
        />
        {kind !== 'video' && kind !== 'subtitle' ? (
          <HeadButton icon={<IconSpeaker muted={muted} />} title={muted ? '取消静音' : '静音'} active={muted} onClick={() => onToggle('muted')} />
        ) : null}
        {/* 字幕轨的「隐」藏整轨字幕（预览、导出都不出）；画面轨的「隐」只藏包装，画面片段不受影响 */}
        {kind !== 'audio' ? (
          <HeadButton
            icon={<IconEye off={hidden} />}
            title={
              kind === 'subtitle'
                ? hidden
                  ? '显示这条字幕轨'
                  : '隐藏这条字幕轨（预览和导出都不出这一轨的字幕）'
                : hidden
                  ? '显示本轨效果、贴纸、动效、转场'
                  : '隐藏本轨效果、贴纸、动效、转场（画面片段不受影响；要只看某条轨用「独」）'
            }
            active={hidden}
            onClick={() => onToggle('fxHidden')}
          />
        ) : null}
        <HeadButton icon={<IconLock locked={locked} />} title={locked ? '解锁' : '锁定'} active={locked} onClick={() => onToggle('locked')} />
      </div>
    </div>
  )
}
