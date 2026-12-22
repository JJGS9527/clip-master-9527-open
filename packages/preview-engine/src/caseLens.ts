/** 案件解读 · 案卷拼贴。独立的镜头 ID 保护原有纸页工程。 */
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import type { MotionParamDef, MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'
import {
  C,
  I,
  R,
  Sel,
  T,
  faceRect,
  pictOf,
  timeOf,
  clamp01 as sat,
  easeOutCubic as ease,
  type Ctx,
  type Box,
  type Pict
} from './fxWgKit'
import { drawHostFramed } from './hostFraming'
import { lineText as text } from './casePaper'
import { evidenceObject, CASE_PROPS } from './caseObjects'
import { CASE_DESK, figure, mix, type Desk } from './caseLedger'

const sample = {
  talk: ['正讲提问', '案件焦点', '争议在哪里？', '', '', '', '', 'lens'],
  lead: ['现场特写', '案情回顾', '离职交接', '通知当日', '当天办理', '核对时间', '', 'pass'],
  scene: ['匿名当事人', '当事人', '理货员', '岗位', '合同约定', '劳动关系', '', 'box'],
  file: ['文书释义', '书面材料', '解除通知书', '通知日期', '解除理由', '核对原件', '保留凭证', 'folder'],
  time: ['工作时间轴', '工作年限', '工龄怎么算？', '满一年', '余下时间', '按工作时长核算', '核对日期', 'calendar'],
  math: ['分步计算', '计算过程', '赔偿标准', '工资基数', '乘以对应月数', '核对计算依据', '计算结果', 'coins'],
  fork: ['条件分支', '适用条件', '通知方式', '书面通知/本人', '额外支付/工资', '先核对前提', '', 'letter'],
  ruling: ['证据核查', '仲裁审理', '解除依据', '单位提出的理由', '核查事实和证据', '注意用词', '认定结果', 'lens'],
  compare: ['请求对照', '不同请求', '仲裁结果', '第一项请求', '第二项请求', '分别判断', '核对处理结果', 'scales']
} as const
type Kind = keyof typeof sample
const keyOf = (kind: Kind) => 'fx-e17-lens-' + kind
const kinds = Object.keys(sample) as Kind[]
const byId = new Map(kinds.map((k) => [keyOf(k), k]))
function params(k: Kind): MotionParamDef[] {
  const [, section, title, first, second, note, badge, obj] = sample[k]
  const n = (key: string, label: string, def: number, min: number, max: number, step = 0.01) =>
    R(key, label, 'look', min, max, step, def)
  const s = (key: string, label: string, def: number, min: number, max: number) =>
    R(key, label, 'anim', min, max, 0.01, def, '秒')
  const list: MotionParamDef[] = [
    T('section', '案情归属', section),
    T('title', '主标题', title),
    Sel('font', '标题字体', 'text', 'serif', effectFontOptions()),
    n('titleSize', '标题字号倍率', 1, 0.64, 1.18),
    n('bodySize', '要点字号倍率', 1, 0.72, 1.16),
    C('ink', '深色墨与暗部', '#18272C'),
    C('paper', '浅色文字与纸面', '#F6F1E6'),
    C('accent', '强调色', '#F4C77E'),
    s('inSec', '入场时长', 0.46, 0.12, 1),
    s('outSec', '出场时长', 0.27, 0.08, 0.85),
    R('drift', '镜头移动幅度', 'anim', 0, 1.65, 0.01, 1),
    n('zoom', '主讲取景倍率', 1, 0.84, 1.26),
    n('shade', '暗部遮光', 0.68, 0.35, 0.94)
  ]
  if (k === 'talk') return [...list, I('plate', '横屏侧景或竖屏下部环境')]
  list.push(
    T('first', '第一要点', first),
    T('second', '第二要点', second),
    T('note', '主讲旁的关键词', note),
    n('noteSize', '关键词字号倍率', 1, 0.66, 1.13),
    s('noteDelay', '关键词出现时间', 0, 0, 15),
    Sel('object', '关键词配图', 'look', obj, CASE_PROPS),
    n('objectScale', '物件大小', 1, 0.55, 1.16),
    n('weight', '图解笔触粗细', 3.2, 1.4, 6, 0.2),
    Sel('hostSide', '人物位置', 'look', 'left', [
      ['left', '左侧'],
      ['right', '右侧']
    ]),
    n('windowSize', '人物窗比例', 1, 0.82, 1.1),
    n('corner', '人物窗圆角', 16, 0, 76, 1),
    Sel('join', '与正讲衔接', 'anim', 'stay', [
      ['stay', '保持分屏'],
      ['shrink', '正讲转分屏'],
      ['expand', '分屏转正讲'],
      ['both', '正讲之间']
    ]),
    Sel('push', '实景运镜方向', 'anim', 'in', [
      ['in', '推进'],
      ['out', '拉远']
    ]),
    n('scale', '主景主体大小', 1, 0.8, 1.075),
    s('delay', '第二要点出现时间', 0.66, 0, 15)
  )
  if (k === 'scene')
    list.push(I('img', '人物或建筑前景'), n('offset', '前景水平位置', 0, -0.15, 0.13), n('alpha', '前景不透明度', 1, 0, 1))
  list.push(I('plate', '情境底图'), n('focus', '底图水平取景', 0.54, 0.1, 0.9))
  if (k === 'fork')
    list.push(
      T('choice', '分支关系词', '或'),
      Sel('leftIcon', '第一项配图', 'look', 'calendar', CASE_PROPS),
      Sel('rightIcon', '第二项配图', 'look', 'coins', CASE_PROPS)
    )
  if (k === 'compare') list.push(T('choice', '第二项处理结果', '另行核对'))
  if (k === 'time')
    list.push(
      T('startDate', '起始日期', '起点'),
      T('endDate', '结束日期', '终点'),
      n('ratio', '首段占比', 0.5, 0.25, 0.75),
      n('ticks', '时间格数（0 为连续）', 0, 0, 36, 1)
    )
  if (k === 'file') list.push(T('notice', '文书标识', '文书示意'))
  if (badge)
    list.push(
      T('badge', k === 'compare' ? '第一项处理结果' : '结论', badge),
      s('reveal', k === 'compare' ? '第二项结果出现时间' : '结论出现时间', 1.1, 0, 15)
    )
  if (k in CASE_DESK)
    list.push(
      R('angle', '图解倾角', 'look', -3, 3, 0.1, k === 'file' ? -1.8 : k === 'math' ? 0 : 0.5, '°'),
      n('depth', '投影浓度', 0.5, 0.1, 0.9),
      n('grain', '材质颗粒', 0.076, 0, 0.21)
    )
  return list
}
export const LENS_ASSETS: EffectAssetDef[] = kinds.map((k) => ({
  id: keyOf(k),
  name: '案卷现场 · ' + sample[k][0],
  category: 'editor17',
  durationFrames: 150,
  params: params(k)
}))
const soft = (v: number) => {
  const p = sat(v)
  return p * p * (3 - 2 * p)
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const opacity = (c: Ctx, k: number, draw: () => void) => {
  if (k <= 0) return
  c.save()
  c.globalAlpha *= sat(k)
  draw()
  c.restore()
}
type Rect = [number, number, number, number]
function grad(c: Ctx, rect: Rect, vertical: boolean, colors: Array<[number, string]>) {
  const [x, y, w, h] = rect,
    g = c.createLinearGradient(x, y, x + (vertical ? 0 : w), y + (vertical ? h : 0))
  for (const [pos, color] of colors) g.addColorStop(pos, color)
  c.fillStyle = g
  c.fillRect(x, y, w, h)
}
const mask = (c: Ctx, x: number, y: number, w: number, h: number, r = 0) => {
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.clip()
}
function photo(c: Ctx, img: Pict | null, rect: Rect, focus: number, z: number, v = 0.5) {
  if (!img) return
  const [x, y, w, h] = rect
  const cover = Math.max(w / img.iw, h / img.ih) * Math.max(1, z)
  const dw = img.iw * cover,
    dh = img.ih * cover
  c.save()
  mask(c, x, y, w, h)
  c.drawImage(img.img, x - (dw - w) * sat(focus), y - (dh - h) * v, dw, dh)
  c.restore()
}
function titleRows(c: Ctx, note: string, x: number, y: number, max: number, sz: number, color: string, font: string) {
  // 人物对侧的长关键词允许语义换行，避免将一句话缩成角标。
  const split = note.split('/')
  if (split.length === 2) {
    text(c, split[0]!, x, y - sz * 0.43, max, sz * 0.79, color, font)
    text(c, split[1]!, x, y + sz * 0.51, max, sz * 0.79, color, font)
  } else text(c, note, x, y, max, sz, color, font)
}
type FilmSource = { snap: HTMLCanvasElement | null; box: Box; face: Box; img: Pict | null; back: Pict | null }
function draw(c: Ctx, k: Kind, v: MotionValues, w: number, h: number, t: number, D: number, src: FilmSource) {
  const tall = h > w,
    W = tall ? 1080 : 1920,
    H = tall ? 1920 : 1080
  const n = (key: string, d = 0) => Number(v[key] ?? d),
    s = (key: string) => String(v[key] ?? '')
  const ink = s('ink'),
    gold = s('accent'),
    paper = s('paper'),
    font = s('font')
  const talk = k === 'talk',
    split = !talk,
    right = s('hostSide') === 'right'
  const size = n('windowSize', 1),
    bs = n('bodySize'),
    ts = n('titleSize'),
    stroke = n('weight', 3)
  const T = sat(t / D),
    drift = n('drift'),
    motion = drift * (T - 0.5)
  const entry = Math.min(D * 0.3, n('inSec')),
    out = Math.min(D * 0.24, n('outSec'))
  const p = ease(t / entry),
    leave = ease((D - t) / out)
  const q = ease((t - Math.min(n('delay'), Math.max(0, D - 0.37))) / 0.37),
    r = ease((t - Math.min(n('reveal'), Math.max(0, D - 0.35))) / 0.35)
  const join = s('join'),
    full = talk
      ? 1
      : Math.max(
          join === 'shrink' || join === 'both' ? 1 - soft(t / entry) : 0,
          join === 'expand' || join === 'both' ? 1 - soft((D - t) / out) : 0
        )
  const am = split ? Math.min(leave, p) : 1
  const Wpanel = 535 * size
  const panelWidth = lerp(Wpanel, 752, full)
  const left = tall || right ? 0 : panelWidth
  const stage = tall ? W : W - panelWidth
  const Hstage = tall ? 1240 : 1080
  const hero: Rect = [left, 0, stage, Hstage]
  const scene = k === 'scene',
    lead = k === 'lead'
  const sCol = mix(ink, gold, 0.235),
    light = mix(ink, paper, 0.68)
  const title = s('title'),
    section = s('section'),
    a = s('first'),
    b = s('second'),
    note = s('note')
  c.save()
  c.scale(w / W, h / H)
  c.fillStyle = ink
  c.fillRect(0, 0, W, H)
  const dark = n('shade')
  const view = s('push') === 'out' ? 1 - T : T
  const travel = drift * (view - 0.5)
  const z = 1.02 + drift * (0.022 + view * 0.074)
  // 环境与人物沿相反方向缓慢移动，避免平面贴画的同步滑动感。
  if (split) {
    const x = n('focus')
    photo(c, src.back, hero, x - 0.07 * travel, z, 0.5)
    // 头顶和边缘保留现场亮度，字幕处无硬色块。
    opacity(c, 0.14 * dark, () => {
      c.fillStyle = ink
      c.fillRect(...hero)
    })
    if (k === 'math' || k === 'fork' || k === 'compare') {
      const d = k === 'math' ? dark + 0.045 : k === 'compare' ? dark * 0.61 : dark * 0.41
      opacity(c, d, () =>
        grad(c, hero, true, [
          [0, ink],
          [0.66, ink + 'd9'],
          [1, ink]
        ])
      )
    }
    if (!src.back) {
      grad(c, hero, true, [
        [0, mix(ink, paper, 0.33)],
        [1, ink]
      ])
    }
    if (scene || lead) {
      opacity(c, dark + 0.1, () =>
        grad(c, hero, false, [
          [0, ink],
          [0.3, ink + 'cd'],
          [0.64, ink + '12'],
          [1, ink + '00']
        ])
      )
      opacity(c, 0.65, () =>
        grad(c, hero, true, [
          [0, ink + 'be'],
          [0.45, ink + '00'],
          [1, ink + '66']
        ])
      )
    }
    if (scene && src.img) {
      const { img, iw, ih } = src.img
      const ratio = Math.min((tall ? 826 : 890) / iw, (tall ? 1175 : 1078) / ih)
      const sw = iw * ratio * (1.04 + 0.055 * motion) * n('scale')
      const sh = (sw * ih) / iw
      const cx = left + stage * ((tall ? 0.714 : 0.719) + n('offset') + 0.017 * motion)
      const bottom = tall ? 1230 : 1105
      const y = Math.max(tall ? 97 : 48, bottom - sh) + 14 * (1 - p)
      c.save()
      mask(c, ...hero)
      c.globalAlpha *= n('alpha')
      c.drawImage(img, cx - sw / 2, y, sw, sh)
      c.restore()
    }
    // 一条覆盖阴影将摞在画面右边的素材与文字分离。
    if (scene)
      opacity(c, 0.69, () =>
        grad(c, hero, false, [
          [0, ink + 'd0'],
          [0.38, ink + '45'],
          [0.58, ink + '00']
        ])
      )
    if (lead || scene) {
      const x0 = left + (tall ? 77 : 90)
      const width = stage * (scene ? 0.47 : 0.71)
      const top = tall ? (scene ? 300 : 190) : scene ? 238 : 196
      const typeSize = n('scale') * ts
      c.save()
      c.shadowColor = '#0c141d99'
      c.shadowBlur = 12
      c.shadowOffsetY = 3
      c.translate((p - 1) * 32, 17 * (1 - leave))
      c.globalAlpha *= Math.min(0.7 + 0.3 * p, 0.6 + 0.4 * leave)
      if (lead) {
        text(c, a, x0, top, width, 44 * bs, gold)
        text(c, title, x0, top + (tall ? 140 : 160), width, 129 * typeSize, paper, font)
        opacity(c, q, () => text(c, b, x0, top + (tall ? 294 : 313) + (1 - q) * 24, width, 105 * typeSize, gold, font))
      } else {
        text(c, title, x0, top, width, 122 * typeSize, paper, font)
        const h1 = top + (tall ? 214 : 196)
        text(c, a, x0, h1, width * 0.92, 46 * bs, paper)
        opacity(c, q, () => figure(c, b, x0, h1 + 135 + (1 - q) * 28, width, 137 * bs, paper, gold, font, 'left'))
      }
      c.restore()
    }
    if (k in CASE_DESK) {
      const d: Desk = {
        title,
        a,
        b,
        note,
        result: s('badge'),
        other: s('choice'),
        label: s('notice'),
        startDate: s('startDate'),
        endDate: s('endDate'),
        ticks: n('ticks'),
        symbol: s('object'),
        leftIcon: s('leftIcon'),
        rightIcon: s('rightIcon'),
        ratio: n('ratio'),
        font,
        ts,
        bs,
        color: sCol,
        ink,
        paper,
        gold,
        p,
        q,
        r,
        motion,
        weight: stroke,
        grain: n('grain'),
        angle: n('angle'),
        shade: n('depth')
      }
      const sc = (tall ? 1.035 : 0.96) * n('scale') * (0.96 + 0.04 * p + motion * 0.04)
      c.save()
      c.translate(
        left + stage * 0.5 + (1 - p) * 66 + motion * 13,
        (tall ? 622 : 460) + (1 - p) * 82 - (1 - leave) * 16 + motion * 13
      )
      c.scale(sc, sc)
      c.translate(-460, -440)
      CASE_DESK[k as keyof typeof CASE_DESK](c, d)
      c.restore()
    }
    if (tall) {
      // 先让出示意图和标题，再接入上半屏的正讲。过渡始终保留现场的光色。
      if (full > 0.15)
        opacity(c, soft((full - 0.15) / 0.35), () => {
          c.fillStyle = ink
          c.fillRect(...hero)
          photo(c, src.back, hero, x - 0.07 * travel, z, 0.5)
          opacity(c, 0.29 * dark, () => {
            c.fillStyle = ink
            c.fillRect(...hero)
          })
        })
      // 现场颜色延伸到下方，底部仍有对应的实景明暗，字幕留在同一干净阅读区。
      opacity(c, 0.4, () => photo(c, src.back, [0, 1250, W, H - 1250], 0.56 + 0.04 * travel, 1.35))
      grad(c, [0, 987, W, 935], true, [
        [0, ink + '00'],
        [0.15, ink + '8b'],
        [0.263, ink],
        [0.4, ink],
        [0.66, ink + 'bd'],
        [1, ink + '88']
      ])
    }
  } else if (!tall) {
    photo(c, src.back, [0, 0, W, H], 0.6, z)
    opacity(c, dark, () =>
      grad(c, [0, 0, W, H], false, [
        [0, ink + '24'],
        [0.5, ink + 'cc'],
        [1, ink]
      ])
    )
  }
  // 竖屏只在两个安全窗内显隐。避免将人脸从底部经字幕带上移，或让新旧两张脸交叠。
  const pose = tall ? (full > 0.5 ? 1 : 0) : full
  const visible = tall ? soft(Math.abs(2 * full - 1)) : 1
  const intro = tall ? soft((0.5 - full) * 2) : 1 - full
  const mini: Box = tall
    ? { x: right ? W - 88 - 350 * size : 82, y: 1585 - 204 * size, w: 350 * size, h: 408 * size }
    : { x: right ? W - Wpanel : 0, y: 0, w: Wpanel, h: H }
  const big: Box = tall ? { x: 0, y: 0, w: W, h: H } : { x: 0, y: 0, w: 752, h: H }
  const win: Box = {
    x: lerp(mini.x, big.x, pose),
    y: lerp(mini.y, big.y, pose),
    w: lerp(mini.w, big.w, pose),
    h: lerp(mini.h, big.h, pose)
  }
  const corner = n('corner') * (1 - pose)
  // 宽幅使用实景全高侧窗，边缘融入暗部，避免面板拼接的硬缝。
  if (src.snap && visible > 0) {
    c.save()
    c.globalAlpha *= visible
    if (tall && !pose) {
      c.shadowBlur = 27
      c.shadowColor = 'rgba(0,0,0,.33)'
      c.shadowOffsetY = 11
      c.beginPath()
      c.roundRect(win.x, win.y, win.w, win.h, corner)
      c.fillStyle = ink
      c.fill()
      c.shadowColor = 'transparent'
    }
    mask(c, win.x, win.y, win.w, win.h, corner)
    const focus = lerp(tall ? 0.585 : 0.44, tall ? 0.397 : 0.455, pose)
    drawHostFramed(
      c,
      src.snap,
      src.box,
      w,
      h,
      src.face,
      win,
      focus,
      lerp(0.096, 0.122, pose),
      n('zoom') * (1 + (talk ? drift * 0.023 * Math.sin(Math.PI * T) ** 2 : 0))
    )
    if (!tall) {
      grad(c, [win.x, 0, win.w, H], true, [
        [0, ink + '00'],
        [0.447, ink + '00'],
        [0.668, ink + 'd8'],
        [0.89, ink],
        [1, ink]
      ])
      const seam = right && full < 0.5 ? win.x : win.x + win.w
      const blend = lerp(44, 153, full)
      const flip = seam === win.x
      grad(
        c,
        [flip ? seam : seam - blend, 0, blend, H],
        false,
        flip
          ? [
              [0, ink],
              [1, ink + '00']
            ]
          : [
              [0, ink + '00'],
              [1, ink]
            ]
      )
    }
    c.restore()
  }
  if (!tall) {
    const blend = lerp(56, 129, full)
    const flip = right && full < 0.5
    grad(
      c,
      [flip ? win.x - blend : win.x + win.w, 0, blend, H],
      false,
      flip
        ? [
            [0, ink + '00'],
            [1, ink]
          ]
        : [
            [0, ink],
            [1, ink + '00']
          ]
    )
  }
  if (tall && pose > 0) {
    opacity(c, (dark + 0.15) * visible, () =>
      grad(c, [0, 878, W, 1042], true, [
        [0, ink + '00'],
        [0.44, ink + 'b6'],
        [0.81, ink],
        [1, ink]
      ])
    )
    if (talk && src.back) opacity(c, 0.13 * p * leave, () => photo(c, src.back, [0, 1430, W, 490], 0.56, z))
  }
  if (talk) {
    opacity(c, p * leave, () => {
      const X = tall ? 85 : 858,
        Y = tall ? 1480 : 449
      c.shadowColor = '#17253177'
      c.shadowOffsetY = 3
      c.shadowBlur = 9
      text(c, section, X, Y - 70, tall ? 852 : 860, 41 * bs, gold)
      text(c, title, X, Y + 54 + (1 - p) * 25, tall ? 895 : 974, 105 * ts, paper, font)
    })
  } else {
    opacity(c, intro * am, () => {
      const x = tall ? (right ? 85 : 86 + 350 * size + 52) : mini.x + 45
      const len = tall ? (right ? mini.x - 119 : W - x - 83) : mini.w - 87
      const y = tall ? 1455 : 718
      text(c, section, x, y + (1 - p) * 11, tall ? len : len * 0.65, (tall ? 39 : 34) * bs, gold)
      const sz = (tall ? 75 : 58) * n('noteSize')
      const on = ease((t - Math.min(n('noteDelay'), Math.max(0, D - 0.34))) / 0.34)
      opacity(c, on, () => titleRows(c, note, x, y + (tall ? 104 : 82) + (1 - on) * 28, len, sz, paper, font))
      if (tall) {
        evidenceObject(c, s('object'), x + len * 0.48, 1741, n('objectScale') * 0.94, p, motion, ink, light, gold, stroke)
      } else {
        // 宽画幅小景在演员一侧，避开脸与字幕。
        evidenceObject(c, s('object'), x + len * 0.848, 699, n('objectScale') * 0.51, p, motion, ink, paper, gold, stroke)
      }
    })
  }
  if (!tall)
    grad(c, [0, 825, W, 255], true, [
      [0, ink + '00'],
      [0.54, ink + 'd6'],
      [1, ink + 'f6']
    ])
  c.restore()
}
export const LENS_PAINT: Record<string, Eb3Painter> = Object.fromEntries(
  kinds.map((k) => [
    keyOf(k),
    ((work, c, box, item, v, tools) => {
      const snap = tools.snapshot('e17-lens-host', work)
      const picture = (key: string) => (v[key] ? pictOf(tools.image(String(v[key]))) : null)
      draw(c, k, v, work.width, work.height, timeOf(item), Math.max(0.2, item.duration ?? 5), {
        snap,
        box,
        face: faceRect(item, box),
        img: picture('img'),
        back: picture('plate')
      })
    }) satisfies Eb3Painter
  ])
)
export function lensThumb(c: Ctx, id: string, w: number, h: number) {
  const k = byId.get(id)
  const a = LENS_ASSETS.find((x) => x.id === id)
  if (!a || !k) return false
  const v = Object.fromEntries(a.params.map((p) => [p.key, p.default]))
  const box = { x: 0, y: 0, w, h }
  draw(c, k, v, w, h, 2.9, 5, { snap: null, box, face: box, img: null, back: null })
  return true
}
