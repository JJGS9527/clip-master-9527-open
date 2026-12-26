/**
 * 白卡讲解的图标（白色图形画在彩色圆底上）：灯泡 / 问号 / 点赞 / 踩 / 时钟 / 铃 / 锁 / 礼物 / 奖杯 / 眼睛 / 加号。
 * 坐标按圆半径 r 归一化，画在 (0,0) 为中心的局部坐标里；贴纸和卡片的图标头共用（fxWcardMarks.ts）。
 */
import { font } from './fxCleanKit'
import type { Ctx } from './fxWcardKit'

const TAU = Math.PI * 2
export const BADGE_GLYPHS = new Set(['bulb', 'question', 'thumb', 'thumbdown', 'clock', 'bell', 'lock', 'gift', 'trophy', 'eye', 'plus'])

/** 竖大拇指（踩 = 转 180°）：袖口 + 手掌轮廓，指节缝用圆底颜色画出来 */
function thumb(c: Ctx, r: number, tone: string): void {
  c.beginPath()
  c.roundRect(-0.5 * r, -0.04 * r, 0.2 * r, 0.5 * r, 0.05 * r)
  c.fill()
  c.beginPath()
  c.moveTo(-0.22 * r, -0.01 * r)
  c.lineTo(-0.1 * r, -0.04 * r)
  c.bezierCurveTo(0, -0.14 * r, 0.03 * r, -0.28 * r, 0.03 * r, -0.4 * r)
  c.bezierCurveTo(0.03 * r, -0.53 * r, 0.25 * r, -0.52 * r, 0.25 * r, -0.34 * r)
  c.bezierCurveTo(0.25 * r, -0.24 * r, 0.22 * r, -0.14 * r, 0.19 * r, -0.07 * r)
  c.lineTo(0.38 * r, -0.07 * r)
  c.bezierCurveTo(0.52 * r, -0.07 * r, 0.52 * r, 0.11 * r, 0.41 * r, 0.11 * r)
  c.bezierCurveTo(0.5 * r, 0.14 * r, 0.48 * r, 0.27 * r, 0.38 * r, 0.28 * r)
  c.bezierCurveTo(0.45 * r, 0.31 * r, 0.42 * r, 0.47 * r, 0.3 * r, 0.47 * r)
  c.lineTo(-0.02 * r, 0.47 * r)
  c.lineTo(-0.22 * r, 0.39 * r)
  c.closePath()
  c.fill()
  c.save()
  c.strokeStyle = tone
  c.lineWidth = 0.035 * r
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(0.22 * r, 0.11 * r)
  c.lineTo(0.41 * r, 0.11 * r)
  c.moveTo(0.22 * r, 0.28 * r)
  c.lineTo(0.38 * r, 0.28 * r)
  c.stroke()
  c.restore()
}

/** 白色图形（局部坐标，中心 0,0；r = 圆底半径）；tone = 圆底颜色（挖空的部分用它） */
export function badgeGlyph(c: Ctx, id: string, r: number, tone: string): void {
  c.fillStyle = '#ffffff'
  c.strokeStyle = '#ffffff'
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.lineWidth = r * 0.11
  if (id === 'bulb') {
    c.beginPath()
    c.arc(0, -0.12 * r, 0.34 * r, Math.PI * 0.8, Math.PI * 2.2)
    c.lineTo(0.14 * r, 0.24 * r)
    c.lineTo(-0.14 * r, 0.24 * r)
    c.closePath()
    c.fill()
    c.fillRect(-0.14 * r, 0.3 * r, 0.28 * r, 0.08 * r)
    c.fillRect(-0.1 * r, 0.42 * r, 0.2 * r, 0.07 * r)
  } else if (id === 'question') {
    font(c, r * 1.15, 900)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText('?', 0, r * 0.06)
  } else if (id === 'thumb' || id === 'thumbdown') {
    c.save()
    if (id === 'thumbdown') c.rotate(Math.PI)
    thumb(c, r, tone)
    c.restore()
  } else if (id === 'clock') {
    c.beginPath()
    c.arc(0, 0, 0.44 * r, 0, TAU)
    c.stroke()
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(0, -0.28 * r)
    c.moveTo(0, 0)
    c.lineTo(0.2 * r, 0.12 * r)
    c.stroke()
  } else if (id === 'bell') {
    c.beginPath()
    c.moveTo(-0.38 * r, 0.24 * r)
    c.quadraticCurveTo(-0.3 * r, 0.12 * r, -0.3 * r, -0.08 * r)
    c.quadraticCurveTo(-0.28 * r, -0.42 * r, 0, -0.42 * r)
    c.quadraticCurveTo(0.28 * r, -0.42 * r, 0.3 * r, -0.08 * r)
    c.quadraticCurveTo(0.3 * r, 0.12 * r, 0.38 * r, 0.24 * r)
    c.closePath()
    c.fill()
    c.beginPath()
    c.arc(0, 0.34 * r, 0.1 * r, 0, TAU)
    c.fill()
  } else if (id === 'lock') {
    c.beginPath()
    c.arc(0, -0.12 * r, 0.22 * r, Math.PI, 0)
    c.stroke()
    c.beginPath()
    c.roundRect(-0.34 * r, -0.1 * r, 0.68 * r, 0.52 * r, 0.08 * r)
    c.fill()
    c.fillStyle = tone
    c.beginPath()
    c.arc(0, 0.12 * r, 0.07 * r, 0, TAU)
    c.fill()
  } else if (id === 'gift') {
    c.fillRect(-0.36 * r, -0.12 * r, 0.72 * r, 0.52 * r)
    c.fillRect(-0.42 * r, -0.26 * r, 0.84 * r, 0.16 * r)
    c.beginPath()
    c.ellipse(-0.14 * r, -0.36 * r, 0.14 * r, 0.09 * r, 0.4, 0, TAU)
    c.ellipse(0.14 * r, -0.36 * r, 0.14 * r, 0.09 * r, -0.4, 0, TAU)
    c.fill()
    c.fillStyle = tone
    c.fillRect(-0.05 * r, -0.26 * r, 0.1 * r, 0.66 * r)
  } else if (id === 'trophy') {
    c.beginPath()
    c.moveTo(-0.3 * r, -0.4 * r)
    c.lineTo(0.3 * r, -0.4 * r)
    c.quadraticCurveTo(0.3 * r, 0.1 * r, 0, 0.12 * r)
    c.quadraticCurveTo(-0.3 * r, 0.1 * r, -0.3 * r, -0.4 * r)
    c.fill()
    c.fillRect(-0.06 * r, 0.1 * r, 0.12 * r, 0.18 * r)
    c.fillRect(-0.22 * r, 0.28 * r, 0.44 * r, 0.1 * r)
    c.lineWidth = r * 0.08
    c.beginPath()
    c.arc(-0.3 * r, -0.22 * r, 0.12 * r, Math.PI * 0.5, Math.PI * 1.5)
    c.moveTo(0.3 * r, -0.34 * r)
    c.arc(0.3 * r, -0.22 * r, 0.12 * r, -Math.PI * 0.5, Math.PI * 0.5)
    c.stroke()
  } else if (id === 'eye') {
    c.beginPath()
    c.moveTo(-0.46 * r, 0)
    c.quadraticCurveTo(0, -0.42 * r, 0.46 * r, 0)
    c.quadraticCurveTo(0, 0.42 * r, -0.46 * r, 0)
    c.fill()
    c.fillStyle = tone
    c.beginPath()
    c.arc(0, 0, 0.15 * r, 0, TAU)
    c.fill()
  } else {
    c.lineWidth = r * 0.17
    c.beginPath()
    c.moveTo(-0.34 * r, 0)
    c.lineTo(0.34 * r, 0)
    c.moveTo(0, -0.34 * r)
    c.lineTo(0, 0.34 * r)
    c.stroke()
  }
}
