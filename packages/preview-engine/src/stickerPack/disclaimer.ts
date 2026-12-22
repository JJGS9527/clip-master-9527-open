/**
 * 免责声明 / 声明卡：黑底红标题 + 逐行白字。
 *
 * 两种版式：
 * - 长文声明（参考图 1）：红色大标题从上方落下，白字一行一行出现。
 * - 警示三角（参考图 2）：标题上方多一个红色警告三角，其余相同。
 *
 * 画面里的所有文案默认都是英文（品牌名 ClipMaster9527），不出现中文。
 * 标题 / 正文 / 出场都提供多种动画；默认出场是「变暗消失」。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { pColor, pRange, pSelect, pText, pToggle, pack, F, TAU, c01, ease, mix, rgba } from './kit'

const FONT_OPTIONS: Array<[string, string]> = [
  ['serif', '衬线体（默认）'],
  ['en', '无衬线'],
  ['black', '特粗黑'],
  ['cond', '窄体'],
  ['mono', '等宽'],
  ['script', '英文花体'],
  ['hand', '英文手写'],
  ['hei', '中文黑体']
]
const FONT_FAMILY: Record<string, string> = {
  serif: F.serif,
  en: F.en,
  black: F.black,
  cond: F.cond,
  mono: F.mono,
  script: F.script,
  hand: F.hand,
  hei: F.hei
}

const RED = '#E11D2E'
const WHITE = '#F5F5F5'
const INK = '#000000'
const BODY =
  'ClipMaster9527 is an AI video editing software built to help creators edit faster and smarter. ' +
  'Follow me, and I\'ll teach you how to learn editing step by step. ' +
  'From cutting and subtitles to sound design and visual effects, I\'ll share practical tips and simple workflows ' +
  'to help you turn raw footage into polished videos. ' +
  'Subscribe now and start creating better content today.'

function fontOf(size: number, family: string, weight: number): string {
  return K.font(size, family, weight)
}

/** 把正文按宽度折行；保留用户输入的换行。 */
function wrapLines(s: K.S, text: string, maxW: number, size: number, family: string, weight: number): string[] {
  const c = s.c
  c.save()
  c.font = fontOf(size, family, weight)
  const out: string[] = []
  for (const para of text.split('\n')) {
    const words = para.split(/\s+/).filter(Boolean)
    if (!words.length) {
      out.push('')
      continue
    }
    let line = ''
    for (const word of words) {
      const next = line ? `${line} ${word}` : word
      if (c.measureText(next).width <= maxW || !line) {
        line = next
      } else {
        out.push(line)
        line = word
      }
    }
    if (line) out.push(line)
  }
  c.restore()
  return out
}

/** 整屏黑底。用画布像素坐标画，不受贴纸位移 / 缩放影响。 */
function fullBackdrop(s: K.S, alpha: number, color: string): void {
  if (alpha <= 0.001) return
  const c = s.c
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha *= c01(alpha)
  c.fillStyle = color
  c.fillRect(0, 0, c.canvas.width, c.canvas.height)
  c.restore()
}

function drawAlert(s: K.S, y: number, k: number, color: string): void {
  const c = s.c
  const size = 13
  c.save()
  c.translate(0, y)
  c.scale(Math.max(0.001, k), Math.max(0.001, k))
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.strokeStyle = color
  c.lineWidth = size * 0.12
  c.shadowColor = rgba(color, 0.75)
  c.shadowBlur = size * 0.55
  c.beginPath()
  c.moveTo(0, -size * 0.9)
  c.lineTo(size * 0.95, size * 0.72)
  c.lineTo(-size * 0.95, size * 0.72)
  c.closePath()
  c.stroke()
  c.shadowBlur = 0
  c.fillStyle = color
  c.beginPath()
  c.roundRect(-size * 0.1, -size * 0.42, size * 0.2, size * 0.62, size * 0.1)
  c.fill()
  c.beginPath()
  c.arc(0, size * 0.34, size * 0.11, 0, TAU)
  c.fill()
  c.restore()
}

function bodyLine(
  s: K.S,
  text: string,
  y: number,
  size: number,
  family: string,
  weight: number,
  color: string,
  alpha: number,
  dx = 0,
  dy = 0,
  sc = 1
): void {
  const c = s.c
  if (alpha <= 0.002) return
  c.save()
  c.globalAlpha *= c01(alpha)
  c.translate(dx, dy)
  if (sc !== 1) {
    c.translate(0, y)
    c.scale(sc, sc)
    c.translate(0, -y)
  }
  K.text(s, text, 0, y, { size, font: family, weight, fill: color, maxW: 295 })
  c.restore()
}

function drawBodyWords(
  s: K.S,
  text: string,
  y: number,
  size: number,
  family: string,
  weight: number,
  color: string,
  u: number
): void {
  const words = text.split(' ')
  if (!words.length) return
  const widths = words.map((word) => K.measure(s, word, size, family, weight))
  const gap = K.measure(s, ' ', size, family, weight)
  const total = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, words.length - 1)
  let x = -total / 2
  const c = s.c
  c.save()
  const baseAlpha = c.globalAlpha
  c.textAlign = 'left'
  words.forEach((word, i) => {
    const p = c01(u * words.length - i)
    if (p > 0) {
      c.globalAlpha = baseAlpha * p
      K.text(s, word, x, y, { size, font: family, weight, fill: color, align: 'left' })
    }
    x += widths[i] + gap
  })
  c.globalAlpha = baseAlpha
  c.restore()
}

function draw(s: K.S, alert: boolean): void {
  const c = s.c
  const title = s.str('text', 'ClipMaster9527')
  const body = s.str('text2', BODY)
  const accent = s.col('accent', RED)
  const bodyColor = s.col('bodyColor', WHITE)
  const bgColor = s.col('bgColor', INK)
  const titleFamily = FONT_FAMILY[String(s.v.titleFont ?? 'serif')] ?? F.serif
  const bodyFamily = FONT_FAMILY[String(s.v.bodyFont ?? 'serif')] ?? F.serif
  const titleAnim = String(s.v.titleAnim ?? 'drop')
  const bodyAnim = String(s.v.bodyAnim ?? 'lineUp')
  const exitAnim = String(s.v.exitAnim ?? 'dark')
  const titleSize = Math.max(8, s.num('titleSize', 20))
  const bodySize = Math.max(4, s.num('bodySize', 12.5))
  const lineStagger = Math.max(0, s.num('lineStagger', 0.06))
  const bodyInSec = Math.max(0.05, s.num('bodyInSec', 0.24))
  const titleInSec = Math.max(0.05, s.num('titleInSec', 0.7))
  const titleHold = Math.max(0, s.num('titleHold', 0.25))
  const exitSec = Math.max(0.05, s.num('exitSec', 0.68))
  const masterSpeed = Math.max(0.05, s.num('speed', 1))
  const titleSpeed = Math.max(0.1, s.num('titleSpeed', 1))
  const bodySpeed = Math.max(0.1, s.num('bodySpeed', 1))
  // 标题 / 正文各走各的时间轴，互不影响
  const titleTime = s.rt * masterSpeed * titleSpeed
  const bodyTime = s.rt * masterSpeed * bodySpeed
  const tTitle = (dur: number, delay = 0): number => c01((titleTime - delay) / Math.max(0.001, dur))
  const tBody = (dur: number, delay = 0): number => c01((bodyTime - delay) / Math.max(0.001, dur))
  const bgA = c01(s.num('bgOpacity', 1))
  const out = s.out(exitSec)

  // 出场：默认「变暗消失」；其它几种也都在这里统一算。
  let exitA = 1
  let textDark = 0
  let textScale = 1
  let textScaleY = 1
  let exitBlur = 0
  let textDy = 0
  let jitterX = 0
  let wipeK = 0
  if (exitAnim === 'cut') {
    if (out > 0.32) return
  } else if (exitAnim === 'dark') {
    exitA = 1 - ease.in2(out)
    textDark = ease.in2(out)
  } else if (exitAnim === 'zoom') {
    exitA = 1 - ease.in2(out)
    textScale = 1 - 0.18 * ease.in2(out)
  } else if (exitAnim === 'slide') {
    exitA = 1 - ease.in2(out)
    textDy = ease.in2(out) * 80
  } else if (exitAnim === 'glitch') {
    exitA = 1 - ease.in2(out)
    jitterX = Math.sin(out * 90) * 7 * out
  } else if (exitAnim === 'wipe') {
    exitA = 1 - Math.max(0, (out - 0.72) / 0.28)
    wipeK = ease.in2(Math.min(1, out / 0.72))
  } else if (exitAnim === 'slideUp') {
    exitA = 1 - ease.in2(out)
    textDy = -ease.in2(out) * 80
  } else if (exitAnim === 'blur') {
    exitA = 1 - ease.in2(out)
    exitBlur = ease.in2(out) * 9
  } else if (exitAnim === 'collapse') {
    exitA = 1 - ease.in2(out)
    textScaleY = Math.max(0.01, 1 - ease.in2(out))
  } else {
    exitA = 1 - ease.in2(out)
  }

  fullBackdrop(s, bgA * (exitAnim === 'cut' ? 1 : Math.max(0, exitA)), bgColor)
  if (exitA <= 0.002) return

  const upper = s.on('upper', true)
  const titleText = upper ? title.toUpperCase() : title
  const titleU = tTitle(titleInSec, 0.04)
  const shownTitle = titleAnim === 'type'
    ? titleText.slice(0, Math.ceil(titleText.length * titleU))
    : titleText
  // 全屏版式：横向按画幅宽度换行，标题 + 正文作为一个整体在画幅里居中
  const frameW = c.canvas.width / Math.max(1, s.k)
  const frameH = c.canvas.height / Math.max(1, s.k)
  const maxTitleW = Math.min(300, frameW * 0.68)
  const bodyMaxW = Math.min(292, frameW * 0.82)
  const fitted = K.fitSize(s, shownTitle || titleText, titleSize, maxTitleW, titleFamily, 900, 2)
  const actualSize = Math.min(titleSize, fitted)
  const titleH = actualSize * 1.15
  const iconBlock = alert ? 30 : 0
  const gap = Math.max(8, frameH * 0.038)
  const maxTotalH = frameH * 0.82
  let fittedBodySize = bodySize
  let lines = wrapLines(s, body, bodyMaxW, fittedBodySize, bodyFamily, 600)
  let lineH = fittedBodySize * 1.56
  let totalH = iconBlock + titleH + gap + lines.length * lineH
  let guard = 0
  while (totalH > maxTotalH && fittedBodySize > 5 && guard < 14) {
    fittedBodySize *= 0.92
    lines = wrapLines(s, body, bodyMaxW, fittedBodySize, bodyFamily, 600)
    lineH = fittedBodySize * 1.56
    totalH = iconBlock + titleH + gap + lines.length * lineH
    guard += 1
  }
  const top = -totalH / 2
  const iconY = top + iconBlock / 2
  const titleY = top + iconBlock + titleH / 2
  const bodyY = top + iconBlock + titleH + gap + lineH / 2
  const titleColor = mix(accent, INK, textDark)
  const whiteText = mix(bodyColor, INK, textDark)
  let titleA = titleU
  let titleDx = 0
  let titleDy = 0
  let titleSc = 1
  let titleFlip = 1
  let titleClip = 1
  let titleBlur = 0
  if (titleAnim === 'drop') {
    const e = ease.back(titleU, 1.15)
    titleDy = (1 - e) * -92
    titleA = c01(titleU * 1.6)
  } else if (titleAnim === 'rise') {
    titleDy = (1 - ease.out3(titleU)) * 64
  } else if (titleAnim === 'fade') {
    titleDy = (1 - titleU) * -12
    titleA = ease.out2(titleU)
  } else if (titleAnim === 'scale') {
    titleSc = 0.55 + 0.45 * ease.back(titleU, 1.4)
  } else if (titleAnim === 'flip') {
    titleFlip = Math.max(0.001, ease.out3(titleU))
  } else if (titleAnim === 'wipe') {
    titleClip = ease.io3(titleU)
  } else if (titleAnim === 'type') {
    titleA = titleU > 0 ? 1 : 0
  } else if (titleAnim === 'slideLeft') {
    titleDx = (1 - ease.out3(titleU)) * 110
  } else if (titleAnim === 'slideRight') {
    titleDx = (1 - ease.out3(titleU)) * -110
  } else if (titleAnim === 'bounce') {
    titleSc = 0.5 + 0.5 * ease.back(titleU, 1.7)
    titleA = c01(titleU * 1.5)
  } else if (titleAnim === 'blur') {
    titleA = ease.out2(titleU)
    titleBlur = (1 - titleU) * 7
  }
  if (titleAnim === 'type') titleA = titleU <= 0 ? 0 : 1

  c.save()
  c.globalAlpha *= c01(Math.max(0, exitA)) * c01(textDark > 0 ? 1 - textDark * 0.75 : 1)
  c.translate(jitterX, textDy)
  if (textScale !== 1 || textScaleY !== 1) c.scale(textScale, textScale * textScaleY)
  if (exitBlur > 0.1) c.filter = `blur(${exitBlur.toFixed(2)}px)`
  if (wipeK > 0) {
    c.beginPath()
    c.rect(-420, -420, 840, 840 * Math.max(0, 1 - wipeK))
    c.clip()
  }
  if (alert) {
    const iconU = c01(s.in(0.35, 0))
    if (iconU > 0) drawAlert(s, iconY, iconU * (0.75 + 0.25 * ease.back(iconU, 1.2)), titleColor)
  }
  c.save()
  c.translate(titleDx, titleDy)
  if (titleBlur > 0.1) c.filter = `blur(${titleBlur.toFixed(2)}px)`
  if (titleFlip !== 1) {
    c.translate(0, titleY)
    c.scale(1, titleFlip)
    c.translate(0, -titleY)
  }
  if (titleSc !== 1) {
    c.translate(0, titleY)
    c.scale(titleSc, titleSc)
    c.translate(0, -titleY)
  }
  if (titleA > 0.002) {
    c.globalAlpha *= c01(titleA)
    if (titleClip < 1) {
      c.beginPath()
      c.rect(-maxTitleW / 2, titleY - actualSize * 1.3, maxTitleW * titleClip, actualSize * 2.6)
      c.clip()
    }
    K.text(s, shownTitle, 0, titleY, {
      size: actualSize,
      font: titleFamily,
      weight: 900,
      fill: titleColor,
      maxW: maxTitleW,
      sp: 2,
      st: [[rgba(INK, 0.55), 2.5]],
      sh: ['rgba(0,0,0,0.45)', 8, 3]
    })
    if (titleAnim === 'type' && titleU > 0 && titleU < 1) {
      const tw = K.measure(s, shownTitle, actualSize, titleFamily, 900, 2)
      c.fillStyle = accent
      c.fillRect(tw / 2 + 3, titleY - actualSize * 0.45, 2.5, actualSize * 0.9)
    }
  }
  c.restore()

  // 正文逐行 / 逐词 / 打字机：标题完整入场后，先停顿 titleHold 秒再开始
  const bodyStart = (titleInSec * bodySpeed) / Math.max(0.1, titleSpeed) + titleHold
  lines.forEach((line, i) => {
    // 逐行：上一行动画完整播完，再停顿 lineStagger 秒，才开始下一行
    const delay = bodyStart + i * (bodyInSec + lineStagger)
    const u = tBody(bodyInSec, delay)
    const y = bodyY + i * lineH
    if (bodyAnim === 'type' || bodyAnim === 'charLR') {
      const count = Math.floor(u * Math.max(1, line.length))
      const shown = line.slice(0, count)
      if (shown) bodyLine(s, shown, y, fittedBodySize, bodyFamily, 600, whiteText, 1)
      return
    }
    if (bodyAnim === 'word') {
      drawBodyWords(s, line, y, fittedBodySize, bodyFamily, 600, whiteText, u)
      return
    }
    if (u <= 0.002) return
    let dy = 0
    let dx = 0
    let sc = 1
    let alpha = u
    if (bodyAnim === 'lineUp') {
      dy = (1 - ease.out3(u)) * 16
    } else if (bodyAnim === 'lineDown') {
      dy = (1 - ease.out3(u)) * -16
    } else if (bodyAnim === 'slide') {
      dx = (1 - ease.out3(u)) * 90
    } else if (bodyAnim === 'pop') {
      sc = 0.72 + 0.28 * ease.back(u, 1.25)
      alpha = c01(u * 1.3)
    } else if (bodyAnim === 'zoom') {
      sc = 0.72 + 0.28 * ease.back(u, 1.3)
      alpha = c01(u * 1.2)
    } else if (bodyAnim === 'wipeLR') {
      const w = K.measure(s, line, fittedBodySize, bodyFamily, 600)
      c.save()
      c.beginPath()
      c.rect(-w / 2, y - fittedBodySize * 0.9, w * u, fittedBodySize * 1.8)
      c.clip()
      bodyLine(s, line, y, fittedBodySize, bodyFamily, 600, whiteText, 1)
      c.restore()
      return
    } else if (bodyAnim === 'mask') {
      c.save()
      c.beginPath()
      c.rect(-150, y - fittedBodySize, 300, fittedBodySize * 2 * u)
      c.clip()
      bodyLine(s, line, y, fittedBodySize, bodyFamily, 600, whiteText, 1)
      c.restore()
      return
    } else if (bodyAnim === 'maskUp') {
      c.save()
      c.beginPath()
      c.rect(-150, y + fittedBodySize - fittedBodySize * 2 * u, 300, fittedBodySize * 2 * u)
      c.clip()
      bodyLine(s, line, y, fittedBodySize, bodyFamily, 600, whiteText, 1)
      c.restore()
      return
    } else if (bodyAnim === 'blur') {
      c.save()
      c.filter = `blur(${((1 - u) * 5).toFixed(2)}px)`
      bodyLine(s, line, y, fittedBodySize, bodyFamily, 600, whiteText, u)
      c.restore()
      return
    }
    bodyLine(s, line, y, fittedBodySize, bodyFamily, 600, whiteText, alpha, dx, dy, sc)
  })
  c.restore()
}

const PARAMS = [
  pText('text', '标题', 'ClipMaster9527'),
  pText('text2', '正文（英文）', BODY),
  pColor('accent', '标题颜色', RED),
  pColor('bodyColor', '正文颜色', WHITE),
  pColor('bgColor', '背景颜色', INK),
  pSelect('titleFont', '标题字体', 'serif', FONT_OPTIONS, 'look'),
  pSelect('bodyFont', '正文字体', 'serif', FONT_OPTIONS, 'look'),
  pSelect('titleAnim', '标题入场', 'drop', [
    ['drop', '从顶部下落'],
    ['fade', '淡入'],
    ['rise', '从下上浮'],
    ['scale', '弹入'],
    ['bounce', '弹入回弹'],
    ['flip', '翻入'],
    ['wipe', '遮罩揭开'],
    ['type', '打字机'],
    ['slideLeft', '从右滑入'],
    ['slideRight', '从左滑入'],
    ['blur', '模糊聚焦']
  ], 'anim'),
  pSelect('bodyAnim', '正文出现', 'lineUp', [
    ['lineUp', '逐行上浮'],
    ['lineDown', '逐行下落'],
    ['fade', '逐行淡入'],
    ['type', '打字机'],
    ['charLR', '逐字从左到右'],
    ['wipeLR', '遮罩从左到右'],
    ['word', '逐词出现'],
    ['slide', '逐行右滑'],
    ['pop', '逐行弹出'],
    ['zoom', '逐行放大'],
    ['mask', '遮罩从上到下'],
    ['maskUp', '遮罩从下到上'],
    ['blur', '模糊聚焦']
  ], 'anim'),
  pSelect('exitAnim', '出场动画', 'dark', [
    ['dark', '变暗消失（默认）'],
    ['fade', '淡出'],
    ['zoom', '缩小消失'],
    ['slide', '下滑消失'],
    ['glitch', '故障闪烁'],
    ['wipe', '擦除'],
    ['slideUp', '上滑消失'],
    ['blur', '模糊消失'],
    ['collapse', '压扁消失'],
    ['cut', '直接消失']
  ], 'anim'),
  pRange('titleSpeed', '标题速度（独立）', 1, 0.25, 3, 0.05, 'anim'),
  pRange('bodySpeed', '正文速度（独立）', 1, 0.25, 3, 0.05, 'anim'),
  pRange('titleInSec', '标题入场时长', 0.7, 0.2, 2, 0.05, 'anim', '秒'),
  pRange('titleHold', '标题结束后的停顿', 0.25, 0, 1.5, 0.05, 'anim', '秒'),
  pRange('bodyInSec', '正文每行动画时长', 0.24, 0.1, 2, 0.05, 'anim', '秒'),
  pRange('lineStagger', '上一行结束后的停顿', 0.06, 0, 0.6, 0.01, 'anim', '秒'),
  pRange('exitSec', '出场时长', 0.68, 0.1, 2, 0.05, 'anim', '秒'),
  pRange('titleSize', '标题字号', 20, 10, 40, 0.5, 'look'),
  pRange('bodySize', '正文字号', 12.5, 4, 20, 0.25, 'look'),
  pRange('bgOpacity', '背景不透明度', 1, 0, 1, 0.01, 'look'),
  pToggle('upper', '标题大写', true)
]

export const DISCLAIMER_STICKERS: StickerAssetDef[] = [
  pack({
    id: 'pk-text-disclaimer',
    name: '免责声明·长文',
    cat: 'disclaimer',
    box: [320, 180],
    at: [0.5, 0.5],
    scale: 1.5,
    sec: 9,
    exit: 'none',
    thumbAt: 4,
    kw: '免责声明 声明 版权 警告 disclaimer copyright warning 红字 白字 标题 逐行 英文',
    note: '黑底红标题从上方落下，白字逐行出现；结尾默认变暗消失。标题 / 正文 / 出场都可换动画。',
    params: PARAMS,
    draw: (s) => draw(s, false)
  }),
  pack({
    id: 'pk-text-disclaimer-alert',
    name: '免责声明·警示三角',
    cat: 'disclaimer',
    box: [320, 180],
    at: [0.5, 0.5],
    scale: 1.5,
    sec: 9,
    exit: 'none',
    thumbAt: 4,
    kw: '免责声明 声明 版权 警告 三角 disclaimer copyright warning 红字 白字 标题 逐行 英文',
    note: '标题上方多一个红色警告三角，其余与长文声明相同；默认仍是变暗消失。',
    params: PARAMS,
    draw: (s) => draw(s, true)
  })
]
