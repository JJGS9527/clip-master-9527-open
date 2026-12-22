/**
 * 滤镜 / 调色每一款自己的算法参数（不是通用的范围 / 强度，那个在 fxAreaControls.ts）。
 *
 * 2026-11-28：滤镜 63 款里 61 款只有一个「强度」。这里给每一款补上它算法里本来就能变的东西
 * （颗粒的大小 / 彩色 / 是否动，扫描线的粗细 / 方向 / 滚动，色差的方向 / 径向，马赛克的长宽比 / 取色方式…）。
 *
 * 做法：参数默认值 = 原来写死的数，默认时照走原来那套（CPU 和 GL 都一样，画面不变）；
 * 有一个改过就由这里的 CPU 实现整款接手（GL 在 glStage.canHandle 里退回 Canvas2D）。
 *
 * 调色类另外统一挂「影调范围」：只作用在暗部 / 中间调 / 亮部（按原画面亮度加权混回去），
 * 不用重写每一款，原效果照算、这里只决定每个像素吃多少。
 */
import type { MotionParamDef, MotionValues } from './motionParams'

type Px = Uint8ClampedArray
type Ctx = { w: number; h: number; v: MotionValues; time: number }

const r = (key: string, label: string, min: number, max: number, step: number, def: number, unit?: string): MotionParamDef => ({
  key, label, type: 'range', group: 'look', min, max, step, default: def, ...(unit ? { unit } : {})
})
const t = (key: string, label: string, def: boolean): MotionParamDef => ({ key, label, type: 'toggle', group: 'look', default: def })
const c = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const s = (key: string, label: string, def: string, options: Array<[string, string]>): MotionParamDef => ({
  key, label, type: 'select', group: 'look', default: def, options: options.map(([value, label2]) => ({ value, label: label2 }))
})

/** 每一款的算法参数（key 一律 x_ 开头，和原参数、通用控制都不撞） */
export const FILTER_EXTRA_PARAMS: Readonly<Record<string, MotionParamDef[]>> = {
  'fx-grain': [
    r('x_size', '颗粒大小', 1, 8, 1, 1, 'px'),
    t('x_color', '彩色颗粒', false),
    t('x_live', '颗粒跟着时间变（关 = 静止）', true),
    s('x_zone', '颗粒集中在', 'all', [['all', '全部亮度'], ['shadow', '暗部'], ['mid', '中间调'], ['light', '亮部']])
  ],
  'fx-scanline': [
    r('x_thick', '线条粗细', 1, 8, 1, 1, 'px'),
    s('x_dir', '线条方向', 'h', [['h', '横线'], ['v', '竖线']]),
    r('x_scroll', '滚动速度（0 = 不动）', -60, 60, 1, 0, 'px/秒'),
    c('x_tint', '线条颜色', '#000000')
  ],
  'fx-chromatic': [
    r('x_angle', '错位方向', -180, 180, 1, 0, '°'),
    t('x_radial', '从中心往外散开（镜头色差）', false),
    t('x_green', '绿通道也错开', false)
  ],
  'fx-mosaic': [
    r('x_aspect', '格子长宽比', 0.25, 4, 0.05, 1),
    s('x_sample', '格子取色', 'corner', [['corner', '取左上角（原样）'], ['average', '取整格平均（更柔和）']]),
    r('x_line', '格子描线宽度', 0, 4, 1, 0, 'px'),
    { ...c('x_lineColor', '描线颜色', '#000000'), when: [{ key: 'x_line', not: [0] }] }
  ],
  'fx-sharpen': [
    r('x_radius', '锐化半径', 1, 4, 1, 1, 'px'),
    r('x_threshold', '只锐化边缘（门槛）', 0, 60, 1, 0)
  ],
  'fx-invert': [s('x_channel', '反相哪些', 'rgb', [['rgb', '全部颜色'], ['luma', '只反明暗（保留颜色）'], ['r', '只反红'], ['g', '只反绿'], ['b', '只反蓝']])],
  'fx-posterize': [
    s('x_mode', '分离方式', 'rgb', [['rgb', '每个颜色通道分别'], ['luma', '只分亮度（保留颜色）']]),
    t('x_dither', '抖动过渡（减少色带）', false)
  ],
  'fx-threshold': [c('x_dark', '暗部颜色', '#000000'), c('x_light', '亮部颜色', '#ffffff'), r('x_soft', '边缘柔和', 0, 0.3, 0.01, 0)],
  'fx-solarize': [r('x_level', '翻转门槛', 0.1, 0.9, 0.01, 0.5)],
  'fx-emboss': [r('x_angle', '光照方向', -180, 180, 1, -135, '°'), r('x_depth', '浮雕深度', 1, 6, 1, 1, 'px'), t('x_gray', '去色（灰色浮雕）', false)],
  'fx-edges': [c('x_ink', '边缘颜色', '#ffffff'), c('x_paper', '背景颜色', '#000000'), t('x_keep', '保留原画面（边缘叠在上面）', false)],
  'fx-dither': [s('x_pattern', '抖动图案', 'diag', [['diag', '斜纹（原样）'], ['bayer', '方格（Bayer 矩阵）'], ['noise', '随机噪点']]), t('x_mono', '黑白', false)],
  'fx-wave': [
    s('x_dir', '波动方向', 'h', [['h', '左右摆'], ['v', '上下摆']]),
    r('x_speed', '流动速度（0 = 静止）', -4, 4, 0.05, 0, '周/秒')
  ],
  // ↓ 下面这些的实现在 fxMore.ts（各自的 applyXxx 直接读 x_ 参数，回退值 = 原来写死的数）
  'fx-kaleido': [r('x_zoom', '花纹缩放', 0.3, 3, 0.05, 1)],
  'fx-tile': [t('x_mirror', '相邻格镜像翻转', false), r('x_brick', '隔行错开（砖块排列）', 0, 0.5, 0.01, 0)],
  'fx-fisheye': [r('x_radius', '鱼眼作用半径', 0.3, 2, 0.05, 1)],
  'fx-swirl': [r('x_radius', '漩涡半径', 0.1, 1.5, 0.05, 1), r('x_falloff', '漩涡往外衰减', 0.5, 5, 0.1, 2)],
  'fx-ripple': [r('x_decay', '波纹往外减弱', 0, 1, 0.05, 0), r('x_phase', '波纹相位', 0, 360, 1, 0, '°')],
  'fx-bulge': [r('x_radius', '凸起范围', 0.1, 1.5, 0.05, 1), r('x_falloff', '边缘过渡（大 = 只鼓中间）', 0.3, 4, 0.1, 1)],
  'fx-pinch': [r('x_radius', '收缩范围', 0.1, 1.5, 0.05, 1), r('x_falloff', '边缘过渡（大 = 只缩中间）', 0.3, 4, 0.1, 1)],
  'fx-glitch': [
    r('x_bands', '错位条数（倍数）', 0.2, 4, 0.1, 1),
    r('x_bandH', '条带最大高度', 1, 60, 1, 8, 'px'),
    r('x_shift', '横向错位幅度（倍数）', 0, 4, 0.1, 1),
    s('x_channel', '错开哪个颜色', 'random', [['random', '随机'], ['all', '整条一起'], ['r', '红'], ['g', '绿'], ['b', '蓝']])
  ],
  'fx-vhs': [
    r('x_glitch', '横向撕裂（倍数，0 = 不撕）', 0, 3, 0.1, 1),
    r('x_lines', '扫描线间隔', 2, 10, 1, 3, 'px'),
    r('x_jitter', '横向抖动（倍数）', 0, 5, 0.1, 1),
    t('x_tint', '录像带偏色', true)
  ],
  'fx-crt': [
    r('x_curve', '屏幕弧度（倍数）', 0, 4, 0.1, 1),
    r('x_scan', '扫描线深浅（倍数）', 0, 3, 0.1, 1),
    r('x_lineGap', '扫描线间隔', 2, 8, 1, 2, 'px'),
    r('x_vig', '四角暗角（倍数）', 0, 3, 0.1, 1)
  ],
  'fx-sketch': [c('x_ink', '线条颜色', '#000000'), c('x_paper', '纸的颜色', '#ffffff'), t('x_keep', '线条用原画面颜色（彩铅）', false)],
  'fx-cartoon': [r('x_edge', '描边门槛（小 = 线多）', 8, 200, 1, 48), r('x_edgeDark', '描边深浅', 0, 1, 0.05, 0.75)],
  'fx-comic': [
    r('x_edge', '描边门槛（小 = 线多）', 8, 200, 1, 48),
    r('x_edgeDark', '描边深浅', 0, 1, 0.05, 0.75),
    r('x_dotGap', '网点间距', 2, 10, 1, 3, 'px'),
    r('x_dotWarm', '网点暖色强度', 0, 80, 1, 18)
  ],
  'fx-thermal': [
    s('x_palette', '热成像配色', 'classic', [['classic', '经典红黄'], ['iron', '铁红（黑→紫→红→黄→白）'], ['rainbow', '彩虹'], ['night', '夜视绿']]),
    t('x_invert', '冷热反转', false)
  ],
  'fx-infrared': [t('x_mono', '黑白红外', false), r('x_glow', '亮部泛白发光', 0, 1, 0.05, 0)],
  'fx-spotlight': [c('x_color', '光的颜色', '#ffffff'), r('x_floor', '光圈外保留亮度', 0, 0.8, 0.01, 0.08), r('x_aspect', '光圈长宽比', 0.3, 3, 0.05, 1)],
  'fx-halftone': [c('x_paper', '底色', '#ffffff'), t('x_mono', '黑色网点（关 = 原色网点）', false), r('x_dotScale', '网点大小（倍数）', 0.3, 2, 0.05, 1)],
  'fx-neon': [
    s('x_hue', '霓虹颜色', 'violet', [['violet', '紫'], ['cyan', '青'], ['pink', '粉'], ['green', '绿'], ['gold', '金']]),
    r('x_bg', '底图保留（倍数）', 0, 3, 0.05, 1)
  ],
  'fx-tilt': [s('x_dir', '清晰带方向', 'h', [['h', '横向（上下糊）'], ['v', '竖向（左右糊）']]), r('x_maxBlur', '最大模糊', 1, 24, 1, 8, 'px')],
  'fx-frost': [r('x_white', '霜白程度（倍数）', 0, 3, 0.05, 1), r('x_spread', '毛玻璃散开（倍数）', 0.2, 4, 0.1, 1)],
  'fx-prism': [r('x_angle', '分光方向', -180, 180, 1, 0, '°')],
  'fx-oldfilm': [
    r('x_noise', '噪点（倍数）', 0, 3, 0.05, 1),
    r('x_scratch', '划痕出现概率', 0, 1, 0.01, 0.35),
    r('x_vig', '暗角（倍数）', 0, 3, 0.05, 1),
    t('x_sepia', '泛黄', true)
  ],
  'fx-lightleak': [c('x_color', '漏光颜色', '#dc7828'), r('x_spread', '漏光范围（倍数）', 0.2, 3, 0.05, 1)],
  'fx-polar': [r('x_rotate', '起始角度', -180, 180, 1, 0, '°'), t('x_invert', '内外翻转', false)],
  'fx-temperature': [r('x_tint', '偏绿（正）/ 偏品红（负）', -1, 1, 0.01, 0)],
  'fx-gamma': [s('x_channel', '作用通道', 'rgb', [['rgb', '全部'], ['r', '只调红'], ['g', '只调绿'], ['b', '只调蓝']])],
  'fx-highlights': [r('x_pivot', '从多亮开始算高光', 0.2, 0.9, 0.01, 0.55)],
  'fx-lift': [r('x_pivot', '暗部上限（多亮以下算暗部）', 0.1, 0.9, 0.01, 0.5), c('x_color', '提亮的颜色', '#ffffff')],
  'fx-clarity': [r('x_radius', '清晰度半径', 1, 4, 1, 1, 'px')],
  'fx-fade': [c('x_color', '褪向的颜色', '#918c87')],
  'fx-cinematic': [r('x_balance', '暗部青 ↔ 亮部橙 偏重', -1, 1, 0.01, 0)],
  'fx-cyberpunk': [r('x_balance', '偏粉红（正）/ 偏蓝（负）', -1, 1, 0.01, 0)],
  'fx-lomo': [r('x_vig', '暗角（倍数）', 0, 3, 0.05, 1), r('x_sat', '饱和（倍数）', 0, 3, 0.05, 1), t('x_tint', 'LOMO 偏色', true)],
  'fx-xray': [s('x_tint', 'X 光配色', 'blue', [['blue', '冷蓝'], ['mono', '黑白'], ['green', '绿'], ['amber', '琥珀']])],
  'fx-underwater': [r('x_caustic', '水纹明暗（倍数）', 0, 5, 0.1, 1), r('x_waveFreq', '水纹密度', 0.02, 0.4, 0.01, 0.09)],
  'fx-oilpaint': [r('x_sat', '色彩浓度', 0, 2.5, 0.05, 1), r('x_contrast', '笔触对比', 0.3, 2.5, 0.05, 1)],
  'fx-crystallize': [r('x_jitter', '晶格错乱', 0, 20, 1, 3, 'px')],
  'fx-motionblur': [s('x_mode', '拖影方式', 'both', [['both', '两边都糊'], ['trail', '只往后拖尾']])],
  'fx-radialblur': [r('x_inner', '中心清晰范围', 0, 0.9, 0.01, 0), r('x_taps', '采样数（大 = 更顺滑）', 2, 16, 1, 7)],
  'fx-zoomblur': [r('x_inner', '中心清晰范围', 0, 0.9, 0.01, 0), r('x_taps', '采样数（大 = 更顺滑）', 2, 20, 1, 8)],
  'fx-quadmirror': [t('x_flip', '取右 / 下半边', false), r('x_pos', '镜像线位置', 0.1, 0.9, 0.01, 0.5)],
  'fx-tunnel': [r('x_twist', '隧道扭转', -4, 4, 0.05, 0, '弧度')],
  'fx-slice': [s('x_dir', '切片方向', 'h', [['h', '横条（左右错）'], ['v', '竖条（上下错）']]), s('x_pattern', '错位规律', 'alt', [['alt', '一左一右交替'], ['random', '随机']])],
  'fx-led': [r('x_gap', '灯珠间隙', 0, 4, 1, 1, 'px'), t('x_round', '圆形灯珠', false), c('x_bg', '灯板底色', '#000000')],
  'fx-gameboy': [
    s('x_palette', '屏幕配色', 'green', [['green', '经典绿'], ['gray', '灰'], ['amber', '琥珀'], ['blue', '蓝']]),
    r('x_levels', '色阶数', 2, 8, 1, 4)
  ],
  'fx-tritone': [r('x_balance', '中间色落在哪个亮度', 0.1, 0.9, 0.01, 0.5)],
  'fx-channelswap': [t('x_invert', '交换后再反相', false)],
  'fx-dehaze': [r('x_sat', '饱和补偿（倍数）', 0, 3, 0.05, 1), r('x_black', '压黑（倍数）', 0, 3, 0.05, 1)],
  'fx-splittone': [r('x_balance', '暗部色 ↔ 亮部色 分界', -1.5, 1.5, 0.05, 0)],
  'fx-crossprocess': [r('x_shadowBlue', '暗部偏蓝', 0, 0.4, 0.01, 0.18), r('x_red', '红色增益', 0.8, 1.5, 0.01, 1.15)],
  'fx-moonlight': [r('x_blue', '蓝调', 0, 80, 1, 20), r('x_dark', '压暗', 0, 60, 1, 18)],
  'fx-sunset': [r('x_red', '红色增益', 0, 100, 1, 38), r('x_green', '绿色增益', -40, 60, 1, 8), r('x_blue', '蓝色削减', 0, 100, 1, 28)],
  'fx-pastel': [c('x_cream', '奶油色', '#e8dee4'), r('x_curve', '暗部保护（大 = 暗部更不动）', 0.3, 4, 0.05, 1.35)],
  'fx-metallic': [
    r('x_contrast', '金属反差', 1, 3, 0.05, 1.6),
    s('x_tint', '金属色', 'warm', [['warm', '暖银'], ['silver', '冷银'], ['gold', '金'], ['copper', '铜']])
  ],
  'fx-ice': [r('x_frost', '泛白（倍数）', 0, 4, 0.05, 1)],
  'fx-matrix': [s('x_color', '代码屏颜色', 'green', [['green', '绿'], ['cyan', '青'], ['amber', '琥珀'], ['red', '红']])],
  'fx-noir': [r('x_vig', '暗角（倍数）', 0, 3, 0.05, 1), c('x_tint', '染色（白 = 纯黑白）', '#ffffff')],
  'fx-isolate': [r('x_soft', '保留色边缘过渡', 0, 0.4, 0.01, 0)],
  'fx-equalize': [s('x_mode', '均衡方式', 'luma', [['luma', '只均衡亮度'], ['rgb', '每个颜色分别（会偏色）']])],
  'fx-barrel': [r('x_zoom', '缩放补偿', 0.5, 1.5, 0.01, 1)],
  'fx-pincushion': [r('x_zoom', '缩放补偿', 0.5, 1.5, 0.01, 1)],
  'fx-echo': [r('x_angle', '残影方向', -180, 180, 1, 0, '°'), r('x_count', '残影数量', 1, 5, 1, 1)],
  'fx-hologram': [
    r('x_lineGap', '扫描线间隔', 2, 10, 1, 3, 'px'),
    s('x_color', '全息颜色', 'cyan', [['cyan', '青蓝'], ['green', '绿'], ['pink', '粉'], ['gold', '金']])
  ],
  'fx-fog': [c('x_color', '雾的颜色', '#d2d6dc'), s('x_dir', '雾浓的一侧', 'bottom', [['bottom', '下面浓'], ['top', '上面浓'], ['even', '均匀']])],
  'fx-popart': [r('x_boost', '色彩夸张（倍数）', 0, 3, 0.05, 1)],
  'fx-blueprint': [
    r('x_lineGain', '线条浓度', 0.3, 5, 0.05, 1.6),
    s('x_style', '图纸颜色', 'blue', [['blue', '蓝图'], ['red', '红线稿'], ['green', '绿线稿']])
  ],
  'fx-radialchroma': [r('x_inner', '中心不散范围', 0, 0.9, 0.01, 0)],
  'fx-watercolor': [r('x_mix', '晕染程度', 0, 1, 0.01, 0.65), r('x_sat', '色彩浓度', 0, 2.5, 0.05, 1)],
  'fx-hexcell': [r('x_line', '格线宽度', 0, 4, 0.5, 0, 'px'), { ...c('x_lineColor', '格线颜色', '#000000'), when: [{ key: 'x_line', not: [0] }] }],
  'fx-security': [
    r('x_lineGap', '扫描线间隔', 2, 10, 1, 4, 'px'),
    s('x_color', '监控画面色调', 'green', [['green', '偏绿'], ['gray', '灰'], ['blue', '偏蓝'], ['amber', '琥珀']])
  ]
}

/** 调色类统一挂的「影调范围」 */
export const TONAL_PARAMS: MotionParamDef[] = [
  s('x_tone', '只作用在哪段亮度', 'all', [['all', '全部'], ['shadow', '暗部'], ['mid', '中间调'], ['light', '亮部']]),
  { ...r('x_toneSoft', '亮度范围过渡', 0.05, 0.6, 0.01, 0.25), when: [{ key: 'x_tone', not: ['all'] }] }
]

function num(v: MotionValues, k: string, d: number): number {
  const x = v[k]
  return typeof x === 'number' && Number.isFinite(x) ? x : d
}
function str(v: MotionValues, k: string, d: string): string {
  const x = v[k]
  return typeof x === 'string' && x ? x : d
}
function hex(color: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(color.trim())
  const n = m ? Number.parseInt(m[1], 16) : 0
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x)
const luma = (d: Px, i: number): number => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]

/** 这一款的算法参数有没有改过（没改过 = 走原来那套，CPU / GL 都不变） */
export function filterExtrasActive(id: string, v: MotionValues | undefined): boolean {
  const list = FILTER_EXTRA_PARAMS[id]
  if (!list || !v) return false
  return list.some((p) => p.key in v && v[p.key] !== p.default)
}

/** 影调范围的权重：这个亮度（0..255）吃多少效果 */
function toneWeight(zone: string, l: number, soft: number): number {
  const x = l / 255
  const sm = (a: number, b: number, y: number): number => {
    const k = clamp((y - a) / Math.max(1e-4, b - a), 0, 1)
    return k * k * (3 - 2 * k)
  }
  if (zone === 'shadow') return 1 - sm(0.33 - soft / 2, 0.33 + soft / 2, x)
  if (zone === 'light') return sm(0.66 - soft / 2, 0.66 + soft / 2, x)
  if (zone === 'mid') return sm(0.2 - soft / 2, 0.2 + soft / 2, x) * (1 - sm(0.8 - soft / 2, 0.8 + soft / 2, x))
  return 1
}

export function toneActive(v: MotionValues | undefined): boolean {
  return Boolean(v && typeof v.x_tone === 'string' && v.x_tone !== 'all')
}

/** 调色效果按原画面亮度混回去：orig = 调之前的像素，data = 调之后的（就地改） */
export function applyTone(orig: Px, data: Px, v: MotionValues): void {
  const zone = str(v, 'x_tone', 'all')
  if (zone === 'all') return
  const soft = num(v, 'x_toneSoft', 0.25)
  for (let i = 0; i < data.length; i += 4) {
    const k = toneWeight(zone, luma(orig, i), soft)
    data[i] = orig[i] + (data[i] - orig[i]) * k
    data[i + 1] = orig[i + 1] + (data[i + 1] - orig[i + 1]) * k
    data[i + 2] = orig[i + 2] + (data[i + 2] - orig[i + 2]) * k
  }
}

/** 可复现的哈希噪声（颗粒静止时同一位置每帧一样） */
function hash(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

function grain(d: Px, { w, h, v, time }: Ctx): void {
  const amount = num(v, 'amount', 0.12) * 255
  const size = Math.max(1, Math.round(num(v, 'x_size', 1)))
  const colored = v.x_color === true
  const seed = v.x_live === false ? 7 : Math.floor(time * 24)
  const zone = str(v, 'x_zone', 'all')
  for (let y = 0; y < h; y += 1) {
    const gy = Math.floor(y / size)
    for (let x = 0; x < w; x += 1) {
      const gx = Math.floor(x / size)
      const i = (y * w + x) * 4
      const k = zone === 'all' ? 1 : toneWeight(zone, luma(d, i), 0.3)
      const n0 = (hash(gx, gy, seed) - 0.5) * amount * 2 * k
      const n1 = colored ? (hash(gx, gy, seed + 101) - 0.5) * amount * 2 * k : n0
      const n2 = colored ? (hash(gx, gy, seed + 211) - 0.5) * amount * 2 * k : n0
      d[i] = clamp(d[i] + n0, 0, 255)
      d[i + 1] = clamp(d[i + 1] + n1, 0, 255)
      d[i + 2] = clamp(d[i + 2] + n2, 0, 255)
    }
  }
}

function scanline(d: Px, { w, h, v, time }: Ctx): void {
  const gap = Math.max(2, Math.round(num(v, 'gap', 3)))
  const amount = num(v, 'amount', 0.35)
  const thick = Math.max(1, Math.min(gap - 1, Math.round(num(v, 'x_thick', 1))))
  const vertical = str(v, 'x_dir', 'h') === 'v'
  const off = Math.round(num(v, 'x_scroll', 0) * time)
  const [tr, tg, tb] = hex(str(v, 'x_tint', '#000000'))
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const p = (((vertical ? x : y) + off) % gap + gap) % gap
      if (p >= thick) continue
      const i = (y * w + x) * 4
      d[i] += (tr - d[i]) * amount
      d[i + 1] += (tg - d[i + 1]) * amount
      d[i + 2] += (tb - d[i + 2]) * amount
    }
  }
}

function chromatic(d: Px, { w, h, v }: Ctx): void {
  const offset = num(v, 'offset', 4)
  if (offset <= 0) return
  const a = (num(v, 'x_angle', 0) * Math.PI) / 180
  const radial = v.x_radial === true
  const green = v.x_green === true
  const src = new Uint8ClampedArray(d)
  const cx = w / 2
  const cy = h / 2
  const maxR = Math.hypot(cx, cy) || 1
  const at = (x: number, y: number, ch: number): number => src[(clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1)) * 4 + ch]
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let dx = Math.cos(a) * offset
      let dy = Math.sin(a) * offset
      if (radial) {
        const rx = x - cx
        const ry = y - cy
        const rr = Math.hypot(rx, ry) || 1
        const k = (rr / maxR) * offset
        dx = (rx / rr) * k
        dy = (ry / rr) * k
      }
      const i = (y * w + x) * 4
      d[i] = at(x - dx, y - dy, 0)
      if (green) d[i + 1] = at(x - dx * 0.5, y - dy * 0.5, 1)
      d[i + 2] = at(x + dx, y + dy, 2)
    }
  }
}

function mosaic(d: Px, { w, h, v }: Ctx): void {
  const size = Math.max(2, Math.round(num(v, 'size', 12)))
  const aspect = clamp(num(v, 'x_aspect', 1), 0.25, 4)
  const bw = Math.max(2, Math.round(size * Math.sqrt(aspect)))
  const bh = Math.max(2, Math.round(size / Math.sqrt(aspect)))
  const average = str(v, 'x_sample', 'corner') === 'average'
  const line = Math.max(0, Math.round(num(v, 'x_line', 0)))
  const [lr, lg, lb] = hex(str(v, 'x_lineColor', '#000000'))
  const src = new Uint8ClampedArray(d)
  for (let y = 0; y < h; y += bh) {
    for (let x = 0; x < w; x += bw) {
      let R = 0, G = 0, B = 0, A = 0, n = 0
      if (average) {
        for (let oy = 0; oy < bh && y + oy < h; oy += 2) {
          for (let ox = 0; ox < bw && x + ox < w; ox += 2) {
            const j = ((y + oy) * w + (x + ox)) * 4
            R += src[j]; G += src[j + 1]; B += src[j + 2]; A += src[j + 3]; n += 1
          }
        }
        R /= n; G /= n; B /= n; A /= n
      } else {
        const j = (y * w + x) * 4
        R = src[j]; G = src[j + 1]; B = src[j + 2]; A = src[j + 3]
      }
      for (let oy = 0; oy < bh && y + oy < h; oy += 1) {
        for (let ox = 0; ox < bw && x + ox < w; ox += 1) {
          const j = ((y + oy) * w + (x + ox)) * 4
          const edge = line > 0 && (oy < line || ox < line)
          d[j] = edge ? lr : R
          d[j + 1] = edge ? lg : G
          d[j + 2] = edge ? lb : B
          d[j + 3] = A
        }
      }
    }
  }
}

function sharpen(d: Px, { w, h, v }: Ctx): void {
  const amount = num(v, 'amount', 0.55)
  const rad = Math.max(1, Math.round(num(v, 'x_radius', 1)))
  const thr = num(v, 'x_threshold', 0)
  const src = new Uint8ClampedArray(d)
  const row = w * 4
  for (let y = rad; y < h - rad; y += 1) {
    for (let x = rad; x < w - rad; x += 1) {
      const i = (y * w + x) * 4
      for (let ch = 0; ch < 3; ch += 1) {
        const center = src[i + ch]
        const blur = (src[i - 4 * rad + ch] + src[i + 4 * rad + ch] + src[i - row * rad + ch] + src[i + row * rad + ch] + center * 4) / 8
        const diff = center - blur
        if (Math.abs(diff) < thr) continue
        d[i + ch] = clamp(center + diff * amount * 2, 0, 255)
      }
    }
  }
}

function invert(d: Px, { v }: Ctx): void {
  const amount = num(v, 'amount', 1)
  const ch = str(v, 'x_channel', 'rgb')
  for (let i = 0; i < d.length; i += 4) {
    if (ch === 'luma') {
      const l = luma(d, i)
      const dl = (255 - l - l) * amount
      d[i] += dl; d[i + 1] += dl; d[i + 2] += dl
      continue
    }
    for (let k = 0; k < 3; k += 1) {
      if (ch !== 'rgb' && 'rgb'[k] !== ch) continue
      d[i + k] += (255 - d[i + k] - d[i + k]) * amount
    }
  }
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

function posterize(d: Px, { w, v }: Ctx): void {
  const levels = Math.max(2, Math.round(num(v, 'levels', 4)))
  const step = 255 / (levels - 1)
  const lumaOnly = str(v, 'x_mode', 'rgb') === 'luma'
  const dither = v.x_dither === true
  for (let i = 0; i < d.length; i += 4) {
    const p = i / 4
    const jitter = dither ? (BAYER[((Math.floor(p / w) % 4) * 4) + ((p % w) % 4)] / 16 - 0.5) * step : 0
    if (lumaOnly) {
      const l = luma(d, i)
      const q = Math.round(clamp(l + jitter, 0, 255) / step) * step
      const dl = q - l
      d[i] += dl; d[i + 1] += dl; d[i + 2] += dl
      continue
    }
    for (let k = 0; k < 3; k += 1) d[i + k] = Math.round(clamp(d[i + k] + jitter, 0, 255) / step) * step
  }
}

function threshold(d: Px, { v }: Ctx): void {
  const level = num(v, 'level', 0.5) * 255
  const soft = num(v, 'x_soft', 0) * 255
  const dark = hex(str(v, 'x_dark', '#000000'))
  const light = hex(str(v, 'x_light', '#ffffff'))
  for (let i = 0; i < d.length; i += 4) {
    const l = luma(d, i)
    const k = soft > 0 ? clamp((l - level + soft / 2) / soft, 0, 1) : l >= level ? 1 : 0
    for (let ch = 0; ch < 3; ch += 1) d[i + ch] = dark[ch] + (light[ch] - dark[ch]) * k
  }
}

function solarize(d: Px, { v }: Ctx): void {
  const amount = num(v, 'amount', 0.7)
  const lv = num(v, 'x_level', 0.5) * 255
  for (let i = 0; i < d.length; i += 4) {
    for (let ch = 0; ch < 3; ch += 1) {
      const x = d[i + ch]
      const y = x > lv ? 255 - x : x
      d[i + ch] = x + (y - x) * amount
    }
  }
}

function emboss(d: Px, { w, h, v }: Ctx): void {
  const amount = num(v, 'amount', 1)
  const a = (num(v, 'x_angle', -135) * Math.PI) / 180
  const depth = Math.max(1, Math.round(num(v, 'x_depth', 1)))
  const gray = v.x_gray === true
  const ox = Math.round(Math.cos(a) * depth)
  const oy = Math.round(Math.sin(a) * depth)
  const src = new Uint8ClampedArray(d)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const sx = x + ox
      const sy = y + oy
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue
      const i = (y * w + x) * 4
      const j = (sy * w + sx) * 4
      if (gray) {
        const e = clamp(128 + (luma(src, i) - luma(src, j)) * amount, 0, 255)
        d[i] = e; d[i + 1] = e; d[i + 2] = e
      } else {
        for (let ch = 0; ch < 3; ch += 1) d[i + ch] = clamp(128 + (src[i + ch] - src[j + ch]) * amount, 0, 255)
      }
    }
  }
}

function edges(d: Px, { w, h, v }: Ctx): void {
  const amount = num(v, 'amount', 1)
  const ink = hex(str(v, 'x_ink', '#ffffff'))
  const paper = hex(str(v, 'x_paper', '#000000'))
  const keep = v.x_keep === true
  const src = new Uint8ClampedArray(d)
  const row = w * 4
  for (let y = 1; y < h - 1; y += 1) {
    for (let x = 1; x < w - 1; x += 1) {
      const i = (y * w + x) * 4
      let gx = 0
      let gy = 0
      for (let ch = 0; ch < 3; ch += 1) {
        gx += src[i + 4 + ch] - src[i - 4 + ch]
        gy += src[i + row + ch] - src[i - row + ch]
      }
      const k = clamp(Math.hypot(gx, gy) * 0.2 * amount, 0, 255) / 255
      for (let ch = 0; ch < 3; ch += 1) {
        const base = keep ? src[i + ch] : paper[ch]
        d[i + ch] = base + (ink[ch] - base) * k
      }
    }
  }
}

function dither(d: Px, { w, h, v, time }: Ctx): void {
  const levels = Math.max(2, Math.round(num(v, 'levels', 4)))
  const step = 255 / (levels - 1)
  const pattern = str(v, 'x_pattern', 'diag')
  const mono = v.x_mono === true
  const seed = Math.floor(time * 12)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = (y * w + x) * 4
      const bay =
        pattern === 'bayer' ? BAYER[(y % 4) * 4 + (x % 4)] / 16 - 0.5 : pattern === 'noise' ? hash(x, y, seed) - 0.5 : ((x * 3 + y * 5) % 8) / 8 - 0.5
      if (mono) {
        const q = Math.round(clamp(luma(d, i) + bay * step, 0, 255) / step) * step
        d[i] = q; d[i + 1] = q; d[i + 2] = q
      } else {
        for (let ch = 0; ch < 3; ch += 1) d[i + ch] = Math.round(clamp(d[i + ch] + bay * step, 0, 255) / step) * step
      }
    }
  }
}

function wave(d: Px, { w, h, v, time }: Ctx): void {
  const amp = num(v, 'amount', 10)
  const freq = num(v, 'freq', 2)
  if (amp <= 0) return
  const vertical = str(v, 'x_dir', 'h') === 'v'
  const phase = num(v, 'x_speed', 0) * time * Math.PI * 2
  const src = new Uint8ClampedArray(d)
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const along = vertical ? x / w : y / h
      const shift = Math.round(Math.sin(along * Math.PI * 2 * freq + phase) * amp)
      const sx = vertical ? x : clamp(x + shift, 0, w - 1)
      const sy = vertical ? clamp(y + shift, 0, h - 1) : y
      const i = (y * w + x) * 4
      const j = (sy * w + sx) * 4
      d[i] = src[j]; d[i + 1] = src[j + 1]; d[i + 2] = src[j + 2]; d[i + 3] = src[j + 3]
    }
  }
}

const IMPL: Record<string, (d: Px, ctx: Ctx) => void> = {
  'fx-grain': grain,
  'fx-scanline': scanline,
  'fx-chromatic': chromatic,
  'fx-mosaic': mosaic,
  'fx-sharpen': sharpen,
  'fx-invert': invert,
  'fx-posterize': posterize,
  'fx-threshold': threshold,
  'fx-solarize': solarize,
  'fx-emboss': emboss,
  'fx-edges': edges,
  'fx-dither': dither,
  'fx-wave': wave
}

/**
 * 算法参数改过时由这里整款接手。返回 true = 已经画好了（调用方跳过原来那套）。
 * v 要传**合并过默认值**的那份。
 */
export function applyFilterExtras(id: string, d: Px, w: number, h: number, v: MotionValues, time: number): boolean {
  const fn = IMPL[id]
  if (!fn || !filterExtrasActive(id, v)) return false
  fn(d, { w, h, v, time })
  return true
}

/**
 * 以画面中心为圆心的变形 / 径向类（鱼眼、漩涡、凸起、隧道…）：「效果中心」可以挪。
 * 做法：先把画面平移到「选的中心」落在正中，原效果照算，再平移回去（边缘按最近像素延伸）。
 */
export const CENTER_IDS: ReadonlySet<string> = new Set([
  'fx-fisheye', 'fx-swirl', 'fx-bulge', 'fx-pinch', 'fx-tunnel', 'fx-polar', 'fx-barrel', 'fx-pincushion',
  'fx-radialblur', 'fx-zoomblur', 'fx-radialchroma', 'fx-kaleido', 'fx-lomo', 'fx-ripple'
])
/** 自己会随时间变的（故障跳变、录像带抖动、扫描、波纹…）：「变化速度」 */
export const SPEED_IDS: ReadonlySet<string> = new Set([
  // 只留真的随时间变的几款（2026-11-28 参数体检：其余 14 款画法不看时间，「变化速度」拖了没反应，已去掉）
  'fx-glitch', 'fx-vhs', 'fx-oldfilm', 'fx-frost'
])
export const CENTER_PARAMS: MotionParamDef[] = [
  { ...r('x_cx', '效果中心 · 左右', 0, 1, 0.01, 0.5), group: 'transform' },
  { ...r('x_cy', '效果中心 · 上下', 0, 1, 0.01, 0.5), group: 'transform' }
]
export const SPEED_PARAMS: MotionParamDef[] = [{ ...r('x_speed', '变化速度（倍数，0 = 定格）', 0, 4, 0.05, 1), group: 'anim' }]

export function wrapperParamsOf(id: string): MotionParamDef[] {
  return [...(CENTER_IDS.has(id) ? CENTER_PARAMS : []), ...(SPEED_IDS.has(id) ? SPEED_PARAMS : [])]
}
export function wrapperActive(id: string, v: MotionValues | undefined): boolean {
  if (!v) return false
  if (CENTER_IDS.has(id) && (num(v, 'x_cx', 0.5) !== 0.5 || num(v, 'x_cy', 0.5) !== 0.5)) return true
  return SPEED_IDS.has(id) && num(v, 'x_speed', 1) !== 1
}
/** 变化速度：原效果拿到的时间按倍数缩放 */
export function scaledTime(id: string, v: MotionValues, time: number): number {
  return SPEED_IDS.has(id) ? time * Math.max(0, num(v, 'x_speed', 1)) : time
}
function shift(src: Px, dst: Px, w: number, h: number, dx: number, dy: number): void {
  for (let y = 0; y < h; y += 1) {
    const sy = clamp(y + dy, 0, h - 1)
    for (let x = 0; x < w; x += 1) {
      const sx = clamp(x + dx, 0, w - 1)
      const i = (y * w + x) * 4
      const j = (sy * w + sx) * 4
      dst[i] = src[j]; dst[i + 1] = src[j + 1]; dst[i + 2] = src[j + 2]; dst[i + 3] = src[j + 3]
    }
  }
}
/** 挪效果中心：run = 就地跑原效果 */
export function withCenter(id: string, d: Px, w: number, h: number, v: MotionValues, run: () => void): void {
  if (!CENTER_IDS.has(id)) return run()
  const dx = Math.round((num(v, 'x_cx', 0.5) - 0.5) * w)
  const dy = Math.round((num(v, 'x_cy', 0.5) - 0.5) * h)
  if (!dx && !dy) return run()
  const tmp = new Uint8ClampedArray(d)
  shift(tmp, d, w, h, dx, dy)
  run()
  tmp.set(d)
  shift(tmp, d, w, h, -dx, -dy)
}
