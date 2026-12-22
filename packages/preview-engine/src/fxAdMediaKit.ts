/**
 * 立体素材卡（蓝阶实验室 fx-er1-s9-media-01…20）：参数表、摆放区、素材卡面。
 * 素材位 img / img2 / img3 从时间线上收（和这段重叠的图片 / 视频片段）。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, mixColor, P, rgba } from './motionLib/kit'
import type { MotionParamDef } from './motionParams'
import { AD_BLUE, AD_SKY, ENTER_MODES, EXIT_MODES, write, type Ctx, type Skin } from './fxAdKit'
import type { Box } from './fxAdScene'
import { coverAt } from './fxAdHost'

export const SLOT_KEYS = ['img', 'img2', 'img3'] as const

export function mediaParams(p: AdPreset): MotionParamDef[] {
  const i = p.index
  const slots = p.slots ?? 1
  const hasTitle = [{ key: 'title', not: [''] }]
  return [
    ...Array.from({ length: slots }, (_, k) => P.image(SLOT_KEYS[k]!, `素材 ${'ABC'[k]}`)),
    P.text('title', '标题（留空不显示）', i === 13 ? '现场画面' : ''),
    ...(i === 13 ? [P.text('note', '说明', '图片 / 视频素材')] : []),
    P.text('labels', slots > 1 ? '每张素材的标签（用 | 分开，留空不显示）' : '素材标签（留空不显示）', i === 17 ? 'A|B' : ''),
    { ...P.num('titleScale', '标题字号倍数', 1, 0.6, 1.6, 0.05), when: hasTitle },
    P.pick('materialFit', '素材适配', 'cover', [['cover', '裁切铺满'], ['contain', '显示完整画面']]),
    P.pick('placement', '摆放位置', 'auto', [['auto', '避开人脸'], ['left', '左侧'], ['right', '右侧'], ['center', '居中'], ['top', '上方']]),
    P.num('cardScale', '卡片大小', 1, 0.5, 1.2, 0.01),
    P.num('dim', '背景压暗', 0.12, 0, 0.7, 0.01),
    P.accent(AD_BLUE, '主色（侧边 / 标签）'),
    P.color('accent2', '辅助色', AD_SKY),
    P.color('face', '卡框颜色', i === 6 || i === 7 ? '#1B2433' : '#FFFFFF'),
    P.color('ink', '文字颜色', '#112A50'),
    P.num('frame', '卡框宽度', i === 16 ? 0.07 : i === 6 || i === 7 ? 0.045 : 0.025, 0, 0.12, 0.001),
    ...(i === 9 ? [P.num('flipAt', '翻面时刻', 0.9, 0.2, 3, 0.05, '秒', 'anim')] : []),
    ...(i === 10 ? [P.num('kenZoom', '推近倍数', 1.25, 1, 2, 0.01)] : []),
    ...(i === 15 ? [P.num('spinSec', '转一圈用时', 16, 4, 40, 0.5, '秒', 'anim')] : []),
    P.num('yaw', '朝内倾角（左右）', 22, 0, 50, 1, '°'),
    P.num('pitch', '俯仰倾角（正数 = 上沿往后倒）', i === 11 ? 18 : 6, -30, 40, 1, '°'),
    P.num('thick', '卡片厚度', 1, 0, 2.5, 0.05),
    P.num('chamfer', '切角大小', 1, 0, 2.5, 0.05),
    P.num('shadow', '投影浓度', 1, 0, 2, 0.05),
    P.num('sway', '悬浮摆动幅度', 0.8, 0, 3, 0.05),
    { ...P.num('swaySec', '摆动周期', 5, 1.5, 12, 0.1, '秒', 'anim'), when: [{ key: 'sway', not: [0] }] },
    P.pick('enter', '入场方式', i === 9 ? 'fade' : ['flip', 'rise', 'slide', 'zoom'][i % 4]!, ENTER_MODES),
    P.num('inSec', '入场时长', 0.6, 0.15, 2, 0.02, '秒', 'anim'),
    ...(slots > 1 ? [P.num('stagger', '逐张出现间隔', 0.16, 0, 0.6, 0.01, '秒', 'anim')] : []),
    P.pick('exit', '出场方式', 'fade', EXIT_MODES),
    P.num('outSec', '出场时长', 0.35, 0.1, 1.2, 0.01, '秒', 'anim')
  ]
}

/** 素材摆在哪：auto 按人脸避开（横屏放人脸另一侧，竖屏放人脸上方或下方） */
export function mediaArea(w: number, h: number, face: Box, place: string): Box {
  const portrait = h > w * 1.08
  if (place === 'center') return portrait ? { x: w * 0.05, y: h * 0.2, w: w * 0.9, h: h * 0.5 } : { x: w * 0.14, y: h * 0.08, w: w * 0.72, h: h * 0.68 }
  if (place === 'top') return portrait ? { x: w * 0.05, y: h * 0.06, w: w * 0.9, h: h * 0.3 } : { x: w * 0.06, y: h * 0.05, w: w * 0.88, h: h * 0.38 }
  if (portrait) {
    if (place === 'left' || place === 'right') return { x: place === 'left' ? w * 0.04 : w * 0.36, y: h * 0.45, w: w * 0.6, h: h * 0.32 }
    const below = face.y + face.h / 2 < h * 0.45
    return below ? { x: w * 0.05, y: Math.max(h * 0.44, face.y + face.h * 1.25), w: w * 0.9, h: h * 0.31 } : { x: w * 0.05, y: h * 0.06, w: w * 0.9, h: h * 0.3 }
  }
  const left = place === 'left' || (place === 'auto' && face.x + face.w / 2 > w / 2)
  return { x: left ? w * 0.035 : w * 0.515, y: h * 0.08, w: w * 0.45, h: h * 0.67 }
}

export type Pic = { img: CanvasImageSource; iw: number; ih: number } | null

/** 素材卡面：卡框 + 素材（没素材时画占位图）+ 底部标签条 */
export function picFace(sk: Skin, pic: Pic, o: { fit: string; frame: number; label?: string; slot: number; zoom?: number; dark?: boolean }) {
  return (g: Ctx, w: number, h: number): void => {
    g.fillStyle = sk.face
    g.fillRect(0, 0, w, h)
    const m = o.frame * Math.min(w, h)
    const lh = o.label ? Math.min(h * 0.16, w * 0.12) : 0
    const iw = w - m * 2
    const ih = h - m * 2 - lh
    if (pic) {
      if (o.fit === 'contain') {
        g.fillStyle = rgba(sk.accent2, 0.2)
        g.fillRect(m, m, iw, ih)
      }
      coverAt(g, pic.img, pic.iw, pic.ih, m, m, iw, ih, 0.5, 0.5, o.zoom ?? 1, o.fit === 'contain')
    } else {
      // 没素材时的占位图（4:3）：也按「素材适配」和推近倍数画，面板里调这两项能直接看到效果
      g.fillStyle = rgba(sk.accent2, 0.2)
      g.fillRect(m, m, iw, ih)
      const pa = 4 / 3
      const fitW = o.fit === 'contain' ? Math.min(iw, ih * pa) : Math.max(iw, ih * pa)
      const fitH = fitW / pa
      const z = o.zoom ?? 1
      const pw = fitW * z
      const ph = fitH * z
      const px = m + (iw - pw) / 2
      const py = m + (ih - ph) / 2
      g.save()
      g.beginPath(); g.rect(m, m, iw, ih); g.clip()
      const grad = g.createLinearGradient(0, py, 0, py + ph)
      grad.addColorStop(0, mixColor('#FFFFFF', sk.accent2, 0.45))
      grad.addColorStop(1, mixColor('#FFFFFF', sk.accent, 0.3))
      g.fillStyle = grad
      g.fillRect(px, py, pw, ph)
      g.fillStyle = rgba(sk.accent, 0.35)
      g.beginPath()
      g.moveTo(px + pw * 0.1, py + ph * 0.85); g.lineTo(px + pw * 0.38, py + ph * 0.45); g.lineTo(px + pw * 0.55, py + ph * 0.68)
      g.lineTo(px + pw * 0.7, py + ph * 0.52); g.lineTo(px + pw * 0.9, py + ph * 0.85); g.closePath(); g.fill()
      g.beginPath(); g.arc(px + pw * 0.74, py + ph * 0.26, Math.min(pw, ph) * 0.08, 0, Math.PI * 2); g.fill()
      g.restore()
      write(g, `素材 ${'ABC'[o.slot] ?? ''}`, m + iw / 2, m + ih * 0.12, Math.min(ih * 0.09, iw * 0.08), iw * 0.6, rgba(sk.ink, 0.6), 700, 'center', sk.font)
    }
    if (o.label) {
      g.fillStyle = o.dark ? sk.face : '#FFFFFF'
      g.fillRect(m, h - m - lh, iw, lh)
      g.fillStyle = sk.accent
      g.fillRect(m, h - m - lh, lh * 0.18, lh)
      write(g, o.label, m + lh * 0.45, h - m - lh / 2, lh * 0.5, iw - lh * 0.6, o.dark ? '#FFFFFF' : sk.ink, 750, 'left', sk.font)
    }
  }
}

export const clampScale = (v: number): number => clamp(v, 0.3, 1.4)
