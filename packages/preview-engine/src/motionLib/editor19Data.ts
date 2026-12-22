/** 口播实证演示。支持独立添加，也可从剪辑工程的演示参数表重建。 */
import { C, T } from '../fxWgKit'
import { motion, P, type M } from './kit'

const ink = '#f9faf5'
const paper = '#102338'
const gold = '#ffcb68'
const mint = '#84dace'

/** 输入允许附带单位的明细及带千分位的数值。只解析第一个等号。 */
export function rowsOf(text: string, numeric: boolean) {
  return text.split('|').flatMap((row) => {
    const k = row.indexOf('=')
    const label = k < 1 ? '' : row.slice(0, k).trim()
    const value = row.slice(k + 1).trim()
    const n = Number(value.replace(/[,，]/g, '').replace(/^−/, '-'))
    if (!label || !value || (numeric && !Number.isFinite(n))) return []
    return [{ label, value, n }]
  }).slice(0, 3)
}

function stage(m: M, title: string, foot: string) {
  const { c, w, h } = m
  const hi = m.s('accent', gold)
  const base = m.s('paper', paper)
  const portrait = h / w > 1.39
  const s = Math.min(w / 720, h / (portrait ? 1210 : 946))
  c.save()
  const g = c.createRadialGradient(w * .6, h * .23, 0, w * .5, h * .34, Math.max(w, h) * .76)
  g.addColorStop(0, base)
  g.addColorStop(1, '#060b13')
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
  c.translate(w * .5, portrait ? h * .446 : h * .49)
  c.scale(s, s)
  c.translate(-360, -550)
  c.fillStyle = '#ffffff1a'
  for (let y = -150; y < 1390; y += 29) {
    for (let x = -640; x < 1380; x += 29) c.fillRect(x, y, 1.7, 1.7)
  }
  const rect = (x: number, y: number, width: number, height: number, color: string, radius = 0) => {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, y, width, height, radius)
    c.fill()
  }
  const label = (str: string, x: number, y: number, size: number, color = ink,
    max = 642, align: CanvasTextAlign = 'center') => {
    c.font = 'bold ' + size + 'px "Microsoft YaHei UI",sans-serif'
    c.textAlign = align
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.fillText(str, x, y, max)
  }
  label(m.s('headline', title), 360, 162, 46)
  label(m.s('footnote', foot), 360, 955, 27, mint)
  return { c, rect, label, hi, base }
}

const common = (title: string, note: string) => [
  T('headline', '演示标题', title), T('footnote', '口径或说明', note),
  C('accent', '重点颜色', gold), C('paper', '背景颜色', paper)
]

function compare(numeric: boolean) {
  const title = numeric ? '三组数据' : '条件与结果'
  const sample = numeric ? '甲=120|乙=86|丙=158' : '数量=200 件|单价=12 元|合计=2,400 元'
  const note = numeric ? '相同口径，同一期间' : '按给定条件演算'
  return motion({
    id: numeric ? 'e19-data-columns' : 'e19-data-ledger',
    name: '高级口播2 · ' + (numeric ? '立体数柱对照' : '逐项核算卡'),
    cat: 'e19', sec: 5.2, build: 2.1,
    note: '最多三项，用 | 分隔。' + (numeric ? '数值支持负数，单位在上方另填。' : '末行着重显示，数值可以带单位。'),
    params: [...common(title, note), T('entries', '各项（名称=数值）', sample),
      ...(numeric ? [T('unit', '数据单位', '件')] : [])],
    draw: (m) => {
      const { c, rect, label, hi } = stage(m, title, note)
      const data = rowsOf(m.s('entries', sample), numeric)
      if (!data.length) label('请填写 名称=数值', 360, 520, 32)
      if (numeric && data.length) {
        const unit = m.s('unit', '件')
        if (unit) label('单位  ' + unit, 360, 232, 27, mint)
        const max = Math.max(...data.map((z) => z.n), 0)
        const min = Math.min(...data.map((z) => z.n), 0)
        const span = max - min || 1
        const level = 335 + 430 * max / span
        rect(60, level - 1, 600, 2, '#ffffff55')
        const slot = 608 / data.length
        data.forEach(({ value, n, label: name }, j) => {
          const x = 56 + (j + .5) * slot
          const a = m.k(.28 * j, 1.28)
          const end = level - 430 * (n / span) * a
          const color = n < 0 ? '#ff8e78' : j + 1 === data.length ? hi : mint
          const r = Math.min(79, slot * .31)
          c.save()
          c.globalAlpha *= m.k(.28 * j, .38)
          c.fillStyle = color
          c.fillRect(x - r, level, 2 * r, end - level)
          const gradient = c.createLinearGradient(x - r, 0, x + r, 0)
          gradient.addColorStop(0, '#00000058')
          gradient.addColorStop(.64, '#ffffff14')
          gradient.addColorStop(1, '#00000064')
          c.fillStyle = gradient
          c.fillRect(x - r, level, 2 * r, end - level)
          for (let q = 20; q < Math.abs(end - level); q += 22) {
            rect(x - r, level - Math.sign(n) * q, 2 * r, 2, '#06111d42')
          }
          c.beginPath()
          c.ellipse(x, end, r, 12, 0, 0, Math.PI * 2)
          c.fillStyle = color
          c.fill()
          label(value, x, end + (n < 0 ? 43 : -43), 44, color, slot - 8)
          label(name, x, 866, 31, ink, slot - 12)
          c.restore()
        })
      } else {
        data.forEach((z, j) => {
          const t = m.k(j * .55, .7)
          const y = 285 + (3 - data.length) * 95 + j * 190 + (1 - t) * 80
          c.save()
          c.globalAlpha *= t
          rect(63, y, 594, 156, j === data.length - 1 ? hi : ink, 18)
          label(z.label, 97, y + 43, 30, paper, 524, 'left')
          label(z.value, 617, y + 104, 58, paper, 521, 'right')
          c.restore()
        })
      }
      c.restore()
    }
  })
}

const gridTitle = '同一片区域'
const gridNote = '细分网格，比较分辨率'
const cardTitle = '三次消费'
const cardNote = '按次扣减，余额不低于零'

export const E19_DATA = [
  compare(true), compare(false),
  motion({
    id: 'e19-data-grid', name: '高级口播2 · 网格细分', cat: 'e19', sec: 5.6, build: 2.8,
    note: '把一个正方形均分成小格，演示面积、像素和分辨率。',
    params: [...common(gridTitle, gridNote), T('before', '细分前说明', '25 × 25 公里'),
      P.num('cells', '每行格数', 5, 2, 12, 1)],
    draw: (m) => {
      const { c, rect, label, hi } = stage(m, gridTitle, gridNote)
      const n = Math.max(2, Math.min(12, Math.round(m.n('cells', 5))))
      const side = 510 / n
      const state = m.k(.94, 1.6)
      rect(98, 254, 524, 524, '#296791', 16)
      c.save()
      c.globalAlpha *= state
      for (let j = 0; j < n * n; j++) {
        const row = Math.floor(j / n)
        rect(107 + (j % n) * side, 263 + row * side, side - 4, side - 4,
          ['#408cb4', '#83cda5', '#77b8de', '#22809a', hi][(j * 3 + row) % 5]!, 6)
      }
      c.restore()
      label(state < .5 ? m.s('before', '25 × 25 公里') : n * n + ' 个小格', 360, 858, 46, hi)
      c.restore()
    }
  }),
  motion({
    id: 'e19-data-balance', name: '高级口播2 · 储值卡扣款', cat: 'e19', sec: 6.5, build: 4.8,
    note: '独立设置卡面、起始金额、每次消费和扣款次数，余额不足时只扣剩余金额。',
    params: [...common(cardTitle, cardNote), T('cardName', '卡片名称', '礼品卡'),
      T('currency', '币种符号', '$'), P.num('initial', '初始金额', 20, 0, 100000, .01),
      P.num('cost', '每次消费金额', 6, 0, 10000, .01), P.num('times', '消费次数', 3, 1, 5, 1)],
    draw: (m) => {
      const { c, rect, label, hi } = stage(m, cardTitle, cardNote)
      const n = Math.max(1, Math.min(5, Math.round(m.n('times', 3))))
      const initial = Math.round(m.n('initial', 20) * 100)
      const cost = Math.round(m.n('cost', 6) * 100)
      const step = Math.min(n, Math.floor(m.T * n / 4.35))
      const balance = Math.max(0, initial - cost * step)
      c.save()
      c.translate(360, 496)
      c.rotate(-.08 + Math.sin(m.t * 1.7) * .021)
      rect(-293, -183, 586, 366, '#09161c', 24)
      rect(-290, -190, 580, 358, '#105b47', 22)
      rect(-274, -175, 548, 328, '#317961', 16)
      for (let j = 0; j < 7; j++) {
        c.beginPath()
        c.arc(248, 106, 36 + j * 30, Math.PI * 1.13, Math.PI * 1.58)
        c.strokeStyle = '#abdc8f'
        c.lineWidth = 9
        c.stroke()
      }
      label(m.s('cardName', '礼品卡'), -225, -105, 32, ink, 320, 'left')
      label(m.s('currency', '$') + (balance / 100).toFixed(2), -225, 0, 88, ink, 415, 'left')
      label('余额', -225, 92, 27, ink, 260, 'left')
      c.restore()
      for (let j = 0; j < n; j++) {
        const slot = Math.min(150, 596 / n)
        const x = 360 + (j - (n - 1) / 2) * slot
        const y = 824 - 6 * Math.sin(m.t * 3 + j)
        if (j >= step) { rect(x - 6, y, 12, 12, hi, 6); continue }
        const paid = Math.min(cost, Math.max(0, initial - j * cost))
        rect(x - 42, y - 42, 84, 92, ink, 12)
        rect(x - 48, y - 55, 96, 17, hi, 5)
        rect(x - 42, y - 21, 84, 43, '#6d3d28')
        label('−' + paid / 100, x, y, 24, ink, 80)
      }
      c.restore()
    }
  })
]

