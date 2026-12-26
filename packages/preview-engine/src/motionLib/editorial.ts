import { outlineLabel } from '../deckRoundings'
import type { MotionParamDef } from '../motionParams'
import type { MotionAssetDef } from '../motion'
import { E, P, clamp, fillRR, motion, rgba, setFont, text, wrap, type M, type TO } from './kit'

function boxParam(key: string, label: string, value: number, min = 0): MotionParamDef {
  return { key, label, type: 'range', group: 'transform', min, max: 1, step: 0.001, default: value }
}

const bounds = [
  boxParam('boxX', '排版框左边', 0.08, 0),
  boxParam('boxY', '排版框上边', 0.12, 0),
  boxParam('boxW', '排版框宽度', 0.43, 0.05),
  boxParam('boxH', '排版框高度', 0.60, 0.05)
]

function panel(m: M) {
  const x = m.w * m.n('boxX')
  const y = m.h * m.n('boxY')
  const w = Math.min(m.w - x, m.w * m.n('boxW'))
  const h = Math.min(m.h - y, m.h * m.n('boxH'))
  const c = m.c
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  return { c, x, y, w, h, ink: m.s('ink'), accent: m.s('accent'), paper: m.s('paper') }
}

const palette = (ink: string, accent: string, paper: string) => [
  P.color('ink', '文字颜色', ink),
  P.color('accent', '强调颜色', accent),
  P.color('paper', '信息区底色', paper)
]
const timing = (sec: number) => P.num('inSec', '入场时长', sec, 0.1, 1.6, 0.01, '秒', 'anim')
const reveal = (m: M, offset = 0) => E.out3(clamp((m.t - offset) / m.n('inSec')))
const rows = (m: M) => m.s('items').split(/[|\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 5)
const linesAt = (m: M) => m.s('times').split(',').map((s) => Number.parseFloat(s))
const labelSize = (px: number, m: M) => Math.max(10, px * m.n('typeScale'))
const leftText = (c: M['c'], content: string, x: number, y: number, opts: TO) =>
  text(c, content, x, y, { align: 'left', ...opts })

const typeScale = P.num('typeScale', '文字字号倍率', 1, 0.65, 1.3, 0.01)

const recipe = motion({
  id: 'eb1-recipe-card', name: '晨光厨房 · 食谱卡', cat: 'eb1', sec: 5, build: 0.6,
  note: '基于排版框绘制，入场按时间线秒数计算。',
  params: [...bounds, ...palette('#362C24', '#BA503A', '#FFF9EF'), timing(0.36), typeScale,
    P.text('items', '食材或步骤（用竖线分隔）', '酸奶｜一勺|香蕉｜半根|肉桂｜少许'),
    P.text('times', '逐行入场时间（秒，逗号分隔）', ''),
    { ...P.num('stagger', '默认逐行间隔', 0.26, 0.1, 0.85, 0.01, '秒', 'anim'), when: [{ key: 'times', is: [''] }] },
    P.text('label', '卡片题签', '配料清单')],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const list = rows(m)
    const times = linesAt(m)
    const compact = w / h > 2.6
    const top = h * (compact ? 0.20 : 0.23)
    const height = h * (compact ? 0.68 : 0.66) / Math.max(list.length, 1)
    fillRR(c, x, y, w, h, Math.min(h, w) * 0.045, paper)
    c.save()
    c.globalAlpha *= reveal(m)
    const inset = Math.min(h, w) * 0.016
    outlineLabel(c, { x: x + inset, y: y + inset, w: w - inset * 2, h: h - inset * 2 }, rgba(accent, 0.58),
      Math.min(h, w) * 0.039, Math.max(1, h * 0.006))
    c.restore()
    leftText(c, m.s('label'), x + w * 0.065, y + top * 0.53, { size: labelSize(Math.min(w * 0.06, top * 0.50), m), fam: 'mono', color: accent, weight: 650, base: 'middle', maxW: w * 0.86 })
    list.forEach((item, i) => {
      const p = reveal(m, Number.isFinite(times[i]) ? times[i] : i * m.n('stagger'))
      const row = y + top + (i + 0.5) * height
      c.save()
      c.globalAlpha *= p
      const [left, quantity] = item.split(/[：:｜]/, 2)
      const px = labelSize(Math.min(height * 0.6, w * 0.075), m)
      leftText(c, String(i + 1).padStart(2, '0'), x + w * 0.065, row, { size: px * 0.62, fam: 'mono', color: accent, base: 'middle', maxW: w * 0.13 })
      leftText(c, left, x + w * 0.22, row, { size: px, fam: 'serif', color: ink, weight: 550, base: 'middle', maxW: w * (quantity ? 0.46 : 0.68) })
      if (quantity) leftText(c, quantity.trim(), x + w * 0.92, row, { size: px * 0.8, fam: 'marker', color: accent, align: 'right', base: 'middle', maxW: w * 0.27 })
      c.restore()
    })
  }
})

const specimen = motion({
  id: 'eb1-specimen-label', name: '植物图鉴 · 编号标签和引线', cat: 'eb1', sec: 5, build: 0.7,
  note: '基于排版框绘制，入场按时间线秒数计算。',
  params: [...bounds, ...palette('#283525', '#5E7A55', '#FAF6EA'), timing(0.54), typeScale,
    P.text('label', '图版号', 'FIG. 01'), P.text('title', '图注主文', '用侧光看叶脉'), P.text('detail', '拉丁学名或注释', 'Nervatura'),
    P.num('leader', '引线长度', 0.28, 0.08, 0.5, 0.01)],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    const px = labelSize(Math.min(h * 0.32, w * 0.09), m)
    fillRR(c, x, y, w, h, Math.min(w, h) * 0.16, paper)
    outlineLabel(c, { x: x + 1, y: y + 1, w: w - 2, h: h - 2 }, rgba(accent, 0.4), Math.min(w, h) * 0.15, Math.max(1, h * 0.013))
    c.fillStyle = accent
    c.fillRect(x + w * 0.05, y + h * 0.18, w * m.n('leader') * k, Math.max(1, h * 0.009))
    c.beginPath()
    c.arc(x + w * 0.05, y + h * 0.18, Math.min(0.02 * h, 5), 0, Math.PI * 2)
    c.fill()
    c.globalAlpha *= k
    leftText(c, m.s('label'), x + w * 0.057, y + h * 0.34, { size: px * 0.54, fam: 'mono', color: accent, base: 'middle', maxW: w * 0.84 })
    leftText(c, m.s('title'), x + w * 0.057, y + h * 0.61, { size: px, fam: 'serif', color: ink, weight: 600, base: 'middle', maxW: w * 0.84 })
    leftText(c, m.s('detail'), x + w * 0.057, y + h * 0.85, { size: px * 0.61, fam: 'en', italic: true, color: ink, base: 'middle', maxW: w * 0.86 })
  }
})

const clinic = motion({
  id: 'eb1-care-steps', name: '雾蓝诊室 · 就诊说明条', cat: 'eb1', sec: 5, build: 0.9,
  note: '基于排版框绘制，入场按时间线秒数计算。',
  params: [...bounds, ...palette('#263645', '#B35748', '#F4F8F8'), timing(0.8), typeScale,
    P.text('items', '说明条目（用竖线分隔）', '资料名称|日期|存放位置'),
    P.text('times', '各条出现时间（秒，逗号分隔）', ''),
    { ...P.num('stagger', '默认逐行间隔', 0.30, 0.1, 0.85, 0.01, '秒', 'anim'), when: [{ key: 'times', is: [''] }] },
    P.num('radius', '说明条圆角（占条目高度）', 0.32, 0, 0.5, 0.01)],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const list = rows(m)
    const times = linesAt(m)
    const across = w / h > 2.5
    const count = Math.max(list.length, 1)
    const cellW = across ? w / count : w
    const cellH = across ? h * 0.78 : h / count
    list.forEach((item, i) => {
      const k = reveal(m, Number.isFinite(times[i]) ? times[i] : i * m.n('stagger'))
      const left = x + (across ? i * cellW : 0)
      const top = y + (across ? h * 0.1 : i * cellH) + (1 - k) * cellH * 0.25
      const px = labelSize(Math.min(cellH * 0.37, cellW * 0.095), m)
      c.save()
      c.globalAlpha *= k
      fillRR(c, left, top, cellW * 0.95, cellH * 0.86, cellH * m.n('radius'), paper)
      leftText(c, String(i + 1).padStart(2, '0'), left + cellW * 0.075, top + cellH * 0.44, { size: px * 0.65, fam: 'mono', color: accent, base: 'middle' })
      leftText(c, item, left + cellW * 0.235, top + cellH * 0.44, { size: px, color: ink, fam: 'sans', weight: 500, base: 'middle', maxW: cellW * 0.65 })
      c.restore()
    })
  }
})

const geometric = motion({
  id: 'eb2-geometry-cards', name: '包豪斯色块 · 几何信息拼版', cat: 'eb2', sec: 5, build: 0.65,
  note: '基于排版框绘制，入场按时间线秒数计算。',
  params: [...bounds, ...palette('#202222', '#D7263D', '#F6ECDD'), timing(0.34), typeScale,
    P.color('yellow', '方形颜色', '#F4C430'), P.color('blue', '三角形颜色', '#1B4D9B'),
    P.text('items', '版面内容（用竖线分隔）', '主题|日期|地点'),
    P.num('stagger', '色块进场间隔', 0.17, 0.05, 0.75, 0.01, '秒', 'anim')],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const list = rows(m).slice(0, 3)
    const colors = [accent, m.s('yellow'), m.s('blue')]
    const band = h / 3
    list.forEach((item, i) => {
      const k = reveal(m, i * m.n('stagger'))
      if (k <= 0) return
      const top = y + i * band
      const dim = Math.min(band * 0.68, w * 0.21)
      const sx = x + w * 0.085 - (1 - k) * dim
      c.save()
      c.globalAlpha *= k
      fillRR(c, x, top, w * k, band * 0.92, Math.min(w, band) * 0.12, paper)
      c.fillStyle = colors[i]
      if (i === 0) {
        c.beginPath()
        c.arc(sx + dim * 0.5, top + band * 0.47, dim * 0.5, 0, Math.PI * 2)
        c.fill()
      } else if (i === 1) c.fillRect(sx, top + (band * 0.94 - dim) / 2, dim, dim)
      else {
        c.beginPath()
        c.moveTo(sx + dim * 0.5, top + (band * 0.94 - dim) / 2)
        c.lineTo(sx + dim, top + (band * 0.94 + dim) / 2)
        c.lineTo(sx, top + (band * 0.94 + dim) / 2)
        c.closePath()
        c.fill()
      }
      leftText(c, item, x + w * 0.34, top + band * 0.46, { size: labelSize(Math.min(w * 0.093, band * 0.48), m), color: ink, fam: 'sans', weight: 900, base: 'middle', maxW: w * 0.59 })
      c.restore()
    })
  }
})

const quote = motion({
  id: 'eb2-quote-board', name: '行情报价板 · 报价和趋势', cat: 'eb2', sec: 5, build: 0.7,
  note: '基于排版框绘制，入场按时间线秒数计算。',
  params: [...bounds, ...palette('#F1ECE2', '#FFB000', '#1D1C17'), timing(0.44), typeScale,
    P.text('value', '单笔报价（使用时不显示表格）', ''),
    { ...P.text('label', '报价说明', '模拟报价'), when: [{ key: 'value', not: [''] }] },
    { ...P.text('items', '多笔报价（每项末尾填数值，用竖线分隔）', '10:00 100|10:15 102|10:30 101'), when: [{ key: 'value', is: [''] }] },
    { ...P.color('up', '趋势上行颜色', '#F05C4D'), when: [{ key: 'value', is: [''] }, { key: 'items', has: '|' }] },
    { ...P.color('down', '趋势下行颜色', '#41B985'), when: [{ key: 'value', is: [''] }, { key: 'items', has: '|' }] }],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    fillRR(c, x, y, w, h, Math.min(h, w) * 0.043, paper)
    c.save()
    c.globalAlpha *= k
    const inset = Math.min(h, w) * 0.012
    outlineLabel(c, { x: x + inset, y: y + inset, w: w - inset * 2, h: h - inset * 2 },
      rgba(accent, 0.58), Math.min(h, w) * 0.038, Math.max(1, h * 0.007))
    c.restore()
    if (m.s('value').trim()) {
      const value = m.s('value')
      const px = labelSize(Math.min(w * 0.26, h * 0.43), m)
      leftText(c, m.s('label'), x + w * 0.06, y + h * 0.27, { size: px * 0.28, color: ink, fam: 'mono', base: 'middle', maxW: w * 0.87 })
      c.save()
      c.beginPath()
      c.rect(x, y + h * 0.38, w, h * 0.57)
      c.clip()
      leftText(c, value, x + w * 0.06, y + h * (0.66 + 0.30 * (1 - k)), { size: px, color: accent, fam: 'cond', base: 'middle', maxW: w * 0.87 })
      c.restore()
      return
    }
    const entries = rows(m).map((item) => {
      const match = item.match(/^(.+?)\s+([+−-]?\d+(?:\.\d+)?)$/u)
      return { key: match?.[1] ?? item, value: match?.[2] ?? '' }
    })
    const series = entries.filter((entry) => /^\d{1,2}:\d{2}$/u.test(entry.key)).map((entry) => Number(entry.value)).filter(Number.isFinite)
    const listW = series.length > 1 ? w * 0.56 : w
    const step = h * 0.76 / Math.max(1, entries.length)
    entries.forEach((entry, i) => {
      const row = y + h * 0.18 + step * (i + 0.5)
      const px = labelSize(Math.min(step * 0.45, w * 0.068), m)
      c.fillStyle = rgba(ink, 0.19)
      c.fillRect(x + w * 0.05, row + step * 0.38, listW - w * 0.095, 1)
      leftText(c, entry.key, x + w * 0.05, row, { size: px * 0.86, color: ink, fam: 'mono', weight: 600, base: 'middle', maxW: listW * (entry.value ? 0.48 : 0.8) })
      leftText(c, entry.value, x + listW - w * 0.045, row, { size: px, color: accent, fam: 'mono', weight: 800, align: 'right', base: 'middle', maxW: listW * 0.34 })
    })
    if (series.length > 1) {
      const lx = x + w * 0.64
      const span = w * 0.30
      const low = Math.min(...series), range = Math.max(1e-6, Math.max(...series) - low)
      c.save()
      c.beginPath()
      c.rect(lx - 2, y, span * k + 4, h)
      c.clip()
      c.beginPath()
      series.forEach((n, i) => {
        const xx = lx + span * i / (series.length - 1)
        const yy = y + h * (0.74 - 0.46 * ((n - low) / range))
        if (i === 0) c.moveTo(xx, yy)
        else c.lineTo(xx, yy)
      })
      const delta = series[series.length - 1] - series[0]
      c.strokeStyle = delta === 0 ? accent : m.s(delta > 0 ? 'up' : 'down')
      c.lineWidth = Math.max(2, w * 0.006)
      c.stroke()
      c.restore()
    }
  }
})


const timeStamp = motion({
  id: 'eb1-day-timestamp', name: '一日时间戳 · 时刻与片段名', cat: 'eb1', sec: 5, build: 0.35,
  note: '把拍摄时间和当时的片段并排或上下摆放，适合日记和两格现场素材。',
  params: [...bounds, ...palette('#183A32', '#326552', '#F1F7F2'), timing(0.28), typeScale,
    P.num('corner', '框线圆角比例', 0.28, 0, 0.5, 0.01),
    P.num('edge', '框线宽度比例', 0.019, 0, 0.05, 0.001),
    P.text('stamp', '时刻或顺序', '08:10'), P.text('label', '片段描述', '出门前的十分钟')],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    const layout = w / Math.max(1,h) >= 2.45
    const H = h * k
    c.globalAlpha *= k
    const corner = Math.min(w, h) * m.n('corner')
    const edge = h * m.n('edge')
    fillRR(c, x + 1, y + (h-H)/2 + 1, w - 2, H - 2, corner, paper)
    if (edge > 0) outlineLabel(c, { x: x + 1, y: y + (h-H)/2 + 1, w: w - 2, h: H - 2 }, rgba(accent, 0.57), corner, edge)
    const stampX = x + (layout ? 0.04 : 0.085) * w
    const stampY = y + h * (layout ? 0.50 : 0.36)
    const stampSize = labelSize(Math.min(h * (layout ? 0.43 : 0.30), w * 0.21), m)
    const stampW = leftText(c, m.s('stamp'), stampX, stampY,
      { size: stampSize, weight: 700, fam: 'mono', color: accent, base: 'middle', maxW: w * (layout ? 0.27 : 0.82) })
    const descX = layout ? stampX + stampW + w * 0.055 : stampX
    leftText(c, m.s('label'), descX, y + h * (layout ? 0.5 : 0.69), {
      size: labelSize(Math.min(w * 0.12, h * (layout ? 0.36 : 0.23)), m), weight: 650, fam: 'sans',
      color: ink, base: 'middle', maxW: x + w * 0.94 - descX
    })
  }
})
const revealStep = motion({
  id: 'eb2-reels-reveal', name: '先看结果 · 揭晓字卡', cat: 'eb2', sec: 4, build: 0.32,
  note: '插入结果、起点、过程证据时给出一张短标签，留空说明可显示单行。',
  params: [...bounds, ...palette('#FFF0FC', '#FFB4D6', '#37263A'), timing(0.24), typeScale,
    P.num('corner', '字卡圆角比例', 0.14, 0, 0.5, 0.01),
    P.num('edge', '框线宽度（占画面高）', 0.0017, 0, 0.008, 0.0001),
    { ...P.color('badgeInk', '阶段标签文字颜色', '#221826'), when: [{ key: 'stamp', not: [''] }] },
    P.text('stamp', '阶段标签', '结果'), P.text('label', '画面说明', '先看成片')],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    const narrow = w < h * 1.5
    const spacing = w * 0.08
    if (!m.s('stamp').trim() && !m.s('label').trim()) return
    const cardY = y + (1 - k) * h * 0.15
    const rowH = Math.min(h * 0.76, w * 0.68)
    const top = cardY + (h - rowH) * 0.4
    const corner = Math.min(w, rowH) * m.n('corner')
    const edge = m.h * m.n('edge')
    c.globalAlpha *= k
    fillRR(c, x+1, top, w-2, rowH, corner, paper)
    if (edge > 0) outlineLabel(c, { x: x+1, y: top, w: w-2, h: rowH }, rgba(accent,0.78), corner, edge)
    const badgeSize = labelSize(Math.min(rowH * 0.26, w * 0.17),m)
    const pad = w * 0.042
    const badge = m.s('stamp')
    const yTag = top + rowH * (narrow ? 0.29 : 0.28)
    if (badge) {
      const chipW = Math.min(w * 0.72, Array.from(badge).length * badgeSize + pad * 2)
      fillRR(c, x + spacing, yTag - badgeSize * 0.71, chipW, badgeSize * 1.43, badgeSize * 0.48, accent)
      leftText(c, badge, x + spacing + pad, yTag, { size: badgeSize, fam: 'sans', weight: 850, color: m.s('badgeInk'), maxW: chipW-pad*2 })
    }
    leftText(c, m.s('label'), x + spacing, top + rowH * 0.68, {
      size: labelSize(Math.min(rowH * 0.38,w * 0.16),m), fam: 'sans', weight: 900, color: ink, maxW: w - spacing * 2
    })
  }
})

const frameLabel = motion({
  id: 'eb1-viewfinder-note', name: '视角机关 · 取景注记', cat: 'eb1', sec: 4, build: 0.35,
  note: '暖色取景框从中心打开，显示视角提示和拍摄说明。',
  params: [...bounds, ...palette('#FFF1D5', '#FFB968', '#352820'), timing(0.5), typeScale,
    P.num('corner', '外框圆角比例', 0.18, 0, 0.46, 0.01),
    P.num('edge', '取景框宽度比例', 0.018, 0, 0.05, 0.001),
    P.text('stamp', '取景提示', '先看近处'), P.text('label', '拍摄说明', '从遮挡边缘向前推')],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    const cx = x + w / 2
    const cy = y + h / 2
    const pad = Math.min(w,h) * 0.12
    const corner = Math.min(w,h) * m.n('corner')
    const edge = m.n('edge') * Math.min(w,h)
    c.globalAlpha *= k
    fillRR(c, x + 1, y + 1, w - 2, h - 2, corner, paper)
    c.save()
    c.beginPath()
    c.rect(cx - w * k / 2, y, w * k, h)
    c.clip()
    if (edge > 0) outlineLabel(c, { x: x + 2, y: y + 2, w: w - 4, h: h - 4 }, accent, corner, edge)
    const slim = w / Math.max(h, 1) > 4.4
    const size = labelSize(Math.min(w * 0.16, h * (slim ? 0.53 : 0.28)), m)
    const labelX = slim ? x + w * 0.29 : cx
    text(c, m.s('stamp'), slim ? x + pad : cx, slim ? cy : y + h * 0.34,
      { size, fam: 'mono', color: accent, weight: 750, align: slim ? 'left' : 'center', maxW: slim ? w * 0.23 : w - pad * 2 })
    text(c, m.s('label'), labelX, slim ? cy : y + h * 0.69,
      { size: size * 0.83, fam: 'sans', color: ink, weight: 700, align: slim ? 'left' : 'center', maxW: slim ? w * 0.65 : w - pad * 2 })
    c.restore()
  }
})

const reactionSwitch = motion({
  id: 'eb1-reaction-switch', name: '反应回切 · 双状态字卡', cat: 'eb1', sec: 3, build: 0.24,
  note: '给动作和反应各写一个短标记，高亮跟当前镜头切换。',
  params: [...bounds, ...palette('#282019', '#AD3C2C', '#FFF6E3'), timing(0.17), typeScale,
    P.num('corner', '色块圆角比例', 0.25, 0, 0.5, 0.01),
    P.text('first', '前段标记', '动作'), P.text('second', '后段标记', '反应'),
    P.pick('active', '当前强调', 'action', [['action', '左侧动作'], ['reaction', '右侧反应']])],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    const active = m.s('active') === 'reaction' ? 1 : 0
    const cellW = w * 0.455
    const cellH = Math.min(h * 0.66, w * 0.31)
    const top = y + (h - cellH) / 2
    const corner = Math.min(cellW, cellH) * m.n('corner')
    c.globalAlpha *= k
    ;[m.s('first'), m.s('second')].forEach((label, i) => {
      const left = x + w * (i ? 0.52 : 0.025)
      const bounce = i === active ? top + (1 - k) * h * 0.12 : top
      fillRR(c, left, bounce, cellW, cellH, corner, i === active ? ink : paper)
      if (i === active) outlineLabel(c, { x: left, y: bounce, w: cellW, h: cellH }, accent, corner, Math.max(1, cellH * 0.045))
      text(c, label, left + cellW / 2, bounce + cellH / 2,
        { size: labelSize(Math.min(cellH * 0.49, cellW * 0.24), m), fam: 'sans', color: i === active ? paper : ink, weight: 850, align: 'center', maxW: cellW * 0.84 })
    })
  }
})

const processProgress = motion({
  id: 'eb2-process-progress', name: '机制看板 · 步骤进度', cat: 'eb2', sec: 4, build: 0.3,
  note: '将当前步骤、总步骤与要看的证据组合在一起。',
  params: [...bounds, ...palette('#192A47', '#235CC1', '#F5F8FE'), timing(0.29), typeScale,
    P.num('current', '当前步骤', 2, 1, 999, 1), P.num('total', '总步骤', 4, 1, 999, 1),
    P.num('corner', '步骤框圆角比例', 0.17, 0, 0.48, 0.01),
    P.text('label', '步骤说明', '识别引起变化的动作')],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    const total = Math.max(1, Math.round(m.n('total')))
    const current = Math.min(total, Math.round(m.n('current')))
    const short = w / Math.max(h, 1) > 4
    const corner = Math.min(w,h) * m.n('corner')
    const pad = w * 0.06
    const textSize = labelSize(Math.min(w * 0.15, h * (short ? 0.36 : 0.22)), m)
    c.globalAlpha *= k
    fillRR(c, x + 1, y + 1, w - 2, h - 2, corner, paper)
    outlineLabel(c, { x: x + 2, y: y + 2, w: w - 4, h: h - 4 }, rgba(accent, 0.55), corner, Math.max(1, m.h * 0.0018))
    const railY = y + h * (short ? 0.76 : 0.77)
    const slots = Math.min(total, Math.max(8, Math.min(32, Math.floor(w / 8))))
    const slot = (w - 2 * pad) / slots
    const barH = Math.min(h * 0.095, slot * 0.31)
    for (let i = 0; i < slots; i += 1) {
      const start = x + pad + i * slot
      fillRR(c, start, railY, slot * 0.86, barH, barH / 2, rgba(accent, 0.18))
      const done = Math.min(1, current / total * slots - i)
      if (done > 0) fillRR(c, start, railY, slot * 0.86 * k * done, barH, barH / 2, accent)
    }
    const step = String(current).padStart(2, '0') + ' / ' + String(total).padStart(2, '0')
    leftText(c, step, x + pad, y + h * (short ? 0.4 : 0.29),
      { size: textSize, fam: 'mono', color: accent, weight: 750, maxW: w * (short ? 0.23 : 0.89) })
    leftText(c, m.s('label'), short ? x + w * 0.32 : x + pad, y + h * (short ? 0.4 : 0.56),
      { size: textSize, fam: 'sans', color: ink, weight: 750, maxW: w * (short ? 0.61 : 0.89) })
  }
})

const reactionChip = motion({
  id: 'eb1-afterbeat', name: '温柔综艺 · 反应弹签', cat: 'eb1', sec: 3, build: .36,
  note: '在话题转折后给表情加一个短反应词，回弹进入后停稳。',
  params: [...bounds, ...palette('#3A3431', '#AC5B68', '#FFF9F4'), timing(.27), typeScale,
    P.text('label', '反应词', '愣了一下'), P.text('note', '补充短句', '先看表情'),
    P.num('bounce', '回弹幅度', .11, 0, .25, .01)],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    const pulse = Math.sin(k * Math.PI) * m.n('bounce')
    c.translate(0, h * (.35 * (1 - k) - pulse))
    c.globalAlpha *= k
    fillRR(c, x + w * .09, y + h * .12, w * .82, h * .72, h * .30, paper)
    fillRR(c, x + w * .12, y + h * .31, w * .023, h * .33, h * .05, accent)
    text(c, m.s('label'), x + w * .5, y + h * .37, { size: labelSize(Math.min(w * .13, h * .31), m), base: 'middle', fam: 'marker', weight: 700, color: ink, maxW: w * .67 })
    text(c, m.s('note'), x + w * .5, y + h * .67, { size: labelSize(Math.min(w * .06, h * .16), m), base: 'middle', fam: 'sans', color: accent, maxW: w * .67 })
  }
})

const reactionNote = motion({
  id: 'eb1-reaction-note', name: '温柔综艺 · 起因贴条', cat: 'eb1', sec: 3, build: .32,
  note: '给正在播放的小窗补充起因或短说明，贴条横向展开。',
  params: [...bounds, ...palette('#3A3431', '#AC5B68', '#FAF0EC'), timing(.26), typeScale,
    P.text('label', '小窗说明', '刚才发生了什么'), P.text('note', '附注', '看小窗里的细节')],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    c.beginPath(); c.rect(x, y, w * k, h); c.clip()
    fillRR(c, x, y + h * .08, w, h * .80, h * .15, paper)
    c.fillStyle = accent; c.fillRect(x, y + h * .08, w * .018, h * .80)
    leftText(c, m.s('label'), x + w * .07, y + h * .37, { size: labelSize(Math.min(w * .095, h * .29), m), base: 'middle', fam: 'marker', color: ink, maxW: w * .86 })
    leftText(c, m.s('note'), x + w * .07, y + h * .64, { size: labelSize(Math.min(w * .063, h * .20), m), base: 'middle', fam: 'sans', color: accent, maxW: w * .86 })
  }
})

const photoIndex = motion({
  id: 'eb1-photo-index', name: '拍立得墙 · 相册索引', cat: 'eb1', sec: 5, build: .62,
  note: '配合照片的出现顺序逐张展示索引，可自定义每张的入场时刻。',
  params: [...bounds, ...palette('#352A22', '#934835', '#FFF8EC'), timing(.33), typeScale,
    P.text('items', '索引条目（用竖线分隔）', '远处的路|眼前的风雪|湖边的停留'),
    P.text('times', '各张入场时间（秒，逗号分隔）', ''),
    { ...P.num('stagger', '默认进场间隔', .32, .10, .9,.01,'秒','anim'), when: [{ key: 'times', is: [''] }] }],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const items = rows(m), times = linesAt(m)
    const wide = w > h * 2.1
    const cellW = wide ? w / items.length : w * .90
    const cellH = wide ? h * .84 : h / items.length
    items.forEach((item, i) => {
      const k = reveal(m, Number.isFinite(times[i]) ? times[i] : i * m.n('stagger'))
      const left = x + (wide ? i * cellW : w * .05)
      const top = y + (wide ? h * .07 : i * cellH)
      c.save()
      c.globalAlpha *= k
      c.translate((1-k) * .16 * cellW, 0)
      fillRR(c, left + cellW * .02, top + cellH * .07, cellW * .92, cellH * .80, cellH * .09, paper)
      const size = labelSize(Math.min(cellH * .30, cellW * .085), m)
      leftText(c, String(i+1).padStart(2,'0'), left + cellW * .08, top + cellH * .46, { size, fam: 'mono', color: accent, base: 'middle' })
      leftText(c, item, left + cellW * .25, top + cellH * .46, { size, fam: 'marker', color: ink, base: 'middle', maxW: cellW * .62 })
      c.restore()
    })
  }
})

const photoCaption = motion({
  id: 'eb1-photo-caption', name: '拍立得墙 · 照片背注', cat: 'eb1', sec: 5, build: .54,
  note: '用题签、编号和简短说明标记一张照片。',
  params: [...bounds, ...palette('#352A22', '#934835', '#FFF8EC'), timing(.37), typeScale,
    P.text('index', '照片编号', '01'), P.text('label', '照片题签', '走进山谷'), P.text('note', '照片说明', '一路风景')],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    c.globalAlpha *= k
    c.translate(0, h * .22 * (1-k))
    fillRR(c, x, y + h * .12, w, h * .78, h * .06, paper)
    const short = w / h > 2.5
    const size = labelSize(Math.min(w*.14, h*.21), m)
    leftText(c, m.s('index'), x+w*.08, y+h*.30, {size:size*.83, fam:'mono', color:accent, base:'middle', maxW:w*.84})
    leftText(c, m.s('label'), x+w*.08, y+h*.54, {size, fam:'marker', color:ink, base:'middle', maxW:w*.84})
    leftText(c, m.s('note'), x+w*.08, y+h*.77, {size:size*(short?.63:.72), fam:'sans', color:accent, base:'middle', maxW:w*.84})
  }
})

const readingQuote = motion({
  id: 'eb1-reading-quote', name: '书房夜读 · 停读引文页', cat: 'eb1', sec: 7, build: .8,
  note: '展示一段引文和出处，逐步展开读痕和引文。',
  params: [...bounds, ...palette('#28372E', '#9D733C', '#F6EEDC'), timing(.68), typeScale,
    P.text('label', '引文', '让景色说完自己的话'), P.text('note', '出处或章节', '摘录'),
    P.num('underlineSec', '读痕划线时长', 1.2, .2, 3, .05, '秒', 'anim')],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    c.globalAlpha *= k
    c.translate((1-k)*w*.04, 0)
    fillRR(c, x, y, w, h, Math.min(w,h)*.045, paper)
    let size = labelSize(Math.min(h*.16, w*.085), m)
    setFont(c, size, 700, 'serif')
    let lines = wrap(c, m.s('label'), w*.83)
    while (lines.length > 3 && size > 8) {
      size *= .9
      setFont(c, size, 700, 'serif')
      lines = wrap(c, m.s('label'), w*.83)
    }
    leftText(c, '“', x+w*.07, y+h*.18, {size:size*1.32, fam:'serif', color:accent, base:'middle'})
    lines.forEach((line,i) => leftText(c, line, x+w*.08, y+h*.36+i*size*1.10, {size, weight:700, fam:'serif', color:ink, base:'middle', maxW:w*.84}))
    c.fillStyle=accent
    c.fillRect(x+w*.08, y+h*.79, w*.55*clamp((m.t-m.n('inSec'))/m.n('underlineSec')), Math.max(1,h*.009))
    leftText(c, m.s('note'), x+w*.08, y+h*.90, {size:size*.47, fam:'serif', color:accent, base:'middle', maxW:w*.84})
  }
})

const readingNote = motion({
  id: 'eb1-reading-note', name: '书房夜读 · 页边批注', cat: 'eb1', sec: 4, build: .48,
  note: '在阅读画面旁显示批注及其来源。',
  params: [...bounds, ...palette('#28372E', '#9D733C', '#F6EEDC'), timing(.42), typeScale,
    P.text('label', '批注短句', '把这个细节留下'), P.text('note', '批注来源', '页边笔记')],
  draw(m) {
    const { c, x, y, w, h, ink, accent, paper } = panel(m)
    const k = reveal(m)
    c.globalAlpha *= k
    fillRR(c, x+w*.04, y+h*.12, w*.92, h*.78, Math.min(w,h)*.03, paper)
    c.fillStyle=accent; c.fillRect(x+w*.10, y+h*.26, w*.019, h*.51*k)
    const size = labelSize(Math.min(w*.12, h*.27), m)
    leftText(c, m.s('note'), x+w*.16, y+h*.35, {size:size*.61, fam:'serif', color:accent, base:'middle', maxW:w*.75})
    leftText(c, m.s('label'), x+w*.16, y+h*.63, {size, fam:'serif', color:ink, base:'middle', maxW:w*.75})
  }
})

export const EDITORIAL_MOTIONS: MotionAssetDef[] = [recipe, specimen, clinic, geometric, quote, timeStamp, revealStep, frameLabel, reactionSwitch, processProgress, reactionChip, reactionNote, photoIndex, photoCaption, readingQuote, readingNote]

