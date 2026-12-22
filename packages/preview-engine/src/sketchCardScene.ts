/**
 * 风格7「手绘卡片」一帧完整画面：纸面 → 各块白卡（目录条 / 主卡 / 要点 / 关键词 / 便签 / 素材）→ 主画面窗 → 字幕卡。
 * 整片效果 fx-er2-s7 和效果图脚本都调 paintSketchFrame（同一份画法）。
 *
 * 换段规则：两段都有的块（目录条、要点卡、主卡……）原地平滑换位，里面的内容按这一段的动画换；
 * 这一段新出现的块按动画入场，上一段有、这一段没有的块 0.2 秒收掉；主画面一直在，只换位置和形状。
 */
import { clamp01, drawCard, drawHostWin, drawPaper, easeInOut, easeOut, fitSize, HAND, lerp, lerpBox, marker, mix, MONO, pill, plain, prog, rrPath, scribbleCircle, setFont, underline, doodle, wrapText, inset, type Box, type Ctx, type HostPaint, type SkTheme } from './sketchCardKit'
import { skFrame, skGeom, SK_LAYOUT_BY_ID, type SkRole } from './sketchCardLayouts'
import { drawSkWords, skWordGeom, SK_WORD_BY_ID, SK_WORD_DEFAULT, SK_WORD_SAMPLES } from './sketchCardWords'
import { exitPose, idleOffset, skAnimSec, skPose, withPose } from './sketchCardMotion'
import { drawSkDemo, skIcon, type SkDemoData, type SkPict } from './sketchCardDemos'

export type SkScene = {
  t: number
  /** layout = 版式 + 演示卡；word = 关键词摆放 */
  kind: 'layout' | 'word'
  layout?: string
  word?: string
  words?: string[]
  demo?: string
  data?: SkDemoData
  tag?: string
  title?: string
  title2?: string
  side?: string[]
  sideTitle?: string
  hi?: number
  kw?: string
  kwNote?: string
  note?: string
  noteDemo?: string
  noteData?: SkDemoData
  pic?: number
  picCap?: string
  anim?: string
  shape?: string
  /** 没有真人时主画面位放什么：演示卡编号 + 数据（不写就放关键词 / 图标） */
  alt?: string
  altData?: SkDemoData
  icon?: string
}
export type SkLook = {
  th: SkTheme
  family: string
  radius: number
  shadow: number
  sketch: number
  lineW: number
  idle: number
  /** 每段镜头慢推多少（0.025 = 推近 2.5%），推向主卡 / 舞台卡；换段时从上一段的推近量平滑接过来 */
  camera: number
  morph: number
  stagger: number
  agendaTitle: string
  chapters: Array<{ t: number; name: string }>
  timer: boolean
  capSize: number
  capMark: boolean
  doodles: number
  faceFrac: number
  hostLabel: string
  sub: boolean
}
export type SkFrameIn = { W: number; H: number; t: number; dur: number; scenes: SkScene[]; look: SkLook; host: HostPaint | null; pics: Array<SkPict | null>; sub: string; subT: number; seed?: number }

type Geo = { boxes: Partial<Record<SkRole, Box>>; shape: string; word: boolean }
function sceneGeo(s: SkScene, W: number, H: number): Geo {
  if (s.kind === 'word') {
    const fr = skFrame(W, H)
    const stage = fr.portrait ? fr.upper : fr.area
    const id = s.word && SK_WORD_BY_ID.has(s.word) ? s.word : 'w01'
    const inner = inset(stage, fr.S * 0.03)
    const wg = skWordGeom(id, inner, !fr.portrait, (s.words ?? SK_WORD_SAMPLES[id] ?? SK_WORD_DEFAULT).length)
    const boxes: Partial<Record<SkRole, Box>> = { K: stage }
    if (wg.host) boxes.H = wg.host
    if (fr.portrait && fr.lower) boxes.S = fr.lower
    return { boxes, shape: s.shape || wg.shape, word: true }
  }
  const g = skGeom(s.layout && SK_LAYOUT_BY_ID.has(s.layout) ? s.layout : 'f01', W, H, s.shape ?? '')
  return { boxes: g.boxes, shape: g.shape, word: false }
}

const ROLE_ORDER: SkRole[] = ['T', 'M', 'S', 'K', 'N', 'P']
/** 块里装的内容（变了就按动画换内容） */
function contentKey(s: SkScene, r: SkRole): string {
  if (r === 'T') return 'agenda'
  if (r === 'S') return 'S' + JSON.stringify(s.side ?? '') + (s.sideTitle ?? '')
  if (r === 'K') return s.kind === 'word' ? 'W' + s.t : 'K' + (s.kw ?? '') + (s.kwNote ?? '')
  if (r === 'N') return 'N' + s.t
  if (r === 'P') return 'P' + (s.pic ?? 0) + (s.picCap ?? '')
  return 'M' + s.t
}

function chapterAt(look: SkLook, t: number): number {
  let ci = 0
  look.chapters.forEach((c, i) => {
    if (c.t <= t + 1e-6) ci = i
  })
  return ci
}
const mmss = (s: number): string => {
  const v = Math.max(0, Math.floor(s))
  return String(Math.floor(v / 60)).padStart(2, '0') + ':' + String(v % 60).padStart(2, '0')
}

export function paintSketchFrame(g: Ctx, f: SkFrameIn): void {
  const { W, H, t, look } = f
  const S = Math.min(W, H)
  const u = S / 1080
  const th = look.th
  g.save()
  drawPaper(g, W, H, th, t)
  const scenes = f.scenes.length ? f.scenes : [{ t: 0, kind: 'layout', layout: 'f01' } as SkScene]
  let ci = 0
  scenes.forEach((s, i) => {
    if (s.t <= t + 1e-6) ci = i
  })
  const cur = scenes[ci]!
  const prev = ci > 0 && t >= cur.t ? scenes[ci - 1] : undefined
  const ts = Math.max(0, t - cur.t)
  const cg = sceneGeo(cur, W, H)
  const pg = prev ? sceneGeo(prev, W, H) : null
  const mk = pg ? easeInOut(prog(ts, 0, look.morph)) : 1
  const anim = cur.anim ?? 'a01'
  const lookOf = (seed: number) => ({ r: look.radius * S, shadow: look.shadow, sketch: look.sketch, lineW: look.lineW * u, seed })

  // ── 镜头：卡片层整体慢推（纸面不动，字幕卡不动） ──
  const segDur = (i: number): number => Math.max(1, (scenes[i + 1]?.t ?? f.dur) - scenes[i]!.t)
  const zoomAt = (i: number, tt: number): number => 1 + look.camera * easeInOut(clamp01(tt / segDur(i)))
  const pivotOf = (geo: Geo): [number, number] => {
    const b = geo.boxes.M ?? geo.boxes.K ?? geo.boxes.P ?? geo.boxes.H
    return b ? [b.x + b.w / 2, b.y + b.h / 2] : [W / 2, H / 2]
  }
  const zc = zoomAt(ci, ts)
  const z = pg ? lerp(1 + look.camera, zc, mk) : zc
  const p1 = pivotOf(cg),
    p0 = pg ? pivotOf(pg) : p1
  const px = lerp(p0[0], p1[0], mk),
    py = lerp(p0[1], p1[1], mk)
  g.save()
  if (Math.abs(z - 1) > 1e-4) {
    g.translate(px, py)
    g.scale(z, z)
    g.translate(-px, -py)
  }
  // ── 离场的块 ──
  if (pg && prev && ts < 0.25) {
    for (const r of ROLE_ORDER) {
      const pb = pg.boxes[r]
      if (!pb || cg.boxes[r]) continue
      withPose(g, exitPose(ts / 0.2), pb, () => {
        drawCard(g, pb, th, lookOf(ROLE_ORDER.indexOf(r) + 1))
        drawRole(g, r, prev, pb, Math.max(3, t - prev.t), f, pg, u)
      })
    }
  }
  // ── 这一段的块 ──
  ROLE_ORDER.forEach((r, ri) => {
    const b0 = cg.boxes[r]
    if (!b0) return
    const pb = pg?.boxes[r]
    const idle = idleOffset(t, ri, S, look.idle)
    const delay = ri * look.stagger
    const changed = !prev || contentKey(prev, r) !== contentKey(cur, r)
    if (pb) {
      const b = lerpBox(pb, b0, mk)
      const bb = { ...b, y: b.y + idle }
      drawCard(g, bb, th, lookOf(ri + 1))
      if (!changed) drawRole(g, r, cur, bb, t - firstSceneOf(scenes, ci, r).t, f, cg, u)
      else {
        // 内容换：旧内容 0.18 秒淡出，新内容按动画进来（裁在卡里）
        g.save()
        rrPath(g, bb, look.radius * S)
        g.clip()
        if (ts < 0.2 && prev) {
          g.save()
          g.globalAlpha *= 1 - clamp01(ts / 0.18)
          drawRole(g, r, prev, bb, Math.max(3, t - prev.t), f, pg!, u)
          g.restore()
        }
        const p = prog(ts, 0.12 + delay, skAnimSec(anim))
        const pose = skPose(anim, p, bb, S)
        withPose(g, { ...pose, draw: 1 }, bb, () => drawRole(g, r, cur, bb, ts - 0.12 - delay, f, cg, u))
        g.restore()
      }
    } else {
      const bb = { ...b0, y: b0.y + idle }
      const p = prog(ts, (prev ? 0.12 : 0.05) + delay, skAnimSec(anim))
      const pose = skPose(anim, p, bb, S)
      withPose(g, pose, bb, () => {
        drawCard(g, bb, th, { ...lookOf(ri + 1), draw: pose.draw, fillA: pose.fill, dash: pose.dash })
        if (pose.fill > 0.3) drawRole(g, r, cur, bb, ts - 0.12 - delay, f, cg, u)
      })
    }
  })
  // ── 主画面窗 ──
  const hb = cg.boxes.H
  const phb = pg?.boxes.H
  if (hb) {
    const b = phb ? lerpBox(phb, hb, mk) : hb
    const shape = phb && mk < 0.5 ? pg!.shape : cg.shape
    // 主画面窗第一次出现用 morph 秒（和换版式同一个节奏）
    const enter = phb ? 1 : easeOut(prog(ts, 0.05, look.morph))
    const bb = { ...b, y: b.y + idleOffset(t, 9, S, look.idle) * 0.6 }
    const small = b.w * b.h < W * H * 0.08
    // 扁宽的窗口（宽 > 高 1.25 倍）按最大范围取景：竖拍素材再按脸推近会糊、会切掉头
    const wide = b.w > b.h * 1.25
    if (f.host) {
      withPose(g, skPose(phb ? 'a23' : anim, enter, bb, S), bb, () =>
        drawHostWin(g, f.host!, bb, shape, th, { ...lookOf(11), faceFrac: wide ? 0 : small ? look.faceFrac * 1.15 : look.faceFrac, label: look.hostLabel })
      )
    } else {
      // 没有真人：主画面位换成 MG（演示卡 / 关键词 / 图标）
      withPose(g, skPose(phb ? 'a23' : anim, enter, bb, S), bb, () => {
        drawCard(g, bb, th, { ...lookOf(11), fill: cur.alt ? th.card : th.soft })
        drawAlt(g, cur, bb, ts, f, u)
      })
    }
  } else if (phb && ts < 0.25) {
    withPose(g, exitPose(ts / 0.2), phb, () => (f.host ? drawHostWin(g, f.host, phb, pg!.shape, th, lookOf(11)) : drawCard(g, phb, th, lookOf(11))))
  }
  // ── 边角涂鸦（只在卡片外沿） ──
  if (look.doodles > 0) drawDoodles(g, cg, ts, th, u, look.doodles, ci)
  g.restore()
  // ── 字幕卡 ──
  if (look.sub && f.sub) drawCaption(g, W, H, f.sub, f.subT, f, u)
  g.restore()
}

/** 同一块内容没变时，从它第一次出现那段算起（不然每换一段，里面的入场又重放一遍） */
function firstSceneOf(scenes: SkScene[], ci: number, r: SkRole): SkScene {
  let i = ci
  while (i > 0 && contentKey(scenes[i - 1]!, r) === contentKey(scenes[ci]!, r)) i -= 1
  return scenes[i]!
}

function drawRole(g: Ctx, r: SkRole, s: SkScene, b: Box, ts: number, f: SkFrameIn, geo: Geo, u: number): void {
  const th = f.look.th
  const fam = f.look.family
  const S = Math.min(f.W, f.H)
  const pad = Math.min(b.w, b.h) * 0.08 + u * 10
  if (r === 'T') return drawAgenda(g, b, f, u)
  if (r === 'S') return drawPoints(g, s, b, ts, f, u, pad)
  if (r === 'K') {
    if (geo.word) {
      const id = s.word && SK_WORD_BY_ID.has(s.word) ? s.word : 'w01'
      drawSkWords({ g, th, id, words: s.words?.length ? s.words : SK_WORD_SAMPLES[id] ?? SK_WORD_DEFAULT, t: ts, u, stage: inset(b, S * 0.03), land: !skFrame(f.W, f.H).portrait, family: fam, seed: Math.round(s.t * 7) })
      return
    }
    return drawKeyword(g, s, b, ts, f, u, pad)
  }
  if (r === 'N') {
    if (s.noteDemo) return drawSkDemo(g, s.noteDemo, inset(b, pad), s.noteData ?? {}, ts, th, u, { family: fam, pics: f.pics })
    // 没写便签字：用这一段的关键词 / 第二行标题；都没有就只画一个手绘图标（不画示例字）
    const txt = s.note || s.kw || plain(s.title2 ?? '')
    if (!txt) {
      const r = Math.min(b.w, b.h)
      skIcon(g, s.icon || 'bulb', b.x + b.w / 2, b.y + b.h / 2, r * 0.4, th, u * 1.3, easeOut(prog(ts, 0.1, 0.5)))
      return
    }
    const lab = Math.min(u * 26, b.h * 0.1)
    pill(g, '便签', b.x + pad, b.y + pad + lab * 0.9, lab, th)
    // 手写字按卡片大小放大（最多 4 行），在标签下面的区域里竖直居中
    const area = { x: b.x + pad, y: b.y + pad + lab * 2.2, w: b.w - pad * 2, h: b.h - pad * 2 - lab * 2.2 }
    let fs = Math.min(area.h * 0.36, area.w * 0.13, u * 72)
    let lines: string[] = []
    for (let i = 0; i < 8; i += 1) {
      setFont(g, fs, 400, HAND)
      lines = wrapText(g, txt, area.w, 4)
      if (lines.length * fs * 1.45 <= area.h) break
      fs *= 0.88
    }
    const y0 = area.y + (area.h - lines.length * fs * 1.45) / 2 + fs * 0.72
    lines.forEach((ln, i) => {
      const k = prog(ts, 0.2 + i * 0.25, 0.4)
      g.save()
      g.globalAlpha *= k
      setFont(g, fs, 400, HAND)
      g.fillStyle = th.ink
      g.textBaseline = 'middle'
      g.fillText(ln, area.x, y0 + i * fs * 1.45)
      if (i === lines.length - 1) underline(g, area.x, area.x + g.measureText(ln).width, y0 + i * fs * 1.45 + fs * 0.62, th.accent, u * 2.4, prog(ts, 0.6 + i * 0.25, 0.4), Math.round(s.t))
      g.restore()
    })
    return
  }
  if (r === 'P') {
    const ib = inset(b, u * 14)
    const pic = f.pics[s.pic ?? 0] ?? f.pics[0] ?? null
    g.save()
    rrPath(g, ib, f.look.radius * S * 0.7)
    g.clip()
    if (pic) {
      const sc = Math.max(ib.w / pic.iw, ib.h / pic.ih) * (1.08 - 0.06 * clamp01(ts / 8))
      g.drawImage(pic.img, ib.x + (ib.w - pic.iw * sc) / 2, ib.y + (ib.h - pic.ih * sc) / 2, pic.iw * sc, pic.ih * sc)
    } else {
      g.fillStyle = th.soft
      g.fillRect(ib.x, ib.y, ib.w, ib.h)
      skIcon(g, 'mountain', ib.x + ib.w / 2, ib.y + ib.h / 2, Math.min(ib.w, ib.h) * 0.3, th, u)
    }
    g.restore()
    if (s.picCap) pill(g, s.picCap, ib.x + u * 16, ib.y + ib.h - u * 34, Math.min(u * 30, ib.h * 0.07), th, { bg: 'rgba(255,255,255,0.92)', fg: th.ink, maxW: ib.w * 0.8 })
    return
  }
  // M 主卡：标签 + 两行标题 + 演示
  const small = b.h < S * 0.32 || b.w < S * 0.42
  let top = b.y + pad
  if (s.tag && !small) {
    const fs = Math.min(u * 30, b.w * 0.04)
    pill(g, s.tag, b.x + pad, top + fs * 0.95, fs, th, { maxW: b.w - pad * 2 })
    top += fs * 2.5
  }
  if ((s.title || s.title2) && b.h > S * 0.22) {
    const fs0 = Math.min(b.w * 0.075, b.h * (small ? 0.12 : 0.095), u * 82)
    const k1 = easeOut(prog(ts, 0.05, 0.4)),
      k2 = easeOut(prog(ts, 0.2, 0.4))
    if (s.title) {
      const fs = fitSize(g, s.title, b.w - pad * 2, fs0, 900, fam, 0.5)
      g.save()
      g.globalAlpha *= k1
      setFont(g, fs, 900, fam)
      g.fillStyle = th.ink
      g.textBaseline = 'top'
      g.fillText(plain(s.title), b.x + pad, top + (1 - k1) * fs * 0.4)
      g.restore()
      top += fs * 1.22
    }
    if (s.title2) {
      const fs = fitSize(g, s.title2, b.w - pad * 2, fs0, 900, fam, 0.5)
      g.save()
      g.globalAlpha *= k2
      setFont(g, fs, 900, fam)
      g.fillStyle = th.accent
      g.textBaseline = 'top'
      g.fillText(plain(s.title2), b.x + pad, top + (1 - k2) * fs * 0.4)
      const w = g.measureText(plain(s.title2)).width
      g.restore()
      underline(g, b.x + pad, b.x + pad + w, top + fs * 1.12, th.accent, u * 2.6, prog(ts, 0.5, 0.5), Math.round(s.t))
      top += fs * 1.4
    }
    top += u * 8
  }
  const body = { x: b.x + pad, y: top, w: b.w - pad * 2, h: b.y + b.h - pad - top }
  // 竖长的内容区：演示不拉满（图表拉太高会很空），按宽的 0.85 倍高居中
  const maxH = body.w * 0.85
  if (body.h > maxH) {
    body.y += (body.h - maxH) / 2
    body.h = maxH
  }
  if (body.h > u * 40) drawSkDemo(g, s.demo ?? 'd01', body, s.data ?? {}, ts - 0.25, th, u, { family: fam, seed: Math.round(s.t * 3) + 1, pics: s.pic !== undefined ? [f.pics[s.pic] ?? null] : f.pics })
}

function drawAgenda(g: Ctx, b: Box, f: SkFrameIn, u: number): void {
  const th = f.look.th
  const fam = f.look.family
  const narrow = b.w < b.h * 2.2
  const chs = f.look.chapters
  const ci = chapterAt(f.look, f.t)
  const pad = Math.min(b.h * 0.28, u * 22)
  const fs = Math.min(b.h * (narrow ? 0.2 : 0.3), u * 32)
  setFont(g, fs, 900, fam)
  g.fillStyle = th.ink
  g.textBaseline = 'middle'
  const titleY = narrow ? b.y + b.h * 0.3 : b.y + b.h * 0.3
  g.fillText(f.look.agendaTitle, b.x + pad, titleY)
  if (f.look.timer) {
    setFont(g, fs, 600, MONO)
    g.textAlign = 'right'
    g.fillText(mmss(f.t) + ' / ' + mmss(f.dur), b.x + b.w - pad, titleY)
    g.textAlign = 'left'
  }
  if (!chs.length) return
  const row = { x: b.x + pad, y: b.y + b.h * 0.56, w: b.w - pad * 2, h: Math.min(b.h * 0.34, u * 44) }
  g.fillStyle = mix(th.paper, '#FFFFFF', 0.45)
  rrPath(g, row, row.h * 0.25)
  g.fill()
  const n = chs.length
  const tw = row.w / n
  // 当前章节的高亮块从上一章滑过来
  const cs = chs[ci]!
  const k = easeInOut(prog(f.t - cs.t, 0, 0.5))
  const from = ci > 0 ? ci - 1 : 0
  const at = lerp(from, ci, k)
  g.fillStyle = th.soft
  rrPath(g, { x: row.x + at * tw, y: row.y, w: tw, h: row.h }, row.h * 0.25)
  g.fill()
  g.fillStyle = th.accent
  g.fillRect(row.x + at * tw + tw - u * 2, row.y + row.h * 0.15, u * 2.5, row.h * 0.7)
  chs.forEach((c, i) => {
    const s = fitSize(g, c.name, tw * 0.86, row.h * 0.46, i === ci ? 900 : 500, fam, 0.5)
    setFont(g, s, i === ci ? 900 : 500, fam)
    g.fillStyle = i === ci ? th.accent : i < ci ? th.ink : th.mute
    g.textAlign = 'center'
    g.fillText(c.name, row.x + (i + 0.5) * tw, row.y + row.h / 2)
  })
  g.textAlign = 'left'
}

function drawPoints(g: Ctx, s: SkScene, b: Box, ts: number, f: SkFrameIn, u: number, pad: number): void {
  const th = f.look.th
  const fam = f.look.family
  const ci = chapterAt(f.look, f.t)
  const items = s.side?.length ? s.side : f.look.chapters.map((c) => c.name)
  if (!items.length) return
  const hi = s.hi ?? (s.side?.length ? items.length - 1 : ci)
  const fs = Math.min(b.w * 0.1, b.h * 0.1, u * 44)
  const wide = b.w > b.h * 1.8
  g.save()
  setFont(g, fs * 1.25, 'italic 400', '"Noto Serif SC", serif')
  g.fillStyle = th.accent
  g.textBaseline = 'middle'
  const no = String(hi + 1).padStart(2, '0')
  g.fillText(no, b.x + pad, b.y + pad + fs * 0.6)
  const nw = g.measureText(no).width
  setFont(g, fs * 0.78, 900, fam)
  g.fillStyle = th.ink
  g.fillText(s.sideTitle || '要点', b.x + pad + nw + fs * 0.4, b.y + pad + fs * 0.62)
  g.restore()
  const list = { x: b.x + pad, y: b.y + pad + fs * 1.5, w: b.w - pad * 2, h: b.h - pad * 2 - fs * 1.5 }
  if (wide && items.length > 3) {
    // 竖屏底部的扁要点卡：两列
    const half = Math.ceil(items.length / 2)
    drawSkDemo(g, 'd01', { ...list, w: list.w / 2 - u * 10 }, { items: items.slice(0, half), hi: hi < half ? hi : half }, ts, th, u, { family: fam })
    drawSkDemo(g, 'd01', { ...list, x: list.x + list.w / 2 + u * 10, w: list.w / 2 - u * 10 }, { items: items.slice(half), hi: hi - half, start: half }, ts, th, u, { family: fam })
    return
  }
  // 一条至少要有 0.07 短边高：放不下就只显示当前这条前后的几条
  const room = Math.max(2, Math.min(6, Math.floor(list.h / (S0(f) * 0.07))))
  const from = Math.max(0, Math.min(items.length - room, hi - 1))
  drawSkDemo(g, 'd01', list, { items: items.slice(from, from + room), hi: hi - from, start: from }, ts, th, u, { family: fam })
}
const S0 = (f: SkFrameIn): number => Math.min(f.W, f.H)

function drawKeyword(g: Ctx, s: SkScene, b: Box, ts: number, f: SkFrameIn, u: number, pad: number): void {
  const th = f.look.th
  const fam = f.look.family
  const kw = s.kw || s.words?.[0] || plain(s.title2 ?? '') || plain(s.title ?? '')
  if (!kw) return
  const lab = Math.min(u * 26, b.h * 0.12)
  pill(g, s.kwNote || '关键词', b.x + pad, b.y + pad + lab * 0.9, lab, th)
  const area = { x: b.x + pad, y: b.y + pad + lab * 2.2, w: b.w - pad * 2, h: b.h - pad * 2 - lab * 2.2 }
  const fs = fitSize(g, kw, area.w, Math.min(area.h * 0.62, u * 120), 900, fam, 0.3)
  const k = easeOut(prog(ts, 0.1, 0.4))
  g.save()
  g.globalAlpha *= k
  setFont(g, fs, 900, fam)
  const w = g.measureText(plain(kw)).width
  const y = area.y + area.h * 0.48
  marker(g, area.x - fs * 0.04, y - fs * 0.02, w + fs * 0.08, fs * 0.5, th.accent, prog(ts, 0.35, 0.5), Math.round(s.t), 0.32)
  g.fillStyle = th.ink
  g.textBaseline = 'middle'
  g.fillText(plain(kw), area.x, y)
  g.restore()
}

function drawAlt(g: Ctx, s: SkScene, b: Box, ts: number, f: SkFrameIn, u: number): void {
  const th = f.look.th
  const pad = Math.min(b.w, b.h) * 0.08 + u * 8
  if (s.alt) return drawSkDemo(g, s.alt, inset(b, pad), s.altData ?? {}, ts, th, u, { family: f.look.family, pics: f.pics })
  const ic = s.icon || 'bulb'
  const r = Math.min(b.w, b.h)
  const label = s.kw || s.title2 || ''
  const iy = b.y + b.h * (label ? 0.42 : 0.5)
  const ik = easeOut(prog(ts, 0.1, 0.5))
  g.save()
  g.fillStyle = th.card
  g.globalAlpha *= ik
  g.beginPath()
  g.arc(b.x + b.w / 2, iy, r * 0.3, 0, Math.PI * 2)
  g.fill()
  g.restore()
  scribbleCircle(g, b.x + b.w / 2, iy, r * 0.3, r * 0.3, th.accent, u * 2.6, prog(ts, 0.2, 0.6), Math.round(s.t))
  skIcon(g, ic, b.x + b.w / 2, iy, r * 0.36, th, u * 1.5, ik)
  if (label) {
    const fs = fitSize(g, label, b.w - pad * 2, Math.min(r * 0.12, u * 44), 900, f.look.family, 0.4)
    setFont(g, fs, 900, f.look.family)
    g.fillStyle = th.ink
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(plain(label), b.x + b.w / 2, b.y + b.h * 0.8)
    g.textAlign = 'left'
  }
}

function drawDoodles(g: Ctx, geo: Geo, ts: number, th: SkTheme, u: number, amt: number, seed: number): void {
  const kinds = ['spark', 'star', 'squiggle', 'plus', 'loop', 'dash']
  const roles: SkRole[] = ['M', 'K', 'S', 'N', 'P']
  let n = 0
  for (const r of roles) {
    const b = geo.boxes[r]
    if (!b || n >= 3) continue
    const kind = kinds[(seed + n) % kinds.length]!
    const s = u * 30 * amt
    const k = prog(ts, 0.6 + n * 0.2, 0.5)
    // 卡片右上角外侧一点点（压在缝里，不进卡片内容区）
    const x = n % 2 ? b.x + u * 4 : b.x + b.w - u * 4
    const y = b.y + u * 2
    doodle(g, kind, x, y, s, n % 2 ? th.ink2 : th.accent, u * 2.2, k, seed + n)
    n += 1
  }
}

function drawCaption(g: Ctx, W: number, H: number, text: string, subT: number, f: SkFrameIn, u: number): void {
  const th = f.look.th
  const fr = skFrame(W, H)
  const b = fr.sub
  const k = easeOut(clamp01(subT / 0.22))
  const S = Math.min(W, H)
  const bb = { ...b, y: b.y + (1 - k) * u * 14 }
  g.save()
  g.globalAlpha *= clamp01(k * 1.5)
  drawCard(g, bb, th, { r: Math.min(b.h * 0.4, f.look.radius * S * 1.2), shadow: f.look.shadow, sketch: f.look.sketch, lineW: f.look.lineW * u, seed: 31 })
  const fs0 = Math.min(b.h * (fr.portrait ? 0.4 : 0.56), S * 0.062) * f.look.capSize
  setFont(g, fs0, 900, f.look.family)
  const lines = fr.portrait ? wrapText(g, text, b.w * 0.9, 2) : [plain(text)]
  const fs = lines.length > 1 ? fs0 * 0.86 : fitSize(g, text, b.w * 0.92, fs0, 900, f.look.family, 0.5)
  setFont(g, fs, 900, f.look.family)
  g.textBaseline = 'middle'
  // 重点词：**词** 刷马克笔
  const keys = text.split('**').filter((_, i) => i % 2 === 1)
  lines.forEach((ln, i) => {
    const y = bb.y + bb.h / 2 + (i - (lines.length - 1) / 2) * fs * 1.25
    const w = g.measureText(ln).width
    const x0 = bb.x + bb.w / 2 - w / 2
    if (f.look.capMark)
      for (const key of keys) {
        const at = ln.indexOf(key)
        if (at >= 0) marker(g, x0 + g.measureText(ln.slice(0, at)).width - fs * 0.05, y - fs * 0.05, g.measureText(key).width + fs * 0.1, fs * 0.55, th.accent, clamp01(subT / 0.4), 7 + i, 0.38)
      }
    g.fillStyle = th.ink
    g.fillText(ln, x0, y)
  })
  g.restore()
}
export { skIcon }
