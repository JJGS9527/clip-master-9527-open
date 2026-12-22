import { fam, type M } from '../kit'
import { fontOf } from './layout'

const sites = [
  ['frame', '影像手记', '#2459CB', 'F'],
  ['take', '镜头之外', '#13776B', 'T'],
  ['cut', '剪辑室', '#C3422D', 'C'],
  ['draft', '初稿', '#6949BA', 'D']
]

// 浏览器工具栏固定在镜头之外。标签和地址对应当前这一篇，查找栏显示正文中的命中词。
export function drawArticleBrowser(m: M, index: number, word: string, title: string) {
  const { c, S, w, h } = m
  const scale = Math.min(S / 1000 * m.n('barSize'), h * m.n('wordY') / 270)
  const W = w / scale, H = h / scale
  const narrow = W < 1220
  const [domain, name, brand, glyph] = sites[index % sites.length]
  const host = m.s('browserHost').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') || domain + '.example'
  const folio = m.s('folio')
  const dark = '#202531', gray = '#5D6676'
  c.save()
  c.scale(scale, scale)
  const box = (x: number, y: number, width: number, height: number, r: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.roundRect(x, y, width, height, r)
    c.fill()
  }
  const label = (s: string, x: number, y: number, size: number, color: string, bold: number, max: number) => {
    c.fillStyle = color
    c.font = fontOf(size, bold, fam('sans'))
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    c.fillText(s, x, y, max)
  }
  const dot = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fill()
  }
  const path = (x: number, y: number, points: number[], color = gray, weight = 2.5) => {
    c.strokeStyle = color
    c.lineWidth = weight
    c.beginPath()
    for (let j = 0; j < points.length; j += 2) {
      if (j) c.lineTo(x + points[j], y + points[j + 1])
      else c.moveTo(x + points[j], y + points[j + 1])
    }
    c.stroke()
  }
  const close = (x: number, y: number) => {
    path(x, y, [-7, -7, 7, 7])
    path(x, y, [7, -7, -7, 7])
  }
  c.lineCap = 'round'
  c.lineJoin = 'round'
  box(0, 0, W, 202, 0, '#FFFFFF')
  box(0, 0, W, 65, 0, '#DFE5EE')
  for (const [j, color] of ['#FA6B60', '#F4B843', '#40BC6C'].entries()) dot(32 + j * 29, 34, 9, color)
  const tab = Math.min(454, W * 0.46)
  box(130, 8, tab, 69, 17, '#FFFFFF')
  box(149, 23, 27, 27, 7, brand)
  label(glyph, 156, 36, 19, '#FFF', 800, 16)
  label(title, 190, 37, 23, dark, 550, tab - 117)
  close(100 + tab, 37)
  if (!narrow) {
    const x = tab + 158
    box(x, 23, 27, 27, 7, '#65738B')
    path(x + 10, 31, [0, 0, 9, 6, 0, 12, 0, 0], '#FFF', 2)
    label(folio + '  ·  专栏', x + 40, 37, 22, gray, 450, 245)
    close(x + 310, 37)
    box(x + 336, 21, 2, 30, 1, '#BAC2D1')
  }
  const plus = tab + (narrow ? 174 : 538)
  path(plus, 36, [-10, 0, 10, 0])
  path(plus, 36, [0, -10, 0, 10])
  box(0, 63, W, 70, 0, '#FFFFFF')
  path(39, 98, [0, -11, -11, 0, 0, 11, -11, 0, 13, 0])
  path(95, 98, [0, -11, 11, 0, 0, 11, 11, 0, -13, 0], '#B0B7C4')
  c.beginPath()
  c.arc(156, 98, 12, 0.15, 5.64)
  c.strokeStyle = gray
  c.stroke()
  path(156, 98, [10, -16, 10, -7, 1, -7])
  box(195, 73, W - 318, 50, 25, '#EFF2F8')
  box(213, 81, 35, 35, 18, '#FFF')
  path(222, 94, [0, 0, 17, 0])
  path(222, 103, [0, 0, 17, 0])
  dot(227, 94, 3.5, gray)
  dot(234, 103, 3.5, gray)
  label(host + '/articles/' + String(index + 1).padStart(2, '0'), 261, 98, 24, dark, 450, W - 450)
  path(W - 156, 98, [0, -13, 4, -4, 14, -4, 6, 3, 9, 12, 0, 7, -9, 12, -6, 3, -14, -4, -4, -4, 0, -13], gray, 2)
  dot(W - 80, 98, 17, brand)
  label(glyph, W - 87, 98, 18, '#FFF', 750, 16)
  for (const y of [89, 98, 107]) dot(W - 31, y, 2.7, gray)
  box(0, 132, W, 2, 0, '#D9DEE5')
  box(0, 134, W, 66, 0, '#FFFFFF')
  box(0, 200, W, 2, 0, '#E3E7EF')
  box(40, 151, 9, 32, 3, brand)
  label(folio && folio !== '影像手记' ? folio : name, 64, 166, 29, dark, 800, 195)
  label('专栏   /   创作方法', 285, 167, 23, gray, 450, W * 0.24)
  if (!narrow) label('精选        文章        作者', W * 0.43, 167, 22, gray, 500, W * 0.22)
  box(W - 12, 203, 12, H, 0, '#F4F5F7')
  box(W - 10, 215 + (H - 420) * (0.08 + (index % 5) * 0.047), 8, 167, 4, '#B7BECC')
  if (m.s('findBar') !== 'hide') {
    const bw = Math.min(427, W * 0.41)
    const x = W - bw - 52
    c.save()
    c.shadowColor = 'rgba(28,40,62,.25)'
    c.shadowBlur = scale * 16
    c.shadowOffsetY = scale * 4
    box(x, 126, bw, 81, 12, '#FFF')
    c.restore()
    label(word, x + 23, 166, 25, dark, 550, bw - 236)
    const r = W - 52
    label('1 / 1', r - 197, 166, 21, gray, 450, 57)
    box(r - 134, 145, 2, 42, 1, '#DFE3EB')
    path(r - 105, 166, [-7, 4, 0, -4, 7, 4])
    path(r - 67, 166, [-7, -4, 0, 4, 7, -4])
    close(r - 27, 166)
  }
  c.restore()
}
