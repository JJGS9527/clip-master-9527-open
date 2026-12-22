/**
 * 节目预览的辅助叠加层，以及打开它们的齿轮按钮（播放控件行「比例」下拉框右边）。
 *
 * - 安全框：动作安全 90%、字幕安全 80%（Premiere 默认的安全边距也是这两档）。
 * - 参考线：三分线 + 中心十字。
 * - 短视频安全区：竖屏短视频在 9:16 画面上会被界面盖住的地方，按真机截图逐像素量出来的（见 SAFE_ZONE 的出处）。
 *   红色 = 界面盖住（顶部页签、右侧头像 / 点赞栏、左下昵称和文案），绿色虚线 = 能放字幕、标题、产品的地方。
 *   再叠一层页签、头像点赞栏、文案的示意，位置和截图里一致，看得出具体是什么挡住了。
 *
 *   只画「压在视频上」的东西。手机状态栏、「相关搜索」条和 App 的底部导航在全面屏手机上都在视频外面
 *   —— 视频夹在它们中间，按屏宽铺满，左右也不裁。把它们画进 9:16 画面就等于把视频当成了整块屏幕，位置全错。
 *
 * 这一层只是 DOM：它和预览画布是兄弟节点，而导出、封面取帧、AI 截图读的都是引擎画布的像素，
 * 所以开着也不会进成片。整层 pointer-events:none，压在画面上但不挡变形手柄、涂抹这些编辑层。
 */
import { useEffect, useId, useRef, useState } from 'react'
import { useSettings, type PreviewOverlaySettings } from '../store/settingsStore'

type FrameSize = { width: number; height: number }

/** 安全区按 9:16 画面的 1080×1920 坐标写（px） */
const CANVAS_W = 1080
const CANVAS_H = 1920
/**
 * 竖屏短视频在 9:16 画面上的界面遮挡（1080×1920 画面坐标，都是绝对位置）。
 *
 * 出处：用户提供的抖音真机截图（Android，2026-10-24；普通作品、两行文案），逐像素量出来的。
 * 截图 460×1024，视频按屏宽铺满：宽 460、高 820（y 66–886），正好 9:16；状态栏在它上面，
 * 「相关搜索」条和底部导航在它下面，都不压画面。量到的界面，换算成 1080×1920：
 * - 顶部页签和「推荐」下划线：y 23–103；
 * - 右侧头像：x 895–1054、y 642–789；下面依次是点赞、评论、收藏、分享，最下面的唱片到 y 1908；
 * - 左下昵称 + 两行文案：x 45–758、y 1695–1899。
 * 下面的数字是在这些边界外各留 12–17 px 余量取整。
 *
 * 没有用 TikTok 官方广告模板（上 240、下 660、按钮栏从 840 起）：那是给广告的，文案区差不多是真机的 3 倍高；
 * 按钮栏反而比真机低了约 200 px，头像那一段（y 640–840）会被当成安全区。
 *
 * 这张截图是两行文案、没挂东西的情况。挂了商品、合集、位置这些条，昵称上面还会多一行，文案区会更高；
 * 点「展开」看全文时也会更高。
 */
const SAFE_ZONE = {
  /** 顶部页签（含下划线）以下 */
  top: 120,
  /** 昵称和文案从这里往下 */
  bottom: 1680,
  /** 右侧头像 / 点赞栏：从这个高度往下、这个 x 往右 */
  railTop: 630,
  railLeft: 880
} as const

/** 安全区 L 形的顶点（顺时针） */
export const SAFE_POINTS = [
  [0, SAFE_ZONE.top],
  [CANVAS_W, SAFE_ZONE.top],
  [CANVAS_W, SAFE_ZONE.railTop],
  [SAFE_ZONE.railLeft, SAFE_ZONE.railTop],
  [SAFE_ZONE.railLeft, SAFE_ZONE.bottom],
  [0, SAFE_ZONE.bottom]
] as const

/** 竖屏才画短视频安全区：横屏 / 方形视频在信息流里上下留黑、界面布局也不一样，按竖屏那套画只会误导 */
export function shortVideoOverlayApplies(width: number, height: number): boolean {
  return height > width
}

export function PreviewGuides({ width, height }: FrameSize) {
  const overlay = useSettings((s) => s.previewOverlay)
  const shortVideo = overlay.shortVideo && shortVideoOverlayApplies(width, height)
  if (!overlay.safeFrame && !overlay.guides && !shortVideo) return null
  return (
    <div className="pv-guides" aria-hidden>
      {overlay.guides ? <ThirdsGuides width={width} height={height} /> : null}
      {/*
        短视频安全区开着时不写安全框的文字：两个标签在左上角，正好压在顶部页签上，叠成一团谁也看不清。
        框本身照画（白实线 = 动作安全、黄虚线 = 字幕安全，菜单里写着）。
      */}
      {overlay.safeFrame ? <SafeFrames width={width} height={height} showTags={!shortVideo} /> : null}
      {shortVideo ? <ShortVideoZones width={width} height={height} /> : null}
    </div>
  )
}

// ---------------------------------------------------------------- 安全框

function SafeFrames({ width, height, showTags }: FrameSize & { showTags: boolean }) {
  const inset = (ratio: number) => {
    const w = width * ratio
    const h = height * ratio
    return { x: (width - w) / 2, y: (height - h) / 2, w, h }
  }
  const action = inset(0.9)
  const title = inset(0.8)
  return (
    <>
      <svg className="pv-guide-lines" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <rect className="pv-safe pv-safe--action" x={action.x} y={action.y} width={action.w} height={action.h} />
        <rect className="pv-safe pv-safe--title" x={title.x} y={title.y} width={title.w} height={title.h} />
      </svg>
      {/* 标签用 HTML 画：字号要固定在屏幕像素上，放进 SVG 会跟着画面缩放，小窗口里就糊成一点 */}
      {showTags ? (
        <>
          <span className="pv-guide-tag" style={{ left: '5%', top: '5%' }}>
            动作安全 90%
          </span>
          <span className="pv-guide-tag pv-guide-tag--title" style={{ left: '10%', top: '10%' }}>
            字幕安全 80%
          </span>
        </>
      ) : null}
    </>
  )
}

// ---------------------------------------------------------------- 参考线

function ThirdsGuides({ width, height }: FrameSize) {
  const arm = Math.min(width, height) * 0.03
  const cx = width / 2
  const cy = height / 2
  return (
    <svg className="pv-guide-lines" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      <g className="pv-guide-thirds">
        <line x1={width / 3} y1={0} x2={width / 3} y2={height} />
        <line x1={(width * 2) / 3} y1={0} x2={(width * 2) / 3} y2={height} />
        <line x1={0} y1={height / 3} x2={width} y2={height / 3} />
        <line x1={0} y1={(height * 2) / 3} x2={width} y2={(height * 2) / 3} />
      </g>
      <g className="pv-guide-center">
        <line x1={cx - arm} y1={cy} x2={cx + arm} y2={cy} />
        <line x1={cx} y1={cy - arm} x2={cx} y2={cy + arm} />
      </g>
    </svg>
  )
}

// ---------------------------------------------------------------- 短视频安全区

/**
 * 这个画幅的画面落在 9:16 信息流画面的哪一块（1080×1920 坐标），直接当 SVG 的 viewBox 用。
 *
 * 9:16 就是整块，一一对应；更宽的竖屏（3:4、4:5）在信息流里按宽铺满、上下留黑，更瘦长的按高铺满、左右留黑。
 * 安全区始终按 9:16 的坐标画，落在黑边里的那部分自然就不显示。
 */
function feedViewBox(width: number, height: number): { x: number; y: number; w: number; h: number } {
  const aspect = width / height
  if (aspect >= CANVAS_W / CANVAS_H) {
    const h = CANVAS_W / aspect
    return { x: 0, y: (CANVAS_H - h) / 2, w: CANVAS_W, h }
  }
  const w = CANVAS_H * aspect
  return { x: (CANVAS_W - w) / 2, y: 0, w, h: CANVAS_H }
}

/** 五角星的顶点（以 0,0 为中心） */
function starPoints(outer: number, inner: number): string {
  const points: string[] = []
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 5
    const r = i % 2 === 0 ? outer : inner
    points.push(`${(Math.cos(angle) * r).toFixed(1)},${(Math.sin(angle) * r).toFixed(1)}`)
  }
  return points.join(' ')
}

const STAR = starPoints(44, 19)
const HEART =
  'M0 30C-6 25-38 4-38-12C-38-28-24-36-14-36C-6-36-1-31 0-27C1-31 6-36 14-36C24-36 38-28 38-12C38 4 6 25 0 30Z'
const SHARE = 'M-32 24C-30-4-8-16 10-16L10-34L38-6L10 22L10 4C-8 4-22 10-32 24Z'
/**
 * 右侧头像点赞栏，按截图里的位置（1080×1920 坐标）：中心线 x、头像中心 y，
 * 以及点赞、评论、收藏、分享四个图标的中心 y、各自数字的基线 y，唱片中心 y。
 */
const RAIL_X = 975
const AVATAR_Y = 715
const RAIL_ICONS = [
  { key: 'like', y: 936, countY: 1036, count: '12.3万' },
  { key: 'comment', y: 1164, countY: 1262, count: '4567' },
  { key: 'collect', y: 1398, countY: 1492, count: '8901' },
  { key: 'share', y: 1613, countY: 1710, count: '分享' }
] as const
const DISC_Y = 1853
/** 顶部页签（截图里从左到右），x 是文字中心；「推荐」是当前页 */
const TOP_TABS = [
  { x: 211, label: '同城' },
  { x: 357, label: '直播' },
  { x: 509, label: '团购' },
  { x: 662, label: '商城' },
  { x: 819, label: '推荐', on: true }
] as const

function RailIcon({ kind, y }: { kind: (typeof RAIL_ICONS)[number]['key']; y: number }) {
  const at = (scale: number) => `translate(${RAIL_X} ${y}) scale(${scale})`
  if (kind === 'like') return <path d={HEART} transform={at(1.3)} className="pv-sv-fill" />
  if (kind === 'collect') return <polygon points={STAR} transform={at(1)} className="pv-sv-fill" />
  if (kind === 'share') return <path d={SHARE} transform={at(1.3)} className="pv-sv-fill" />
  return (
    <g transform={at(1.25)}>
      <ellipse cx={0} cy={-4} rx={36} ry={31} className="pv-sv-fill" />
      <polygon points="-24,18 -32,36 -6,25" className="pv-sv-fill" />
      {[-14, 0, 14].map((x) => (
        <circle key={x} cx={x} cy={-4} r={4.5} className="pv-sv-ink" />
      ))}
    </g>
  )
}

function ShortVideoZones({ width, height }: FrameSize) {
  const box = feedViewBox(width, height)
  // useId 的格式各版本不一样（:r1: / «r1»），只留字母数字，免得 url(#…) 里出现要转义的字符
  const clipId = `pv-sv-avatar-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const z = SAFE_ZONE
  // 标签位置换算成画面百分比（9:16 以外的竖屏，画面只占信息流画面的一部分）
  const pctX = (x: number) => ((x - box.x) / box.w) * 100
  const pctY = (y: number) => ((y - box.y) / box.h) * 100
  return (
    <>
      <svg className="pv-sv" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="none">
        <defs>
          <clipPath id={clipId}>
            <circle cx={RAIL_X} cy={AVATAR_Y} r={68} />
          </clipPath>
        </defs>

        {/* 红 = 界面盖住：顶部页签（横跨整个宽度）、右侧头像点赞栏（到底）、左下昵称和文案 */}
        <path
          className="pv-sv-cover"
          d={`M0 0H${CANVAS_W}V${z.top}H0Z M${z.railLeft} ${z.railTop}H${CANVAS_W}V${CANVAS_H}H${z.railLeft}Z M0 ${z.bottom}H${z.railLeft}V${CANVAS_H}H0Z`}
        />
        {/* 能放东西的 L 形 */}
        <polygon className="pv-sv-safe" points={SAFE_POINTS.map(([x, y]) => `${x},${y}`).join(' ')} />

        <g className="pv-sv-ui">
          {/* 顶部：菜单、页签、搜索（手机状态栏在视频上面，不画） */}
          {[30, 46, 62].map((y) => (
            <line key={y} x1={42} y1={y} x2={96} y2={y} className="pv-sv-stroke" strokeWidth={5} />
          ))}
          {TOP_TABS.map((tab) => (
            <text
              key={tab.label}
              className={`pv-sv-text${'on' in tab ? '' : ' pv-sv-text--dim'}`}
              x={tab.x}
              y={64}
              fontSize={45}
              fontWeight={'on' in tab ? 700 : 500}
              textAnchor="middle"
            >
              {tab.label}
            </text>
          ))}
          <rect x={784} y={98} width={70} height={6} rx={3} className="pv-sv-fill" />
          <circle cx={968} cy={40} r={24} className="pv-sv-stroke" strokeWidth={5} />
          <line x1={985} y1={57} x2={1004} y2={76} className="pv-sv-stroke" strokeWidth={5} />

          {/* 右侧：头像 + 关注，点赞、评论、收藏、分享和数字，最下面唱片 */}
          <circle cx={RAIL_X} cy={AVATAR_Y} r={72} className="pv-sv-avatar" />
          <g clipPath={`url(#${clipId})`} className="pv-sv-avatar-glyph">
            <circle cx={RAIL_X} cy={AVATAR_Y - 20} r={23} />
            <ellipse cx={RAIL_X} cy={AVATAR_Y + 46} rx={40} ry={27} />
          </g>
          <circle cx={RAIL_X} cy={AVATAR_Y + 76} r={26} className="pv-sv-accent" />
          <line x1={RAIL_X - 12} y1={AVATAR_Y + 76} x2={RAIL_X + 12} y2={AVATAR_Y + 76} className="pv-sv-stroke" strokeWidth={5} />
          <line x1={RAIL_X} y1={AVATAR_Y + 64} x2={RAIL_X} y2={AVATAR_Y + 88} className="pv-sv-stroke" strokeWidth={5} />
          {RAIL_ICONS.map((item) => (
            <g key={item.key}>
              <RailIcon kind={item.key} y={item.y} />
              <text className="pv-sv-text" x={RAIL_X} y={item.countY} fontSize={36} fontWeight={500} textAnchor="middle">
                {item.count}
              </text>
            </g>
          ))}
          <circle cx={RAIL_X} cy={DISC_Y} r={60} className="pv-sv-disc" strokeWidth={10} />
          <circle cx={RAIL_X} cy={DISC_Y} r={26} className="pv-sv-fill" />

          {/* 左下：昵称 + 最多两行文案（「相关搜索」条和底部导航在视频下面，不画） */}
          <text className="pv-sv-text" x={45} y={1745} fontSize={52} fontWeight={700}>
            @创作者昵称
          </text>
          <text className="pv-sv-text" x={45} y={1828} fontSize={42}>
            视频文案在这里，最多显示两行 #话题 #
          </text>
          <text className="pv-sv-text" x={45} y={1893} fontSize={42}>
            话题 #话题 #话题… 展开∨
          </text>
        </g>
      </svg>
      {/* 标签和安全框的一样用 HTML 画，字号固定在屏幕像素上（放进 SVG 会跟着画面缩成一点） */}
      <span className="pv-guide-tag pv-guide-tag--safe" style={{ left: `${pctX(24)}%`, top: `${Math.max(0, pctY(z.top))}%` }}>
        安全区
      </span>
    </>
  )
}

// ---------------------------------------------------------------- 齿轮按钮 + 菜单

/** Tabler Icons「settings」（MIT License，Copyright (c) 2020-2026 Paweł Kuna，https://tabler.io/icons） */
function GearIcon() {
  return (
    <svg
      className="pv-guides-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065" />
      <path d="M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0" />
    </svg>
  )
}

type MenuEntry = { key: keyof PreviewOverlaySettings; label: string; hint: string; disabled?: boolean }

/**
 * 播放控件行里的齿轮按钮。点开是一个向上弹的小菜单，三项都是开关：点了菜单不收起，可以连着开几项。
 * 任意一项开着时齿轮变蓝，免得忘了开着、以为画面上那几条线是素材里的。
 */
export function PreviewGuidesButton({ width, height }: FrameSize) {
  const overlay = useSettings((s) => s.previewOverlay)
  const setPreviewOverlay = useSettings((s) => s.setPreviewOverlay)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const portrait = shortVideoOverlayApplies(width, height)

  useEffect(() => {
    if (!open) return
    const onDown = (event: PointerEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false)
    }
    /**
     * 捕获阶段接住 Esc 并 preventDefault：全局快捷键分发会跳过已经 defaultPrevented 的按键，
     * 这样关菜单的这一下 Esc 不会再落到时间线上去取消选择。
     */
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  const entries: MenuEntry[] = [
    { key: 'safeFrame', label: '安全框', hint: '动作安全 90% · 字幕安全 80%' },
    { key: 'guides', label: '参考线', hint: '三分线 + 中心十字' },
    {
      key: 'shortVideo',
      label: '短视频安全区',
      hint: portrait ? '按真机截图量的：红色是页签、头像点赞栏、文案挡住的地方' : '只在竖屏画幅下可用',
      disabled: !portrait
    }
  ]
  const anyOn = overlay.safeFrame || overlay.guides || (overlay.shortVideo && portrait)
  const toggle = (key: keyof PreviewOverlaySettings): void => {
    const patch: Partial<PreviewOverlaySettings> = {}
    patch[key] = !overlay[key]
    setPreviewOverlay(patch)
  }

  return (
    <div className="pv-guides-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`tl-btn pv-guides-btn${anyOn ? ' has-on' : ''}`}
        title="预览辅助：安全框 / 参考线 / 短视频安全区（只显示在预览里，不会导出）"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <GearIcon />
      </button>
      {open ? (
        <div className="pv-guides-menu" role="menu" aria-label="预览辅助">
          {entries.map((entry) => {
            const checked = overlay[entry.key] && !entry.disabled
            return (
              <button
                key={entry.key}
                type="button"
                role="menuitemcheckbox"
                aria-checked={checked}
                className="pv-guides-item"
                disabled={entry.disabled}
                onClick={() => toggle(entry.key)}
              >
                <span className={`pv-guides-check${checked ? ' is-on' : ''}`} aria-hidden>
                  {checked ? '✓' : ''}
                </span>
                <span className="pv-guides-label">{entry.label}</span>
                <span className="pv-guides-hint">{entry.hint}</span>
              </button>
            )
          })}
          <div className="pv-guides-note">只显示在预览里，不会导出</div>
        </div>
      ) : null}
    </div>
  )
}
