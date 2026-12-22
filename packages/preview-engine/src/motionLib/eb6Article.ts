/** 宣传展示 · 49。稿纸上的划线变成选区，选区合拢成原声短片。 */
import { E, P, clamp, fam, lerp, luma, motion, rgba, type Fam, type M } from './kit'
import type { MotionParamDef } from '../motionParams'

const only = (p: MotionParamDef, ...is: string[]): MotionParamDef => ({ ...p, when: [{ key: 'scene', is }] })
const entries = (s: string) =>
  s
    .split(/[|\n]/)
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 6)
const pad = (n: number) => String(n).padStart(2, '0')
const face = (s: string): Fam => (s === 'serif' ? 'serif' : s === 'round' ? 'round' : 'sans')
const num = (s: string) => (Number.isFinite(Number(s)) ? Number(s) : 0)

function drawPromo(m: M) {
  const { c, S, p, P: tall } = m
  const w = (1000 * m.w) / S,
    h = (1000 * m.h) / S,
    x = w / 2,
    y = h / 2
  const mode = m.s('scene'),
    ac = m.col('accent'),
    bg = m.col('paper'),
    fg = m.col('ink')
  const on = luma(ac) > 0.35 ? '#111410' : '#FFFFFF'
  const edge = w * m.n('margin'),
    span = w - 2 * edge
  const time = (a: number, d: number) => clamp((p * m.n('pace') - a) / d)
  const enter = E.out4(time(0, 0.32))
  const title = m.s('headline'),
    note = m.s('note')
  const main = face(m.s('face'))
  const label = m.s('tag')
  const rect = (a: number, b: number, width: number, height: number, color: string) => {
    c.fillStyle = color
    c.fillRect(a, b, width, height)
  }
  const print = (
    s: string,
    a: number,
    b: number,
    size: number,
    color: string,
    width: number,
    align: CanvasTextAlign = 'left',
    f: Fam = main,
    wt = 750
  ) => {
    if (!s || width < 1) return
    c.textAlign = align
    c.textBaseline = 'middle'
    c.font = wt + ' ' + size + 'px ' + fam(f)
    c.fillStyle = color
    c.fillText(s, a, b, width)
  }
  const line = (b: number) => rect(edge, b, span, 2, rgba(fg, 0.34))
  const titleSize = m.n('typeSize')
  c.scale(S / 1000, S / 1000)
  if (mode === 'play') {
    // 中间留给真人，字幕是独立字幕轨。透明边框只画在安全区。
    const dark = c.createLinearGradient(0, 0, 0, h)
    dark.addColorStop(0, rgba(bg, 0.74))
    dark.addColorStop(0.22, rgba(bg, 0))
    dark.addColorStop(0.66, rgba(bg, 0))
    dark.addColorStop(1, rgba(bg, 0.76))
    c.fillStyle = dark
    c.fillRect(0, 0, w, h)
    const top = h * 0.087
    rect(edge, top - 15, 10, 32, ac)
    print(label, edge + 28, top, 34, fg, span * 0.55)
    print(note, w - edge, top, 32, fg, span * 0.3, 'right', 'mono', 500)
    const a = h * 0.936
    rect(edge, a, span, 5, rgba(fg, 0.45))
    rect(edge, a, span * p, 6, ac)
    rect(edge + span * p - 3, a - 8, 6, 22, ac)
    return
  }
  rect(0, 0, w, h, bg)
  if (mode === 'end') {
    // 一排窄条向中线收束成播放键，末拍沿右侧切口展开品牌。
    const pos = y - h * 0.155
    for (let i = 0; i < 10; i++) {
      const k = E.out4(time(i * 0.014, 0.37))
      const height = lerp(18, 194 - 18 * i, k)
      rect(x + (i - 4.5) * lerp(span / 10, 17, k) - 6, pos - height / 2, 12, height, ac)
    }
    const a = E.out4(time(0.14, 0.35))
    c.globalAlpha *= a
    print(title, x, y + 52 + (1 - a) * 55, 154 * titleSize, fg, span, 'center', main, 900)
    print(note, x, y + 210, 48, ac, span, 'center', main, 600)
    return
  }
  const barY = h * 0.107
  rect(edge, barY - 13, 27, 27, ac)
  print(label, edge + 47, barY, 31, fg, span * 0.59)
  print(note, w - edge, barY, 30, fg, span * 0.33, 'right', 'mono', 550)
  line(barY + 48)
  if (mode === 'select') {
    const rows = entries(m.s('quotes'))
    const times = entries(m.s('marks'))
    const top = h * 0.421,
      row = (h * 0.49) / Math.max(1, rows.length)
    const titleY = h * 0.29 + (1 - enter) * 40
    print(title, edge, titleY, 117 * titleSize, fg, span, 'left', main, 900)
    for (let i = 0; i < rows.length; i++) {
      const a = E.out3(time(0.12 + (0.49 * i) / Math.max(1, rows.length - 1), 0.24))
      const ty = top + i * row
      line(ty)
      const size = Math.min(tall ? 51 : 63, row * 0.45) * m.n('quoteSize')
      const stamp = edge + 8
      const start = tall ? edge : edge + span * 0.17
      const cy = ty + row * (tall ? 0.62 : 0.5)
      const width = w - edge - start
      print(times[i] || pad(i + 1), stamp, ty + row * (tall ? 0.22 : 0.5), Math.min(32, row * 0.22), ac, span * 0.145, 'left', 'mono', 500)
      print(rows[i], start + 18, cy, size, rgba(fg, 0.58), width - 38, 'left', main, 650)
      c.save()
      c.beginPath()
      c.rect(start, ty, width * a, row)
      c.clip()
      c.font = '650 ' + size + 'px ' + fam(main)
      const length = Math.min(width, c.measureText(rows[i]).width + 36)
      rect(start, cy - size * 0.69, length, size * 1.4, ac)
      print(rows[i], start + 18, cy, size, on, width - 38, 'left', main, 650)
      c.restore()
    }
    line(top + row * rows.length)
    return
  }
  // 每个区间在原片里的位置与所占比例由真实入出点给出，图解不会改变剪辑点。
  const spans = entries(m.s('ranges'))
    .map((s) => s.split(',').map(num))
    .filter(([a, b]) => a >= 0 && b > a && b <= 1)
  const total = spans.reduce((v, [a, b]) => v + b - a, 0) || 1
  const fold = E.io3(time(0.25, 0.47))
  const start = h * 0.615,
    ht = h * m.n('heightRatio')
  const before = m.s('before'),
    after = m.s('after')
  const mid = h * 0.391
  print(before, edge, mid, 172 * titleSize, rgba(fg, 1 - 0.52 * fold), span * 0.395, 'left', 'num', 800)
  const timing = /^\d+(\.\d+)?s$/
  const count =
    timing.test(before) && timing.test(after) && fold < 1 ? lerp(parseFloat(before), parseFloat(after), fold).toFixed(1) + 's' : after
  print(count, w - edge, mid, (155 + 34 * fold) * titleSize, ac, span * 0.39, 'right', 'num', 900)
  const pos = x + (enter - 1) * 67
  c.strokeStyle = fg
  c.lineWidth = 10
  c.beginPath()
  c.moveTo(pos - span * 0.06, mid)
  c.lineTo(pos + span * 0.06, mid)
  c.lineTo(pos + span * 0.06 - 32, mid - 32)
  c.moveTo(pos + span * 0.06, mid)
  c.lineTo(pos + span * 0.06 - 32, mid + 32)
  c.stroke()
  const ticks = Math.round(m.n('ticks'))
  for (let j = 0; j <= ticks; j++) rect(edge + (j * span) / ticks, start - 30, 2, j % 5 === 0 ? 22 : 10, rgba(fg, 0.68))
  rect(edge, start, span, ht, rgba(fg, 0.13 * (1 - fold)))
  let used = 0
  for (const [i, [a, b]] of spans.entries()) {
    const left = edge + span * lerp(a, used / total, fold)
    const width = span * (b - a) * lerp(1, 1 / total, fold)
    const cut = Math.min(8, width * 0.08)
    rect(left + cut / 2, start, width - cut, ht, ac)
    if (width > 75) print(pad(i + 1), left + 18, start + ht / 2, 42, on, width - 34, 'left', 'mono')
    used += b - a
  }
  const play = edge + span * E.io2(time(0.02, 0.91))
  rect(play - 3, start - 42, 6, ht + 78, fg)
  rect(play - 12, start - 42, 24, 14, fg)
  print(title, edge, h * 0.88, 46, fg, span)
}

export const ARTICLE_PROMO = [
  motion({
    id: 'eb6a-story',
    name: 'AI 剪辑宣传片 · 从稿纸到成片',
    cat: 'title',
    sec: 3,
    exitMode: 'self',
    note: '按转录选句、剪短时间线、原声片段角标和品牌落版。选句与压缩是示意动效，回放模式透明。',
    params: [
      P.pick('scene', '镜头', 'select', [
        ['select', '转录选句'],
        ['trim', '剪短时间线'],
        ['play', '原声回放'],
        ['end', '品牌落版']
      ]),
      only(P.text('headline', '主标题', '从原声里，挑出这几句。'), 'select', 'trim', 'end'),
      only(P.text('tag', '左上角栏目', 'AI 剪辑'), 'select', 'trim', 'play'),
      P.text('note', '右上角标或片尾副标题', '01 / 03'),
      only(P.text('quotes', '转录摘句（用 | 分隔）', '在文字里选出关键句|让原声连成一段|给画面配上字幕'), 'select'),
      only(P.text('marks', '每句时间码（用 | 分隔）', '00.00|05.00|12.00'), 'select'),
      only(P.text('before', '原片时长', '24.0s'), 'trim'),
      only(P.text('after', '原声选段时长', '7.2s'), 'trim'),
      only(P.text('ranges', '区间起止占比（起,止 | 起,止）', '0,0.1|0.25,0.35|0.7,0.8'), 'trim'),
      P.accent('#FFDB43', '划线与播放头'),
      P.color('paper', '底色或回放渐变', '#111411'),
      P.color('ink', '文字与标线', '#FAFAF1'),
      P.pick('face', '中文字体', 'sans', [
        ['sans', '黑体'],
        ['serif', '宋体'],
        ['round', '圆体']
      ]),
      only(P.num('typeSize', '主标题或大数字倍率', 1, 0.55, 1.24, 0.01), 'select', 'trim', 'end'),
      only(P.num('quoteSize', '摘句字号倍率', 1, 0.6, 1.24, 0.01), 'select'),
      P.num('margin', '左右留白比例', 0.075, 0.04, 0.16, 0.005),
      only(P.num('ticks', '时间尺刻度数', 80, 20, 140, 5), 'trim'),
      only(P.num('heightRatio', '片段高度占比', 0.135, 0.055, 0.18, 0.005), 'trim'),
      only(P.num('pace', '选句、合拢或落版速度', 1, 0.94, 2, 0.02, undefined, 'anim'), 'select', 'trim', 'end')
    ],
    draw: drawPromo
  })
]
