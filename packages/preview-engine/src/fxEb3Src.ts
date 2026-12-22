/**
 * 「多层版式」各风格共用：给透明背景的口播（预先抠好的人像、Blender 导出的透明角色、绿幕 / 蓝幕抠掉之后）垫一张背景。
 *
 * - fx-eb3-backdrop 背景底：
 *   - mode under：在这一层画面下面垫背景（人还在，整层变成不透明的完整画面）——给只认「完整画面」的风格用
 *     （主画面让位、动效卡片、跟头摇晃…这些风格把整层当一张画面移动 / 缩放，背景要跟着人一起走）；
 *   - mode replace：整层只画背景（人去掉）——放在透明口播下面一条轨上，当「原背景」用，
 *     上面的透明口播直接当抠好的层（人在最前、身后放东西的风格不用再抠像）。
 * 在多层版式 的同一层里最先画（排在所有 fx-eb3* 前面），后面的效果拿到的就是垫好背景的画面。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */
import { strParam as wstr } from './motionParams'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { C, Sel, frameOf, timeOf, type Ctx } from './fxWgKit'
import { drawPaper } from './fxEb3s1Kit'

export const EB3SRC_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb3-backdrop',
    name: '透明口播垫背景（摄影棚渐变 / 纯色 / 渐变 / 方格纸 / 深色）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      Sel('mode', '怎么垫', 'look', 'under', [
        ['under', '垫在人下面（整层变成完整画面）'],
        ['replace', '只画背景（人去掉，当透明口播下面的原背景）']
      ]),
      Sel('look', '背景', 'look', 'studio', [
        ['studio', '摄影棚：中间亮四周暗的柔光渐变 + 地面（默认）'],
        ['color', '纯色'],
        ['gradient', '上下渐变'],
        ['paper', '浅紫方格纸'],
        ['dark', '深色摄影棚']
      ]),
      C('color', '主色（studio 是亮处、gradient 是上面）', '#eef0f5'),
      C('color2', '第二色（studio 是暗处 / 地面、gradient 是下面）', '#c3c8d4')
    ]
  }
]

export const EB3SRC_IDS: ReadonlySet<string> = new Set(EB3SRC_EFFECT_ASSETS.map((d) => d.id))
/** 多层版式 同一层里最先画 */
export const EB3SRC_ORDER: Readonly<Record<string, number>> = { 'fx-eb3-backdrop': -1 }

const hexOk = (s: string, fb: string): string => (/^#[0-9a-f]{6}$/i.test(s.trim()) ? s.trim() : fb)

function paintBg(ctx: Ctx, W: number, H: number, look: string, c1: string, c2: string, t: number): void {
  const S = Math.min(W, H)
  if (look === 'color') {
    ctx.fillStyle = c1
    ctx.fillRect(0, 0, W, H)
    return
  }
  if (look === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, c1)
    g.addColorStop(1, c2)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    return
  }
  if (look === 'paper') {
    drawPaper(ctx, W, H, { paper: 'lavender', drift: 0 }, t)
    return
  }
  const dark = look === 'dark'
  const hi = dark ? '#3a3f4b' : c1
  const lo = dark ? '#121418' : c2
  // 摄影棚：上面一盏柔光（中间亮四周暗），下面一块稍暗的地面，交界处柔和过渡
  const rg = ctx.createRadialGradient(W / 2, H * 0.36, S * 0.05, W / 2, H * 0.42, Math.hypot(W, H) * 0.62)
  rg.addColorStop(0, hi)
  rg.addColorStop(1, lo)
  ctx.fillStyle = rg
  ctx.fillRect(0, 0, W, H)
  const fg = ctx.createLinearGradient(0, H * 0.72, 0, H)
  fg.addColorStop(0, 'rgba(0,0,0,0)')
  fg.addColorStop(1, dark ? 'rgba(0,0,0,0.35)' : 'rgba(40,46,60,0.16)')
  ctx.fillStyle = fg
  ctx.fillRect(0, H * 0.72, W, H * 0.28)
  // 很淡的颗粒，纯渐变在压缩后不起色带
  ctx.save()
  ctx.globalAlpha = dark ? 0.05 : 0.035
  ctx.fillStyle = dark ? '#ffffff' : '#000000'
  const step = Math.max(3, Math.round(S * 0.006))
  for (let y = 0; y < H; y += step * 3) for (let x = (y / step) % 2 ? step : 0; x < W; x += step * 4) ctx.fillRect(x, y, 1, 1)
  ctx.restore()
}

const paintBackdrop: Eb3Painter = (work, ctx, _box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const mode = wstr(v, 'mode', 'under')
  const look = wstr(v, 'look', 'studio')
  const c1 = hexOk(wstr(v, 'color', '#eef0f5'), '#eef0f5')
  const c2 = hexOk(wstr(v, 'color2', '#c3c8d4'), '#c3c8d4')
  const snap = mode === 'under' ? tools.snapshot('eb3-backdrop', work) : null
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, W, H)
  paintBg(ctx, W, H, look, c1, c2, t)
  if (snap) ctx.drawImage(snap, 0, 0)
  ctx.restore()
}

export const EB3SRC_PAINTERS: Record<string, Eb3Painter> = { 'fx-eb3-backdrop': paintBackdrop }

export function paintEb3SrcThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB3SRC_IDS.has(id)) return false
  paintBg(ctx, width, height, 'studio', '#eef0f5', '#c3c8d4', 0)
  ctx.fillStyle = '#3a3f4c'
  ctx.beginPath()
  ctx.ellipse(width / 2, height * 0.42, Math.min(width, height) * 0.14, Math.min(width, height) * 0.18, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillRect(width * 0.3, height * 0.62, width * 0.4, height * 0.38)
  return true
}
