/** AI 剪辑大测评 · 纸上漫游。以时间为自变量，没有帧间累积，拖动播放头和导出走同一条路线。 */
import type { ArenaKit, ArenaScene, Box, Build, Cell } from './fxEb7Arena'
import type { ArenaBg } from './fxEb7ArenaGl'
import { toolsOf, toolAt } from './fxEb7ArenaTools'
import type { MotionParamDef } from './motionParams'
import { C, I, R, T, sec } from './fxWgKit'

const OPEN = '豆包真的很差吗？'
const defaults = [
  T('paperTitle', '纸上漫游 · 开场问题', OPEN),
  { ...I('paperLogo', '全程跟随的贴纸（默认豆包）'), material: false },
  C('paperStock', '纸张底色', '#FBF7EE'),
  C('paperLine', '横线与方格', '#47749A'),
  C('paperRed', '朱印与重点字', '#C5422E'),
  C('paperTape', '胶带与拼字强调色', '#FFD770'),
  C('paperSlip', '便签纸底色', '#FFFCED'),
  R('paperGrain', '旧纸纤维与折痕', 'look', 0, 2, .02, 1),
  R('paperPitch', '格子密度', 'look', .45, 2, .01, 1),
  R('paperRule', '格线浓度', 'look', 0, .65, .01, .26),
  R('paperTravel', '路线弯曲幅度', 'anim', 0, 1.6, .02, 1),
  R('paperBob', '贴纸起伏', 'anim', 0, 1.5, .02, 1),
  R('paperTilt', '纸片倾斜幅度', 'look', 0, 1.5, .02, 1),
  R('paperTrail', '铅笔路径浓度', 'look', 0, 1, .02, .62),
  R('paperCaptionSize', '拼字字号（占短边）', 'transform', .028, .083, .001, .054),
  R('paperCaptionY', '字幕中心高度（从顶部量）', 'transform', .80, .94, .001, .874),
  sec(R('paperStamp', '字幕落纸时间', 'anim', 0, .45, .01, .16)),
  T('paperModels', '模型介绍标题', '本次测评'),
  T('paperFields', '模型资料栏（竖线分隔）', '参数量|上下文|输入价 / 百万 Token|输出价 / 百万 Token'),
  T('paperValues', '自定义测评内容（每个模型一行，四项用竖线分隔，留空使用模型资料）', ''),
  T('paperTools', '工具介绍标题', '谁在动手剪？'),
  T('paperRun', '剪辑过程标题', '剪辑实录'),
  T('paperNotes', '单模型实测批注（竖线分隔，最多两条）', ''),
  T('paperCompare', '对比标题', '成片对照'),
  T('paperStats', '统计栏（竖线分隔）', '用时|调用|费用'),
  T('paperSend', '提示词提交前后（竖线分隔）', '发送|已发送'),
  T('paperWall', '同屏回看标题', '再看一遍')
]
export const PAPER_PARAMS: MotionParamDef[] = defaults.map(p => ({ ...p, when: [{ key: 'reviewStyle', is: ['paperRoute'] }] }))

type Stop = Cell & { scene: ArenaScene; at: number; end: number; index: number; part: number; side: number }
const unit = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (v: number) => unit(v) ** 2 * (3 - 2 * unit(v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const phase = (t: number, a: number, b: number) => smooth((t - a) / Math.max(.001, b - a))
const letter = (i: number) => String.fromCharCode(65 + i)

/** 每位模型对应纸上的一个独立位置。蛇形折返，每三站换行，避免从途中跨到别的分镜。 */
export function paperStops(scenes: ArenaScene[], W: number, H: number): Stop[] {
  const stops: Stop[] = []
  for (const scene of scenes) {
    const starts = scene.k === 'intro' && scene.cues.length
      ? scene.cues.map((c, i) => i ? Math.max(scene.t0, Math.min(c.p - .55, scene.cues[i - 1].x)) : scene.t0)
      : [scene.t0]
    starts.forEach((at, part) => {
      const index = stops.length
      const col = index % 3
      const row = Math.floor(index / 3)
      const x = (row % 2 ? 2 - col : col) * 1.17 * W
      const y = -(row * 1.25 + (col === 1 ? .12 : 0)) * H
      stops.push({ x, y, at, end: starts[part + 1] ?? scene.t1, scene, part, index, side: index % 2 ? -1 : 1 })
    })
  }
  return stops
}

function travel(a: Cell, z: Cell, u: number, lift: number): Cell {
  const dx = z.x - a.x, dy = z.y - a.y
  const k = Math.sin(Math.PI * u) * lift / Math.max(1, Math.hypot(dx, dy))
  return { x: mix(a.x, z.x, u) - dy * k, y: mix(a.y, z.y, u) + dx * k }
}

export function paperMotion(b: Build, K: ArenaKit) {
  const { W, H, S } = b.look
  const stops = paperStops(b.plan.scenes, W, H)
  const travelK = K.wnum(b.v, 'paperTravel', 1)
  const bob = K.wnum(b.v, 'paperBob', 1)
  const trans = K.wnum(b.v, 'transSec', .9)
  const retreat = K.wnum(b.v, 'pullBack', .08)
  const push = K.wnum(b.v, 'pushIn', .22)
  const cues = b.plan.speech ?? []
  const tools = toolsOf(b)
  const doubao = tools.findIndex(tool => /豆包|doubao/i.test(tool.name))
  function rest(p: Stop, t: number) {
    const s = p.scene
    const open = s.k === 'open'
    const progress = phase(t, p.at, p.end)
    const play = s.k === 'source' ? phase(t, s.play[0] - .7, s.play[0] + .4) * (1 - phase(t, s.play[1], s.t1)) : 0
    const speech = cues.find(c => t >= c.start && t <= c.end)
    const beat = (speech?.beats ?? []).reduce((k, at) => Math.max(k, Math.exp(-(((t - at) / .23) ** 2))), 0)
    const zoom = 1 + (open ? .046 * progress : play * push * .42)
    const sway = Math.sin(2 * Math.PI * progress)
    // 讲到豆包时，从标题旁绕过第一张便签，落在对应的工具行。画布只跟随一小段。
    const target = s.k === 'tools' && doubao >= 0 ? toolAt(s, tools.length)(doubao) : Infinity
    const land = Number.isFinite(target) ? phase(t, target - .44, target + .38) : 0
    const row = (.5 * (tools.length - 1) - doubao) * Math.min(.236, .49 / tools.length)
    const x = p.x + .018 * S * travelK * sway - land * .024 * W
    const y = p.y + .009 * S * travelK * Math.sin(Math.PI * progress) - play * .04 * H - land * H * .022
    const logoX = p.x + (open ? .032 * S * sway : p.side * (.325 + .036 * progress) * W)
    const logoY = p.y + (open ? .075 : .327 - play * .077) * H + .01 * S * bob * (Math.sin(t * 2.6) + beat)
    // 拐弯时沿便签外缘走，给前一行的剪辑软件图标让路。
    const bend = smooth(land / .32) * (1 - smooth((land - .65) / .35))
    const guideX = mix(mix(logoX, p.x - W * .304, land), p.x - W * .403, bend)
    const guideY = mix(logoY, p.y + row * H + .007 * S * Math.sin(t * 2.6) * bob, land)
    return { x, y, zoom, logoX: guideX, logoY: guideY, size: S * (open ? .346 : .141) * (1 + bob * (.012 * Math.sin(t * 3.3) + .04 * beat)) }
  }
  function sample(t: number) {
    let i = 0
    while (i + 1 < stops.length && t >= stops[i + 1].at) i++
    const p = stops[i], prev = stops[Math.max(0, i - 1)]
    const u = i ? phase(t, p.at, p.at + Math.min((p.end - p.at) * .4, trans)) : 1
    const fly = Math.sin(Math.PI * u)
    const a = rest(prev, Math.min(t, prev.end)), z = rest(p, t)
    const cam = travel(a, z, u, .084 * S * travelK * p.side)
    // 贴纸略微领跑镜头，在同一张纸上切弯。限制在可见区内，防止窄画幅或大贴纸出框。
    const guide = travel({ x: a.logoX, y: a.logoY }, { x: z.logoX, y: z.logoY }, u + .046 * fly, .12 * S * travelK * p.side)
    const zoom = mix(a.zoom, z.zoom, u) * (1 - retreat * fly)
    const size = mix(a.size, z.size, u) * Math.pow(b.look.logoK, .45)
    const mx = .47 * W / zoom - size * .57, my = .47 * H / zoom - size * .57
    const x = cam.x + K.clamp(guide.x - cam.x, -mx, mx)
    const y = cam.y + K.clamp(guide.y - cam.y, -(.265 * H / zoom - size * .5), my)
    return { i, cam: { ...cam, zoom }, x, y, size, fly, angle: -.079 + bob * .035 * Math.sin(t * 2.4) + p.side * fly * .24 }
  }
  return { stops, sample }
}

/** 排一行独立纸字。字宽由实际字体决定，英文或用户粘入的长字幕整体等比缩小。 */
function cutLetters(b: Build, K: ArenaKit, str: string, x: number, y: number, size: number, maxW: number, opening: boolean) {
  const { S, ink } = b.look
  const get = (key: string, fb: string) => K.wstr(b.v, key, fb)
  const red = get('paperRed', '#C5422E'), tape = get('paperTape', '#FFD770'), paper = get('paperSlip', '#FFFCED')
  const tilt = K.wnum(b.v, 'paperTilt', 1)
  const chunks = str.trim().replace(/\s+/g, ' ').match(/[a-zA-Z0-9_.%+-]+\s*|[^\s]\s*/gu) ?? []
  const list = chunks.map((str, i) => {
    const important = opening ? /[很差？?]/.test(str) : i === chunks.length - 2 && chunks.length > 2
    const color = important ? red : ink
    const tt = K.textTex(str, { color, size, font: opening && i % 3 === 0 ? '"STKaiti","KaiTi",' + K.SANS : K.SANS, weight: 900, align: 'center' })
    return { tt, w: tt.w + size * .08, color: important ? tape : paper }
  })
  const full = list.reduce((sum, piece) => sum + piece.w, 0)
  const f = Math.min(1, maxW / Math.max(1, full))
  let left = x - full * f / 2
  const stamp = K.wnum(b.v, 'paperStamp', .16)
  const elapsed = opening ? b.t : K.wnum(b.v, '__subT', 1)
  const dur = opening ? 1 : K.wnum(b.v, '__subD', 1)
  list.forEach(({ w, tt, color }, i) => {
    const u = stamp ? phase(elapsed, 0, Math.min(stamp * (1 + i / list.length), dur * .4)) : 1
    const rz = (.071 * Math.sin(4.2 * i + 1.1) + .08 * (1 - u)) * tilt
    const scale = f * (1 + .08 * (1 - u))
    const cx = left + w * f / 2
    const cy = y + size * f * (.056 * Math.sin(i * 3.75) * tilt + .24 * (1 - u))
    const quad = (w: number, h: number, order: number) => ({ kind: 'panel' as const, x: cx, y: cy, w: w * scale, h: h * scale, rz, order })
    const sheet = quad(w * 1.09, size * (1.4 + .08 * Math.sin(i)), 101)
    K.push(b, { ...sheet, paper: i + 11, y: cy - S * .005, fill: K.rgba('#473523'), opacity: b.look.shadow * .65, order: 100 })
    K.push(b, { ...sheet, paper: i + 1, fill: K.rgba(color) })
    K.push(b, { ...quad(tt.w, tt.h, 102), src: tt.canvas, key: tt.key, fit: 'stretch' })
    left += w * f
  })
}

// 每站内容固定在纸面原位，画面只裁掉视口外的相邻站。版心上方留给向导，下方留给字幕。
function drawStop(b: Build, K: ArenaKit, p: Stop) {
  const s = p.scene, t = b.t
  const { W, H, S, ink, land } = b.look
  const str = (key: string, fb = '') => K.wstr(b.v, key, fb)
  const num = (key: string, fb: number) => K.wnum(b.v, key, fb)
  const red = str('paperRed', '#C5422E'), tape = str('paperTape', '#FFD770')
  const white = str('paperSlip', '#FFFCED'), blue = str('paperLine', '#47749A')
  const tilt = num('paperTilt', 1)
  const X = (x: number) => p.x + W * x, Y = (y: number) => p.y + H * y
  const sheet = (x: number, y: number, w: number, h: number, color: string, rot = 0, order = 3, alpha = 1) => {
    const q = { kind: 'panel' as const, x: X(x), y: Y(y), w: W * w, h: H * h, rz: tilt * rot, paper: order + p.index + 1, order }
    if (order <= 4) K.shadowOf(b, q.x, q.y, q.w + S * .031, q.h + S * .031, { order, rz: q.rz, radius: 0 }, .65)
    K.push(b, { ...q, fill: K.rgba(color), opacity: alpha })
  }
  const txt = (value: string, x: number, y: number, size: number, width: number, color = ink, rot = 0, lines = 1, align: 'center' | 'left' = 'center') =>
    K.text(b, value, { size: S * size, color, weight: 800, maxW: width * W, align, lines, shrink: true }, X(x), Y(y), align === 'center' ? 'cc' : 'lc', { rz: tilt * rot, order: 36 })
  const frame = (key: string, x: number, y: number, w: number, h: number, ar = 16 / 9, dim = 0, photo = false, tag = true, anchor = .5) => {
    const src = photo && key ? b.image(key) : null
    const bx: Box = K.fitIn({ x: X(x), y: Y(y), w: W * w, h: H * h }, photo ? ar : K.arOf(b, key, ar))
    const pad = .011 * S
    const paper = { ...bx, w: bx.w + pad * 2, h: bx.h + pad * 2 }
    const opts = { order: 11, radius: 0, dim }
    K.shadowOf(b, bx.x, bx.y, paper.w + .05 * S, paper.h + .05 * S, { ...opts, order: 8 })
    K.push(b, { kind: 'panel', ...paper, fill: K.rgba(white), paper: 7, order: 8 })
    if (photo) K.push(b, { kind: 'panel', ...bx, src, key, fit: 'contain', fill: K.rgba(white), ...opts })
    else K.media(b, key, bx, { ...opts, fit: 'contain', fill: K.rgba(white) }, 0)
    if (tag) sheet(x + (anchor - .5) * bx.w / W, y + bx.h / H / 2 + .005, Math.min(.14 * S, bx.w * .43) / W, .034 * S / H, tape, y < 0 ? .073 : -.124, 20, .86)
    return bx
  }
  const header = (label: string) => {
    const x = -.057 * p.side
    const width = Math.min(.48, Math.max(.19, Array.from(label).length * .056 * S / W + .053))
    sheet(x, .32, width, .079 * S / H, tape, -.029)
    txt(label, x, .324, .056, width - .024, ink, -.029)
    txt(String(p.index).padStart(2, '0'), -.377 * p.side, .332, .054, .11, red, .115)
  }
  const stats = str('paperStats', '用时|调用|费用').split('|')
  if (s.k === 'open') {
    sheet(0, .347, .37 * S / W, .066 * S / H, red, .052)
    txt(str('title', 'AI 剪辑大测评'), 0, .347, .034, .336 * S / W, white, .052)
    cutLetters(b, K, str('paperTitle', OPEN), p.x, Y(-.18), .086 * S, W * .862, true)
    // 铅笔画的三道短光芒，围着开场贴纸而非写在字幕上。
    for (const sign of [-1, 1]) for (let j = 0; j < 3; j++) {
      const a = .24 + j * .39, radius = (.23 + .014 * Math.sin(t * 3 + j)) * S
      const x = p.x + sign * radius * Math.cos(a)
      const y = Y(.077) + radius * Math.sin(a)
      K.push(b, { kind: 'panel', x, y, w: .053 * S, h: .011 * S, radius: .006 * S, fill: K.rgba(red), rz: sign * a, order: 3 })
    }
    return
  }
  if (s.k === 'tools') {
    header(str('paperTools', '谁在动手剪？'))
    const tools = toolsOf(b)
    tools.forEach((tool, i) => {
      const rowH = Math.min(.236, .49 / tools.length)
      const y = (.5 * (tools.length - 1) - i) * rowH
      const focus = phase(t, toolAt(s, tools.length)(i) - .25, toolAt(s, tools.length)(i) + .3)
      const icon = str('toolIcon' + (i + 1))
      const offset = (1 - focus) * .022
      const isGuide = /豆包|doubao/i.test(tool.name)
      if (icon && !isGuide) {
        const d = Math.min(.106 * S, rowH * H * .62)
        K.push(b, { kind: 'panel', x: X(-.247), y: Y(y), w: d, h: d, radius: d * .205, src: b.image(icon), key: icon, fit: 'contain', order: 15 })
      } else if (!isGuide) txt(String(i + 1), -.28, y, .09, .17, red)
      sheet(.084 + offset, y, .532, rowH * .82, white, i % 2 ? .025 : -.021)
      txt(tool.name, -.148 + offset, y + rowH * .16, .042, .45, focus > .5 ? red : ink, 0, 1, 'left')
      txt(tool.desc, -.148 + offset, y - rowH * .138, .027, .46, ink, 0, 2, 'left')
    })
  } else if (s.k === 'intro') {
    header(str('paperModels', '本次测评'))
    const cue = s.cues[p.part]
    const i = cue?.i ?? 0, m = b.models[i] ?? b.models[0]
    txt(letter(i) + '  /  ' + m.model, 0, .182, .055, .79, red, .018)
    const shot = str('shot' + (i + 1))
    const fields = str('paperFields', '参数量|上下文|输入价 / 百万 Token|输出价 / 百万 Token').split('|')
    const custom = str('paperValues').split(/\r?\n/)[i]?.split('|').map((s) => s.trim())
    const override = custom?.length === 4 && custom.every(Boolean)
    const values = override ? custom : [m.params, m.ctx, m.priceIn, m.priceOut]
    const spacing = shot ? .066 : .085
    values.forEach((val, j) => {
      const y = .08 - j * spacing
      const u = phase(t, (cue?.c ?? p.at) + j * .18 - .26, (cue?.c ?? p.at) + j * .18 + .2)
      sheet(.189, y, .327, spacing * .816, j === 1 ? tape : white, j % 2 ? .029 : -.017)
      txt(fields[j] ?? '', -.352, y, .032, .34, blue, 0, 1, 'left')
      txt(val || '—', .189, y, .04, .29, u > .5 ? ink : blue)
    })
    if (shot) frame(shot, 0, -.211, .74, .105, 4.8, 0, true, false)
    else if (!override && m.rank && m.rank !== '—') txt(m.rank, 0, -.25, .028, .62, blue)
  } else if (s.k === 'source') {
    header(str('sourceTitle', '原始视频'))
    const slot = t >= s.play[0] ? s.video : (s.poster || s.video)
    const topic = str('topic').split('|')
    const tall = (s.aspect ?? 9 / 16) < 1
    if (tall) {
      frame(slot, -.166, -.018, .424, .506, s.aspect ?? 9 / 16)
      txt(topic[0], .214, .086, .052, .316, ink, .02, 2)
      sheet(.214, -.02, .26, .064, white, -.07)
      txt(topic[1], .214, -.02, .04, .24, red, -.07)
      txt(topic[2], .214, -.116, .037, .304, blue)
      K.icon(b, t < s.play[0] ? 'play' : 'pause', red, X(.214), Y(-.209), S * .057)
    } else {
      frame(slot, 0, .029, .794, .39, s.aspect)
      txt(topic.join('   /   '), 0, -.234, .038, .82, ink)
    }
  } else if (s.k === 'prompt') {
    header(str('promptTitle', '剪辑提示词'))
    const text = str('prompt'), chars = Array.from(text)
    const count = Math.round(chars.length * unit((t - s.type[0]) / Math.max(.05, s.type[1] - s.type[0])))
    const pos = chars.slice(0, count).join('') + (t < s.send && Math.sin(t * 9) > 0 ? '▍' : '')
    const size = .04 * S * b.look.ts
    const max = Math.max(2, Math.floor(.325 * H / (size * 1.32)))
    const rows = K.typedRows(pos, { size, color: ink, weight: 700 }, W * .642, max)
    sheet(0, -.004, .792, .442, white, -.013)
    sheet(-.24, .217, .168, .039 * S / H, tape, .12, 18, .88)
    K.text(b, rows, { size: .04 * S, color: ink, weight: 700, maxW: .65 * W, lines: max }, X(-.324), Y(.161), 'lt')
    const sent = t >= s.send
    sheet(.224, -.222, .202, .068 * S / H, sent ? blue : red, .052, 23)
    txt(str('paperSend', '发送|已发送').split('|')[sent ? 1 : 0] ?? '', .224, -.222, .038, .166, white, .052)
  } else if (s.k === 'run') {
    const m = b.models[s.i] ?? b.models[0]
    header(letter(s.i) + '   ' + str('paperRun', '剪辑实录'))
    const both = Boolean(s.a && s.b)
    const items = [[s.a, str('editorLabel', '剪辑高手 9527')], [s.b, str('clientLabel', '豆包电脑版')]].filter(([key]) => key)
    items.forEach(([slot, label], i) => {
      const x = both && land ? (i ? .205 : -.205) : 0
      const y = both && !land ? (i ? -.072 : .14) : .06
      const half = both && !land
      const bx = frame(slot, x, y, both && land ? .37 : .76, half ? .167 : .31, 16 / 9, 0, false, false)
      const labelX = x - bx.w / W * .277, labelY = y + bx.h / H * .5
      sheet(labelX, labelY, .216 * S / W, .04 * S / H, tape, .034, 23)
      txt(label, labelX, labelY, .023, .201 * S / W, ink, .034)
    })
    if (!items.length) txt(m.model, 0, .09, .062, .8, red)
    const q = unit((t - s.bar[0]) / Math.max(.01, s.bar[1] - s.bar[0]))
    sheet(0, -.205, .73, .021, white)
    if (q > 0) sheet(.365 * (q - 1), -.205, .73 * q, .021, red, 0, 15)
    txt(q < 1 ? Math.floor(q * 100) + '%' : [m.time, stats[1] + ' ' + m.calls, m.cost].join('    /    '), 0, -.262, .035, .804, ink)
  } else if (s.k === 'result') {
    header(letter(s.i) + '   ' + str('paperCompare', '成片对照'))
    const portrait = s.portrait ?? K.arOf(b, s.res, 9 / 16) < 1
    const ratio = portrait ? 9 / 16 : 16 / 9
    const height = s.tl ? .392 : .575
    const [rw, rh] = K.fitBox(W * .508, H * height, K.arOf(b, s.res, ratio))
    const [ow, oh] = K.fitBox(W * .284, rh * .76, K.arOf(b, s.orig, ratio))
    const gap = .036 * S, total = rw + ow + gap
    const base = .225 - rh / H
    for (const [key, x, w, h, label, color] of [
      [s.orig, -(rw + gap) / (2 * W), ow, oh, str('origLabel', '原片'), blue],
      [s.res, (ow + gap) / (2 * W), rw, rh, str('resLabel', '成片'), red]
    ] as const) {
      frame(key, x, base + h / (2 * H), w / W, h / H, ratio, 0, false, false)
      sheet(x, base + h / H, .116 * S / W, .042 * S / H, color, .047, 24)
      txt(label, x, base + h / H, .026, .106 * S / W, white, .047)
    }
    if (s.tl) {
      const top = base - .034 * S / H
      const h = Math.min(top + .404, total / K.arOf(b, s.tl, 3) / H)
      frame(s.tl, 0, top - h / 2, total / W, h, 3, 0, false, false)
    }
  } else if (s.k === 'summary') {
    header(str('sumTitle', '测评小结'))
    const n = b.models.length, step = Math.min(.134, .406 / n)
    const active = s.hl.filter(c => t >= c.t).sort((a, z) => z.t - a.t)[0]?.i ?? 0
    const cols = [-.254, .012, .185, .324]
    stats.slice(0, 3).forEach((word, i) => txt(word, cols[i + 1], .18, .032, .133, blue))
    b.models.forEach((m, i) => {
      const y = .124 - (i + .5) * step
      sheet(0, y, .823, step * .88, i === active ? tape : white, .013 * Math.sin(i * 3 + 1))
      ;[letter(i) + '  ' + m.model, m.time, m.calls, m.cost].forEach((v, j) => {
        txt(v, cols[j], y, Math.min(.036, .59 * step * H / S), [.266, .19, .094, .133][j], j === 1 ? red : ink)
      })
    })
    if (n === 1) {
      const notes = str('paperNotes').split('|').filter(Boolean).slice(0, 2)
      notes.forEach((item, i) => {
        const u = smooth(phase(t, p.at + .3 + i * .7, p.at + 1.02 + i * .7))
        if (!u) return
        const y = -.093 - i * .089 - .032 * (1 - u)
        const x = (1 - u) * (i ? .13 : -.13)
        sheet(x, y, .736, .075, white, i ? -.016 : .014, 19, u)
        txt(item, x, y, .037 * u, .68, i ? red : blue, i ? -.016 : .014)
      })
    }
  } else if (s.k === 'wall' || s.k === 'ask') {
    const ask = s.k === 'ask'
    header(ask ? str('title', 'AI 剪辑大测评') : str('wallTitle') || str('paperWall', '再看一遍'))
    const active = s.k === 'wall' ? s.turns?.find(a => t >= a.t0 && t < a.t1) : undefined
    const cols = Math.min(s.res.length, land ? 4 : 3), rows = Math.ceil(s.res.length / Math.max(1, cols))
    const step = .83 / Math.max(1, cols), rowH = (ask ? .359 : .487) / rows
    s.res.forEach((slot, i) => {
      const now = i === active?.i, slotKey = now && active?.slot ? active.slot : slot
      const x = (i % cols - (cols - 1) / 2) * step
      const y = .233 - (Math.floor(i / cols) + .5) * rowH
      const f = !active || now ? 1 : .917
      const bx = frame(slotKey, x, y, (step - .043) * f, (rowH - .051) * f, 9 / 16, active && !now ? num('wallDim', .45) : 0, false, false)
      const ly = y - bx.h / (2 * H)
      sheet(x, ly, .092 * S / W, .051 * S / H, now ? red : tape, .054, 24)
      txt(letter(i), x, ly, .032, .082 * S / W, now ? white : ink, .054)
    })
    if (ask) cutLetters(b, K, str('question', '你觉得哪版剪得更好？'), p.x, Y(-.212), .056 * S, .828 * W, true)
  }
}

export function drawPaperRoute(b: Build, K: ArenaKit) {
  const { W, H, S } = b.look
  const num = (k: string, fb: number) => K.wnum(b.v, k, fb)
  const str = (k: string, fb = '') => K.wstr(b.v, k, fb)
  const bg: ArenaBg = {
    mode: 12, color: K.hexRgb(str('paperStock', '#FBF7EE')), line: K.hexRgb(str('paperLine', '#47749A')),
    accent: K.hexRgb(str('paperRed', '#C5422E')), density: num('paperPitch', 1), opacity: num('paperRule', .26),
    speed: num('paperGrain', 1), parallax: 1, time: b.t
  }
  const { sample, stops } = paperMotion(b, K)
  const pose = sample(b.t)
  const trail = num('paperTrail', .62)
  for (const p of stops) {
    if (Math.abs(p.x - pose.cam.x) > 1.55 * W || Math.abs(p.y - pose.cam.y) > 1.55 * H) continue
    if (b.tracker)b.tracker.scope=String(p.index)
    const z = stops[p.index + 1]
    if (z && trail > 0) {
      // 纸页空白处的铅笔虚线，引向下一站。两头均让开视频及拼字。
      const dx = z.x - p.x, dy = z.y - p.y
      const n = Math.max(8, Math.round(Math.hypot(dx, dy) / S * 27))
      for (let i = 0; i < n; i++) {
        const u = i / n
        if (u < .34 || u > .68) continue
        const bend = .13 * S * num('paperTravel', 1) * p.side
        const a = travel(p, z, u, bend), c = travel(p, z, u + .018, bend)
        K.push(b, { kind: 'panel', ...a, w: S * .019, h: S * .004, radius: S * .002, rz: Math.atan2(c.y - a.y, c.x - a.x), fill: K.rgba(str('paperRed', '#C5422E')), order: 0, opacity: trail })
      }
    }
    if (Math.abs(p.index - pose.i) <= 1) drawStop(b, K, p)
  }
  // 角色只有一份，随镜头在世界空间移动，而非在每个分镜重复创建。
  if (b.tracker)b.tracker.scope='badge'
  const { x, y, size, fly } = pose
  const rz = pose.angle * num('paperTilt', 1)
  const path = str('paperLogo') || str('toolIcon2')
  const img = path ? b.image(path) : null
  const radius = size * .25
  K.shadowOf(b, x, y, size * 1.075 + S * .052, size * 1.075 + S * .052, { radius, rz, order: 180 }, .76 + fly)
  K.push(b, { kind: 'panel', x, y, w: size * 1.079, h: size * 1.079, radius, rz, fill: K.rgba('#FFFFFF'), order: 180 })
  if (img) K.push(b, { kind: 'panel', x, y, w: size, h: size, src: img, key: path, fit: 'contain', radius: size * .228, rz, order: 181 })
  else K.text(b, '豆包', { color: b.look.ink, size: .28 * size, weight: 900 }, x, y, 'cc', { order: 181, rz })
  // 字幕沿画面安全区排成一行，独立于运镜模糊；字幕内容及持续时间由正常字幕轨提供。
  let sub = str('__sub')
  // 标题本身已经拼出了第一句，避免首屏出现两行相同问题。
  if (stops[pose.i].scene.k === 'open') {
    const title = str('paperTitle', OPEN).replace(/[？?！!。]+$/u, '')
    if (title && sub.startsWith(title)) sub = sub.slice(title.length).replace(/^[？?！!。，,\s]+/u, '')
  }
  if (sub) {
    if(b.tracker)b.tracker.scope='sub'
    const start = b.q.length
    cutLetters(b, K, sub, W / 2, H * num('paperCaptionY', .874), S * num('paperCaptionSize', .054), W * .864, false)
    for (let i = start; i < b.q.length; i++) {
      const q = b.q[i]
      q.hud = true
      q.x -= q.w / 2
      q.y = 2 * H * num('paperCaptionY', .874) - q.y - q.h / 2
    }
  }
  return { bg, camera: (t: number) => sample(t).cam }
}

