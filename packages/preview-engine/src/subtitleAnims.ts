/**
 * 字幕进出场 / 循环动画的注册表 + 新增动画的姿态计算。
 *
 * ## 为什么单独一个文件
 *
 * 动画 id 原来在四处各手写一份：字幕窗口（SubtitlePanel）、属性面板（Inspector）、
 * AI 校验（agentPlanTools）和 AI 提示词（agentChat）—— 属性面板那份已经漏了 `flipBig`。
 * 现在前三处都从 `SUBTITLE_ANIM_PRESETS` 派生；提示词是给模型看的文字，仍手写，
 * 但 AI 改字幕走 agentPlanTools 的校验，id 以这里为准。
 *
 * ## 渲染分工
 *
 * 渲染仍在 engine.ts 的 `paintSubtitleText`（预览、缩略图、导出共用这一个函数）。
 * 早期的 22 种动画逻辑留在那里没动；之后加的动画把姿态算法放在这里：
 * - 整组变换（位移 / 缩放 / 旋转）→ `subtitleGroupPose`
 * - 逐字姿态（位移 / 缩放 / 旋转 / 透明 / 模糊 / 斜切 / 遮罩 / 换字 / 换色 / 高光）→ `subtitleCharPose`
 * 荧光笔底条、残影、高光这三种要额外画一遍的，绘制代码在 engine.ts，按 id 判断。
 * 字以外还要画东西的（上一句、关键词轨道、巨字、选中框、拉丝线、手绘线、墨晕）在 subtitleScene.ts，
 * 其中「接上一句」的几种要引擎塞跨句上下文，见那个文件的说明。
 */
import { applyEase } from './split'
import { subtitleSelectCover } from './subtitleScene'

export type SubtitleAnimPreset = {
  id: string
  label: string
  /** 循环动画：整段字幕持续在动（缩略图按真实时间播一整圈） */
  loop?: true
}

/** 字幕窗口卡片顺序就是这里的顺序：前 22 个是原有动画，后面是新增的 */
export const SUBTITLE_ANIM_PRESETS: readonly SubtitleAnimPreset[] = [
  { id: 'none', label: '无动画' },
  { id: 'fade', label: '淡入淡出' },
  { id: 'up', label: '上滑' },
  { id: 'down', label: '下滑' },
  { id: 'left', label: '左滑' },
  { id: 'right', label: '右滑' },
  { id: 'pop', label: '弹入' },
  { id: 'zoom', label: '放大进入' },
  { id: 'blur', label: '模糊进入' },
  { id: 'rotate', label: '旋转进入' },
  { id: 'shake', label: '抖入' },
  { id: 'type', label: '打字机' },
  { id: 'karaoke', label: '卡拉OK高亮' },
  { id: 'wordLight', label: '逐词高亮' },
  { id: 'jump', label: '逐字跳动' },
  { id: 'wave', label: '逐字波浪' },
  { id: 'roll', label: '上下滚动' },
  { id: 'wipe', label: '遮罩擦除' },
  { id: 'flip', label: '翻转入场' },
  { id: 'stamp', label: '盖章' },
  { id: 'glitch', label: '故障' },
  { id: 'flicker', label: '霓虹闪烁' },
  { id: 'flipBig', label: '逐字翻转' },
  // —— 逐字入场 ——
  { id: 'charRise', label: '逐字上浮' },
  { id: 'charDrop', label: '逐字弹落' },
  { id: 'charFocus', label: '逐字聚焦' },
  { id: 'charSmash', label: '逐字砸入' },
  { id: 'whirl', label: '旋风入场' },
  { id: 'scatter', label: '碎片聚合' },
  { id: 'flyIn', label: '逐字飞入' },
  { id: 'jelly', label: '果冻弹跳' },
  { id: 'scramble', label: '乱码解码' },
  { id: 'randomPop', label: '随机闪现' },
  { id: 'burst', label: '中心展开' },
  { id: 'gather', label: '字距收拢' },
  { id: 'riseMask', label: '升起露出' },
  { id: 'domino', label: '多米诺立起' },
  { id: 'neonOn', label: '灯管点亮' },
  // —— 整体入场 ——
  { id: 'ghost', label: '残影滑入' },
  { id: 'spring', label: '弹性拉伸' },
  { id: 'marker', label: '荧光笔' },
  // —— 配套（口播字幕拆解里常见的几种）——
  { id: 'altSides', label: '左右交替' },
  { id: 'squeezeIn', label: '向内收缩' },
  { id: 'softReveal', label: '柔光渐显' },
  { id: 'tremble', label: '放大颤抖' },
  { id: 'popTilt', label: '歪头弹出' },
  { id: 'inkBlot', label: '墨迹晕开' },
  { id: 'bounceLine', label: '整行弹落' },
  { id: 'doodleUnder', label: '手绘下划线' },
  // —— 配套（排版感口播：接上一句、关键词做文章）——
  { id: 'splitDim', label: '上下分割变暗' },
  { id: 'pushDim', label: '顶上去变暗' },
  { id: 'rollStack', label: '句子滚动' },
  { id: 'keyTrack', label: '关键词轨道' },
  { id: 'accentPop', label: '重点词放大改色' },
  { id: 'bigUnder', label: '关键词巨字垫底' },
  { id: 'selectHi', label: '鼠标选中' },
  { id: 'slotRoll', label: '数字滚码' },
  { id: 'streakIn', label: '拉丝冲入' },
  // —— 配套：一句字幕分在人头两侧 ——
  { id: 'sidesSlide', label: '头两侧·从外滑入' },
  { id: 'sidesPop', label: '头两侧·逐字弹出' },
  { id: 'sidesType', label: '头两侧·从中间往外打字' },
  // —— 循环 ——
  { id: 'pendulum', label: '左右摇摆', loop: true },
  { id: 'breathe', label: '呼吸缩放', loop: true },
  { id: 'heartbeat', label: '心跳', loop: true },
  { id: 'float', label: '悬浮漂动', loop: true },
  { id: 'pulse', label: '逐字脉冲', loop: true },
  { id: 'rainbow', label: '彩虹流光', loop: true },
  { id: 'shine', label: '流光扫过', loop: true },
  { id: 'jitter', label: '手绘抖动', loop: true }
]

const LOOP_IDS = new Set(SUBTITLE_ANIM_PRESETS.filter((item) => item.loop).map((item) => item.id))

/** 循环动画：缩略图要按真实时间播，不然只看到前 0.75 秒 */
export function isLoopSubtitleAnim(id: string): boolean {
  return LOOP_IDS.has(id)
}

/** 逐字姿态由 `subtitleCharPose` 计算的动画 */
const CHAR_POSE_IDS = new Set([
  'charRise',
  'charDrop',
  'charFocus',
  'charSmash',
  'whirl',
  'scatter',
  'flyIn',
  'jelly',
  'scramble',
  'randomPop',
  'burst',
  'gather',
  'riseMask',
  'domino',
  'neonOn',
  'pulse',
  'rainbow',
  'shine',
  'jitter',
  'altSides',
  'squeezeIn',
  'softReveal',
  'tremble',
  'popTilt',
  'inkBlot',
  'doodleUnder',
  'accentPop',
  'bigUnder',
  'selectHi',
  'slotRoll',
  'streakIn',
  'sidesSlide',
  'sidesPop',
  'sidesType'
])

/**
 * 自己控制透明度的动画：不再叠默认的「整组 0.25→1 淡入」。
 * 前 7 个是原有名单（原来写在 engine.ts 的一串 `anim !== …` 里）。
 */
const OWN_FADE_IDS = new Set([
  'none',
  'blur',
  'karaoke',
  'wordLight',
  'type',
  'roll',
  'wipe',
  'flipBig',
  'charRise',
  'charDrop',
  'charFocus',
  'charSmash',
  'whirl',
  'scatter',
  'flyIn',
  'jelly',
  'scramble',
  'randomPop',
  'burst',
  'gather',
  'riseMask',
  'domino',
  'neonOn',
  'marker',
  'altSides',
  'squeezeIn',
  'softReveal',
  'tremble',
  'popTilt',
  'inkBlot',
  'doodleUnder',
  'splitDim',
  'accentPop',
  'bigUnder',
  'slotRoll',
  'streakIn',
  'sidesSlide',
  'sidesPop',
  'sidesType'
])

/**
 * 自己控制逐字缩放的动画：不再叠默认的「逐字 0.6→1 放大」。
 * 前 9 个是原有名单；新增的动画全部自己管。
 */
const OWN_CHAR_SCALE_IDS = new Set([
  'none',
  'type',
  'karaoke',
  'wordLight',
  'wave',
  'jump',
  'roll',
  'wipe',
  'glitch',
  'flipBig',
  ...CHAR_POSE_IDS,
  'ghost',
  'spring',
  'marker',
  'pendulum',
  'breathe',
  'heartbeat',
  'float',
  'bounceLine',
  'splitDim',
  'pushDim',
  'rollStack',
  'keyTrack'
])

export function subtitleAnimOwnsFade(id: string): boolean {
  return OWN_FADE_IDS.has(id)
}

export function subtitleAnimOwnsCharScale(id: string): boolean {
  return OWN_CHAR_SCALE_IDS.has(id)
}

export function hasSubtitleCharPose(id: string): boolean {
  return CHAR_POSE_IDS.has(id)
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

/** 按（字序号, 通道）取一个固定的 0..1 伪随机数：同一帧、同一个字永远一样，导出和预览逐帧一致 */
function hash01(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

const TAU = Math.PI * 2

export type SubtitleGroupPose = { scale: number; scaleX: number; dx: number; dy: number; rot: number }

/** 新增动画的整组变换；不是这些动画返回 null（走 engine.ts 里原有的分支） */
export function subtitleGroupPose(
  anim: string,
  g: { localSec: number; inSec: number; inP: number; fontSize: number; width: number; lineH?: number }
): SubtitleGroupPose | null {
  const pose: SubtitleGroupPose = { scale: 1, scaleX: 1, dx: 0, dy: 0, rot: 0 }
  const t = g.localSec
  const lineH = g.lineH ?? g.fontSize * 1.18
  switch (anim) {
    case 'splitDim':
      // 上一句被切开以后，这一句从裂缝里竖着撑开（上一句的分割在 subtitleScene.ts 里画）
      pose.scale = Math.max(0.02, applyEase('back', (t - g.inSec * 0.15) / (g.inSec * 0.85)))
      return pose
    case 'pushDim':
      // 从下面顶上来，把上一句顶到上面一行
      pose.dy = (1 - g.inP) * lineH * 0.95
      return pose
    case 'rollStack': {
      // 转轮最下面一格滚到正中：位置和压扁程度与 subtitleScene.ts 里上一句的圆柱一致
      const pos = 1 - applyEase('easeInOut', t / Math.max(0.05, g.inSec * 1.1))
      const ang = pos * 0.62
      pose.dy = Math.sin(ang) * lineH * 1.55
      pose.scale = Math.max(0.05, Math.cos(ang))
      return pose
    }
    case 'keyTrack':
      pose.dy = (1 - g.inP) * g.fontSize * 0.3
      return pose
    case 'bounceLine': {
      // 整行从上面落下来，落地压扁一下、弹两下（软、可爱，不砸）
      const p = clamp01(t / Math.max(0.05, g.inSec * 1.5))
      const b = applyEase('bounce', p)
      pose.dy = -(1 - b) * lineH * 1.1
      const squash = Math.max(0, 1 - Math.abs(1 - b) * 14) * (1 - p) * 0.22
      pose.scale = 1 - squash
      pose.scaleX = 1 + squash * 0.7
      return pose
    }
    case 'ghost':
      // 从左侧滑入，身后的残影在 engine.ts 里画
      pose.dx = -(1 - g.inP) * g.width * 0.22
      return pose
    case 'spring': {
      // 先压成一条扁线，再竖向弹性拉起；竖向拉长时横向收窄（挤压 / 拉伸）
      const y = Math.max(0.02, applyEase('elastic', t / g.inSec))
      pose.scale = y
      pose.scaleX = Math.min(1.5, Math.max(0.7, 1 + (1 - y) * 0.6))
      return pose
    }
    case 'pendulum':
      pose.rot = Math.sin((t * TAU) / 1.2) * 0.06
      return pose
    case 'breathe': {
      const k = 1 + 0.06 * Math.sin((t * TAU) / 2.4)
      pose.scale = k
      pose.scaleX = k
      return pose
    }
    case 'heartbeat': {
      // 每 1.2 秒「咚—咚」两下，第二下轻一点
      const u = (t % 1.2) / 1.2
      const beat = Math.exp(-(((u - 0.1) / 0.05) ** 2)) + 0.6 * Math.exp(-(((u - 0.3) / 0.05) ** 2))
      const k = 1 + 0.12 * beat
      pose.scale = k
      pose.scaleX = k
      return pose
    }
    case 'float': {
      // 8 字形缓慢漂动
      const w = TAU / 2.4
      pose.dx = Math.sin(w * t) * g.fontSize * 0.12
      pose.dy = Math.sin(2 * w * t) * g.fontSize * 0.07
      return pose
    }
    default:
      return null
  }
}

export type SubtitleCharPose = {
  dx: number
  dy: number
  sx: number
  sy: number
  rot: number
  /** 乘到这个字的透明度上 */
  alpha: number
  blur: number
  /** 水平斜切（tan 值） */
  skewX: number
  /** 旋转支点相对字中心的竖直偏移（多米诺绕字底转） */
  pivotY: number
  /** 竖直方向的可见范围 [上, 下]（画布坐标），null = 不裁 */
  clip: [number, number] | null
  /** 这一帧显示的字（乱码解码会换成随机字） */
  ch: string
  /** 覆盖填充色，null = 按样式 */
  fill: string | null
  /** 白色高光强度 0..1（流光、点亮瞬间） */
  glint: number
}

export type SubtitleCharInput = {
  index: number
  localSec: number
  inSec: number
  inP: number
  ease: string
  /** 逐字错开后的线性进度 */
  raw: number
  /** 逐字错开后、过了缓动的进度 */
  cp: number
  fontSize: number
  width: number
  height: number
  lineH: number
  line: number
  /** 这一行的中心 y */
  y: number
  /** 这个字的中心 x */
  cx: number
  rowStartX: number
  rowW: number
  ch: string
  /** 乱码解码用：字幕里自己的汉字 */
  pool: readonly string[]
  accentColor: string
  strokeWidth: number
  /** 这个字是不是关键词（重点词放大改色、鼠标选中、数字滚码用） */
  accent?: boolean
  /** 这个字是第几个关键词字（不是关键词 = -1） */
  accentRank?: number
  /** 关键词一共几个字（0 = 这条字幕没有关键词） */
  accentCount?: number
  /** 整条字幕几个字 */
  total?: number
  /** 正文颜色（重点词放大改色：放大前是正文色） */
  color?: string
  /** 关键词放大倍数 */
  accentScale?: number
}

const SCRAMBLE_POOL = [...'#%&*+=?@$<>/01ABCDEFGHKXYZ']

/** 新增动画的逐字姿态；返回 null 表示这一帧不画这个字 */
export function subtitleCharPose(anim: string, c: SubtitleCharInput): SubtitleCharPose | null {
  const pose: SubtitleCharPose = {
    dx: 0,
    dy: 0,
    sx: 1,
    sy: 1,
    rot: 0,
    alpha: 1,
    blur: 0,
    skewX: 0,
    pivotY: 0,
    clip: null,
    ch: c.ch,
    fill: null,
    glint: 0
  }
  const fs = c.fontSize
  const { cp, raw } = c
  switch (anim) {
    case 'charRise':
      pose.dy = (1 - cp) * fs * 0.9
      pose.alpha = cp
      break
    case 'charDrop':
      // 从上方落下，落地弹两下
      pose.dy = -(1 - applyEase('bounce', raw)) * fs * 1.6
      pose.alpha = clamp01(raw * 4)
      break
    case 'charFocus': {
      // 由大而虚收成清晰的字
      const s = 1.3 - 0.3 * cp
      pose.sx = s
      pose.sy = s
      pose.blur = (1 - cp) * fs * 0.45
      pose.alpha = 0.15 + 0.85 * cp
      break
    }
    case 'charSmash': {
      // 从 2.6 倍砸下来，回弹时略微压扁
      const s = 1 + 1.6 * (1 - applyEase('back', raw))
      pose.sx = s
      pose.sy = s
      pose.alpha = clamp01(raw * 3)
      break
    }
    case 'whirl': {
      const s = Math.max(0.02, cp)
      pose.rot = -(1 - cp) * TAU
      pose.sx = s
      pose.sy = s
      pose.alpha = cp
      break
    }
    case 'scatter': {
      // 各字从画面四处带着旋转飞回原位，起步时间随机错开
      const p = clamp01(applyEase(c.ease, (c.localSec - hash01(c.index, 4) * c.inSec * 0.45) / c.inSec))
      const k = 1 - p
      pose.dx = (hash01(c.index, 1) * 2 - 1) * c.width * 0.3 * k
      pose.dy = (hash01(c.index, 2) * 2 - 1) * c.height * 0.18 * k
      pose.rot = (hash01(c.index, 3) * 2 - 1) * 2.2 * k
      pose.sx = 0.5 + 0.5 * p
      pose.sy = pose.sx
      pose.alpha = 0.1 + 0.9 * p
      break
    }
    case 'flyIn':
      // 从右侧逐个冲进来，前倾的斜切随落位回正
      pose.dx = (1 - cp) * c.width * 0.32
      pose.skewX = -(1 - cp) * 0.55
      pose.alpha = clamp01(cp * 1.6)
      break
    case 'jelly': {
      const base = Math.max(0.02, applyEase('back', clamp01(raw * 2.5)))
      const wob = Math.sin(raw * Math.PI * 4) * (1 - raw) * 0.35
      pose.sx = base * (1 + wob)
      pose.sy = base * (1 - wob)
      pose.alpha = clamp01(raw * 5)
      break
    }
    case 'scramble':
      // 没落定的字每 1/20 秒换一个随机字（汉字从字幕自己的字里挑），用强调色显示
      if (raw < 1 && c.ch.trim()) {
        const cjk = c.ch.charCodeAt(0) >= 0x2e80
        const pool = cjk && c.pool.length ? c.pool : SCRAMBLE_POOL
        const step = Math.floor(c.localSec * 20)
        pose.ch = pool[Math.floor(hash01(c.index, step + 11) * pool.length) % pool.length] ?? c.ch
        pose.fill = c.accentColor
        pose.alpha = 0.55 + 0.45 * raw
      }
      break
    case 'randomPop': {
      const start = hash01(c.index, 5) * c.inSec * 0.9
      const r = clamp01((c.localSec - start) / (c.inSec * 0.4))
      if (r <= 0) return null
      pose.sx = 0.3 + 0.7 * applyEase('back', r)
      pose.sy = pose.sx
      pose.alpha = r
      break
    }
    case 'burst': {
      // 从每行中间往两边依次展开
      const half = Math.max(1, c.rowW / 2)
      const off = c.cx - (c.rowStartX + half)
      const d = Math.min(1, Math.abs(off) / half)
      const r = clamp01(applyEase(c.ease, (c.localSec - d * c.inSec * 0.6) / c.inSec))
      if (r <= 0.001) return null
      pose.dx = -off * (1 - r) * 0.85
      pose.sx = 0.4 + 0.6 * r
      pose.sy = pose.sx
      pose.alpha = r
      break
    }
    case 'gather': {
      // 字距从很宽收拢到正常
      const off = c.cx - (c.rowStartX + c.rowW / 2)
      pose.dx = off * (1 - c.inP) * 1.4
      pose.blur = (1 - c.inP) * fs * 0.15
      pose.alpha = 0.1 + 0.9 * c.inP
      break
    }
    case 'riseMask':
      // 每个字从这一行的下沿后面升上来（下沿以下的部分裁掉）
      if (cp < 1) {
        pose.dy = (1 - cp) * c.lineH * 1.05
        pose.clip = [c.y - c.lineH * 2, c.y + fs * (0.56 + c.strokeWidth * 0.5)]
      }
      break
    case 'domino': {
      // 每个字绕自己的底边从左边躺倒的状态立起来
      const e = applyEase('back', raw)
      pose.rot = (-(1 - e) * Math.PI) / 2
      pose.pivotY = fs * 0.5
      pose.alpha = clamp01(raw * 3)
      break
    }
    case 'neonOn': {
      // 灯管点亮：先暗着，到点后按 24Hz 随机闪几下再常亮，点亮那一下带白光
      const on = hash01(c.index, 6) * c.inSec * 1.1
      const win = Math.max(0.12, c.inSec * 0.6)
      const u = (c.localSec - on) / win
      if (u < 0) pose.alpha = 0.12
      else if (u < 1) {
        const lit = hash01(c.index, Math.floor(c.localSec * 24) + 17) < 0.3 + 0.7 * u
        pose.alpha = lit ? 1 : 0.15
        pose.glint = lit ? 0.6 : 0
      } else {
        pose.glint = Math.max(0, 1 - (c.localSec - on - win) / 0.3) * 0.6
      }
      break
    }
    case 'pulse': {
      // 一个放大的「鼓包」从左往右在字上跑过去，每 1.2 秒一轮
      const wave = Math.max(0, Math.sin((c.localSec * TAU) / 1.2 - c.index * 0.45))
      const bump = wave ** 8
      pose.sx = 1 + 0.3 * bump
      pose.sy = pose.sx
      pose.dy = -bump * fs * 0.08
      break
    }
    case 'rainbow':
      pose.fill = `hsl(${((c.index * 32 + c.localSec * 150) % 360).toFixed(1)}, 92%, 62%)`
      break
    case 'shine': {
      // 0.8 秒扫一遍、停 0.4 秒；多行时下面的行稍晚一点（斜着扫）
      const nx = c.rowW > 0 ? (c.cx - c.rowStartX) / c.rowW : 0.5
      const phase = (c.localSec % 1.2) / 0.8
      const s = -0.3 + 1.6 * phase
      const g = Math.max(0, 1 - Math.abs(nx + c.line * 0.08 - s) / 0.16)
      pose.glint = g
      pose.sx = 1 + 0.06 * g
      pose.sy = pose.sx
      break
    }
    case 'jitter': {
      // 手绘「沸腾线」：每 0.1 秒换一组小幅随机位移和倾斜
      const step = Math.floor(c.localSec * 10)
      pose.dx = (hash01(c.index, step * 3 + 1) * 2 - 1) * fs * 0.035
      pose.dy = (hash01(c.index, step * 3 + 2) * 2 - 1) * fs * 0.035
      pose.rot = (hash01(c.index, step * 3 + 3) * 2 - 1) * 0.06
      break
    }
    case 'altSides': {
      // 逐字左右交替：双数字从左边、单数字从右边滑进来；双数字用强调色（「左边的字全蓝、右边全白」那种撞色）
      const dir = c.index % 2 === 0 ? -1 : 1
      pose.dx = dir * (1 - cp) * fs * 1.5
      pose.alpha = clamp01(raw * 2.4)
      pose.blur = (1 - cp) * fs * 0.05
      if (c.index % 2 === 0) pose.fill = c.accentColor
      break
    }
    case 'squeezeIn': {
      // 向内收缩：整行先撑大一圈、字往两边散开，往中间收回时冲过头一点再回弹（全片字幕统一「向内聚拢」时用）
      const p = clamp01(c.localSec / Math.max(0.01, c.inSec))
      const e = applyEase('back', p)
      const off = c.cx - (c.rowStartX + c.rowW / 2)
      const k = 1 + (1 - e) * 0.45
      pose.sx = Math.max(0.02, k)
      pose.sy = pose.sx
      pose.dx = off * (k - 1) * 1.3
      pose.alpha = clamp01(p * 2.5)
      break
    }
    case 'softReveal': {
      // 柔光渐显：一道羽化的亮边从左往右扫过整行，扫到的字由虚到实，亮边上带一点白光
      const p = applyEase('easeOutSine', c.localSec / Math.max(0.01, c.inSec))
      const nx = c.rowW > 0 ? (c.cx - c.rowStartX) / c.rowW : 0.5
      const front = -0.3 + 1.6 * p
      const a = clamp01((front - nx) / 0.25)
      if (a <= 0.001) return null
      pose.alpha = a
      pose.blur = (1 - a) * fs * 0.12
      pose.dx = -(1 - a) * fs * 0.12
      pose.glint = Math.max(0, 1 - Math.abs(front - 0.12 - nx) / 0.12) * 0.45
      break
    }
    case 'tremble': {
      // 放大颤抖：整行从小、半透明冲大再落定，之后一直小幅高频地抖（喊叫、崩溃、被吓到的台词）
      const p = clamp01(c.localSec / Math.max(0.01, c.inSec))
      const k = Math.max(0.02, 0.5 + 0.5 * applyEase('back', p))
      const off = c.cx - (c.rowStartX + c.rowW / 2)
      const step = Math.floor(c.localSec * 24)
      const amp = fs * (0.025 + 0.035 * (1 - p))
      pose.sx = k
      pose.sy = k
      pose.dx = off * (k - 1) + (hash01(c.index, step * 2 + 1) * 2 - 1) * amp
      pose.dy = (hash01(c.index, step * 2 + 2) * 2 - 1) * amp
      pose.alpha = clamp01(p * 2.5)
      break
    }
    case 'popTilt': {
      // 歪头弹出：逐字从 0 弹到略大再回落，单双字一左一右歪着，落定后还留一点歪（网感、可爱）
      if (raw <= 0) return null
      const e = applyEase('back', raw)
      const dir = c.index % 2 === 0 ? -1 : 1
      pose.sx = Math.max(0.02, e)
      pose.sy = pose.sx
      pose.rot = dir * (0.06 + (1 - e) * 0.4)
      pose.dy = -(1 - e) * fs * 0.25
      pose.alpha = clamp01(raw * 3)
      break
    }
    case 'inkBlot': {
      // 墨迹晕开：每个字由一团虚的、略大的墨慢慢收成清楚的字（底下的墨晕在 subtitleScene.ts 里画）
      const s = 1.16 - 0.16 * cp
      pose.sx = s
      pose.sy = s
      pose.blur = (1 - cp) * fs * 0.38
      pose.alpha = clamp01(cp * 1.4)
      break
    }
    case 'doodleUnder':
      // 字轻轻升起，进完场后关键词底下画一条手绘线（线在 subtitleScene.ts 里画）
      pose.dy = (1 - cp) * fs * 0.25
      pose.alpha = cp
      break
    case 'accentPop': {
      // 整句轻轻升起；进完场后关键词弹大一圈、同时换成强调色，弹的那一下带白光
      pose.dy = (1 - cp) * fs * 0.35
      pose.alpha = clamp01(cp * 1.5)
      if (c.accent) {
        const q = clamp01((c.localSec - c.inSec * 0.85) / 0.32)
        const s = 1 + ((c.accentScale ?? 1.3) - 1) * applyEase('back', q)
        pose.sx = s
        pose.sy = s
        pose.fill = q > 0.12 ? c.accentColor : (c.color ?? null)
        if (q > 0 && q < 1) pose.glint = (1 - q) * 0.7
      }
      break
    }
    case 'bigUnder':
      // 正文从下面浮上来；关键词巨字垫在底下（巨字在 subtitleScene.ts 里画）
      pose.dy = (1 - cp) * fs * 0.5
      pose.alpha = cp
      break
    case 'selectHi': {
      // 鼠标拖选：被选中的字变成白字压在选中色上（选中框和指针在 subtitleScene.ts 里画）
      const count = c.accentCount ?? 0
      const rank = count > 0 ? (c.accentRank ?? -1) : c.index
      const cover = subtitleSelectCover(c.inSec, c.localSec, rank, count > 0 ? count : (c.total ?? 0))
      if (cover > 0.5) pose.fill = '#ffffff'
      break
    }
    case 'slotRoll': {
      // 数字（和关键词）像老虎机一样竖着滚，从左到右依次落定；其余字轻轻升起
      const digit = /\d/.test(c.ch)
      if (!digit && !c.accent) {
        pose.dy = (1 - cp) * fs * 0.4
        pose.alpha = cp
        break
      }
      // 从左到右依次落定，整句最多错开 0.5 秒（长句子不会滚太久）
      const settle = c.inSec * 0.45 + 0.35 + (0.5 * c.index) / Math.max(1, (c.total ?? 1) - 1)
      const pad = fs * (0.64 + c.strokeWidth * 0.5)
      pose.clip = [c.y - pad, c.y + pad]
      if (c.localSec < settle) {
        const pool = digit ? DIGIT_POOL : c.pool.length ? c.pool : SCRAMBLE_POOL
        const ph = c.localSec * 16 + hash01(c.index, 9) * 10
        pose.ch = pool[Math.floor(ph) % pool.length] ?? c.ch
        pose.dy = ((ph % 1) - 0.5) * c.lineH * 0.9
        pose.blur = fs * 0.05
        pose.alpha = clamp01(c.localSec / 0.12)
      } else {
        const q = clamp01((c.localSec - settle) / 0.25)
        pose.dy = -(1 - applyEase('back', q)) * fs * 0.6
      }
      break
    }
    case 'streakIn': {
      // 拉丝冲入：字从右边横着拉长冲进来、回弹成正常宽度（身后的拉丝线在 subtitleScene.ts 里画）
      const k = 1 - cp
      pose.dx = k * c.width * 0.2
      pose.sx = 1 + k * 1.6
      pose.sy = Math.max(0.2, 1 - k * 0.3)
      pose.alpha = clamp01(cp * 2)
      pose.blur = k * fs * 0.05
      break
    }
    case 'sidesSlide':
    case 'sidesPop':
    case 'sidesType': {
      // 多层版式 风格 3：一句字幕从中间分开，左半句在头的左边、右半句在头的右边（中间空出 SIDE_GAP 给人头）
      const side = sidesOffset(c)
      pose.dx = side.dx
      pose.sx = side.k
      pose.sy = side.k
      if (anim === 'sidesSlide') {
        // 两半句各自从画面外侧滑进来
        const e = applyEase('easeOut', c.inP)
        pose.dx += side.sign * (1 - e) * c.width * 0.35
        pose.alpha = clamp01(c.inP * 1.6)
        pose.blur = (1 - e) * fs * 0.04
      } else if (anim === 'sidesPop') {
        // 逐字弹出
        const s = Math.max(0.01, applyEase('back', cp))
        pose.sx *= s
        pose.sy *= s
        pose.alpha = clamp01(cp * 2.5)
      } else {
        // 从头两侧往外一个字一个字打出来
        const n = Math.max(1, c.total ?? 1)
        const order = side.rank / Math.max(1, n / 2)
        pose.alpha = c.inP >= order * 0.9 ? 1 : 0
      }
      break
    }
    default:
      break
  }
  return pose
}

/**
 * 逐词高亮：这一刻「正在念」的那个词在字幕里的字符范围 [起, 止)。
 * marks = "字下标:起始秒,…"（相对字幕起点，由配音的词级时间写入）；没有时按字数把整条时长分给各个词
 * （西文按单词分，中文两字一组），手打的字幕也能用。
 */
export function activeWordRange(text: string, marks: string, t: number, total: number): [number, number] | null {
  let list: Array<[number, number]> = marks
    .split(',')
    .map((p) => p.split(':').map(Number) as [number, number])
    .filter(([i, s]) => Number.isInteger(i) && Number.isFinite(s) && i >= 0 && i < text.length)
    .sort((a, b) => a[0] - b[0])
  if (!list.length) {
    const starts = [...text.matchAll(/[\p{Script=Latin}\p{N}'’\-]+|[\u3400-\u9fff]{1,2}/gu)].map((m) => m.index ?? 0)
    if (!starts.length) return null
    const weights = starts.map((s, i) => Math.max(1, (starts[i + 1] ?? text.length) - s))
    const sum = weights.reduce((a, b) => a + b, 0)
    const dur = total > 0 ? total : 2
    let acc = 0
    list = starts.map((s, i) => {
      const at = (dur * acc) / sum
      acc += weights[i] as number
      return [s, at]
    })
  }
  let k = 0
  while (k + 1 < list.length && (list[k + 1] as [number, number])[1] <= t + 1e-3) k += 1
  return [(list[k] as [number, number])[0], k + 1 < list.length ? (list[k + 1] as [number, number])[0] : text.length]
}

/** 头两侧字幕中间空多宽（画宽比例）：竖屏口播里人头大约这么宽 */
export const SIDE_GAP = 0.46

/**
 * 头两侧字幕的位置：以这一行的中心分开，左半往左、右半往右各让出半个 SIDE_GAP；
 * 整行加上空隙放不下时一起缩小（k），两半句都留在画面里。rank = 离中间第几个字（打字机从中间往外打）。
 */
function sidesOffset(c: SubtitleCharInput): { dx: number; k: number; sign: number; rank: number } {
  const center = c.rowStartX + c.rowW / 2
  const o = c.cx - center
  const gap = c.width * SIDE_GAP
  const k = Math.min(1, Math.max(0.35, (c.width * 0.94 - gap) / Math.max(1, c.rowW)))
  const sign = o < 0 ? -1 : 1
  const target = center + o * k + (sign * gap) / 2
  return { dx: target - c.cx, k, sign, rank: Math.round(Math.abs(o) / Math.max(1, c.fontSize)) }
}

const DIGIT_POOL = [...'0123456789']
