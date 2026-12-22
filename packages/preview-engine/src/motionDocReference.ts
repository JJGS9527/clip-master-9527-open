/**
 * MotionDoc 参考手册：给 AI 按需查询（动效设计窗口的 motion_reference 工具）。
 *
 * 核心写法在 MOTION_DOC_GUIDE（system 段，每轮都发）；几百个预设名和参数表放在这里按主题取，
 * 不塞进 system 段 —— 省 token，也免得模型被长清单淹没。清单全部直接读 mg 模块的目录，
 * 新增预设这里自动就有，不会和实现脱节。
 */
import { EASE_GUIDE_NAMES, NAMED_BEZIERS } from './mg/ease'
import { SPRING_PRESETS } from './mg/spring'
import { POSE_CATALOG } from './mg/pose'
import { TEXT_PRESETS } from './mg/text'
import { SHAPE_KINDS } from './mg/shapes'
import { BLEND_MODES, EFFECTS, EFFECT_ALIASES, FX_STAGE } from './mg/fx'
import { PARTICLE_ALIASES, PARTICLE_KINDS } from './mg/particles'
import { BACKGROUND_PRESETS } from './mg/backgrounds'
import { ANNOTATION_KINDS } from './mg/draw'
import { CHART_TYPES, DATA_KINDS } from './mg/data'
import { MODIFIER_TYPES } from './mg/path'
import { REPEATER_MODES } from './mg/repeater'
import { WARP_KINDS } from './mg/space'
import { LOADER_KINDS } from './mg/sticker'

type Meta = { def?: unknown; doc?: string; min?: number; max?: number; len?: boolean }
type Entry = { label: string; doc: string; params?: Record<string, Meta> }

const show = (v: unknown): string => (v === undefined ? '' : JSON.stringify(v))

function paramLine(k: string, m: Meta): string {
  const range = m.min !== undefined || m.max !== undefined ? ` [${m.min ?? ''}..${m.max ?? ''}]` : ''
  return `${k}=${show(m.def)}${range}${m.doc ? `（${m.doc}${m.len ? '，短边比例' : ''}）` : ''}`
}

/** 一行一项：名字「中文名」：说明；可带参数表 */
function listing(table: Readonly<Record<string, Entry>>, o: { params?: boolean; doc?: boolean } = {}): string {
  return Object.entries(table)
    .map(([name, e]) => {
      const ps = o.params && e.params && Object.keys(e.params).length ? `\n    参数：${Object.entries(e.params).map(([k, m]) => paramLine(k, m)).join('；')}` : ''
      return `- ${name}「${e.label}」${o.doc === false ? '' : `：${e.doc}`}${ps}`
    })
    .join('\n')
}

/** 只列名字 + 中文名（大目录的索引） */
const names = (table: Readonly<Record<string, { label: string }>>): string =>
  Object.entries(table)
    .map(([k, v]) => `${k}「${v.label}」`)
    .join(' ')

/** 在目录里按名字 / 中文名 / 说明模糊找（给 name 参数用） */
function find<T extends { label: string; doc?: string }>(table: Readonly<Record<string, T>>, q: string): Array<[string, T]> {
  const s = q.trim().toLowerCase()
  if (!s) return []
  const exact = Object.entries(table).filter(([k]) => k.toLowerCase() === s)
  if (exact.length) return exact
  return Object.entries(table).filter(([k, v]) => k.toLowerCase().includes(s) || v.label.includes(q.trim()) || (v.doc ?? '').toLowerCase().includes(s)).slice(0, 12)
}

// ── 各主题 ──────────────────────────────────────────────────────────

function easeRef(): string {
  const g = EASE_GUIDE_NAMES
  return [
    '# 缓动 ease（关键帧 / enter / exit / 文字动画 / 图表里的 ease 字段通用）',
    `- 家族.方向：${g.families.join(' ')} × ${g.dirs.join(' ')}，例 cubic.out、back.inOut(2)、elastic.out(1,0.35)、power.inOut(3)；裸族名 = .out`,
    '- 旧名照常可用：easeOutCubic / easeInOutQuart / easeOutBack / easeOutElastic / easeOutBounce / spring / hold / linear / ease(=smoothstep)',
    '- 曲线：cubic-bezier(.16,1,.3,1) 或数组 [0.34,1.56,0.64,1]；steps(6) / steps(4,jump-none)；linear(0, 0.25 40%, 1)',
    `- 弹簧：spring(bounce=0.3) / spring(k=300,c=10) / spring(预设)，预设：${Object.keys(SPRING_PRESETS).join(' ')}`,
    `- 特殊：${g.special.join('  ')}`,
    `- 组合：${g.modifiers.join('  ')}`,
    `- 具名曲线：${g.named.join(' ')}`,
    '- 会过冲（back / elastic / spring / overshoot / anticipate / wiggle）的只用在位置、缩放、旋转；opacity、draw、trim、进度、计数用 cubic / quart / expo / sine。',
    `（NAMED_BEZIERS 共 ${Object.keys(NAMED_BEZIERS).length} 条）`
  ].join('\n')
}

function valuesRef(): string {
  return [
    '# 属性值写法（任何 props 数值 / 颜色都能用）',
    '- 常量：0.5 / "#ff3b6b" / true',
    '- 关键帧 { keys: [{ t, v, ease?, hold? }] }：t = 进度 0..1，或 s = 秒（负数 = 距结尾，例 s:-0.5）；v 可以是数字或颜色（一条轨道只能一种），v:null = 保持上一个值；hold:true = 停在这个值直到下一帧突变',
    '  轨道选项（和 keys 同级）：loop（true / {count,type:"loop|reverse|mirror",delay}）、extrapolate（clamp 默认 / extend / hold / cycle / pingpong / offset / continue，或 [前,后]）、colorSpace（oklab 默认 / oklch / linear / srgb / hsl）、easeEach（每段默认缓动）、rotate（none / short / cw / ccw，角度插值）、scale（linear / perceptual / log）、interp（segment / smooth）',
    '- 参数绑定 { param: "key", scale?, offset? }',
    '- 周期摆动 { wave: { amp, base?, cycles?, phase? } }（cycles = 整段时长内摆几次）',
    '- AE 抖动 { wiggle: { amp, freq?(每秒次数,默认2), octaves?, ampMult?, seed?, base?, loop? } }',
    '- 平滑噪声 { noise: { amp, freq?(整段几个周期), type?: simplex|fbm|ridged, octaves?, seed?, loop?, base? } }',
    '- 每份不同（group 子层 / repeater 副本 / burst 粒子按序号取）：{ rand: [min,max], seed?, round? }、{ stagger: [base, step] }（第 i 份 = base + i·step）、{ cycle: [a,b,c] }（轮换）、{ pick: [a,b,c], seed? }（随机挑）',
    '- 叠加 { add: [值, 值, …] }：例 { add: [{ keys: [...] }, { wiggle: { amp: 0.004 } }] } = 关键帧运动 + 手持抖动',
    '同一份文档同一帧结果恒定（随机都由 seed + 图层路径 + 属性名决定）；文档顶层 seed 换一组随机。'
  ].join('\n')
}

function posesRef(): string {
  const idx = (k: 'enter' | 'attention' | 'exit'): string =>
    Object.entries(POSE_CATALOG[k])
      .map(([n, v]) => `${n}「${v.label}」`)
      .join(' ')
  return [
    '# 入场 / 强调循环 / 出场预设（enter / loop / exit）',
    '写法：enter: { preset, sec?(时长秒，默认用预设自己的), delay?(秒), ease?, intensity?(幅度倍数) }；exit 用 lead?(提前几秒结束) 代替 delay；',
    'loop: { preset, period?(秒), intensity?, delay? } 只在入场结束到出场开始之间播放，并自动凑成整数个周期（进出停留段都停在静止姿态）。',
    '旧预设（fade / fadeUp / pop / slideUp / wipeRight / typewriter / draw …）照常可用，at / dur 仍是进度比例。',
    '组合写法 enter: { xyz: "fade up small" }：词 fade、up/down/left/right（入场从反方向移入，出场原路退回；可加档位 up-3）、front/back、small/big、narrow/wide、short/tall、',
    'rotate-left/right（-25% = 四分之一圈）、flip-up/down/left/right、skew-left/right/up/down、blur、perspective、origin-top-left 等、ease-out-back 这类缓动词。',
    `\n## 入场 enter（${Object.keys(POSE_CATALOG.enter).length}）\n${idx('enter')}`,
    `\n## 强调循环 loop（${Object.keys(POSE_CATALOG.attention).length}）\n${idx('attention')}`,
    `\n## 出场 exit（${Object.keys(POSE_CATALOG.exit).length}）\n${idx('exit')}`,
    '\n查某个预设的说明和默认时长：motion_reference({ topic: "poses", name: "bounceIn" })'
  ].join('\n')
}

function textRef(): string {
  const phase = (k: 'enter' | 'hold' | 'exit' | 'emphasis'): string => names(TEXT_PRESETS[k])
  return [
    '# 文字（text / textPath / counter）',
    '标记：**重点**（accent 色）、==荧光笔==（marker 色）、__下划线__（underline 色）；props.accent / marker / underline 给颜色，rich:false 关掉标记。',
    '排版：wrap（balanced 平衡断行 / greedy / none，给了 maxWidth 默认 balanced）、maxLines、fit:true（按 w/h 框自动字号）、font（sans / serif / round / kai / mono 或 CSS 字体栈）。',
    '逐字动画 animate: { enter?, hold?, exit?, emphasis?, koma? }，每段 { preset, unit?(char|charAll|word|line|all), stagger?(秒 或 { each | amount, from: lr|rl|center|edges|random…, ease }), dur?, ease?, amp?, seed? }。',
    '  emphasis 只作用于带标记的字（span: accent|marker|underline|all）；koma: 12 = 一拍二的日式步进。',
    'textPath：d = 0..100 框坐标的 SVG 路径（字沿路径排，基线贴在路径上），props.w / h 是路径框，size 是字号；startOffset（路径长比例，打关键帧 = 跑马灯）、align、orient（chord / tangent / none）、loop。',
    'counter：from → to，start / dur（秒，默认 0.1 / 1.2）、ease（默认 expo.out）；format: { mode: auto|full|wan|yi|si|pct|plain, digits, decimals, prefix, suffix, sign }；style:"roll" = 数字滚轮。',
    `\n## enter（${Object.keys(TEXT_PRESETS.enter).length}）\n${phase('enter')}`,
    `\n## hold（停留循环，${Object.keys(TEXT_PRESETS.hold).length}）\n${phase('hold')}`,
    `\n## exit（${Object.keys(TEXT_PRESETS.exit).length}）\n${phase('exit')}`,
    `\n## emphasis（${Object.keys(TEXT_PRESETS.emphasis).length}）\n${phase('emphasis')}`
  ].join('\n')
}

function shapesRef(): string {
  return [
    '# 形状 shape（{ type: "shape", shape: 名字, props: { size 或 w/h, fill, stroke, strokeWidth, 形状参数… } }）',
    '形状参数直接写在 props 里（可以打关键帧）。所有矢量图层（shape / rect / ellipse / polygon / star / path / polyline / line / arc）都支持：',
    'trimStart / trimEnd / trimOffset（描边裁剪 0..1，做「画出来」和追光线）、modifiers（见 topic modifiers）、morph（变形到另一个形状，见下）。',
    'morph: { shape: "heart" } 或 { d: "M…" } + props.morph 0..1 打关键帧；mode auto / resample / direct。',
    listing(SHAPE_KINDS, { params: true })
  ].join('\n')
}

function effectsRef(): string {
  const stages = ['时间（重画原图层）', '内容表面', '外部（描边 / 投影 / 发光）', '整体扭曲']
  const byStage = stages.map((t, i) => `${i}. ${t}：${Object.keys(FX_STAGE).filter((k) => FX_STAGE[k] === i).join(' ')}`)
  return [
    '# 图层效果 effects（图层字段，和 props 同级）：effects: [{ type, …参数 }]',
    '参数可以是常量或关键帧 / wave 等属性值；长度参数都是短边比例，角度是度（0 = 向上，顺时针）。',
    '执行顺序按阶段固定（同阶段按书写顺序），所以扫光不会照到投影上：',
    ...byStage,
    `别名：${Object.entries(EFFECT_ALIASES).map(([a, b]) => `${a}→${b}`).join(' ')}`,
    '一层最多 3–4 个效果；成本 C 的（运动模糊 / 拖影 / 故障…）只在需要的层用，glow 比 bloom 便宜。',
    Object.entries(EFFECTS)
      .map(([n, e]) => `- ${n}「${e.label}」[成本 ${e.cost}]：${e.doc}\n    参数：${Object.entries(e.params).map(([k, m]) => paramLine(k, m)).join('；')}`)
      .join('\n')
  ].join('\n')
}

function masksRef(): string {
  return [
    '# 遮罩 masks / 轨道蒙版 matte / 混合 blend',
    'masks: [{ shape?: 形状名 | d?: 路径, props?: { x, y（相对图层中心的偏移，画面比例）, size 或 w/h, rotate, scale, 形状参数 }, mode?: add|subtract|intersect|difference, inverted?, feather?(短边比例), expand?, opacity? }]',
    '  mask 的 props 可以打关键帧：size 从 0 到 0.3 = 圆形揭示；配 group 用，把整组内容裁进去。',
    'matte: { layer: 一个完整图层, mode?: alpha | alphaInverted | luma | lumaInverted }：用另一层的 alpha / 亮度决定这一层哪里可见（文字里透出画面、扫光字）。luma 较慢，少用。',
    `blend（props 里）：${BLEND_MODES.join(' ')}`,
    '  光效用 add / screen；暗角、阴影用 multiply；subtract / linearBurn / negation / divide 是模拟实现，较慢。'
  ].join('\n')
}

function spaceRef(): string {
  return [
    '# 3D / 锚点 / 路径运动 / 变形',
    '3D（props）：rotateX / rotateY（度）、z（短边比例，正数靠近镜头）、perspective（短边的倍数，默认 3）、backface:"hidden" 背面不画。卡片翻转、立体标题、透视地面。',
    '锚点（props）：anchorX / anchorY = 旋转缩放中心相对图层中心的偏移（图层框比例，-0.5 = 左 / 上边）。钟摆、门、指针。',
    'motionPath: { d: "M10 80 C…"（画面 0..100 坐标；group 子层相对父中心）, orient?: true 沿路径转向, offsetDeg?, loop? } + props.pathT 0..1 打关键帧。',
    `warp: { kind, …参数 }（网格变形，参数可打关键帧）：\n${listing(WARP_KINDS, { params: true })}`,
    'fps（图层字段）：12 = 一拍二、8 = 一拍三，手绘 / 定格感。'
  ].join('\n')
}

function particlesRef(): string {
  return [
    '# 粒子 particles（{ type: "particles", preset, props?: { x, y }, particles?: 覆盖, seed? }）',
    '写了 props.x / y 发射器就跟着图层走（可以放进 group 一起动）；不写就用预设自己的发射位置（画面比例）。',
    'particles 覆盖会**深合并**进预设：{ spawn: { colors: ["#ffd23a", "#ff5d8f"] } } 只换颜色，其余保留。',
    '分区：emitter（shape point|line|rect|circle|ring、x、y、angle 度（这里 90 = 向上）、spread、bursts: [{ s: 秒, count }]、rate 每秒、duration、loops、prewarm）、',
    'spawn（speed、life、size、rotation、spin、opacity、colors、glyphs 表情 / 文字粒子）、physics（gravity、drag、wind、turbulence、wobble、floor）、render（shapes、flutter、trail、glow、blend、twinkle）、over（size / opacity / color 随寿命的曲线）、split（烟花二次分裂）。',
    '一次性爆发类要把 bursts[0].s 对准被强调的那一刻；环境类（雪、雨、星尘）用 prewarm 第一帧就铺满。',
    `别名：${Object.entries(PARTICLE_ALIASES).map(([a, b]) => `${a}→${b}`).join(' ')}`,
    listing(PARTICLE_KINDS),
    '\n查某个预设的完整默认参数：motion_reference({ topic: "particles", name: "fireworks" })'
  ].join('\n')
}

function backgroundsRef(): string {
  return [
    '# 背景 background（{ type: "background", preset, params?: {…}, props?: { speed, loop, opacity, blend } }）',
    '铺满整个画面，放在 layers 最前面；params 是下面各预设的参数（颜色数组、速度…）。',
    'props.speed 整体快慢；props.loop:true 按片段时长首尾无缝循环（matrixRain 不保证无缝）。',
    '背景层不写位置，也不要给入场位移；要淡入就 opacity 打关键帧。1080p 下 waveLines / slicedBars / shootingStars 较重。',
    listing(BACKGROUND_PRESETS, { params: true })
  ].join('\n')
}

function annotationsRef(): string {
  return [
    '# 手绘标注 annotation（{ type: "annotation", kind, props: { x, y, w, h, color, start, dur, strokeWidth?, iterations?, roughness?, padding? } }）',
    '框 = 被标注的文字范围（和那行字同一个 x / y / w / h）；start / dur 秒（默认 0.15 / 0.6），一笔一笔画出来；highlight 画在文字下面，要把标注层放在文字层前面。',
    listing(ANNOTATION_KINDS as unknown as Record<string, Entry>)
  ].join('\n')
}

function dataRef(): string {
  const chart = Object.entries(CHART_TYPES)
    .map(([k, v]) => `- ${k}「${v.label}」：${v.doc}（入场 preset：${v.presets.join(' / ')}）`)
    .join('\n')
  const kinds = Object.entries(DATA_KINDS)
    .map(([k, v]) => `- ${k}「${v.label}」：${v.doc}`)
    .join('\n')
  return [
    '# 数据可视化',
    '图表 { type: "chart", chart: { type, data: [{ label, value, series? }] 或纯数字 + labels, format?, palette?(tableau10 / echarts / grafana / vivid 或颜色数组), color?, colorBy?, scale?, curve?, arc?, enter?: { preset, dur, order }, grid?, axis?, valueLabels?, legend?, unit?, highlight? }, props: { x, y, w, h, start? } }',
    '仪表 { type: "data", data: { kind, value, … }, props: { x, y, size 或 w/h, value?(可打关键帧), start?, dur? } }：',
    '  progress（style: ring | bar | spinner；value 0..1）、gauge（value / min / max / shape gauge|dial|half|circle / thresholds / segments）、barGauge（mode gradient|basic|lcd、orientation）、stat（value / from / title / delta / sparkline）、sparkline（data 数组）。',
    '  都有 format（同 counter）、color / colors、ink（文字色）、ease。',
    '数字用 format: { mode: "wan" } 显示成「12.8万」；动画开始时间用 props.start（秒）。数据至少停留 1 秒让人看清。',
    `\n## chart.type\n${chart}\n\n## data.kind\n${kinds}`
  ].join('\n')
}

function modifiersRef(): string {
  return [
    '# 路径修改器 modifiers（矢量图层字段：modifiers: [{ type, …参数 }]，按顺序作用在路径上）',
    '参数可以打关键帧（例如 zigzag 的 amount 从 0 到 0.02 = 线条开始抖动）。长度参数是短边比例。',
    listing(MODIFIER_TYPES, { params: true })
  ].join('\n')
}

function repeatRef(): string {
  return [
    '# 重复器 repeat / repeater',
    '任何图层加 repeat: { mode, …参数, stagger?(每份晚几秒) } 就被复制多份；或者 { type: "repeater", repeat, children: [...] } 复制一整组。',
    '每份的序号参与 { rand } / { stagger } / { cycle } / { pick } 取值，所以颜色、大小、角度可以每份不同。长度参数都是短边比例。',
    'mode:"path" 时 repeat.d 给路径（0..100 图层框坐标），副本沿路径分布；mode:"points" 时 repeat.points = [[x, y], …]（短边比例）。',
    listing(REPEATER_MODES, { params: true }),
    '',
    '# 爆发 burst（mo.js Burst：{ type: "burst", burst: { count, radius: [起, 止]（短边比例）, angle?, degree?, … }, props: { x, y, fill, start, dur, dot? }, children? }）',
    '从中心向外放射一圈小元素；没有 children 就画圆点（dot = 半径），有 children 就把子图层当粒子形状；fill 用 { cycle: [...] } 每个不同色。',
    'start / dur 是秒（默认 0 / 0.8），配合被强调的时刻用，常和 pop 入场的主体叠在一起。'
  ].join('\n')
}

function loadersRef(): string {
  return [
    '# 加载动画 loader（{ type: "loader", loader: 名字, props: { x, y, size(默认 0.12), color, color2?, speed? } }）',
    '无限循环的小动画（等待、加载、「正在输入」），也适合当贴纸点缀。',
    listing(LOADER_KINDS)
  ].join('\n')
}

// ── 目录 + 查询 ─────────────────────────────────────────────────────

interface Topic {
  title: string
  aliases: string[]
  build: () => string
  /** name 查询：返回匹配项的详细说明 */
  detail?: (q: string) => string | null
}

const detailOf = <T extends { label: string; doc?: string }>(table: Readonly<Record<string, T>>, more?: (k: string, v: T) => string) => (q: string): string | null => {
  const hits = find(table, q)
  return hits.length ? hits.map(([k, v]) => `- ${k}「${v.label}」：${v.doc ?? ''}${more ? more(k, v) : ''}`).join('\n') : null
}

const TOPICS: Record<string, Topic> = {
  ease: { title: '缓动写法', aliases: ['easing', '缓动', 'spring', '弹簧'], build: easeRef },
  values: { title: '属性值写法（关键帧 / 秒 / 颜色 / 抖动 / 噪声 / 每份随机 / 叠加）', aliases: ['value', 'keys', 'keyframes', '关键帧', 'wiggle', 'noise'], build: valuesRef },
  poses: {
    title: '入场 / 强调循环 / 出场预设 + xyz 组合写法',
    aliases: ['pose', 'enter', 'exit', 'loop', 'presets', '入场', '出场', '预设', 'xyz'],
    build: posesRef,
    detail: (q) => {
      const out = (['enter', 'attention', 'exit'] as const).flatMap((k) => find(POSE_CATALOG[k], q).map(([n, v]) => `- ${k === 'attention' ? 'loop' : k} ${n}「${v.label}」${v.dur}s：${v.doc}`))
      return out.length ? out.join('\n') : null
    }
  },
  text: {
    title: '文字排版 / 逐字动画 / 路径文字 / 计数器',
    aliases: ['texts', 'animate', 'textPath', 'counter', '文字', '字幕'],
    build: textRef,
    detail: (q) => {
      const out = (['enter', 'hold', 'exit', 'emphasis'] as const).flatMap((k) => find(TEXT_PRESETS[k], q).map(([n, v]) => `- ${k} ${n}「${v.label}」：${v.doc}`))
      return out.length ? out.join('\n') : null
    }
  },
  shapes: { title: '形状库 + trim / morph', aliases: ['shape', '形状', 'morph', 'trim'], build: shapesRef, detail: detailOf(SHAPE_KINDS, (_k, v) => `\n    参数：${Object.entries(v.params).map(([p, m]) => paramLine(p, m)).join('；')}`) },
  effects: { title: '图层效果（发光 / 投影 / 描边 / 扫光 / 故障 / 运动模糊…）', aliases: ['effect', 'fx', '效果', '特效'], build: effectsRef, detail: detailOf(EFFECTS, (_k, v) => `\n    参数：${Object.entries(v.params).map(([p, m]) => paramLine(p, m)).join('；')}`) },
  masks: { title: '遮罩 / 轨道蒙版 / 混合模式', aliases: ['mask', 'matte', 'blend', '遮罩', '蒙版', '混合'], build: masksRef },
  space: { title: '3D / 锚点 / 路径运动 / 网格变形 / 抽帧', aliases: ['3d', 'warp', 'motionPath', 'anchor', 'fps', '变形'], build: spaceRef },
  particles: { title: '粒子预设', aliases: ['particle', '粒子', 'confetti'], build: particlesRef, detail: detailOf(PARTICLE_KINDS, (_k, v) => `\n    默认参数：${JSON.stringify(v.spec)}`) },
  backgrounds: { title: '动态背景', aliases: ['background', 'bg', '背景'], build: backgroundsRef, detail: detailOf(BACKGROUND_PRESETS, (_k, v) => `\n    参数：${Object.entries(v.params).map(([p, m]) => paramLine(p, m)).join('；')}`) },
  annotations: { title: '手绘标注（圈 / 划线 / 荧光笔 / 括号）', aliases: ['annotation', 'rough', '标注', '手绘'], build: annotationsRef },
  data: { title: '图表 / 仪表 / 进度 / KPI 数字', aliases: ['chart', 'charts', 'gauge', 'progress', '图表', '数据'], build: dataRef },
  modifiers: { title: '路径修改器（圆角 / 锯齿 / 扭曲 / 偏移…）', aliases: ['modifier', '修改器'], build: modifiersRef, detail: detailOf(MODIFIER_TYPES, (_k, v) => `\n    参数：${Object.entries(v.params).map(([p, m]) => paramLine(p, m)).join('；')}`) },
  repeat: { title: '重复器 / 爆发 burst', aliases: ['repeater', 'burst', '重复', '阵列'], build: repeatRef },
  loaders: { title: '加载动画', aliases: ['loader', '加载'], build: loadersRef }
}

/** 主题清单（工具的 enum 用） */
export const MOTION_REFERENCE_TOPICS: readonly string[] = Object.keys(TOPICS)

function resolveTopic(topic: string): string | null {
  const t = topic.trim()
  if (TOPICS[t]) return t
  const lower = t.toLowerCase()
  for (const [k, v] of Object.entries(TOPICS)) if (k.toLowerCase() === lower || v.aliases.some((a) => a.toLowerCase() === lower)) return k
  return null
}

/**
 * 查参考手册。topic 为空 = 目录；name = 在该主题里查某一项的详细说明（名字 / 中文名 / 关键词都行）。
 * 返回纯文本（中文说明 + 英文名），直接交给模型。
 */
export function motionReference(topic?: string, name?: string): string {
  const index = Object.entries(TOPICS)
    .map(([k, v]) => `- ${k}：${v.title}`)
    .join('\n')
  if (!topic || !topic.trim()) return `可查的主题：\n${index}\n用法：motion_reference({ topic: "effects" })；查单项加 name，例如 { topic: "poses", name: "bounceIn" }`
  const key = resolveTopic(topic)
  if (!key) return `没有主题「${topic}」。可查的主题：\n${index}`
  const T = TOPICS[key]
  if (name && name.trim()) {
    const hit = T.detail?.(name)
    if (hit) return hit
    return `${key} 里没找到「${name}」。${T.detail ? '换个关键词，或' : ''}不带 name 看完整清单。`
  }
  return T.build()
}
