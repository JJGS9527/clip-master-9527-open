/** 案件解读。按镜独立上轨，口播与全屏案卷交替。 */
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { effectFontOptions } from './effectFonts'
import type { MotionParamDef, MotionValues } from './motionParams'
import { C, I, R, Sel, T, easeOutCubic as ease, faceRect, pictOf, timeOf, type Ctx, type Pict } from './fxWgKit'
import { drawHostFramed } from './hostFraming'
import { LENS_ASSETS, LENS_PAINT, lensThumb } from './caseLens'
import { JOURNAL_ASSETS, JOURNAL_PAINT, journalThumb } from './caseJournal'
import { drawCaseSheet, impression, lineText as text, noteMark, paperGrain, rule, torn } from './casePaper'

const samples = {
  talk: ['正讲提问', '案件焦点', '争议在哪里？', ''],
  scene: ['匿名剪影', '当事人', '申请人', '当事人陈述'],
  file: ['文书释义', '材料核查', '通知书', '书面内容'],
  time: ['时间轴', '事件顺序', '时间线', '起点'],
  math: ['计算推导', '数字核算', '计算依据', '计算标准'],
  fork: ['条件分支', '适用条件', '两种方式', '第一种方式'],
  ruling: ['裁决批注', '结果', '仲裁意见', '请求事项']
} as const
type Kind = keyof typeof samples
const isKind = (x: string): x is Kind => Object.hasOwn(samples, x)
const idOf = (type: string) => 'fx-e17-' + type
const range = (key: string, label: string, d: number, min: number, max: number, step = 0.01) =>
  R(key, label, 'look', min, max, step, d)
function params(k: Kind): MotionParamDef[] {
  const [, section, title, first] = samples[k]
  const list: MotionParamDef[] = [
    T('section', '栏目或归属', section),
    T('title', '主标题', title),
    Sel('font', '主标题字体', 'text', 'serif', effectFontOptions()),
    range('titleSize', '标题字号倍率', 1, 0.6, 1.22),
    range('bodySize', '说明字号倍率', 1, 0.65, 1.15),
    C('ink', '主墨色', '#162832'),
    C('paper', '纸张及浅色字', '#EFE8D9'),
    C('accent', '批注颜色', '#AE3025'),
    range('weight', '线条粗细', 4, 1, 10, 1),
    R('inSec', '入场时长', 'anim', 0.12, 1, 0.01, 0.38, '秒'),
    R('outSec', '出场时长', 'anim', 0.06, 0.8, 0.01, 0.22, '秒'),
    R('drift', '运镜幅度', 'anim', 0, 2, 0.01, 1),
    { ...R('period', '运镜周期', 'anim', 2, 15, 0.1, 8, '秒'), when: [{ key: 'drift', not: [0] }] }
  ]
  if (k === 'talk') return [...list, range('zoom', '主讲推近', 1.035, 1, 1.27), range('shade', '下方压暗', 0.76, 0.1, 1)]
  list.push(
    T('first', '第一行', first),
    T('second', '第二行', k === 'time' ? '终点' : '核对依据'),
    T('note', '页下注解', '以实际材料为准'),
    range('grain', '纸张颗粒', 0.075, 0, 0.28),
    range('scale', '主体缩放', 1, 0.72, 1.08),
    R('delay', '第二行延迟', 'anim', 0, 5, 0.02, 0.52, '秒'),
    Sel('entry', '入场方向', 'anim', 'up', [
      ['up', '向上'],
      ['left', '从左'],
      ['right', '从右']
    ])
  )
  if (k === 'scene')
    list.push(
      I('img', '透明人物或建筑（收时间线素材）'),
      range('disc', '朱红圆版半径', 1, 0.4, 1.35),
      range('offset', '图片水平偏移', 0, -0.14, 0.14),
      range('alpha', '图片不透明度', 1, 0, 1)
    )
  if (k === 'file')
    list.push(
      T('notice', '说明标识', '文书示意'),
      C('stock', '文件纸色', '#FFFCF2'),
      R('rotation', '文件倾角', 'look', -6, 6, 0.1, -2, '°'),
      range('shade', '文件阴影', 0.31, 0, 0.8),
      range('lines', '摘要示意线条数', 5, 1, 7, 1)
    )
  if (k === 'file' || k === 'ruling' || k === 'time' || k === 'math')
    list.push(
      T('badge', k === 'math' ? '计算结果' : '结论批注', '待核对'),
      R('reveal', '结论出现延迟', 'anim', 0, 7, 0.02, 1.1, '秒')
    )
  if (k === 'file' || k === 'ruling')
    list.push({ ...R('angle', '批注倾角', 'look', -15, 15, 0.5, -7, '°'), when: [{ key: 'badge', not: [''] }] })
  if (k === 'time') list.push(range('ratio', '时间分界位置', 0.53, 0.28, 0.72), range('ticks', '刻度数量', 22, 6, 36, 1))
  if (k === 'fork') list.push(T('choice', '关系词', '或'))
  return list
}
const legacyAssets: EffectAssetDef[] = Object.entries(samples).map(([k, row]) => ({
  id: idOf(k),
  name: '案卷 · ' + row[0],
  category: 'editor17',
  durationFrames: 150,
  params: params(k as Kind)
}))
export const CASE_ASSETS:EffectAssetDef[]=[...LENS_ASSETS,...legacyAssets,...JOURNAL_ASSETS]
export const CASE_IDS = new Set(CASE_ASSETS.map((a) => a.id))

function draw(c: Ctx, k: Kind, v: MotionValues, w: number, h: number, t: number, D: number, img: Pict | null) {
  const tall = h > w,
    W = tall ? 1080 : 1920,
    H = tall ? 1920 : 1080
  c.save()
  c.scale(w / W, h / H)
  const n = (key: string) => Number(v[key]),
    s = (key: string) => String(v[key] ?? '')
  const a = s('accent'),
    ink = s('ink'),
    paper = s('paper'),
    font = s('font')
  const ts = n('titleSize'),
    bs = n('bodySize'),
    b = n('weight')
  const p = ease(t / n('inSec')),
    end = ease((D - t) / n('outSec'))
  const sway = n('drift') * Math.sin((t * 6.283) / n('period'))
  const head = s('title'),
    sec = s('section')
  if (k === 'talk') {
    const g = c.createLinearGradient(0, tall ? 910 : 500, 0, H)
    g.addColorStop(0, 'transparent')
    g.addColorStop(0.83, ink)
    c.save()
    c.globalAlpha *= n('shade')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
    c.restore()
    c.globalAlpha *= p * end
    c.shadowColor = 'rgba(0,0,0,.44)'
    c.shadowBlur = w * 0.007
    c.shadowOffsetY = w * 0.001
    c.translate(tall ? 98 : 88, (tall ? 1485 : 715) + (1 - p) * 55 + 23 * (1 - end) + sway * 5)
    const l = tall ? 860 : 570
    const m = text(c, sec, 0, -78, l, 34 * bs, paper)
    rule(c, m + 22, -78, m + 22 + 110 * p, -78, a, b * 2)
    text(c, head, 0, 12, l, 87 * ts, paper, font)
    c.restore()
    return
  }
  const q = ease((t - Math.min(n('delay'), D * 0.68)) / 0.39)
  const r = ease((t - Math.min(n('reveal'), D * 0.76)) / 0.31)
  const x = tall ? 90 : 128
  const y = tall ? 198 : 120
  const max = tall ? 895 : 720
  // 纸张本身覆盖整幅，出入场只移动纸上的元素，接镜不露出下面的人。
  c.fillStyle = paper
  c.fillRect(0, 0, W, H)
  c.save()
  c.globalAlpha *= 0.065
  c.strokeStyle = ink
  c.lineWidth = 1
  for (let i = 0; i < W; i += 51) rule(c, i, 0, i, H, ink, 1)
  for (let j = 0; j < H; j += 51) rule(c, 0, j, W, j, ink, 1)
  c.restore()
  const foot = tall ? 1450 : 884
  torn(c, W, foot - 15, H, a)
  torn(c, W, foot + 5, H, ink)
  paperGrain(c, W, H, n('grain'))
  c.save()
  c.globalAlpha *= p * end
  c.translate(0, 24 * (1 - p))
  rule(c, x, y - 33, x, y + 29, a, b * 3)
  const cap = text(c, sec, x + 28, y, max - 120, 40 * bs, a)
  rule(c, x + cap + 68, y, W - x, y, ink, b * 0.55)
  c.restore()
  c.save()
  const shift = (1 - p) * 150
  c.translate(s('entry') === 'up' ? 0 : s('entry') === 'left' ? -shift : shift, s('entry') === 'up' ? shift : 0)
  c.translate(0, (end - 1) * 68)
  c.globalAlpha *= p * end
  const tx = x,
    ty = tall ? 352 : 323
  const scene = k === 'scene',
    file = k === 'file'
  if (!file) text(c, head, tx, ty, max, ts * (tall ? 104 : 108), ink, font)
  const u = s('first'),
    v2 = s('second'),
    badge = s('badge')
  const footnote = s('note')
  const label = (value: string, at: number, wideY: number, k0: number, col: string) => {
    c.save()
    c.globalAlpha *= k0
    text(c, value, x, (tall ? at : wideY) + 20 * (1 - k0), tall ? 437 : 739, bs * (tall ? 54 : 58), col)
    c.restore()
  }
  const place = (X: number, Y: number, z: number) => {
    c.translate(X + sway * 6, Y + sway * 4)
    const scale = n('scale') * z * (1 + 0.009 * sway)
    c.scale(scale, scale)
  }
  if (scene) {
    label(u, 563, 503, 1, ink)
    label(v2, 669, 611, q, a)
    noteMark(c, x, tall ? 730 : 681, tall ? 260 : 341, a, q, b * 2.7)
    c.save()
    c.beginPath()
    c.rect(tall ? 490 : 911, 0, tall ? 590 : 1009, tall ? 1186 : foot - 26)
    c.clip()
    place((tall ? 779 : 1370) + n('offset') * 650, tall ? 834 : 535, 1)
    c.fillStyle = a
    c.beginPath()
    c.arc(39, -18, 304 * n('disc') * (0.68 + 0.32 * p), 0, Math.PI * 2)
    c.fill()
    if (img) {
      const z = Math.min((tall ? 567 : 805) / img.iw, (tall ? 736 : 718) / img.ih)
      const iw = img.iw * z,
        ih = img.ih * z
      c.globalAlpha *= n('alpha')
      c.drawImage(img.img, -iw / 2 - 12 * sway, 352 - ih + 58 * (1 - p), iw, ih)
    }
    c.restore()
    if (tall) rule(c, 90, 1184, 990, 1184, ink, b)
  } else if (file) {
    if (!tall) {
      text(c, head, x, 325, 715, 98 * ts, ink, font)
      text(c, footnote, x, 502, 695, 56 * bs, a)
      noteMark(c, x, 569, 372, a, q, b * 2)
    }
    c.save()
    place(tall ? 540 : 1341, tall ? 730 : 507, tall ? 1.055 : 0.86)
    drawCaseSheet(c, {
      title: head,
      first: u,
      second: v2,
      badge,
      notice: s('notice'),
      ink,
      accent: a,
      stock: s('stock'),
      font,
      titleSize: 65 * ts,
      bodySize: 43 * bs,
      weight: b,
      rotation: n('rotation') + sway * 0.8,
      shade: n('shade'),
      lines: n('lines'),
      p: ease((t - 0.22) / 0.42),
      q,
      finish: r,
      angle: n('angle'),
      grain: n('grain')
    })
    c.restore()
  } else {
    c.save()
    place(tall ? 540 : 1350, tall ? 800 : 509, tall ? 1 : 0.93)
    if (k === 'time') {
      const cut = n('ratio'),
        z = 760 * cut - 380
      rule(c, -380, 0, 380, 0, ink, b)
      for (let i = 0; i <= n('ticks'); i++) {
        const X = (760 * i) / n('ticks') - 380
        rule(c, X, -13, X, i % 6 === 0 ? 39 : 16, ink, b * 0.65)
      }
      rule(c, -380, 0, z, 0, ink, b * 4)
      rule(c, z, 0, z + (380 - z) * q, 0, a, b * 4)
      for (const X of [-380, z, z + (380 - z) * q]) {
        c.fillStyle = a
        c.beginPath()
        c.arc(X, 0, b * 2 + 10, 0, 6.284)
        c.fill()
      }
      text(c, u, (-380 + z) / 2, -89, 760 * cut - 20, 61 * bs, ink, 'heavy', 'center')
      c.save()
      c.globalAlpha *= q
      text(c, v2, (380 + z) / 2, -88, 760 * (1 - cut) - 20, 61 * bs, a, 'heavy', 'center')
      c.restore()
      c.globalAlpha *= r
      text(c, badge, 0, 163, 740, 81 * bs, a, font, 'center')
    } else if (k === 'math') {
      text(c, u, 0, -201, 785, 83 * bs, ink, 'heavy', 'center')
      c.save()
      c.globalAlpha *= q
      text(c, v2, 0, -52, 785, 91 * bs, ink, 'heavy', 'center')
      c.restore()
      rule(c, -396, 33, -396 + 792 * q, 33, ink, b)
      c.globalAlpha *= r
      text(c, badge, 0, 169 + 64 * (1 - r), 790, 149 * bs, a, font, 'center')
      noteMark(c, -260, 259, 520, a, r, b * 3)
    } else if (k === 'fork') {
      const branch = (dir: number, K: number, value: string) => {
        const Y = dir * 156
        c.save()
        c.globalAlpha *= K
        rule(c, -308, 0, -308, Y * K, a, b * 1.6)
        rule(c, -308, Y, -308 + 113 * K, Y, a, b * 1.6)
        c.fillStyle = a
        c.beginPath()
        c.arc(-195, Y, 11, 0, 6.29)
        c.fill()
        text(c, value, -154, Y, 566, 64 * bs, ink)
        c.restore()
      }
      branch(-1, p, u)
      branch(1, q, v2)
      c.fillStyle = a
      c.beginPath()
      c.arc(-308, 0, 69, 0, 6.29)
      c.fill()
      text(c, s('choice'), -308, 0, 108, 59 * bs, paper, font, 'center')
    } else {
      c.save()
      c.rotate(-0.025 + sway * 0.008)
      c.fillStyle = ink
      c.fillRect(-390, -198, 780, 402)
      text(c, u, -341, -91, 677, 67 * bs, paper, font)
      rule(c, -340, -10, 340, -10, paper, b * 0.6)
      c.save()
      c.globalAlpha *= q
      text(c, v2, -336, 97, 649, 64 * bs, paper)
      c.restore()
      c.fillStyle = paper
      c.fillRect(34, 139, 324 * r, 125)
      impression(c, 195, 202, badge, a, n('angle'), b, r, 66)
      c.restore()
    }
    c.restore()
    if (!tall) {
      text(c, footnote, x, 540, 712, 53 * bs, a)
      noteMark(c, x, 607, 273, a, p, b * 2.5)
    }
  }
  if (tall) {
    rule(c, 91, 1572, 172, 1572, a, b * 2.6)
    text(c, footnote, 203, 1572, 785, 53 * bs, paper, font)
  } else if (scene) {
    text(c, footnote, x, 784, 720, 39 * bs, ink, font)
  }
  c.restore()
  c.restore()
}
const legacyPaint: Record<string, Eb3Painter> = Object.fromEntries(
  legacyAssets.map(({ id }) => [
    id,
    ((work, c, box, item, v, tools) => {
      const k = id.slice(7)
      if (!isKind(k)) return
      const t = timeOf(item),
        D = Math.max(0.25, item.duration ?? 5)
      if (k === 'talk') {
        const snap = tools.snapshot('e17-host', work)
        if (snap) {
          const { width: w, height: h } = work
          const f = faceRect(item, box)
          c.fillStyle = String(v.ink)
          c.fillRect(0, 0, w, h)
          const z = Number(v.zoom) + Number(v.drift) * 0.028 * Math.sin((t * 6.283) / Number(v.period))
          drawHostFramed(c, snap, box, w, h, f, { x: 0, y: 0, w, h }, h > w ? 0.31 : 0.44, 0.125, z)
        }
      }
      draw(c, k, v, work.width, work.height, t, D, v.img ? pictOf(tools.image(String(v.img))) : null)
    }) satisfies Eb3Painter
  ])
)
export const CASE_PAINT:Record<string,Eb3Painter>={...legacyPaint,...LENS_PAINT,...JOURNAL_PAINT}
export function caseThumb(c: Ctx, id: string, w: number, h: number) {
  if(lensThumb(c,id,w,h) || journalThumb(c,id,w,h))return true
  const a = CASE_ASSETS.find((f) => f.id === id),
    k = id.slice(7)
  if (!a || !isKind(k)) return false
  const v = Object.fromEntries(a.params.map((p) => [p.key, p.default]))
  c.save()
  c.fillStyle = '#53636A'
  c.fillRect(0, 0, w, h)
  draw(c, k, v, w, h, 2, 4, null)
  c.restore()
  return true
}
