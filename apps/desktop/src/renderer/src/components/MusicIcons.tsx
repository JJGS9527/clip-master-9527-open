/**
 * 音乐面板用的线性图标。
 *
 * 项目里其它地方用的是字符图标（`−` `＋` `▴`），但播放器的控件行用字符会很难看 ——
 * `⏮ ❚❚ ⏭` 在 Windows 上会落到不同的字体上，大小和基线全对不齐。
 * 这里用内联 SVG：统一 24×24 视框、`currentColor` 取色、`stroke-width` 一致，
 * 不引入任何图标库依赖。
 */

type IconProps = {
  /** 边长（px），默认 18 */
  size?: number
}

function Svg({ size = 18, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

/** 返回（回到音乐生成页） */
export function IconBack(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </Svg>
  )
}

/** 播放：实心三角，比描边三角在小尺寸下清楚得多 */
export function IconPlay(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 5.5l11 6.5-11 6.5z" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function IconPause(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="7" y="5" width="3.5" height="14" rx="1.2" fill="currentColor" stroke="none" />
      <rect x="13.5" y="5" width="3.5" height="14" rx="1.2" fill="currentColor" stroke="none" />
    </Svg>
  )
}

export function IconPrev(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M17 5.5l-9 6.5 9 6.5z" fill="currentColor" stroke="none" />
      <path d="M6 5.5v13" />
    </Svg>
  )
}

export function IconNext(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7 5.5l9 6.5-9 6.5z" fill="currentColor" stroke="none" />
      <path d="M18 5.5v13" />
    </Svg>
  )
}

/** 顺序播放：一条直箭头，走到头就停 */
export function IconOrder(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 12h14" />
      <path d="M15 8.5l3.5 3.5L15 15.5" />
    </Svg>
  )
}

/** 列表循环 */
export function IconRepeat(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M17 2.5l3.5 3.5L17 9.5" />
      <path d="M3.5 12V9.5A3.5 3.5 0 017 6h13.5" />
      <path d="M7 21.5L3.5 18 7 14.5" />
      <path d="M20.5 12v2.5A3.5 3.5 0 0117 18H3.5" />
    </Svg>
  )
}

/** 单曲循环：循环箭头中间放一个 1 */
export function IconRepeatOne(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M17 2.5l3.5 3.5L17 9.5" />
      <path d="M3.5 12V9.5A3.5 3.5 0 017 6h13.5" />
      <path d="M7 21.5L3.5 18 7 14.5" />
      <path d="M20.5 12v2.5A3.5 3.5 0 0117 18H3.5" />
      <path d="M11 10.5l1.5-1v4.5" strokeWidth={1.6} />
    </Svg>
  )
}

/** 随机播放 */
export function IconShuffle(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M16 3.5h4.5V8" />
      <path d="M20.5 3.5L13 11" />
      <path d="M16 20.5h4.5V16" />
      <path d="M20.5 20.5L14.5 14.5" />
      <path d="M3.5 3.5l6 6" />
      <path d="M3.5 20.5L11 13" />
    </Svg>
  )
}

/** 歌词预览模式 */
export function IconLyrics(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 6h10" />
      <path d="M4 11h13" />
      <path d="M4 16h8" />
      <path d="M17.5 15.5a2 2 0 102 2v-9l2.5-1" />
    </Svg>
  )
}

/** 黑胶唱片预览模式 */
export function IconDisc(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.8" />
      <circle cx="12" cy="12" r="0.6" fill="currentColor" stroke="none" />
    </Svg>
  )
}

/** 音量 */
export function IconVolume({ muted, ...props }: IconProps & { muted?: boolean }) {
  return (
    <Svg {...props}>
      <path d="M4 9.5h3l4-3.5v12l-4-3.5H4z" fill="currentColor" stroke="none" />
      {muted ? (
        <>
          <path d="M15 9.5l5 5" />
          <path d="M20 9.5l-5 5" />
        </>
      ) : (
        <>
          <path d="M15 9a4 4 0 010 6" />
          <path d="M17.8 6.6a7.5 7.5 0 010 10.8" />
        </>
      )}
    </Svg>
  )
}

/** 列表 / 队列 */
export function IconList(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 7h12" />
      <path d="M4 12h12" />
      <path d="M4 17h8" />
      <path d="M19 15.5v-6" />
    </Svg>
  )
}

/** 加入素材库 */
export function IconImport(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4v10" />
      <path d="M8.5 10.5L12 14l3.5-3.5" />
      <path d="M4.5 17.5v1a2 2 0 002 2h11a2 2 0 002-2v-1" />
    </Svg>
  )
}

/** 换封面 */
export function IconShuffleImage(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.4" />
      <path d="M4 16.5l4.5-4 3.5 3 3-2.5 4.5 4" />
    </Svg>
  )
}

/** 移除 */
export function IconTrash(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 7h15" />
      <path d="M9.5 7V4.5h5V7" />
      <path d="M6.5 7l1 12.5h9L17.5 7" />
      <path d="M10.5 10.5v6M13.5 10.5v6" />
    </Svg>
  )
}

/**
 * 黑胶唱机的唱臂。
 *
 * 用 SVG 而不是几个 div 拼：唱臂是「支点 + 细杆 + 唱头」的斜向组合，
 * 用 div 拼要靠 transform 叠 transform，改一点角度就全乱。
 * SVG 里绕支点 `rotate(angle 84 14)` 一句话就对。
 *
 * `angle` 由播放进度给，唱臂会随进度缓慢往内圈移 —— 真唱机就是这么走的。
 */
export function VinylTonearm({ angle = 0 }: { angle?: number }) {
  return (
    <svg
      className="msc-vinyl__arm"
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
    >
      <defs>
        <linearGradient id="msc-arm-metal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d8dade" />
          <stop offset="45%" stopColor="#8f9298" />
          <stop offset="100%" stopColor="#5a5d63" />
        </linearGradient>
        <radialGradient id="msc-arm-base" cx="0.35" cy="0.3" r="0.8">
          <stop offset="0%" stopColor="#4a4d53" />
          <stop offset="100%" stopColor="#23252a" />
        </radialGradient>
      </defs>
      {/* 支点底座固定不动，只有上面的臂随进度转 */}
      <circle cx="84" cy="14" r="11" fill="url(#msc-arm-base)" />
      <circle cx="84" cy="14" r="11" stroke="rgba(255,255,255,0.14)" strokeWidth="0.6" />
      <g transform={`rotate(${angle} 84 14)`} style={{ transition: 'transform 0.8s ease-out' }}>
        {/* 配重：支点另一侧的小圆柱，没有它唱臂看着像根光杆 */}
        <rect x="86" y="3.5" width="12" height="7" rx="3.5" fill="url(#msc-arm-metal)" />
        {/* 主臂 */}
        <line
          x1="80"
          y1="19"
          x2="37"
          y2="69"
          stroke="url(#msc-arm-metal)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {/* 唱头：末端略微加宽的一小块，尖端落在唱片沟槽上 */}
        <path d="M40 66 L46 71 L35 82 L29 77 Z" fill="#2b2d32" />
        <path d="M40 66 L46 71 L35 82 L29 77 Z" stroke="rgba(255,255,255,0.18)" strokeWidth="0.6" />
        <circle cx="31.5" cy="79.5" r="1.3" fill="#e8eaee" />
      </g>
      <circle cx="84" cy="14" r="3.6" fill="#6f737a" />
    </svg>
  )
}

/** 正在播放的律动条。playing=false 时停住不动 */
export function MusicEq({ playing }: { playing?: boolean }) {
  return (
    <span className={`msc-eq${playing ? ' is-live' : ''}`} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </span>
  )
}
