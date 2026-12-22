import { GLASS_GROUPS, GLASS_MG, GLASS_PRESETS, glassHasItems, glassMediaSlots, type GlassPreset } from '@kb/project-schema'
import type { EffectAssetDef } from './effects'
import { originalFrame, type Eb3Painter } from './fxEb3'
import { faceRect, isMatted, pictOf, timeOf } from './fxWgKit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { clamp, E, P } from './motionLib/kit'
import { drawGlassCard, drawGlassFocus, type GlassCopy } from './fxGlassCards'
import { GLASS_COLORS, type GlassStage } from './fxGlassDrawing'
import { drawGlassMedia } from './fxGlassMedia'
import type { Box, Pict } from './fxCleanKit'

const DEFAULT_COPY: Record<GlassPreset['group'], GlassCopy> = {
  card: { title: '让重点先被看见', note: '把复杂信息整理成一句话', kicker: '核心观点', items: '' },
  stack: { title: '把证据叠起来', note: '从现象到结论', kicker: '分层讲解', items: '现场记录|数据来源|补充说明' },
  wire: { title: '从这里开始', note: '线框定位 · 焦点揭示', kicker: '关注此处', items: '' },
  mg: { title: '', note: '', kicker: '', items: '' },
  tools: { title: '一条视频的工作流程', note: '', kicker: '', items: '初剪:选段|字幕:校对|包装:强调|复核:回看|配乐:混音|交付:导出' },
  frost: { title: '画面处理', note: '把注意力留给内容', kicker: '剪辑工作台', items: '选段|字幕|包装|复核' },
  media: { title: '镜头里的证据', note: '实景素材', kicker: '', items: '画面记录|补充画面' },
  compare: { title: '两种方式', note: '', kicker: '', items: 'A · 原方案|B · 新方案' },
  focus: { title: '重新定义剪辑', note: '从这里开始', kicker: '剪辑工作流', items: '' }
}

export function glassAccent(p: GlassPreset): string {
  return GLASS_COLORS[(p.index + (p.group === 'compare' ? 2 : 0)) % GLASS_COLORS.length]!
}

export function glassCopy(v: MotionValues): GlassCopy {
  return { title: strParam(v, 'title', ''), note: strParam(v, 'note', ''), kicker: strParam(v, 'kicker', ''), items: strParam(v, 'items', '') }
}

export function glassParams(p: GlassPreset) {
  const group = GLASS_GROUPS[p.group]
  const mg = p.group === 'mg' ? GLASS_MG[p.index] : undefined
  const ex = mg ? { title: mg.title, note: '步骤与关键信息', kicker: '', items: mg.items } : DEFAULT_COPY[p.group]
  return [
    P.text('title', '标题', ex.title),
    ...(p.group === 'tools' ? [] : [P.text('note', '副标题', ex.note), ...(mg ? [] : [P.text('kicker', '眉题', ex.kicker)])]),
    ...(glassHasItems(p) ? [P.text('items', mg?.numeric ? '数据（名称:数值，用 | 分组）' : '条目 / 标签（用 | 分开）', ex.items)] : []),
    ...Array.from({ length: glassMediaSlots(p) }, (_, i) => P.image(i === 0 ? 'img' : 'img2', i === 0 ? '素材 A' : '素材 B')),
    ...(mg?.numeric && !mg.percent ? [P.text('unit', '数值单位', '')] : []),
    ...(mg ? [P.num('mgBeat', '图形演示时长', 1.4, 0.3, 3, 0.05, '秒', 'anim')] : []),
    P.accent(glassAccent(p)),
    P.num('titleScale', '标题字号倍数', 1, 0.6, 1.6, 0.05),
    P.pick('titleFont', '标题字型', 'preset', [['preset','预设字体'],['sans','黑体'],['serif','宋体']]),
    ...(p.group !== 'focus' ? [P.num('edgeSize', '边线粗细', 1, 0.3, 3, 0.05), P.num('edgeGlow', '边线发光', 1, 0, 2, 0.05)] : []),
    ...(p.group !== 'wire' && p.group !== 'focus' ? [
      P.num('glassOpacity', '玻璃浓度', 0.57, 0.08, 1, 0.01),
      P.num('glassRadius', '玻璃圆角', p.group === 'card' && p.index === 9 ? 2.4 : 1, 0, 3, 0.05)
    ] : []),
    P.num('inSec', '入场时长', p.group === 'wire' ? 0.74 : 0.62, 0.12, 2, 0.02, '秒', 'anim'),
    ...(group.kind === 'effect' ? [
      P.num('outSec', '出场时长', 0.26, 0.05, 1.2, 0.01, '秒', 'anim'),
      P.num('frost', '柔焦强度', p.group === 'focus' ? 0.017 : 0.012, 0, 0.04, 0.001),
      ...(p.group === 'focus' ? [P.num('dim', '背景压暗', 0.52, 0, 0.85, 0.01)] : []),
      ...(p.group === 'media' || p.group === 'compare' ? [
        P.flag('behind', '让抠像人物遮挡卡片', true),
        P.pick('materialFit', '素材适配', 'cover', [['cover','裁切铺满'],['contain','显示完整画面']])
      ] : []),
      ...(p.group !== 'focus' ? [P.pick('placement', '画面位置', 'auto',
        [['auto','避让人脸'],['top','上方'],['left','左侧'],['right','右侧'],['center','居中']])] : [])
    ] : [])
  ]
}

export function glassStage(c: CanvasRenderingContext2D, w: number, h: number, p: GlassPreset,
  v: MotionValues, entry: number, time: number, backdrop?: Pict | null): GlassStage {
  const short = Math.min(w, h)
  return {
    c, w, h, entry, time, backdrop,
    box: { x: 0, y: 0, w, h },
    accent: strParam(v, 'accent', glassAccent(p)),
    corner: short * 0.027 * numParam(v, 'glassRadius', 1),
    opacity: clamp(numParam(v, 'glassOpacity', 0.57), 0.08, 1),
    edge: numParam(v, 'edgeSize', 1), glow: numParam(v, 'edgeGlow', 1),
    titleScale: numParam(v, 'titleScale', 1), font: strParam(v, 'titleFont', 'preset'), fit: strParam(v, 'materialFit', 'cover'),
    frost: short * numParam(v, 'frost', p.group === 'focus' ? 0.017 : 0.012)
  }
}

const effectPresets = GLASS_PRESETS.filter((p) => GLASS_GROUPS[p.group].kind === 'effect')
export const GLASS_EFFECTS: EffectAssetDef[] = effectPresets.map((p) => ({
  id: p.id,
  name: p.name,
  category: 'glass',
  durationFrames: Math.round(GLASS_GROUPS[p.group].sec * 30),
  params: glassParams(p)
}))
export const GLASS_EFFECT_IDS = new Set(effectPresets.map((p) => p.id))
export const GLASS_SUBJECT_IDS = new Set(effectPresets.filter((p) => glassMediaSlots(p) > 0).map((p) => p.id))

function pictureArea(w: number, h: number, face: Box, behind: boolean, placement: string): Box {
  const land = w > h * 1.05
  if (placement === 'center') return { x: w * 0.1, y: h * 0.12, w: w * 0.8, h: h * 0.65 }
  if (placement === 'top') return { x: w * 0.05, y: h * 0.06, w: w * 0.9, h: h * 0.33 }
  if (placement === 'left' || placement === 'right') {
    return { x: w * (placement === 'left' ? 0.035 : 0.53), y: h * 0.14, w: w * 0.435, h: h * 0.64 }
  }
  if (land && !behind) {
    const leftEdge = w * 0.04
    const rightEdge = w * 0.96
    const facePad = w * 0.038
    const leftSpan = face.x - facePad - leftEdge
    const rightStart = face.x + face.w + facePad
    const rightSpan = rightEdge - rightStart
    const left = leftSpan >= rightSpan
    const width = clamp(left ? leftSpan : rightSpan, w * 0.18, w * 0.56)
    return { x: left ? leftEdge : rightEdge - width, y: h * 0.13, w: width, h: h * 0.61 }
  }
  const above = clamp(face.y / h - 0.027, 0.19, 0.44)
  if (behind) return { x: w * 0.05, y: h * 0.075, w: w * 0.9, h: h * (land ? 0.68 : clamp(above + 0.24, 0.5, 0.67)) }
  const y = 0.055
  const below = (face.y + face.h) / h + 0.035
  if (above < 0.28 && below < 0.53) return { x: w * 0.06, y: h * below, w: w * 0.88, h: h * Math.min(0.30, 0.79 - below) }
  return { x: w * 0.05, y: h * y, w: w * 0.9, h: h * Math.max(0.14, above - y) }
}

function drawEffect(s: GlassStage, p: GlassPreset, v: MotionValues, pictures: Array<Pict | null>, face: Box, behind: boolean): void {
  const copy = glassCopy(v)
  if (p.group === 'focus') {
    drawGlassFocus(s, p, copy, numParam(v, 'dim', 0.52))
    return
  }
  const place = strParam(v, 'placement', 'auto')
  const area = pictureArea(s.w, s.h, face, behind, place)
  if (p.group === 'frost') {
    const w = area.w * 1.1
    const h = Math.min(s.h, area.h * 1.9)
    drawGlassCard({ ...s, box: { x: area.x - (w - area.w) / 2, y: Math.max(-s.h * 0.08, area.y - h * 0.12), w, h } }, p, copy)
  } else drawGlassMedia({ ...s, box: area }, p, copy, pictures)
}

function painter(p: GlassPreset): Eb3Painter {
  return (work, c, box, item, v, tools) => {
    const w = work.width
    const h = work.height
    const t = timeOf(item)
    const duration = Math.max(0.04, item.duration ?? GLASS_GROUPS[p.group].sec)
    const inSec = Math.min(duration * 0.67, numParam(v, 'inSec', 0.62))
    const outSec = Math.min(duration * 0.23, numParam(v, 'outSec', 0.26))
    const entry = clamp(t / Math.max(0.01, inSec))
    const opacity = E.io2(clamp((duration - t) / Math.max(0.01, outSec)))
    const pictures = Array.from({ length: glassMediaSlots(p) }, (_, i) => {
      const key = strParam(v, i === 0 ? 'img' : 'img2', '')
      return key ? pictOf(tools.image(key)) : null
    })
    if (p.group === 'media' && !pictures.some(Boolean) && !glassCopy(v).title) return
    const behind = GLASS_SUBJECT_IDS.has(p.id) && boolParam(v, 'behind', true) &&
      (Boolean(strParam(v, '__orig', '')) || isMatted(work, c, box, item))
    const snap = tools.snapshot('er1-s8-source', work)
    const original = behind ? originalFrame(tools, v, box, w, h) : null
    const s = glassStage(c, w, h, p, v, entry, t, pictOf(behind ? original : snap))
    c.save()
    c.setTransform(1, 0, 0, 1, 0, 0)
    if (behind && snap) {
      c.clearRect(0, 0, w, h)
      if (original) c.drawImage(original, 0, 0)
    }
    c.save()
    c.globalAlpha *= opacity
    drawEffect(s, p, v, pictures, faceRect(item, box), behind)
    c.restore()
    if (behind && snap) c.drawImage(snap, 0, 0)
    c.restore()
  }
}

export const GLASS_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(effectPresets.map((p) => [p.id, painter(p)]))

export function paintGlassThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  if (!GLASS_EFFECT_IDS.has(id)) return false
  const p = effectPresets.find((item) => item.id === id)!
  const v = Object.fromEntries(glassParams(p).map((def) => [def.key, def.default]))
  const gradient = c.createLinearGradient(0, 0, w, h)
  gradient.addColorStop(0, '#45576c')
  gradient.addColorStop(0.53, '#2d3545')
  gradient.addColorStop(1, '#181d28')
  c.save()
  c.fillStyle = gradient
  c.fillRect(0, 0, w, h)
  const s = glassStage(c, w, h, p, v, 1, 1.6)
  drawEffect(s, p, v, [], { x: w * 0.61, y: h * 0.40, w: w * 0.18, h: h * 0.25 }, false)
  c.restore()
  return true
}
