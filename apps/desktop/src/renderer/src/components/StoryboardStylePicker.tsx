import {
  getStylePreset,
  isLineArtPreset,
  STYLE_PRESET_LIST,
  type SwatchKind
} from '../../../shared/storyboardStyles'
import { useStoryboard } from '../store/storyboardStore'

/**
 * 画风缩略图。
 *
 * 用内联 SVG 画而不是放十来张预览图：预览图要么得自己生成（每张几十秒，
 * 而且换个模型就不像了），要么得进打包（十几个 KB 换不来什么）。
 * 画风的辨识度本来就在「有没有颜色、线条粗细、有没有阴影」这几件事上，
 * 几条路径足够表达，而且缩到 44px 还看得清。
 *
 * viewBox 固定 48×36（4:3），和分镜缩略图一个比例。
 */
function Swatch({ kind }: { kind: SwatchKind }) {
  const common = { viewBox: '0 0 48 36', className: 'sbd-style__swatch', 'aria-hidden': true } as const
  switch (kind) {
    case 'stick':
      // 白底 + 粗黑线火柴人：这个风格的全部特征就是「只有轮廓线」
      return (
        <svg {...common}>
          <rect width="48" height="36" fill="#fff" />
          <g stroke="#111" strokeWidth="2.2" strokeLinecap="round" fill="none">
            <circle cx="24" cy="11" r="4.4" />
            <path d="M24 15.4V24" />
            <path d="M17 19h14" />
            <path d="M24 24l-5 8M24 24l5 8" />
          </g>
        </svg>
      )
    case 'doodle':
      // 圆头大眼 + 抖动细线：比火柴人多的就是表情
      return (
        <svg {...common}>
          <rect width="48" height="36" fill="#fff" />
          <g stroke="#111" strokeWidth="1.4" strokeLinecap="round" fill="none">
            <path d="M16.5 13c0-4.4 3.4-7.4 7.5-7.4s7.5 3 7.5 7.4c0 4.3-3.4 7.3-7.5 7.3s-7.5-3-7.5-7.3z" />
            <path d="M20.5 22c-.6 3.4-.4 6.8.4 9.8M27.5 22c.7 3.4.6 6.8-.2 9.8" />
            <path d="M19 26.5c3.4 1 6.8 1 10 0" />
          </g>
          <circle cx="21" cy="12" r="1.7" fill="#111" />
          <circle cx="27" cy="12" r="1.7" fill="#111" />
        </svg>
      )
    case 'whiteboard':
      // 白板 + 马克笔图标与箭头：讲解风的识别点是「有示意符号」
      return (
        <svg {...common}>
          <rect width="48" height="36" fill="#fbfcfd" />
          <rect x="1" y="1" width="46" height="34" fill="none" stroke="#c8ced6" strokeWidth="1.4" />
          <g stroke="#111" strokeWidth="1.8" strokeLinecap="round" fill="none">
            <rect x="6" y="9" width="11" height="8" />
            <path d="M20 13h8M25 10l3 3-3 3" />
            <circle cx="36" cy="13" r="4.4" />
            <path d="M7 25h34" />
          </g>
        </svg>
      )
    case 'pencil':
      // 米白纸 + 松散线 + 排线阴影：铅笔草图的两个特征
      return (
        <svg {...common}>
          <rect width="48" height="36" fill="#f2efe8" />
          <g stroke="#5b5852" strokeWidth="1.1" strokeLinecap="round" fill="none" opacity="0.9">
            <path d="M6 27c5-9 10-13 14-13s4 5 9 5 8-4 13-9" />
            <path d="M7 28.5c5-9 10-13.5 14-13.5" opacity="0.5" />
            <path d="M30 20l4-5M33 22l4-5M36 24l4-5" opacity="0.55" />
            <rect x="3" y="3" width="42" height="30" opacity="0.35" />
          </g>
        </svg>
      )
    case 'manga':
      // 网点纸 + 速度线：黑白漫画一眼能认出来的两件事
      return (
        <svg {...common}>
          <defs>
            <pattern id="sbd-tone" width="3" height="3" patternUnits="userSpaceOnUse">
              <circle cx="1.5" cy="1.5" r="0.85" fill="#9aa1ab" />
            </pattern>
          </defs>
          <rect width="48" height="36" fill="#fff" />
          <rect x="24" width="24" height="36" fill="url(#sbd-tone)" />
          <g stroke="#111" strokeWidth="1.5" strokeLinecap="round" fill="none">
            <path d="M12 33c0-7 3.6-11 7.5-11s7.5 4 7.5 11" />
            <circle cx="19.5" cy="13" r="6" />
            <path d="M2 5l9 4M2 11l9 2M2 17l9 0" strokeWidth="1" opacity="0.8" />
          </g>
          <path d="M17 12.5h1.6M21 12.5h1.6" stroke="#111" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )
    case 'anime':
      // 赛璐璐：平涂色块 + 硬边阴影
      return (
        <svg {...common}>
          <rect width="48" height="36" fill="#bfe3f7" />
          <rect y="24" width="48" height="12" fill="#8fc98a" />
          <circle cx="38" cy="9" r="4.5" fill="#fff3b0" />
          <path d="M24 36c0-8 3.4-12 7-12s7 4 7 12z" fill="#e8734a" />
          <circle cx="31" cy="18" r="6" fill="#f7d9bd" />
          <path d="M25 16.5c0-4.4 2.7-7 6-7s6 2.6 6 7c-1.5-2-3.5-3-6-3s-4.5 1-6 3z" fill="#3b3145" />
          <path d="M31 12v12a6 6 0 006-6c0-4.4-2.7-6-6-6z" fill="#000" opacity="0.1" />
        </svg>
      )
    case 'photo':
      // 青橙调 + 逆光边缘：写实风的两个视觉标记
      return (
        <svg {...common}>
          <defs>
            <linearGradient id="sbd-cine" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#0d2a33" />
              <stop offset="0.6" stopColor="#1c4a52" />
              <stop offset="1" stopColor="#c8703a" />
            </linearGradient>
          </defs>
          <rect width="48" height="36" fill="url(#sbd-cine)" />
          <circle cx="20" cy="15" r="6.5" fill="#06171c" />
          <path d="M14 30c0-5 2.8-8 6-8s6 3 6 8z" fill="#06171c" />
          <path d="M26 9.5a7 7 0 010 11" stroke="#ffcc93" strokeWidth="1.6" fill="none" opacity="0.9" />
        </svg>
      )
    case 'flat':
      // 扁平矢量：几何色块，无描边无阴影
      return (
        <svg {...common}>
          <rect width="48" height="36" fill="#f4efe6" />
          <circle cx="15" cy="13" r="7" fill="#e2603f" />
          <rect x="25" y="6" width="16" height="16" fill="#2f6f7a" />
          <path d="M4 32h40" stroke="#2f2b28" strokeWidth="2.4" />
          <path d="M25 22l8-10 8 10z" fill="#f0b429" />
        </svg>
      )
    case 'ink':
      // 水墨：晕开的墨块 + 大片留白
      return (
        <svg {...common}>
          <rect width="48" height="36" fill="#f7f4ec" />
          <path
            d="M10 24c3-8 7-13 11-12s3 7 8 7 7-4 9-8"
            stroke="#2b2b2b"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
            opacity="0.85"
          />
          <path d="M8 27c6 2 12 2 18-1" stroke="#2b2b2b" strokeWidth="1.2" fill="none" opacity="0.4" />
          <circle cx="36" cy="9" r="3.2" fill="#a83f38" opacity="0.8" />
        </svg>
      )
    case 'crayon':
      // 蜡笔：暖色、笔触有毛边
      return (
        <svg {...common}>
          <rect width="48" height="36" fill="#fdf6e6" />
          <g strokeLinecap="round" fill="none" opacity="0.9">
            <path d="M6 28c6-3 12-3 18 0s12 3 18 0" stroke="#5aa06b" strokeWidth="3.4" />
            <circle cx="16" cy="14" r="6" stroke="#e8a33d" strokeWidth="3.2" />
            <path d="M30 20V10M26 14l4-5 4 5" stroke="#d1604c" strokeWidth="3" />
          </g>
        </svg>
      )
    case 'custom':
    default:
      return (
        <svg {...common}>
          <rect width="48" height="36" fill="#14171d" />
          <rect
            x="4"
            y="4"
            width="40"
            height="28"
            fill="none"
            stroke="#5a6472"
            strokeWidth="1.6"
            strokeDasharray="4 3"
          />
          <path d="M17 24l3-8 9-6 2 3-9 6z" fill="none" stroke="#8b97a8" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      )
  }
}

/**
 * 画风预设选择器。
 *
 * 为什么是缩略图网格而不是一个下拉：画风是**看的**，不是读的。
 * 下拉里「水墨 / 扁平插画 / 铅笔分镜草图」这几个词对没试过的人区分度很低，
 * 而一张 44px 的示意图立刻就能排除掉不想要的那几个。
 *
 * 点一下就整套换掉（风格词、负向词、提示词语序、光线取舍、定妆图取景、
 * 拆解 LLM 的口径），所以下面必须写清楚这一次点击到底改了什么 ——
 * 其中有两条（时间/光线被忽略、反漂移负向词关掉）是会静默影响出图的。
 */
export function StoryboardStylePicker() {
  const presetId = useStoryboard((s) => s.style.presetId)
  const setPreset = useStoryboard((s) => s.setPreset)
  const current = getStylePreset(presetId)
  const lineArt = isLineArtPreset(current)

  return (
    <>
      <div className="msc-pane__title">画风（所有分镜共用）</div>
      <div className="sbd-styles" role="group" aria-label="画风预设">
        {STYLE_PRESET_LIST.map((preset) => (
          <button
            key={preset.id}
            type="button"
            className={`sbd-style${preset.id === presetId ? ' is-on' : ''}`}
            aria-pressed={preset.id === presetId}
            title={`${preset.label} —— ${preset.note}`}
            onClick={() => setPreset(preset.id)}
          >
            <Swatch kind={preset.swatch} />
            <span className="sbd-style__label">{preset.label}</span>
          </button>
        ))}
      </div>
      <p className="msc-gen__note">{current.note}</p>
      {/* 这两条会静默改变出图结果，不写出来用户只会觉得「我填的光线怎么没用」 */}
      {!current.lighting || !current.colorAnchors ? (
        <p className="msc-gen__note sbd-warn">
          这个画风
          {!current.lighting ? '不吃分镜里的「时间/光线」' : ''}
          {!current.lighting && !current.colorAnchors ? '，也' : ''}
          {!current.colorAnchors ? '不生成「关键道具配色」的反漂移负向词' : ''}
          。{lineArt ? '单色线稿里这两样只会把模型推回写实渲染，或者白占负向词的权重。' : ''}
          展开任一分镜的「对白/提示词」能看到最终拼出来的内容。
        </p>
      ) : null}
      <p className="msc-gen__note">外观锚点写法：{current.appearanceRule}</p>
    </>
  )
}
