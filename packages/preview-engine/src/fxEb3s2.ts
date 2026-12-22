/**
 * 「多层版式」第二种剪辑风格（跟头摇晃 + 人下方叠加）的元件车间：整屏和人头旁边的元件。
 * 叠加区里的内容（素材卡、重点、并列词、数字、对比、清单、金句、提问）在 fxEb3s2Dock.ts。
 *
 * 一条风格 2 的片子 = 这些元件按讲的内容编排出来：
 *   片头 fx-eb3s2-opener → 整条口播挂跟头摇晃 fx-eb3-sway + 画面氛围 fx-eb3s2-look（+ 顶上进度条 fx-eb3s2-progress）
 *   → 开头一个身份条 fx-eb3s2-lower → 讲到什么就在人头下方叠什么（fxEb3s2Dock.ts）、头旁边贴反应 fx-eb3s2-react / 批注 fx-eb3s2-note
 *   → 重点推近 fx-eb3s2-punch（讲完缩回）/ 冲击 fx-eb3s2-hit → 换章节 fx-eb3s2-chapter → … → 片尾 fx-eb3s2-ending。
 *
 * 推近、冲击、章节、片头、片尾会重画整层画面，同一层上它们先画（EB3S2_BASE_IDS），叠加区和贴纸再画在上面。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { rrPath } from './fxZen'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, R, Sel, T, clamp, clamp01, faceRect, frameOf, hash, lerp, sec, setFont, timeOf, type Box, type Ctx } from './fxWgKit'
import { accentOf, arrow, check, eBack, eIn, eInOut, eOut, eSpring, scribbleCircle, sparkle, star, tape, text3d, type Accent } from './fxEb3s1Kit'
import { P2_ACCENT, P2_IN, P2_OUT, TAU, accFill, cursor, drawZoomed, fitFont, glassDark, pill, popK, posed, scaled, speedLines } from './fxEb3s2Kit'
import { EB3S2_DOCK_ASSETS, EB3S2_DOCK_IDS, EB3S2_DOCK_PAINTERS } from './fxEb3s2Dock'

const pipes = (raw: string): string[] => raw.split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)

/** 白描边粗字 + **词** 3D 强调色（整屏大字用）；返回宽 */
function bigWords(ctx: Ctx, raw: string, cx: number, cy: number, size: number, acc: Accent, family = 'sans', maxW = Infinity): number {
  const segs: Array<{ t: string; on: boolean }> = []
  raw.split('**').forEach((s, i) => {
    if (s) segs.push({ t: s, on: i % 2 === 1 })
  })
  setFont(ctx, size, { family, weight: 900 })
  let total = segs.reduce((a, s) => a + ctx.measureText(s.t).width, 0)
  if (total > maxW) {
    size *= maxW / total
    setFont(ctx, size, { family, weight: 900 })
    total = segs.reduce((a, s) => a + ctx.measureText(s.t).width, 0)
  }
  let x = cx - total / 2
  ctx.save()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  // 先整行描一道粗黑边 + 影子，字压在画面上也看得清
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = size * 0.3
  ctx.shadowOffsetY = size * 0.06
  ctx.strokeStyle = '#111111'
  ctx.lineWidth = size * 0.2
  let sx = x
  for (const s of segs) {
    ctx.strokeText(s.t, sx, cy)
    sx += ctx.measureText(s.t).width
  }
  ctx.restore()
  for (const s of segs) {
    const w = (() => {
      setFont(ctx, size, { family, weight: 900 })
      return ctx.measureText(s.t).width
    })()
    if (s.on) text3d(ctx, s.t, x, cy, size, acc, 'left', family, 1.1)
    else {
      setFont(ctx, size, { family, weight: 900 })
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = '#ffffff'
      ctx.fillText(s.t, x, cy)
    }
    x += w
  }
  return total
}

// ── 元件表 ────────────────────────────────────────────────────────────

const FOCUS = (): ReturnType<typeof Sel> =>
  Sel('focus', '往哪推', 'transform', 'face', [
    ['face', '对准脸（默认）'],
    ['center', '画面中心']
  ])

export const EB3S2_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3s2-look',
    name: '风格2·画面氛围（整条口播：暗角 / 画框 / 颗粒 / 漏光 / 字幕底带 / 冷暖，盖住整段）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      { ...P2_ACCENT(), when: [{ key: 'frame', is: ['accent'] }] },
      R('vignette', '暗角', 'look', 0, 1, 0.01, 0.35),
      Sel('frame', '画框', 'look', 'none', [
        ['none', '不要（默认）'],
        ['rim', '白边圆角框（像一张卡片）'],
        ['film', '电影遮幅（上下黑边）'],
        ['round', '只把四角裁圆'],
        ['accent', '强调色细边框']
      ]),
      R('grain', '胶片颗粒', 'look', 0, 1, 0.01, 0.15),
      R('leak', '漏光（一团暖光慢慢飘）', 'look', 0, 1, 0.01, 0),
      R('subBand', '字幕底带（底部压暗一点，字幕更清楚）', 'look', 0, 1, 0.01, 0.35),
      R('warm', '冷暖（负 = 冷，正 = 暖）', 'look', -1, 1, 0.01, 0.1)
    ]
  },
  {
    id: 'fx-eb3s2-punch',
    name: '风格2·重点推近（讲到重点推近到脸，这句讲完自动缩回）',
    category: 'eb3',
    durationFrames: 60,
    params: [
      R('zoom', '推近倍数', 'transform', 1, 1.6, 0.01, 1.12),
      Sel('move', '怎么推', 'anim', 'snap', [
        ['snap', '一下推上去（默认，带一点点回弹）'],
        ['smooth', '平滑推上去'],
        ['creep', '整段慢慢往里推（讲故事、讲情绪）'],
        ['pulse', '推上去马上缩回（一拍）']
      ]),
      B('back', '结尾缩回（关掉 = 硬切回原大小）', 'anim', true),
      FOCUS(),
      B('shake', '推上去那一下轻震', 'anim', false),
      B('flash', '推上去那一下白闪', 'anim', false),
      B('blur', '推上去那一下动感模糊', 'anim', true),
      P2_IN(0.12),
      P2_OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3s2-hit',
    name: '风格2·整屏冲击（最重的一句：画面猛推 + 大字砸下来 + 速度线 / 爆闪 / 错色）',
    category: 'eb3',
    durationFrames: 60,
    params: [
      P2_ACCENT(),
      T('text', '那几个字（**词** 强调）', '快了**九倍**'),
      Sel('variant', '样式', 'look', 'slam', [
        ['slam', '砸字（大字从大砸到位、画面一震，默认）'],
        ['lines', '集中线（漫画速度线往脸上收）'],
        ['burst', '爆闪（强调色光圈一圈圈炸开）'],
        ['glitch', '错色（红蓝错位抖两下）']
      ]),
      R('zoom', '推近倍数', 'transform', 1, 1.6, 0.01, 1.2),
      FOCUS(),
      Sel('pos', '字放哪', 'transform', 'chest', [
        ['chest', '胸前（默认）'],
        ['center', '画面正中'],
        ['top', '头顶上面']
      ]),
      R('textSize', '字号（占短边）', 'look', 0.06, 0.24, 0.002, 0.14),
      P2_IN(0.3),
      P2_OUT(0.2)
    ]
  },
  {
    id: 'fx-eb3s2-chapter',
    name: '风格2·章节转场（换一个话题：斜条扫过 / 推远模糊 / 百叶窗 / 翻牌，露出章节号和标题）',
    category: 'eb3',
    durationFrames: 54,
    params: [
      P2_ACCENT(),
      T('num', '章节号', '02'),
      T('text', '章节标题（**词** 强调）', '怎么**剪**'),
      T('sub', '下面一行小字（空 = 不要）', ''),
      Sel('variant', '样式', 'look', 'band', [
        ['band', '斜条（强调色斜条扫过画面，默认）'],
        ['zoom', '推远模糊（画面往里一冲变糊，字弹出来，再冲回来）'],
        ['blinds', '百叶窗（横条一条条合上再打开）'],
        ['flip', '翻牌（画面翻过去是章节卡，再翻回来）']
      ]),
      P2_IN(0.35),
      P2_OUT(0.35)
    ]
  },
  {
    id: 'fx-eb3s2-opener',
    name: '风格2·片头（砸标题 / 光圈打开 / 搜索框 / 拍立得，2–4 秒进正片）',
    category: 'eb3',
    durationFrames: 84,
    params: [
      P2_ACCENT(),
      Sel('variant', '样式', 'look', 'slam', [
        ['slam', '砸标题（画面先糊着、标题砸下来一震，再清晰进正片，默认）'],
        ['iris', '光圈打开（取景框 + REC，光圈叶片转开露出人，标题落下）'],
        ['search', '搜索框（打出一个问题、点搜索，镜头冲进画面）'],
        ['polaroid', '拍立得（画面缩成一张照片贴在彩色底上，标题胶带，再放大回整屏）']
      ]),
      T('kicker', '小字（栏目 / 期数）', 'VOL.01'),
      T('title', '标题（| 分行，**词** 强调）', '剪辑高手|**9527**'),
      T('sub', '一行小字（搜索框样式就是搜的那句话）', '一个人也能剪出一支团队的片子'),
      P2_OUT(0.5)
    ]
  },
  {
    id: 'fx-eb3s2-ending',
    name: '风格2·片尾（画面缩成上半屏的圆角卡，下面回顾几条 + 关注按钮被鼠标点一下 + 下期见）',
    category: 'eb3',
    durationFrames: 150,
    params: [
      P2_ACCENT(),
      T('title', '标题（**词** 强调）', '下期**见**'),
      T('items', '回顾（| 分隔，0–4 条）', '粗剪|字幕|包装|AI 对话'),
      T('cta', '按钮（| 分隔，第一个是会被点的那个）', '关注|点赞|收藏'),
      T('done', '点完之后第一个按钮上的字', '已关注'),
      sec(R('clickAt', '鼠标点下去的时间（效果条里第几秒，0 = 自动）', 'anim', 0, 10, 0.05, 0)),
      P2_IN(0.6)
    ]
  },
  {
    id: 'fx-eb3s2-lower',
    name: '风格2·身份条（开头介绍自己：名字 + 一句身份，从一侧滑进来）',
    category: 'eb3',
    durationFrames: 105,
    params: [
      P2_ACCENT(),
      T('name', '名字', '剪辑高手9527'),
      T('title', '身份 / 一句话', 'AI 剪辑助手 · 口播专精'),
      Sel('variant', '样式', 'look', 'bar', [
        ['bar', '强调色竖条 + 白字（默认）'],
        ['glass', '深色玻璃卡'],
        ['tag', '两个胶囊标签（名字强调色、身份白色）']
      ]),
      Sel('side', '放哪边', 'transform', 'auto', [
        ['auto', '自动（人空着的那边）'],
        ['left', '左边'],
        ['right', '右边']
      ]),
      R('y', '纵向位置（占画面高）', 'transform', 0.3, 0.85, 0.005, 0.72),
      P2_IN(0.5),
      P2_OUT(0.3)
    ]
  },
  {
    id: 'fx-eb3s2-progress',
    name: '风格2·进度条（整条片子顶上一条细进度条 + 章节刻度，当前章节名跟着走）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      P2_ACCENT(),
      T('chapters', '章节名（| 分隔）', '开场|粗剪|字幕|包装|结尾'),
      T('times', '每个章节开始的秒数（逗号分隔，效果条里第几秒；空 = 平均分）', ''),
      Sel('pos', '放哪', 'transform', 'top', [
        ['top', '顶上（默认）'],
        ['bottom', '最底下']
      ]),
      Sel('style', '样式', 'look', 'bar', [
        ['bar', '细进度条 + 章节刻度（默认）'],
        ['segments', '分段（每个章节一段，讲完的填满）']
      ]),
      B('label', '当前章节名小标签', 'look', true)
    ]
  },
  {
    id: 'fx-eb3s2-react',
    name: '风格2·反应贴（人头旁边弹一个：感叹号 / 问号 / 爱心 / 火 / 汗 / 灯泡 / 点赞 / 生气 / 晕 / 闪光 / 字）',
    category: 'eb3',
    durationFrames: 45,
    params: [
      { ...P2_ACCENT(), when: [{ key: 'kind', is: ['question', 'like'] }] },
      Sel('kind', '贴什么', 'look', 'exclaim', [
        ['exclaim', '感叹号（震惊、重点）'],
        ['question', '问号（疑惑）'],
        ['heart', '爱心（喜欢，一串往上飘）'],
        ['fire', '火（厉害、火爆）'],
        ['sweat', '汗珠（尴尬、无语）'],
        ['bulb', '灯泡（想到了、灵感）'],
        ['like', '点赞（大拇指）'],
        ['anger', '生气（漫画青筋）'],
        ['dizzy', '晕（头顶转圈星星）'],
        ['sparkle', '闪光（一圈 ✦）'],
        ['text', '一个字 / 词（例：哇 / 哈哈哈 / 绝）']
      ]),
      { ...T('text', '字（贴字时用）', '哇'), when: [{ key: 'kind', is: ['text'] }] },
      Sel('side', '放哪边', 'transform', 'auto', [
        ['auto', '自动（头旁边空的那边）'],
        ['left', '头左上'],
        ['right', '头右上'],
        ['top', '头顶']
      ]),
      R('size', '大小（脸宽的几倍）', 'transform', 0.3, 2, 0.01, 0.7),
      P2_IN(0.3),
      P2_OUT(0.2)
    ]
  },
  {
    id: 'fx-eb3s2-note',
    name: '风格2·头旁批注（手写一句话 + 手绘箭头指着人，可以顺手圈一下头）',
    category: 'eb3',
    durationFrames: 75,
    params: [
      { ...P2_ACCENT(), when: [{ key: 'color', is: ['accent'] }] },
      T('text', '批注（短，4–8 个字）', '就是我！'),
      Sel('side', '写在哪边', 'transform', 'auto', [
        ['auto', '自动（人空着的那边）'],
        ['left', '左边'],
        ['right', '右边']
      ]),
      B('circle', '顺手圈一下头', 'look', false),
      Sel('color', '笔的颜色', 'look', 'white', [
        ['white', '白（默认）'],
        ['accent', '强调色'],
        ['yellow', '荧光黄']
      ]),
      P2_IN(0.5),
      P2_OUT(0.25)
    ]
  },
  ...EB3S2_DOCK_ASSETS
]

export const EB3S2_IDS: ReadonlySet<string> = new Set(EB3S2_EFFECT_ASSETS.map((d) => d.id))
/**
 * 会重画整层画面的元件（推近 / 冲击 / 章节 / 片头 / 片尾）：同一层上先画它们，再画氛围，最后画叠加区和贴纸。
 * 数越小越先画（见 effects.ts eb3BaseFirst）。
 */
export const EB3S2_ORDER: Readonly<Record<string, number>> = {
  'fx-eb3s2-punch': 1,
  'fx-eb3s2-hit': 2,
  'fx-eb3s2-opener': 3,
  'fx-eb3s2-chapter': 3,
  'fx-eb3s2-ending': 3,
  'fx-eb3s2-look': 4
}

const faceCenter = (face: Box, W: number, H: number, v: MotionValues): [number, number] =>
  wstr(v, 'focus', 'face') === 'face' ? [face.x + face.w / 2, face.y + face.h * 0.55] : [W / 2, H / 2]

// ── 画面氛围 ──────────────────────────────────────────────────────────

let grainTile: HTMLCanvasElement | null = null
function grainCanvas(): HTMLCanvasElement | null {
  if (grainTile || typeof document === 'undefined') return grainTile
  const c = document.createElement('canvas')
  c.width = 160
  c.height = 160
  const g = c.getContext('2d')
  if (!g) return null
  const img = g.createImageData(160, 160)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = Math.floor(hash(i * 0.731) * 255)
    img.data[i] = n
    img.data[i + 1] = n
    img.data[i + 2] = n
    img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  grainTile = c
  return c
}

const paintLook: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const acc = accentOf(v)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const warm = clamp(wnum(v, 'warm', 0.1), -1, 1)
  if (Math.abs(warm) > 0.01) {
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    ctx.globalAlpha = Math.abs(warm) * 0.35
    ctx.fillStyle = warm > 0 ? '#ff9a3c' : '#3c8cff'
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
  const leak = clamp01(wnum(v, 'leak', 0))
  if (leak > 0.01) {
    const lx = W * (0.75 + Math.sin(t * 0.37) * 0.25)
    const ly = H * (0.18 + Math.cos(t * 0.29) * 0.12)
    const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, S * 0.9)
    g.addColorStop(0, 'rgba(255,170,90,0.9)')
    g.addColorStop(0.4, 'rgba(255,90,120,0.35)')
    g.addColorStop(1, 'rgba(255,90,120,0)')
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = leak * 0.45
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
  }
  const band = clamp01(wnum(v, 'subBand', 0.35))
  if (band > 0.01) {
    const g = ctx.createLinearGradient(0, H * 0.7, 0, H)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, `rgba(0,0,0,${0.55 * band})`)
    ctx.fillStyle = g
    ctx.fillRect(0, H * 0.7, W, H * 0.3)
  }
  const vig = clamp01(wnum(v, 'vignette', 0.35))
  if (vig > 0.01) {
    const g = ctx.createRadialGradient(W / 2, H * 0.45, S * 0.35, W / 2, H * 0.45, Math.hypot(W, H) * 0.62)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(1, `rgba(0,0,0,${0.62 * vig})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  const grain = clamp01(wnum(v, 'grain', 0.15))
  const tile = grain > 0.01 ? grainCanvas() : null
  if (tile) {
    const pat = ctx.createPattern(tile, 'repeat')
    if (pat) {
      ctx.save()
      ctx.globalCompositeOperation = 'overlay'
      ctx.globalAlpha = grain * 0.22
      const off = Math.floor(hash(Math.floor(t * 24)) * 160)
      ctx.translate(-off, -((off * 7) % 160))
      ctx.fillStyle = pat
      ctx.fillRect(0, 0, W + 160, H + 160)
      ctx.restore()
    }
  }
  const frame = wstr(v, 'frame', 'none')
  if (frame === 'rim' || frame === 'round' || frame === 'accent') {
    const inset = frame === 'rim' ? S * 0.03 : frame === 'accent' ? S * 0.018 : 0
    const r = S * (frame === 'round' ? 0.06 : 0.05)
    const p = new Path2D()
    p.rect(0, 0, W, H)
    p.addPath(rrPath(inset, inset, W - inset * 2, H - inset * 2, r))
    if (frame === 'round') {
      // 四角涂黑（导出的底就是黑的；挖成透明在合成里看不出来）
      ctx.fillStyle = '#000000'
      ctx.fill(p, 'evenodd')
    } else {
      ctx.fillStyle = frame === 'rim' ? '#f6f6f9' : '#0d0e12'
      ctx.fill(p, 'evenodd')
      if (frame === 'accent') {
        ctx.strokeStyle = acc.solid
        ctx.lineWidth = Math.max(2, S * 0.005)
        ctx.stroke(rrPath(inset, inset, W - inset * 2, H - inset * 2, r))
      } else {
        ctx.strokeStyle = 'rgba(0,0,0,0.12)'
        ctx.lineWidth = Math.max(1, S * 0.002)
        ctx.stroke(rrPath(inset, inset, W - inset * 2, H - inset * 2, r))
      }
    }
  } else if (frame === 'film') {
    const bar = H * 0.06
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, W, bar)
    ctx.fillRect(0, H - bar, W, bar)
  }
  ctx.restore()
}

// ── 推近 ──────────────────────────────────────────────────────────────

const paintPunch: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 2)
  const snap = tools.snapshot('eb3s2-punch', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const zoomTo = clamp(wnum(v, 'zoom', 1.12), 1, 2)
  const move = wstr(v, 'move', 'snap')
  const inSec = Math.max(0.04, clamp(wnum(v, 'inSec', 0.12), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.35), 0, 2)
  let k: number
  if (move === 'smooth') k = eOut(t / Math.max(0.25, inSec))
  else if (move === 'creep') k = eInOut(t / dur)
  else if (move === 'pulse') k = Math.min(eOut(t / inSec), eInOut((dur - t) / Math.max(0.1, dur - inSec)))
  else k = eBack(t / inSec, 0.9)
  if (boolParam(v, 'back', true) && move !== 'pulse' && outSec > 0.01) k *= eInOut((dur - t) / outSec)
  const z = lerp(1, zoomTo, k)
  const [fx, fy] = faceCenter(face, W, H, v)
  const shake = boolParam(v, 'shake', false) ? Math.exp(-t * 14) * S * 0.008 : 0
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const blur = boolParam(v, 'blur', true) && move === 'snap' && t < inSec * 1.5
  if (blur) {
    // 动感模糊：往推近方向拖两层淡影
    const zs = [lerp(1, zoomTo, k * 0.86), lerp(1, zoomTo, k * 0.93)]
    zs.forEach((zz, i) => {
      ctx.globalAlpha = 0.25 + i * 0.15
      drawZoomed(ctx, snap, W, H, zz, fx, fy)
    })
    ctx.globalAlpha = 0.7
  }
  drawZoomed(ctx, snap, W, H, z, fx, fy, Math.sin(t * 90) * shake, Math.cos(t * 77) * shake)
  ctx.globalAlpha = 1
  if (boolParam(v, 'flash', false) && t < 0.12) {
    ctx.globalAlpha = (1 - t / 0.12) * 0.7
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, W, H)
  }
  ctx.restore()
}

// ── 整屏冲击 ──────────────────────────────────────────────────────────

const paintHit: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.2, item.duration ?? 2)
  const snap = tools.snapshot('eb3s2-hit', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const acc = accentOf(v)
  const variant = wstr(v, 'variant', 'slam')
  const zoomTo = clamp(wnum(v, 'zoom', 1.2), 1, 2)
  const inSec = Math.max(0.12, clamp(wnum(v, 'inSec', 0.3), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.2), 0, 1.5)
  const fade = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  const [fx, fy] = faceCenter(face, W, H, v)
  const k = eBack(t / 0.12, 0.8) * eInOut((dur - t) / Math.max(0.05, outSec))
  const z = lerp(1, zoomTo, k)
  const shake = Math.exp(-Math.max(0, t - inSec * 0.55) * 12) * S * 0.012 * (t > inSec * 0.55 ? 1 : 0.3)
  const dx = Math.sin(t * 95) * shake
  const dy = Math.cos(t * 81) * shake
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  if (variant === 'glitch' && t < 0.5 && Math.floor(t * 20) % 3 !== 2) {
    // 红蓝错位：两份色板左右错开叠一下
    const off = S * 0.012 * (1 - t / 0.5)
    drawZoomed(ctx, snap, W, H, z, fx, fy, dx, dy)
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = 0.55
    ctx.filter = 'sepia(1) saturate(6) hue-rotate(-50deg)'
    drawZoomed(ctx, snap, W, H, z, fx, fy, dx - off, dy)
    ctx.filter = 'sepia(1) saturate(6) hue-rotate(160deg)'
    drawZoomed(ctx, snap, W, H, z, fx, fy, dx + off, dy)
    ctx.restore()
    // 几道横向撕裂
    for (let i = 0; i < 4; i += 1) {
      const sy = hash(Math.floor(t * 30) + i * 7) * H
      const sh = H * 0.02 * (0.5 + hash(i * 3.1))
      ctx.drawImage(work, 0, sy, W, sh, (hash(i + Math.floor(t * 30)) - 0.5) * S * 0.05, sy, W, sh)
    }
  } else drawZoomed(ctx, snap, W, H, z, fx, fy, dx, dy)
  ctx.globalAlpha = fade
  if (variant === 'lines') {
    const p = eOut(t / 0.25)
    const r0 = lerp(S * 1.2, S * 0.38, p)
    ctx.save()
    const g = ctx.createRadialGradient(fx, fy, S * 0.3, fx, fy, Math.hypot(W, H) * 0.6)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(1, 'rgba(255,255,255,0.4)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
    speedLines(ctx, fx, fy, r0, Math.hypot(W, H), 70, Math.floor(t * 12), 'rgba(255,255,255,0.9)', S * 0.004)
  } else if (variant === 'burst') {
    for (let i = 0; i < 3; i += 1) {
      const p = clamp01((t - i * 0.08) / 0.5)
      if (p <= 0 || p >= 1) continue
      ctx.save()
      ctx.globalAlpha = fade * (1 - p) * 0.8
      ctx.strokeStyle = i === 1 ? '#ffffff' : acc.hi
      ctx.lineWidth = S * 0.03 * (1 - p)
      ctx.beginPath()
      ctx.arc(fx, fy, S * (0.15 + p * 0.9), 0, TAU)
      ctx.stroke()
      ctx.restore()
    }
    if (t < 0.1) {
      ctx.save()
      ctx.globalAlpha = (1 - t / 0.1) * 0.55
      ctx.fillStyle = acc.hi
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }
  }
  const text = wstr(v, 'text', '').trim()
  if (text) {
    const size = clamp(wnum(v, 'textSize', 0.14), 0.04, 0.3) * S
    const pos = wstr(v, 'pos', 'chest')
    const faceB = fy + (face.h * 0.45 + size * 0.9) * z
    const cy = pos === 'top' ? clamp(face.y - size * 0.8, size, H * 0.4) : pos === 'center' ? H * 0.5 : clamp(faceB, H * 0.32, H * 0.76)
    const sk = clamp01(t / (inSec * 0.55))
    const s = lerp(2.2, 1, eIn(sk)) * (sk >= 1 ? 1 + 0.05 * Math.exp(-(t - inSec * 0.55) * 14) * Math.cos((t - inSec * 0.55) * 60) : 1)
    ctx.save()
    ctx.globalAlpha = fade * clamp01(sk * 3)
    posed(ctx, W / 2, cy, -0.03, s, () => bigWords(ctx, text, W / 2, cy, size, acc, 'sans', W * 0.9))
    ctx.restore()
  }
  ctx.restore()
}

// ── 章节转场 ──────────────────────────────────────────────────────────

/** 章节号 + 标题 + 小字，竖直居中于 cy */
function chapterText(ctx: Ctx, v: MotionValues, cx: number, cy: number, S: number, W: number, acc: Accent, k: number, dark: boolean): void {
  if (k <= 0.001) return
  const num = wstr(v, 'num', '').trim()
  const text = wstr(v, 'text', '').trim()
  const sub = wstr(v, 'sub', '').trim()
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 1.5)
  const ns = S * 0.2
  let y = cy - (sub ? S * 0.06 : S * 0.03)
  if (num) {
    scaled(ctx, cx, y - ns * 0.45, clamp(eBack(k, 1.4), 0, 1.1), () => {
      setFont(ctx, ns, { family: 'unbounded', weight: 900 })
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = Math.max(2, ns * 0.03)
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.9)' : acc.solid
      ctx.strokeText(num, cx, y - ns * 0.45)
    })
    y += ns * 0.28
  }
  if (text) bigWords(ctx, text, cx, y, S * 0.1 * clamp(eOut(k * 1.2), 0.5, 1), acc, 'sans', W * 0.86)
  if (sub) {
    setFont(ctx, S * 0.036, { family: 'sans', weight: 700 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(255,255,255,0.88)'
    ctx.fillText(sub, cx, y + S * 0.1, W * 0.84)
  }
  ctx.restore()
}

const paintChapter: Eb3Painter = (work, ctx, _box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.4, item.duration ?? 1.8)
  const acc = accentOf(v)
  const variant = wstr(v, 'variant', 'band')
  const inSec = Math.max(0.15, clamp(wnum(v, 'inSec', 0.35), 0, 2))
  const outSec = Math.max(0.15, clamp(wnum(v, 'outSec', 0.35), 0, 2))
  const a = clamp01(t / inSec)
  const b = clamp01((dur - t) / outSec)
  const k = Math.min(eOut(a), eInOut(b))
  const snap = variant === 'zoom' || variant === 'flip' ? tools.snapshot('eb3s2-chapter', work) : null
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (variant === 'zoom' && snap) {
    ctx.clearRect(0, 0, W, H)
    const blur = S * 0.02 * k
    ctx.filter = blur > 0.5 ? `blur(${blur.toFixed(1)}px)` : 'none'
    drawZoomed(ctx, snap, W, H, 1 + k * 0.35, W / 2, H / 2)
    ctx.filter = 'none'
    ctx.fillStyle = `rgba(8,10,16,${0.55 * k})`
    ctx.fillRect(0, 0, W, H)
    chapterText(ctx, v, W / 2, H * 0.45, S, W, acc, k, true)
  } else if (variant === 'flip' && snap) {
    // 前半：画面翻过去；中间：章节卡；后半：翻回画面
    const total = dur
    const p = t / total
    const flipIn = clamp01(t / inSec)
    const flipOut = clamp01((t - (total - outSec)) / outSec)
    ctx.clearRect(0, 0, W, H)
    ctx.fillStyle = '#0d0e12'
    ctx.fillRect(0, 0, W, H)
    const showCard = flipIn >= 0.5 && flipOut < 0.5
    const sx = showCard ? Math.abs(Math.cos((flipOut > 0 ? flipOut : 1 - flipIn) * Math.PI)) : Math.abs(Math.cos((flipIn < 0.5 ? flipIn : flipOut) * Math.PI))
    ctx.save()
    ctx.translate(W / 2, H / 2)
    ctx.scale(Math.max(0.01, sx), 1 - (1 - sx) * 0.08)
    ctx.translate(-W / 2, -H / 2)
    if (showCard) {
      ctx.fillStyle = accFill(ctx, acc, 0, H)
      ctx.fill(rrPath(0, 0, W, H, S * 0.05 * (1 - sx)))
      chapterText(ctx, v, W / 2, H * 0.47, S, W, acc, clamp01((p - 0.2) * 4), true)
    } else ctx.drawImage(snap, 0, 0)
    ctx.restore()
  } else if (variant === 'blinds') {
    const n = 9
    const slat = H / n
    ctx.fillStyle = '#0d0e12'
    for (let i = 0; i < n; i += 1) {
      const d = i * 0.025
      const kk = Math.min(eOut(clamp01((t - d) / inSec)), eInOut(clamp01((dur - t - (n - 1 - i) * 0.02) / outSec)))
      const h = slat * kk
      ctx.fillStyle = i % 2 ? '#14161d' : '#0d0e12'
      ctx.fillRect(0, i * slat + (slat - h) / 2, W, h + 1)
    }
    ctx.fillStyle = acc.solid
    ctx.fillRect(W * 0.1, H * 0.62, W * 0.8 * k, Math.max(3, S * 0.006))
    chapterText(ctx, v, W / 2, H * 0.45, S, W, acc, clamp01((t - inSec * 0.8) / 0.3) * eInOut(b), true)
  } else {
    // 斜条：强调色宽条从左下扫进来、停住压暗画面，结尾往右上扫走
    ctx.fillStyle = `rgba(6,8,14,${0.45 * k})`
    ctx.fillRect(0, 0, W, H)
    const bandH = S * 0.42
    const ang = -0.18
    const enter = eOut(a)
    const leave = 1 - eInOut(b)
    // 条长 1.3 个画宽（斜着刚好盖满），从左边画外整条扫进来、结尾往右扫出去
    const L = W * 1.3
    const off = (1 - enter) * -W * 1.4 + leave * W * 1.4
    ctx.save()
    ctx.translate(W / 2 + off, H * 0.46)
    ctx.rotate(ang)
    ctx.fillStyle = accFill(ctx, acc, -bandH / 2, bandH / 2)
    ctx.fillRect(-L / 2, -bandH / 2, L, bandH)
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.fillRect(-L / 2, -bandH / 2 - S * 0.012, L, S * 0.008)
    ctx.fillRect(-L / 2, bandH / 2 + S * 0.004, L, S * 0.008)
    ctx.rotate(-ang)
    ctx.restore()
    ctx.save()
    ctx.translate(off * 0.6, 0)
    chapterText(ctx, v, W / 2, H * 0.46, S, W, acc, clamp01((t - inSec * 0.5) / 0.3) * eInOut(b), true)
    ctx.restore()
  }
  ctx.restore()
}

// ── 片头 ──────────────────────────────────────────────────────────────

function titleLines(ctx: Ctx, raw: string, cx: number, cy: number, size: number, acc: Accent, W: number, k: number, stagger = 0.12): [number, number] {
  const lines = raw.split('|').map((s) => s.trim()).filter(Boolean).slice(0, 3)
  const lh = size * 1.18
  const top = cy - (lines.length * lh) / 2
  lines.forEach((line, i) => {
    const kk = clamp01(k - i * stagger)
    if (kk <= 0) return
    const s = lerp(1.9, 1, eIn(clamp01(kk / 0.6))) * (kk >= 0.6 ? 1 + 0.04 * Math.exp(-(kk - 0.6) * 12) * Math.cos((kk - 0.6) * 40) : 1)
    ctx.save()
    ctx.globalAlpha *= clamp01(kk * 4)
    posed(ctx, cx, top + lh * (i + 0.5), 0, s, () => bigWords(ctx, line, cx, top + lh * (i + 0.5), size, acc, 'sans', W * 0.88))
    ctx.restore()
  })
  return [top, top + lines.length * lh]
}

const paintOpener: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.8, item.duration ?? 2.8)
  const snap = tools.snapshot('eb3s2-opener', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const acc = accentOf(v)
  const variant = wstr(v, 'variant', 'slam')
  const outSec = Math.max(0.2, clamp(wnum(v, 'outSec', 0.5), 0, 2))
  const out = eInOut(clamp01((t - (dur - outSec)) / outSec))
  const title = wstr(v, 'title', '').trim()
  const kicker = wstr(v, 'kicker', '').trim()
  const sub = wstr(v, 'sub', '').trim()
  const size = S * (variant === 'slam' ? 0.15 : 0.12)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  if (variant === 'iris') {
    // 取景框 + REC，光圈叶片转开
    drawZoomed(ctx, snap, W, H, lerp(1.08, 1, eOut(t / dur)), W / 2, face.y + face.h / 2)
    const open = eInOut(clamp01((t - 0.25) / 0.8))
    if (open < 1) {
      const R0 = Math.hypot(W, H) * 0.6
      const r = lerp(0, R0, open)
      ctx.save()
      ctx.fillStyle = '#0b0c10'
      const p = new Path2D()
      p.rect(0, 0, W, H)
      const n = 6
      const rot = open * 1.2
      const cx = W / 2
      const cy = face.y + face.h * 0.6
      for (let i = 0; i <= n; i += 1) {
        const ang = rot + (i / n) * TAU
        const x = cx + Math.cos(ang) * r
        const y = cy + Math.sin(ang) * r
        if (i === 0) p.moveTo(x, y)
        else p.lineTo(x, y)
      }
      p.closePath()
      ctx.fill(p, 'evenodd')
      // 叶片缝
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'
      ctx.lineWidth = Math.max(1, S * 0.002)
      for (let i = 0; i < n; i += 1) {
        const ang = rot + (i / n) * TAU
        ctx.beginPath()
        ctx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r)
        ctx.lineTo(cx + Math.cos(ang + 0.9) * R0 * 1.4, cy + Math.sin(ang + 0.9) * R0 * 1.4)
        ctx.stroke()
      }
      ctx.restore()
    }
    const vf = 1 - out
    if (vf > 0.01) {
      ctx.save()
      ctx.globalAlpha = vf
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = Math.max(2, S * 0.005)
      const m = S * 0.05
      const L = S * 0.07
        ;[
          [m, m, 1, 1],
          [W - m, m, -1, 1],
          [m, H - m, 1, -1],
          [W - m, H - m, -1, -1]
        ].forEach(([x, y, sx, sy]) => {
          ctx.beginPath()
          ctx.moveTo(x, y + L * sy)
          ctx.lineTo(x, y)
          ctx.lineTo(x + L * sx, y)
          ctx.stroke()
        })
      if (Math.floor(t * 2.5) % 2 === 0) {
        ctx.fillStyle = '#ff3b3b'
        ctx.beginPath()
        ctx.arc(m + S * 0.03, m + S * 0.04, S * 0.012, 0, TAU)
        ctx.fill()
      }
      setFont(ctx, S * 0.026, { family: 'unbounded', weight: 800 })
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText('REC', m + S * 0.055, m + S * 0.041)
      const sec2 = Math.floor(t)
      const fr = Math.floor((t % 1) * 30)
      ctx.textAlign = 'right'
      ctx.fillText(`00:00:${String(sec2).padStart(2, '0')}:${String(fr).padStart(2, '0')}`, W - m - S * 0.02, m + S * 0.041)
      ctx.restore()
    }
    const tk = clamp01((t - 0.75) / 0.6)
    if (title && tk > 0) {
      ctx.save()
      ctx.globalAlpha = 1 - out
      ctx.translate(0, -out * S * 0.1)
      const [, bottom] = titleLines(ctx, title, W / 2, clamp(face.y - size * 1.2, size * 1.4, H * 0.3), size * 0.9, acc, W, tk)
      if (sub) {
        setFont(ctx, S * 0.034, { family: 'sans', weight: 700 })
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        ctx.globalAlpha *= clamp01((tk - 0.5) * 3)
        ctx.fillText(sub, W / 2, bottom + S * 0.04, W * 0.86)
      }
      ctx.restore()
    }
  } else if (variant === 'search') {
    // 搜索框：打字 → 点搜索 → 冲进画面
    const typeEnd = 0.3 + Array.from(sub || title).length * 0.07
    const press = typeEnd + 0.25
    const dive = eInOut(clamp01((t - press - 0.15) / 0.55))
    ctx.fillStyle = '#f3f4f8'
    ctx.fillRect(0, 0, W, H)
    const cardW = W * lerp(0.55, 1, dive)
    const cardH = H * lerp(0.38, 1, dive)
    const cy0 = lerp(H * 0.64, H / 2, dive)
    ctx.save()
    ctx.shadowColor = 'rgba(20,20,40,0.25)'
    ctx.shadowBlur = S * 0.04 * (1 - dive)
    ctx.beginPath()
    ctx.fill(rrPath(W / 2 - cardW / 2, cy0 - cardH / 2, cardW, cardH, S * 0.04 * (1 - dive)))
    ctx.restore()
    ctx.save()
    ctx.clip(rrPath(W / 2 - cardW / 2, cy0 - cardH / 2, cardW, cardH, S * 0.04 * (1 - dive)))
    ctx.drawImage(snap, W / 2 - W / 2, cy0 - H / 2, W, H)
    ctx.restore()
    const barA = 1 - dive
    if (barA > 0.01) {
      const q = sub || title.replace(/\*\*|\|/g, '')
      const shown = Array.from(q).slice(0, Math.floor(clamp01((t - 0.3) / Math.max(0.1, typeEnd - 0.3)) * Array.from(q).length)).join('')
      const bw = W * 0.86
      const bh = S * 0.1
      const by = lerp(H * 0.26, -bh * 2, dive)
      ctx.save()
      ctx.globalAlpha = barA
      ctx.shadowColor = 'rgba(20,20,40,0.18)'
      ctx.shadowBlur = S * 0.03
      ctx.fillStyle = '#ffffff'
      ctx.fill(rrPath(W / 2 - bw / 2, by - bh / 2, bw, bh, bh / 2))
      ctx.shadowColor = 'transparent'
      ctx.strokeStyle = acc.solid
      ctx.lineWidth = Math.max(2, S * 0.005)
      ctx.stroke(rrPath(W / 2 - bw / 2, by - bh / 2, bw, bh, bh / 2))
      // 放大镜
      ctx.strokeStyle = '#8b8fa0'
      ctx.lineWidth = Math.max(2, bh * 0.06)
      ctx.beginPath()
      ctx.arc(W / 2 - bw / 2 + bh * 0.5, by - bh * 0.04, bh * 0.15, 0, TAU)
      ctx.moveTo(W / 2 - bw / 2 + bh * 0.61, by + bh * 0.08)
      ctx.lineTo(W / 2 - bw / 2 + bh * 0.72, by + bh * 0.19)
      ctx.stroke()
      const fs = fitFont(ctx, q, bh * 0.36, bw - bh * 2.6, 'sans', 700)
      setFont(ctx, fs, { family: 'sans', weight: 700 })
      ctx.fillStyle = '#1b1d26'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.fillText(shown, W / 2 - bw / 2 + bh * 0.9, by + fs * 0.04)
      if (t < typeEnd + 0.1 && Math.floor(t * 3) % 2 === 0) ctx.fillRect(W / 2 - bw / 2 + bh * 0.9 + ctx.measureText(shown).width + 3, by - fs * 0.55, Math.max(2, fs * 0.08), fs * 1.1)
      // 搜索按钮（按一下）
      const bx = W / 2 + bw / 2 - bh * 0.95
      const pr = t > press && t < press + 0.15 ? 0.9 : 1
      scaled(ctx, bx, by, pr, () => pill(ctx, '搜索', bx, by, bh * 0.28, 'accent', acc))
      if (t > typeEnd - 0.2 && t < press + 0.4) cursor(ctx, bx + bh * 0.1, by + bh * 0.05, S * 0.05, t > press && t < press + 0.15 ? 1 : 0)
      ctx.restore()
    }
    if (dive > 0.5 && title) {
      ctx.save()
      ctx.globalAlpha = 1 - out
      titleLines(ctx, title, W / 2, clamp(face.y - size, size * 1.4, H * 0.3), size * 0.85, acc, W, clamp01((dive - 0.5) * 2.5))
      ctx.restore()
    }
  } else if (variant === 'polaroid') {
    const back = eInOut(clamp01((t - (dur - outSec - 0.15)) / (outSec + 0.15)))
    ctx.fillStyle = accFill(ctx, acc, 0, H)
    ctx.fillRect(0, 0, W, H)
    // 斜纹底
    ctx.save()
    ctx.globalAlpha = 0.12
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = S * 0.02
    for (let x = -H; x < W + H; x += S * 0.08) {
      ctx.beginPath()
      ctx.moveTo(x + ((t * S * 0.05) % (S * 0.08)), 0)
      ctx.lineTo(x - H + ((t * S * 0.05) % (S * 0.08)), H)
      ctx.stroke()
    }
    ctx.restore()
    const drop = eSpring(clamp01(t / 0.7), 6)
    const pw = lerp(W * 0.66, W * 1.08, back)
    const ph = lerp(H * 0.48, H * 1.08, back)
    const pcx = W / 2
    const pcy = lerp(H * 0.58, H / 2, back) - (1 - clamp01(drop)) * H * 0.6
    const rot = lerp(-0.06, 0, back)
    posed(ctx, pcx, pcy, rot, 1, () => {
      const pad = pw * 0.05 * (1 - back)
      ctx.save()
      ctx.shadowColor = 'rgba(0,0,0,0.35)'
      ctx.shadowBlur = S * 0.04
      ctx.fillStyle = '#fdfdfb'
      ctx.fillRect(pcx - pw / 2, pcy - ph / 2, pw, ph)
      ctx.restore()
      ctx.save()
      ctx.beginPath()
      ctx.rect(pcx - pw / 2 + pad, pcy - ph / 2 + pad, pw - pad * 2, ph - pad * 2 - pad * 2.2)
      ctx.clip()
      ctx.drawImage(snap, pcx - W / 2, pcy - H / 2 - pad * 1.1, W, H)
      ctx.restore()
      if (back < 0.3) {
        tape(ctx, pcx - pw * 0.36, pcy - ph / 2, S * 0.13, S * 0.04, -0.6)
        tape(ctx, pcx + pw * 0.36, pcy - ph / 2, S * 0.13, S * 0.04, 0.6)
      }
    })
    if (title && back < 0.99) {
      ctx.save()
      ctx.globalAlpha = 1 - back
      titleLines(ctx, title, W / 2, H * 0.17, size, acc, W, clamp01((t - 0.45) / 0.5))
      if (kicker) {
        ctx.globalAlpha *= clamp01((t - 0.3) * 3)
        pill(ctx, kicker, W / 2, H * 0.06, S * 0.03, 'light', acc, 'unbounded')
      }
      ctx.restore()
    }
  } else {
    // slam：画面先糊、放大、压暗；标题砸下来一震；结尾标题往上飞走，画面变清晰回到原大小
    const clear = out
    const blur = S * 0.018 * (1 - clear)
    ctx.filter = blur > 0.5 ? `blur(${blur.toFixed(1)}px)` : 'none'
    drawZoomed(ctx, snap, W, H, lerp(1.22, 1, eOut(clear)), W / 2, face.y + face.h / 2)
    ctx.filter = 'none'
    ctx.fillStyle = `rgba(6,8,14,${0.5 * (1 - clear)})`
    ctx.fillRect(0, 0, W, H)
    const tk = clamp01((t - 0.35) / 0.55)
    if (title) {
      ctx.save()
      ctx.globalAlpha = 1 - clear
      ctx.translate(0, -clear * H * 0.25)
      const [top, bottom] = titleLines(ctx, title, W / 2, H * 0.42, size, acc, W, tk, 0.2)
      if (kicker) {
        const kk = clamp01((t - 0.1) / 0.3)
        ctx.globalAlpha *= kk
        pill(ctx, kicker, W / 2, top - S * 0.05, S * 0.03, 'accent', acc, 'unbounded')
      }
      if (sub) {
        const sk = clamp01((t - 1) / 0.4)
        const shown = Array.from(sub).slice(0, Math.floor(sk * Array.from(sub).length)).join('')
        setFont(ctx, S * 0.036, { family: 'sans', weight: 700 })
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(shown, W / 2, bottom + S * 0.05, W * 0.86)
      }
      ctx.restore()
    }
    // 砸到位那一下：画面震 + 一圈白线
    const hitT = t - 0.35 - 0.33
    if (hitT > 0 && hitT < 0.4) {
      ctx.save()
      ctx.globalAlpha = (1 - hitT / 0.4) * 0.7
      ctx.strokeStyle = '#ffffff'
      ctx.lineWidth = S * 0.01
      ctx.beginPath()
      ctx.arc(W / 2, H * 0.42, S * (0.3 + hitT * 1.5), 0, TAU)
      ctx.stroke()
      ctx.restore()
    }
  }
  ctx.restore()
}

// ── 片尾 ──────────────────────────────────────────────────────────────

const paintEnding: Eb3Painter = (work, ctx, box, item, v, tools) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(1, item.duration ?? 5)
  const snap = tools.snapshot('eb3s2-ending', work)
  if (!snap) return
  const face = faceRect(item, box, null)
  const acc = accentOf(v)
  const inSec = Math.max(0.2, clamp(wnum(v, 'inSec', 0.6), 0, 2))
  const k = eInOut(t / inSec)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W, H)
  // 底：强调色渐变 + 两团慢慢飘的柔光
  const g = ctx.createLinearGradient(0, 0, W * 0.3, H)
  g.addColorStop(0, acc.lo)
  g.addColorStop(1, acc.ext)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
    ;[0, 1].forEach((i) => {
      const bx = W * (0.2 + i * 0.6 + Math.sin(t * 0.5 + i * 2) * 0.08)
      const by = H * (0.25 + i * 0.5 + Math.cos(t * 0.4 + i) * 0.05)
      const rg = ctx.createRadialGradient(bx, by, 0, bx, by, S * 0.6)
      rg.addColorStop(0, 'rgba(255,255,255,0.22)')
      rg.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = rg
      ctx.fillRect(0, 0, W, H)
    })
  // 画面缩成上半屏圆角卡（以脸为中心取景）
  const cw = lerp(W, W * 0.78, k)
  const ch = lerp(H, H * 0.42, k)
  const cx = W / 2
  const cy = lerp(H / 2, H * 0.28, k)
  const r = S * 0.05 * k
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.35)'
  ctx.shadowBlur = S * 0.05 * k
  ctx.fillStyle = '#000000'
  ctx.fill(rrPath(cx - cw / 2, cy - ch / 2, cw, ch, r))
  ctx.restore()
  ctx.save()
  ctx.clip(rrPath(cx - cw / 2, cy - ch / 2, cw, ch, r))
  const fcy = face.y + face.h * 0.62
  const sc = Math.max(cw / W, ch / H) * lerp(1, 1.15, k)
  ctx.drawImage(snap, cx - (W / 2) * sc, cy - fcy * sc + (fcy - H / 2) * sc * (1 - k) + 0, W * sc, H * sc)
  ctx.restore()
  if (k > 0.5) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = Math.max(2, S * 0.006)
    ctx.stroke(rrPath(cx - cw / 2, cy - ch / 2, cw, ch, r))
  }
  const after = t - inSec
  const title = wstr(v, 'title', '').trim()
  const items = pipes(wstr(v, 'items', '')).slice(0, 4)
  const cta = pipes(wstr(v, 'cta', '')).slice(0, 3)
  // 竖屏下半屏留得多：标题 / 回顾 / 按钮按下半屏的高度排开
  const room = H * 0.5 - S * 0.1
  const stepY = clamp(room / 3.2, S * 0.12, S * 0.24)
  let y = H * 0.5 + stepY * 0.95
  if (title && after > 0) {
    ctx.save()
    const tk = eBack(clamp01(after / 0.45), 1.3)
    ctx.globalAlpha = clamp01(after * 4)
    scaled(ctx, W / 2, y, clamp(tk, 0, 1.1), () => bigWords(ctx, title, W / 2, y, S * 0.15, { ...acc, hi: '#ffffff', lo: '#dfe6ff', ext: '#0b1550' }, 'sans', W * 0.86))
    ctx.restore()
  }
  y += stepY
  if (items.length) {
    const fs = S * 0.045
    setFont(ctx, fs, { family: 'sans', weight: 800 })
    const ws = items.map((s) => ctx.measureText(s).width + fs * 2.6)
    const total = ws.reduce((a, b) => a + b, 0) + fs * 0.5 * (items.length - 1)
    const scale = Math.min(1, (W * 0.9) / total)
    let x = W / 2 - (total * scale) / 2
    items.forEach((s, i) => {
      const ik = popK(after, 0.35 + i * 0.15, 0.35, 1.4)
      const w = ws[i] * scale
      if (ik > 0.001) {
        const px = x + w / 2
        scaled(ctx, px, y, clamp(ik, 0, 1.1) * scale, () => {
          ctx.fillStyle = 'rgba(255,255,255,0.16)'
          ctx.fill(rrPath(px - ws[i] / 2, y - fs * 0.9, ws[i], fs * 1.8, fs * 0.9))
          ctx.strokeStyle = '#ffffff'
          ctx.lineWidth = Math.max(2, fs * 0.1)
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          check(ctx, px - ws[i] / 2 + fs * 0.9, y, fs * 0.42, clamp01((after - 0.5 - i * 0.15) / 0.3))
          setFont(ctx, fs, { family: 'sans', weight: 800 })
          ctx.fillStyle = '#ffffff'
          ctx.textAlign = 'left'
          ctx.textBaseline = 'middle'
          ctx.fillText(s, px - ws[i] / 2 + fs * 1.6, y + fs * 0.04)
        })
      }
      x += w + fs * 0.5 * scale
    })
    y += stepY
  }
  if (cta.length) {
    const clickAt0 = clamp(wnum(v, 'clickAt', 0), 0, 30)
    const clickAt = clickAt0 > 0.01 ? clickAt0 : Math.min(dur - 0.8, inSec + 1.6 + items.length * 0.15)
    const clicked = t >= clickAt
    const bs = S * 0.055
    const gap = bs * 0.6
    setFont(ctx, bs, { family: 'sans', weight: 900 })
    const labels = cta.map((s, i) => (i === 0 && clicked ? wstr(v, 'done', '已关注') : s))
    const ws = labels.map((s) => ctx.measureText(s).width + bs * 2)
    const total = ws.reduce((a, b) => a + b, 0) + gap * (cta.length - 1)
    let x = W / 2 - total / 2
    let firstC: [number, number] = [W / 2, y]
    labels.forEach((s, i) => {
      const bk = popK(after, 0.8 + i * 0.12, 0.35, 1.5)
      const w = ws[i]
      const bx = x + w / 2
      if (i === 0) firstC = [bx, y]
      if (bk > 0.001) {
        const press = i === 0 && t >= clickAt && t < clickAt + 0.15 ? 0.9 : 1
        scaled(ctx, bx, y, clamp(bk, 0, 1.1) * press, () => {
          ctx.save()
          ctx.shadowColor = 'rgba(0,0,0,0.3)'
          ctx.shadowBlur = bs * 0.5
          ctx.fillStyle = i === 0 ? (clicked ? 'rgba(255,255,255,0.25)' : '#ff3b5c') : '#ffffff'
          ctx.fill(rrPath(bx - w / 2, y - bs * 0.95, w, bs * 1.9, bs * 0.95))
          ctx.restore()
          setFont(ctx, bs, { family: 'sans', weight: 900 })
          ctx.fillStyle = i === 0 ? '#ffffff' : acc.lo
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(s, bx, y + bs * 0.05)
        })
      }
      x += w + gap
    })
    // 鼠标：从右下滑过来点第一个按钮，点完挪开
    const mStart = clickAt - 0.7
    if (t > mStart && t < clickAt + 0.9) {
      const p = eInOut(clamp01((t - mStart) / 0.6))
      const leave = eInOut(clamp01((t - clickAt - 0.3) / 0.5))
      const mx = lerp(W * 0.86, firstC[0] + bs * 0.4, p) + leave * W * 0.2
      const my = lerp(H * 0.95, firstC[1] + bs * 0.2, p) + leave * H * 0.1
      cursor(ctx, mx, my, S * 0.055, t >= clickAt && t < clickAt + 0.15 ? 1 : 0)
      if (t >= clickAt && t < clickAt + 0.4) {
        const rp = (t - clickAt) / 0.4
        ctx.strokeStyle = `rgba(255,255,255,${1 - rp})`
        ctx.lineWidth = Math.max(2, S * 0.004)
        ctx.beginPath()
        ctx.arc(firstC[0] + bs * 0.4, firstC[1] + bs * 0.2, S * 0.02 + rp * S * 0.05, 0, TAU)
        ctx.stroke()
      }
    }
    if (clicked) {
      for (let i = 0; i < 6; i += 1) {
        const p = clamp01((t - clickAt) / 0.8)
        if (p >= 1) break
        const a = (i / 6) * TAU
        ctx.fillStyle = i % 2 ? '#ffe873' : '#ffffff'
        ctx.globalAlpha = 1 - p
        sparkle(ctx, firstC[0] + Math.cos(a) * S * (0.06 + p * 0.08), firstC[1] + Math.sin(a) * S * (0.04 + p * 0.06), S * 0.012)
        ctx.globalAlpha = 1
      }
    }
  }
  ctx.restore()
}

// ── 身份条 ────────────────────────────────────────────────────────────

const paintLower: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 3.5)
  const face = faceRect(item, box, null)
  const acc = accentOf(v)
  const name = wstr(v, 'name', '').trim()
  const role = wstr(v, 'title', '').trim()
  if (!name && !role) return
  const variant = wstr(v, 'variant', 'bar')
  const sideP = wstr(v, 'side', 'auto')
  const left = sideP === 'left' || (sideP === 'auto' && face.x + face.w / 2 >= W / 2)
  const inSec = Math.max(0.2, clamp(wnum(v, 'inSec', 0.5), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.3), 0, 1.5)
  const kIn = eOut(t / inSec)
  const kOut = outSec > 0.01 ? eInOut((dur - t) / outSec) : 1
  const y = clamp(wnum(v, 'y', 0.72), 0.1, 0.9) * H
  const ns = S * 0.066
  const rs = S * 0.038
  setFont(ctx, ns, { family: 'sans', weight: 900 })
  const nw = ctx.measureText(name).width
  setFont(ctx, rs, { family: 'sans', weight: 700 })
  const rw = ctx.measureText(role).width
  const w = Math.min(W * 0.84, Math.max(nw, rw) + S * 0.1)
  const x = left ? W * 0.06 : W * 0.94 - w
  const dir = left ? -1 : 1
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = kOut
  ctx.translate(dir * (1 - kIn) * w * 0.3 + dir * (1 - kOut) * w * 0.2, 0)
  if (variant === 'tag') {
    const a = clamp01(kIn * 1.5)
    ctx.globalAlpha *= a
    const tx = left ? x : x + w
    setFont(ctx, ns * 0.8, { family: 'sans', weight: 900 })
    const w1 = ctx.measureText(name).width + ns * 1.1
    pill(ctx, name, left ? tx + w1 / 2 : tx - w1 / 2, y, ns * 0.8, 'accent', acc)
    const rk = clamp01((t - inSec * 0.5) / 0.3)
    if (role && rk > 0) {
      setFont(ctx, rs, { family: 'sans', weight: 900 })
      const w2 = ctx.measureText(role).width + rs * 1.3
      ctx.globalAlpha *= rk
      pill(ctx, role, left ? tx + w2 / 2 : tx - w2 / 2, y + ns * 1.35, rs, 'light', acc)
    }
  } else {
    const h = ns * 1.25 + (role ? rs * 1.6 : 0) + S * 0.03
    if (variant === 'glass') glassDark(ctx, left ? x : x + w * (1 - kIn), y - h / 2, w * kIn, h, S * 0.02)
    const barX = left ? x : x + w - S * 0.012
    ctx.fillStyle = accFill(ctx, acc, y - h / 2, y + h / 2)
    ctx.fillRect(barX, y - (h / 2) * kIn, S * 0.012, h * kIn)
    const tx = left ? x + S * 0.035 : x + w - S * 0.035
    ctx.save()
    ctx.beginPath()
    ctx.rect(left ? x + S * 0.015 : x, y - h, w - S * 0.015, h * 2)
    ctx.clip()
    const nk = eOut(clamp01((t - inSec * 0.35) / 0.4))
    ctx.translate(dir * (1 - nk) * w * 0.6, 0)
    ctx.textAlign = left ? 'left' : 'right'
    ctx.textBaseline = 'middle'
    setFont(ctx, ns, { family: 'sans', weight: 900 })
    ctx.lineJoin = 'round'
    if (variant !== 'glass') {
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'
      ctx.lineWidth = ns * 0.14
      ctx.strokeText(name, tx, y - (role ? rs * 0.75 : 0))
    }
    ctx.fillStyle = '#ffffff'
    ctx.fillText(name, tx, y - (role ? rs * 0.75 : 0))
    if (role) {
      setFont(ctx, rs, { family: 'sans', weight: 700 })
      if (variant !== 'glass') {
        ctx.strokeStyle = 'rgba(0,0,0,0.55)'
        ctx.lineWidth = rs * 0.16
        ctx.strokeText(role, tx, y + ns * 0.55)
      }
      ctx.fillStyle = variant === 'glass' ? acc.hi : '#f2f4ff'
      ctx.fillText(role, tx, y + ns * 0.55)
    }
    ctx.restore()
  }
  ctx.restore()
}

// ── 进度条 ────────────────────────────────────────────────────────────

const paintProgress: Eb3Painter = (work, ctx, _box, item, v) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(1, item.duration ?? 10)
  const acc = accentOf(v)
  const chapters = pipes(wstr(v, 'chapters', '')).slice(0, 10)
  const n = Math.max(1, chapters.length)
  const own = wstr(v, 'times', '').split(',').map((s) => parseFloat(s))
  const starts = Array.from({ length: n }, (_, i) => (Number.isFinite(own[i]) ? clamp(own[i], 0, dur) : (i * dur) / n))
  const cur = starts.reduce((c, s, i) => (t >= s ? i : c), 0)
  const p = clamp01(t / dur)
  const bottom = wstr(v, 'pos', 'top') === 'bottom'
  const h = Math.max(4, S * 0.007)
  const y = bottom ? H - h - S * 0.012 : S * 0.022
  const x0 = W * 0.04
  const w = W * 0.92
  const style = wstr(v, 'style', 'bar')
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  if (style === 'segments') {
    const gap = S * 0.008
    for (let i = 0; i < n; i += 1) {
      const sx = x0 + (w * starts[i]) / dur
      const ex = i + 1 < n ? x0 + (w * starts[i + 1]) / dur : x0 + w
      const sw = Math.max(1, ex - sx - gap)
      ctx.fillStyle = 'rgba(255,255,255,0.3)'
      ctx.fill(rrPath(sx, y, sw, h, h / 2))
      const segEnd = i + 1 < n ? starts[i + 1] : dur
      const f = clamp01((t - starts[i]) / Math.max(0.01, segEnd - starts[i]))
      if (f > 0) {
        ctx.fillStyle = accFill(ctx, acc, y, y + h)
        ctx.fill(rrPath(sx, y, Math.max(h, sw * f), h, h / 2))
      }
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.3)'
    ctx.fill(rrPath(x0, y, w, h, h / 2))
    ctx.fillStyle = accFill(ctx, acc, y, y + h)
    ctx.fill(rrPath(x0, y, Math.max(h, w * p), h, h / 2))
    for (let i = 1; i < n; i += 1) {
      const tx = x0 + (w * starts[i]) / dur
      ctx.fillStyle = t >= starts[i] ? '#ffffff' : 'rgba(255,255,255,0.6)'
      ctx.beginPath()
      ctx.arc(tx, y + h / 2, h * 0.9, 0, TAU)
      ctx.fill()
    }
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(x0 + w * p, y + h / 2, h * 1.2, 0, TAU)
    ctx.fill()
  }
  if (boolParam(v, 'label', true) && chapters.length) {
    const label = chapters[cur]
    const since = t - starts[cur]
    const k = popK(since, 0, 0.35, 1.5)
    const fs = S * 0.032
    if (k > 0.001) {
      setFont(ctx, fs, { family: 'sans', weight: 900 })
      const lw = ctx.measureText(label).width + fs * 1.3
      const lx = clamp(x0 + (w * starts[cur]) / dur, x0, x0 + w - lw)
      const ly = bottom ? y - fs * 1.4 : y + h + fs * 1.3
      scaled(ctx, lx + lw / 2, ly, clamp(k, 0, 1.1), () => pill(ctx, label, lx + lw / 2, ly, fs, 'dark', acc))
    }
  }
  ctx.restore()
}

// ── 反应贴 ────────────────────────────────────────────────────────────

function drawHeart(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.beginPath()
  ctx.moveTo(x, y + s * 0.9)
  ctx.bezierCurveTo(x - s * 1.6, y - s * 0.2, x - s * 0.7, y - s * 1.3, x, y - s * 0.45)
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.3, x + s * 1.6, y - s * 0.2, x, y + s * 0.9)
  ctx.fill()
}

const paintReact: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.3, item.duration ?? 1.5)
  const face = faceRect(item, box, null)
  const acc = accentOf(v)
  const kind = wstr(v, 'kind', 'exclaim')
  const sideP = wstr(v, 'side', 'auto')
  const inSec = Math.max(0.1, clamp(wnum(v, 'inSec', 0.3), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.2), 0, 1.5)
  const fade = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  const sz = clamp(wnum(v, 'size', 0.7), 0.2, 3) * face.w
  const right = sideP === 'right' || (sideP === 'auto' && face.x + face.w / 2 < W * 0.55)
  let x = sideP === 'top' ? face.x + face.w / 2 : right ? face.x + face.w * 1.05 + sz * 0.3 : face.x - face.w * 0.05 - sz * 0.3
  let y = sideP === 'top' ? face.y - sz * 0.7 : face.y + face.h * 0.05
  x = clamp(x, sz * 0.6, W - sz * 0.6)
  y = clamp(y, sz * 0.6, H * 0.8)
  const k = popK(t, 0, inSec, 1.8)
  if (k <= 0.001 || fade <= 0.001) return
  const wig = Math.sin(t * 9) * 0.08 * clamp01(t / inSec)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = fade
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  const outlineText = (txt: string, cx: number, cy: number, size: number, fill: string | CanvasGradient, family = 'sans'): void => {
    setFont(ctx, size, { family, weight: 900 })
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineWidth = size * 0.18
    ctx.strokeStyle = '#111111'
    ctx.strokeText(txt, cx, cy)
    ctx.fillStyle = fill
    ctx.fillText(txt, cx, cy)
  }
  if (kind === 'heart') {
    for (let i = 0; i < 5; i += 1) {
      const p = clamp01((t - i * 0.15) / 1.1)
      if (p <= 0 || p >= 1) continue
      const hx = x + Math.sin(p * 6 + i * 2) * sz * 0.25 + (hash(i) - 0.5) * sz * 0.4
      const hy = y + sz * 0.3 - p * sz * 1.6
      const s = sz * (0.16 + hash(i * 3) * 0.1) * eBack(clamp01(p * 4), 1.6)
      ctx.globalAlpha = fade * (1 - p * p)
      ctx.fillStyle = i % 2 ? '#ff6b8b' : '#ff3b5c'
      drawHeart(ctx, hx, hy, s)
    }
  } else if (kind === 'dizzy') {
    const cy = face.y - face.h * 0.05
    const rx = face.w * 0.55
    for (let i = 0; i < 3; i += 1) {
      const a = t * 4 + (i / 3) * TAU
      ctx.fillStyle = '#ffd43b'
      ctx.strokeStyle = '#111111'
      ctx.lineWidth = Math.max(1.5, sz * 0.025)
      const sx = face.x + face.w / 2 + Math.cos(a) * rx
      const sy = cy + Math.sin(a) * rx * 0.25
      scaled(ctx, sx, sy, clamp(k, 0, 1.2), () => {
        star(ctx, sx, sy, sz * 0.2, a, true)
        star(ctx, sx, sy, sz * 0.2, a, false)
      })
    }
  } else if (kind === 'sparkle') {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * TAU + 0.4
      const tw = 0.6 + 0.4 * Math.sin(t * 7 + i * 1.7)
      const sx = face.x + face.w / 2 + Math.cos(a) * face.w * 0.85
      const sy = face.y + face.h * 0.4 + Math.sin(a) * face.h * 0.75
      ctx.fillStyle = i % 2 ? '#ffffff' : '#ffe873'
      scaled(ctx, sx, sy, clamp(popK(t, i * 0.06, inSec, 1.6), 0, 1.2), () => sparkle(ctx, sx, sy, sz * (i % 2 ? 0.16 : 0.24) * tw))
    }
  } else {
    posed(ctx, x, y, wig + (right ? 0.12 : -0.12), clamp(k, 0, 1.2), () => {
      if (kind === 'exclaim') {
        outlineText('!', x, y, sz * 1.1, '#ff3b3b', 'unbounded')
        ctx.strokeStyle = '#ff3b3b'
        ctx.lineWidth = Math.max(3, sz * 0.06)
          ;[-0.5, 0, 0.5].forEach((d) => {
            const a = -Math.PI / 2 + d + (right ? 0.6 : -0.6)
            ctx.beginPath()
            ctx.moveTo(x + Math.cos(a) * sz * 0.62, y + Math.sin(a) * sz * 0.62)
            ctx.lineTo(x + Math.cos(a) * sz * 0.85, y + Math.sin(a) * sz * 0.85)
            ctx.stroke()
          })
      } else if (kind === 'question') {
        outlineText('?', x, y, sz * 1.05, accFill(ctx, acc, y - sz * 0.5, y + sz * 0.5), 'unbounded')
      } else if (kind === 'text') {
        const txt = wstr(v, 'text', '哇').trim() || '哇'
        const s = Math.min(sz * 0.9, (sz * 2.2) / Math.max(1, Array.from(txt).length))
        // 字宽可能比贴纸大：整行挪回画面里
        setFont(ctx, s, { family: 'sans', weight: 900 })
        const half = ctx.measureText(txt).width / 2 + s * 0.3
        const tx = clamp(x, half, W - half)
        outlineText(txt, tx, y, s, '#ffe873')
      } else if (kind === 'fire') {
        const fl = (dx: number, s: number, ph: number): void => {
          const f = 1 + Math.sin(t * 18 + ph) * 0.06
          ctx.beginPath()
          ctx.moveTo(x + dx, y + s * 0.5)
          ctx.bezierCurveTo(x + dx - s * 0.55, y + s * 0.4, x + dx - s * 0.4, y - s * 0.2, x + dx - s * 0.05, y - s * 0.75 * f)
          ctx.bezierCurveTo(x + dx + s * 0.05, y - s * 0.3, x + dx + s * 0.35, y - s * 0.35 * f, x + dx + s * 0.3, y - s * 0.55 * f)
          ctx.bezierCurveTo(x + dx + s * 0.6, y - s * 0.1, x + dx + s * 0.5, y + s * 0.42, x + dx, y + s * 0.5)
          ctx.closePath()
        }
        const g1 = ctx.createLinearGradient(0, y - sz * 0.7, 0, y + sz * 0.5)
        g1.addColorStop(0, '#ffcf3a')
        g1.addColorStop(1, '#ff4d1f')
        ctx.fillStyle = g1
        ctx.strokeStyle = '#111111'
        ctx.lineWidth = Math.max(2, sz * 0.04)
        fl(0, sz, 0)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#fff2a8'
        fl(0, sz * 0.5, 1.3)
        ctx.fill()
      } else if (kind === 'sweat') {
        const dy = clamp01(t / dur) * sz * 0.2
        const g1 = ctx.createLinearGradient(0, y - sz * 0.4, 0, y + sz * 0.4)
        g1.addColorStop(0, '#d9f1ff')
        g1.addColorStop(1, '#4aa8ff')
        ctx.fillStyle = g1
        ctx.strokeStyle = '#123'
        ctx.lineWidth = Math.max(2, sz * 0.035)
        ctx.beginPath()
        ctx.moveTo(x, y - sz * 0.42 + dy)
        ctx.bezierCurveTo(x + sz * 0.35, y + dy, x + sz * 0.3, y + sz * 0.35 + dy, x, y + sz * 0.35 + dy)
        ctx.bezierCurveTo(x - sz * 0.3, y + sz * 0.35 + dy, x - sz * 0.35, y + dy, x, y - sz * 0.42 + dy)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = 'rgba(255,255,255,0.9)'
        ctx.beginPath()
        ctx.ellipse(x - sz * 0.08, y + sz * 0.08 + dy, sz * 0.05, sz * 0.1, -0.4, 0, TAU)
        ctx.fill()
      } else if (kind === 'bulb') {
        const glow = 0.6 + 0.4 * Math.sin(t * 10)
        const rg = ctx.createRadialGradient(x, y - sz * 0.1, 0, x, y - sz * 0.1, sz * 0.9)
        rg.addColorStop(0, `rgba(255,230,90,${0.6 * glow})`)
        rg.addColorStop(1, 'rgba(255,230,90,0)')
        ctx.fillStyle = rg
        ctx.fillRect(x - sz, y - sz, sz * 2, sz * 2)
        ctx.fillStyle = '#ffe14d'
        ctx.strokeStyle = '#111111'
        ctx.lineWidth = Math.max(2, sz * 0.04)
        ctx.beginPath()
        ctx.arc(x, y - sz * 0.15, sz * 0.32, Math.PI * 0.8, Math.PI * 2.2)
        ctx.lineTo(x + sz * 0.15, y + sz * 0.25)
        ctx.lineTo(x - sz * 0.15, y + sz * 0.25)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#8a8f9e'
        ctx.fillRect(x - sz * 0.15, y + sz * 0.27, sz * 0.3, sz * 0.14)
        ctx.strokeStyle = '#ffd000'
        ctx.lineWidth = Math.max(2.5, sz * 0.05)
        for (let i = 0; i < 5; i += 1) {
          const a = -Math.PI / 2 + (i - 2) * 0.55
          ctx.beginPath()
          ctx.moveTo(x + Math.cos(a) * sz * 0.48, y - sz * 0.15 + Math.sin(a) * sz * 0.48)
          ctx.lineTo(x + Math.cos(a) * sz * 0.66, y - sz * 0.15 + Math.sin(a) * sz * 0.66)
          ctx.stroke()
        }
      } else if (kind === 'like') {
        // 大拇指：圆底 + 白色拳头
        ctx.fillStyle = accFill(ctx, acc, y - sz * 0.5, y + sz * 0.5)
        ctx.beginPath()
        ctx.arc(x, y, sz * 0.5, 0, TAU)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        const s = sz * 0.5
        ctx.fill(rrPath(x - s * 0.55, y - s * 0.1, s * 0.25, s * 0.6, s * 0.06))
        ctx.beginPath()
        ctx.moveTo(x - s * 0.22, y - s * 0.1)
        ctx.lineTo(x - s * 0.05, y - s * 0.55)
        ctx.quadraticCurveTo(x + s * 0.12, y - s * 0.68, x + s * 0.12, y - s * 0.4)
        ctx.lineTo(x + s * 0.05, y - s * 0.15)
        ctx.lineTo(x + s * 0.45, y - s * 0.15)
        ctx.quadraticCurveTo(x + s * 0.6, y - s * 0.1, x + s * 0.52, y + s * 0.05)
        ctx.lineTo(x + s * 0.4, y + s * 0.45)
        ctx.quadraticCurveTo(x + s * 0.35, y + s * 0.52, x + s * 0.25, y + s * 0.52)
        ctx.lineTo(x - s * 0.22, y + s * 0.52)
        ctx.closePath()
        ctx.fill()
      } else if (kind === 'anger') {
        ctx.strokeStyle = '#ff2d2d'
        ctx.lineWidth = Math.max(4, sz * 0.12)
        const s = sz * 0.5 * (1 + Math.sin(t * 14) * 0.06)
        for (let i = 0; i < 4; i += 1) {
          const a = (i / 4) * TAU + Math.PI / 4
          const cx = x + Math.cos(a) * s * 0.75
          const cy = y + Math.sin(a) * s * 0.75
          ctx.beginPath()
          ctx.arc(cx, cy, s * 0.55, a + Math.PI * 0.75, a + Math.PI * 1.25)
          ctx.stroke()
        }
      }
    })
  }
  ctx.restore()
}

// ── 头旁批注 ──────────────────────────────────────────────────────────

const paintNote: Eb3Painter = (work, ctx, box, item, v) => {
  const { W, H, S } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.5, item.duration ?? 2.5)
  const face = faceRect(item, box, null)
  const acc = accentOf(v)
  const text = wstr(v, 'text', '').trim()
  if (!text) return
  const sideP = wstr(v, 'side', 'auto')
  const right = sideP === 'right' || (sideP === 'auto' && face.x + face.w / 2 < W / 2)
  const inSec = Math.max(0.2, clamp(wnum(v, 'inSec', 0.5), 0, 2))
  const outSec = clamp(wnum(v, 'outSec', 0.25), 0, 1.5)
  const fade = outSec > 0.01 ? clamp01((dur - t) / outSec) : 1
  const colorKey = wstr(v, 'color', 'white')
  const col = colorKey === 'accent' ? acc.solid : colorKey === 'yellow' ? '#ffe14d' : '#ffffff'
  const fs = Math.min(S * 0.06, face.w * 0.4)
  setFont(ctx, fs, { family: 'marker', weight: 700 })
  const tw = Math.min(W * 0.4, ctx.measureText(text).width)
  const tx = right ? clamp(face.x + face.w * 1.6, tw / 2 + S * 0.04, W - tw / 2 - S * 0.04) : clamp(face.x - face.w * 0.6, tw / 2 + S * 0.04, W - tw / 2 - S * 0.04)
  const ty = clamp(face.y - face.h * 0.25, fs, H * 0.6)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = fade
  ctx.strokeStyle = col
  ctx.fillStyle = col
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = fs * 0.2
  // 字一个个写出来
  const chars = Array.from(text)
  const shown = chars.slice(0, Math.ceil(clamp01(t / (inSec * 0.8)) * chars.length)).join('')
  setFont(ctx, fs, { family: 'marker', weight: 700 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  posed(ctx, tx, ty, right ? 0.08 : -0.08, 1, () => ctx.fillText(shown, tx, ty, W * 0.4))
  // 箭头从字下面弯到头边上
  const ak = eOut(clamp01((t - inSec * 0.5) / 0.4))
  const ax0 = tx + (right ? -tw * 0.35 : tw * 0.35)
  const ay0 = ty + fs * 0.6
  const ax1 = right ? face.x + face.w * 1.02 : face.x - face.w * 0.02
  const ay1 = face.y + face.h * 0.45
  ctx.lineWidth = Math.max(3, fs * 0.09)
  if (ak > 0) arrow(ctx, ax0, ay0, ax1, ay1, right ? -0.25 : 0.25, fs * 0.45, ak)
  if (boolParam(v, 'circle', false)) {
    const ck = eOut(clamp01((t - inSec * 0.8) / 0.5))
    if (ck > 0) {
      ctx.lineWidth = Math.max(3, fs * 0.08)
      scribbleCircle(ctx, face.x + face.w / 2, face.y + face.h * 0.45, face.w * 0.85, face.h * 0.8, 3, ck)
    }
  }
  ctx.restore()
}

// ── 工作入口 / 缩略图 ─────────────────────────────────────────────────

export const EB3S2_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb3s2-look': paintLook,
  'fx-eb3s2-punch': paintPunch,
  'fx-eb3s2-hit': paintHit,
  'fx-eb3s2-chapter': paintChapter,
  'fx-eb3s2-opener': paintOpener,
  'fx-eb3s2-ending': paintEnding,
  'fx-eb3s2-lower': paintLower,
  'fx-eb3s2-progress': paintProgress,
  'fx-eb3s2-react': paintReact,
  'fx-eb3s2-note': paintNote,
  ...EB3S2_DOCK_PAINTERS
}

const THUMB_TAG: Record<string, string> = {
  'fx-eb3s2-look': '氛围',
  'fx-eb3s2-punch': '推近',
  'fx-eb3s2-hit': '冲击',
  'fx-eb3s2-chapter': '章节',
  'fx-eb3s2-opener': '片头',
  'fx-eb3s2-ending': '片尾',
  'fx-eb3s2-lower': '身份条',
  'fx-eb3s2-progress': '进度条',
  'fx-eb3s2-react': '反应',
  'fx-eb3s2-note': '批注',
  'fx-eb3s2-media': '素材卡',
  'fx-eb3s2-keyword': '重点',
  'fx-eb3s2-chain': '并列词',
  'fx-eb3s2-number': '数字',
  'fx-eb3s2-compare': '对比',
  'fx-eb3s2-list': '清单',
  'fx-eb3s2-quote': '金句',
  'fx-eb3s2-question': '提问'
}

/** 面板缩略图（没有示例素材时的示意）：一个人 + 头下方一块元件名卡 */
export function paintEb3s2Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3S2_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#5b6274')
  bg.addColorStop(1, '#2b2f3a')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#e8c4a8'
  ctx.beginPath()
  ctx.ellipse(W / 2, H * 0.3, S * 0.12, S * 0.15, 0, 0, TAU)
  ctx.fill()
  ctx.fillStyle = '#3a3f4c'
  ctx.fill(rrPath(W / 2 - S * 0.32, H * 0.46, S * 0.64, H * 0.6, S * 0.12))
  const tag = THUMB_TAG[id] ?? '风格2'
  const isDock = EB3S2_DOCK_IDS.has(id)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.3)'
  ctx.shadowBlur = S * 0.04
  ctx.fillStyle = isDock ? '#ffffff' : '#2b3fd6'
  ctx.fill(rrPath(W * 0.16, H * (isDock ? 0.6 : 0.4), W * 0.68, H * 0.22, S * 0.06))
  ctx.restore()
  setFont(ctx, S * 0.12, { family: 'sans', weight: 900 })
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = isDock ? '#2b3fd6' : '#ffffff'
  ctx.fillText(tag, W / 2, H * (isDock ? 0.71 : 0.51), W * 0.6)
  return true
}
