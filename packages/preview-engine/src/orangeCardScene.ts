/**
 * 风格8「橙色章节卡」一帧完整画面：纯色纸面 → 各块白卡（目录条 / 章节栏 / 进度条 / 大字卡 / 主卡 / 要点 / 关键词 / 数据 / 素材）→ 主画面窗 → 字幕卡。
 * 整片效果 fx-er2-s8 和效果图脚本都调 paintOrangeFrame。
 * 换段：两段都有的块原地平滑换位、里面的内容按这一段的动画换；新块按动画入场；没了的块 0.2 秒往上淡出。全程不放大。
 */
import { drawHostCrop } from './hostFraming'
import { hostCrop, type Focus } from './fxEb7TfLayout'
import { clamp01, easeInOut, fitSize, inset, lerp, lerpBox, mix, ocCard, ocCheck, ocIcon, ocPaper, ocPill, ocText, OC_MONO, plain, prog, rrPath, setFont, wrapText, type Box, type Ctx, type OcTheme, type Src } from './orangeCardKit'
import { ocGeom, OC_LAYOUT_BY_ID, skFrame, type OcRole } from './orangeCardLayouts'
import { drawOcWords, ocWordGeom, OC_WORD_BY_ID, OC_WORD_DEFAULT, OC_WORD_SAMPLES } from './orangeCardWords'
import { ocAnimSec, ocExit, ocIdle, ocPose, withOcPose } from './orangeCardMotion'
import { drawOcDemo, type OcDemoData, type OcPict } from './orangeCardDemos'

export type OcScene = {
  t: number
  kind: 'layout' | 'word'
  layout?: string
  word?: string
  words?: string[]
  demo?: string
  data?: OcDemoData
  tag?: string
  title?: string
  title2?: string
  side?: string[]
  sideTitle?: string
  hi?: number
  kw?: string
  kwNote?: string
  quote?: string
  quoteNote?: string
  statDemo?: string
  statData?: OcDemoData
  pic?: number
  picCap?: string
  anim?: string
  shape?: string
  alt?: string
  altData?: OcDemoData
  icon?: string
}
export type OcLook = { th: OcTheme; family: string; radius: number; shadow: number; idle: number; morph: number; stagger: number; agendaTitle: string; chapters: Array<{ t: number; name: string }>; timer: boolean; capSize: number; capStyle: string; faceFrac: number; sub: boolean; edge: number }
export type OcHost = { snap: Src; content: Box | null; focus: Focus }
export type OcFrameIn = { W: number; H: number; t: number; dur: number; scenes: OcScene[]; look: OcLook; host: OcHost | null; pics: Array<OcPict | null>; sub: string; subT: number }

type Geo = { boxes: Partial<Record<OcRole, Box>>; shape: string; word: boolean }
function sceneGeo(s: OcScene, W: number, H: number): Geo {
  if (s.kind === 'word') {
    const fr = skFrame(W, H, { gap: 0.022 })
    const stage = fr.portrait ? fr.upper : fr.area
    const id = s.word && OC_WORD_BY_ID.has(s.word) ? s.word : 'k01'
    const wg = ocWordGeom(id, inset(stage, fr.S * 0.03), !fr.portrait, (s.words ?? OC_WORD_SAMPLES[id] ?? OC_WORD_DEFAULT).length)
    const boxes: Partial<Record<OcRole, Box>> = { K: stage }
    if (wg.host) boxes.H = wg.host
    if (fr.portrait && fr.lower) boxes.S = fr.lower
    return { boxes, shape: s.shape || wg.shape, word: true }
  }
  const g = ocGeom(s.layout && OC_LAYOUT_BY_ID.has(s.layout) ? s.layout : 'c01', W, H, s.shape ?? '')
  return { boxes: g.boxes, shape: g.shape, word: false }
}
const ORDER: OcRole[] = ['T', 'R', 'B', 'Q', 'M', 'S', 'K', 'N', 'P']
function key(s: OcScene, r: OcRole): string {
  if (r === 'T' || r === 'R' || r === 'B') return r
  if (r === 'S') return 'S' + JSON.stringify(s.side ?? '') + (s.sideTitle ?? '')
  if (r === 'K') return s.kind === 'word' ? 'W' + s.t : 'K' + (s.kw ?? '') + (s.kwNote ?? '')
  if (r === 'Q') return 'Q' + (s.quote ?? s.title ?? '')
  if (r === 'P') return 'P' + (s.pic ?? 0) + (s.picCap ?? '')
  return r + s.t
}
const chapterAt = (look: OcLook, t: number): number => {
  let ci = 0
  look.chapters.forEach((c, i) => {
    if (c.t <= t + 1e-6) ci = i
  })
  return ci
}
const mmss = (s: number): string => String(Math.floor(Math.max(0, s) / 60)).padStart(2, '0') + ':' + String(Math.floor(Math.max(0, s)) % 60).padStart(2, '0')

/** 主画面窗：干净的圆角 / 圆 / 拱 / 手机，不描边 */
function drawHost(g: Ctx, host: OcHost | null, b: Box, shape: string, th: OcTheme, r: number, shadow: number, faceFrac: number): void {
  const path = (bb: Box): Box => {
    if (shape === 'circle') {
      const d = Math.min(bb.w, bb.h)
      const a = { x: bb.x + (bb.w - d) / 2, y: bb.y + (bb.h - d) / 2, w: d, h: d }
      g.beginPath()
      g.arc(a.x + d / 2, a.y + d / 2, d / 2, 0, Math.PI * 2)
      return a
    }
    if (shape === 'arch') {
      const rr = Math.min(bb.w / 2, bb.h / 2)
      g.beginPath()
      g.moveTo(bb.x, bb.y + bb.h - r)
      g.lineTo(bb.x, bb.y + rr)
      g.arc(bb.x + bb.w / 2, bb.y + rr, bb.w / 2, Math.PI, 0)
      g.lineTo(bb.x + bb.w, bb.y + bb.h - r)
      g.arcTo(bb.x + bb.w, bb.y + bb.h, bb.x + bb.w - r, bb.y + bb.h, r)
      g.lineTo(bb.x + r, bb.y + bb.h)
      g.arcTo(bb.x, bb.y + bb.h, bb.x, bb.y + bb.h - r, r)
      g.closePath()
      return bb
    }
    if (shape === 'phone') {
      const w = Math.min(bb.w, bb.h * 0.56)
      const a = { x: bb.x + (bb.w - w) / 2, y: bb.y, w, h: bb.h }
      rrPath(g, a, w * 0.14)
      return a
    }
    rrPath(g, bb, r)
    return bb
  }
  g.save()
  if (shadow > 0) {
    g.shadowColor = `rgba(20,20,40,${0.1 * shadow})`
    g.shadowBlur = Math.max(6, r * 1.4)
    g.shadowOffsetY = Math.max(1, r * 0.22)
  }
  g.fillStyle = shape === 'phone' ? th.ink : '#D8D8DE'
  const outer = path(b)
  g.fill()
  g.restore()
  g.save()
  const inner = shape === 'phone' ? inset(outer, outer.w * 0.045) : outer
  if (shape === 'phone') rrPath(g, inner, inner.w * 0.11)
  else path(b)
  g.clip()
  if (host?.content) {
    const s = hostCrop(host.content, inner, host.focus, 1, faceFrac)
    drawHostCrop(g, host.snap, host.content, s, inner)
  } else {
    g.fillStyle = th.soft
    g.fillRect(inner.x, inner.y, inner.w, inner.h)
  }
  g.restore()
}

export function paintOrangeFrame(g: Ctx, f: OcFrameIn): void {
  const { W, H, t, look } = f
  const S = Math.min(W, H),
    u = S / 1080,
    th = look.th
  const R = look.radius * S
  g.save()
  ocPaper(g, W, H, th)
  const scenes = f.scenes.length ? f.scenes : [{ t: 0, kind: 'layout', layout: 'c01' } as OcScene]
  let ci = 0
  scenes.forEach((s, i) => {
    if (s.t <= t + 1e-6) ci = i
  })
  const cur = scenes[ci]!
  const prev = ci > 0 ? scenes[ci - 1] : undefined
  const ts = Math.max(0, t - cur.t)
  const cg = sceneGeo(cur, W, H),
    pg = prev ? sceneGeo(prev, W, H) : null
  const mk = pg ? easeInOut(prog(ts, 0, look.morph)) : 1
  const anim = cur.anim ?? 'o01'
  const card = (b: Box, a = 1): void => ocCard(g, b, th, { r: R, shadow: look.shadow, alpha: a, edge: look.edge })
  const po = { accent: th.accent, soft: th.soft, r: R }
  if (pg && prev && ts < 0.25)
    for (const r of ORDER) {
      const pb = pg.boxes[r]
      if (!pb || cg.boxes[r]) continue
      withOcPose(g, ocExit(ts / 0.2), pb, po, () => (card(pb), drawRole(g, r, prev, pb, Math.max(3, t - prev.t), f, pg, u)))
    }
  ORDER.forEach((r, ri) => {
    const b0 = cg.boxes[r]
    if (!b0) return
    const pb = pg?.boxes[r]
    const dy = ocIdle(t, ri, S, look.idle)
    const delay = ri * look.stagger
    const changed = !prev || key(prev, r) !== key(cur, r)
    if (pb) {
      const b = lerpBox(pb, b0, mk)
      const bb = { ...b, y: b.y + dy }
      card(bb)
      if (!changed) return drawRole(g, r, cur, bb, t - firstOf(scenes, ci, r).t, f, cg, u)
      g.save()
      rrPath(g, bb, R)
      g.clip()
      if (ts < 0.2 && prev) {
        g.save()
        g.globalAlpha *= 1 - clamp01(ts / 0.18)
        drawRole(g, r, prev, bb, Math.max(3, t - prev.t), f, pg!, u)
        g.restore()
      }
      const pose = ocPose(anim, prog(ts, 0.12 + delay, ocAnimSec(anim)), bb, S)
      withOcPose(g, { ...pose, sweep: -1, trace: -1 }, bb, po, () => drawRole(g, r, cur, bb, ts - 0.12 - delay, f, cg, u))
      g.restore()
    } else {
      const bb = { ...b0, y: b0.y + dy }
      const pose = ocPose(anim, prog(ts, (prev ? 0.12 : 0.05) + delay, ocAnimSec(anim)), bb, S)
      withOcPose(g, pose, bb, po, () => (card(bb), drawRole(g, r, cur, bb, ts - 0.12 - delay, f, cg, u)))
    }
  })
  const hb = cg.boxes.H,
    phb = pg?.boxes.H
  if (hb) {
    const b = phb ? lerpBox(phb, hb, mk) : hb
    const shape = phb && mk < 0.5 ? pg!.shape : cg.shape
    const bb = { ...b, y: b.y + ocIdle(t, 9, S, look.idle) * 0.6 }
    const wide = b.w > b.h * 1.25,
      small = b.w * b.h < W * H * 0.08
    const pose = phb ? ocPose('o18', 1, bb, S) : ocPose(anim, prog(ts, 0.05, look.morph), bb, S)
    withOcPose(g, pose, bb, po, () => {
      if (f.host) drawHost(g, f.host, bb, shape, th, R, look.shadow, wide ? 0 : small ? look.faceFrac * 1.15 : look.faceFrac)
      else {
        card(bb)
        drawAlt(g, cur, bb, ts, f, u)
      }
    })
  } else if (phb && ts < 0.25) withOcPose(g, ocExit(ts / 0.2), phb, po, () => (f.host ? drawHost(g, f.host, phb, pg!.shape, th, R, look.shadow, look.faceFrac) : card(phb)))
  if (look.sub && f.sub) drawCaption(g, W, H, f, u)
  g.restore()
}
function firstOf(scenes: OcScene[], ci: number, r: OcRole): OcScene {
  let i = ci
  while (i > 0 && key(scenes[i - 1]!, r) === key(scenes[ci]!, r)) i -= 1
  return scenes[i]!
}

function drawRole(g: Ctx, r: OcRole, s: OcScene, b: Box, ts: number, f: OcFrameIn, geo: Geo, u: number): void {
  const th = f.look.th,
    fam = f.look.family,
    S = Math.min(f.W, f.H)
  const pad = Math.min(b.w, b.h) * 0.07 + u * 12
  if (r === 'T') return drawAgenda(g, b, f, u)
  if (r === 'R') return drawRail(g, b, f, u, pad)
  if (r === 'B') return drawProgress(g, b, f, u)
  if (r === 'S') return drawPoints(g, s, b, ts, f, u, pad)
  if (r === 'K') {
    if (geo.word) {
      const id = s.word && OC_WORD_BY_ID.has(s.word) ? s.word : 'k01'
      return drawOcWords({ g, th, id, words: s.words?.length ? s.words : OC_WORD_SAMPLES[id] ?? OC_WORD_DEFAULT, t: ts, u, stage: inset(b, S * 0.03), land: !skFrame(f.W, f.H).portrait, family: fam })
    }
    const kw = s.kw || s.words?.[0] || plain(s.title2 ?? '')
    if (!kw) return
    const lab = Math.min(u * 26, b.h * 0.12)
    ocPill(g, s.kwNote || '关键词', b.x + pad, b.y + pad + lab, lab, th)
    const a = { x: b.x + pad, y: b.y + pad + lab * 2.4, w: b.w - pad * 2, h: b.h - pad * 2 - lab * 2.4 }
    const fs = fitSize(g, kw, a.w, Math.min(a.h * 0.6, u * 120), 900, fam, 0.3)
    const k = clamp01(ts / 0.4)
    ocText(g, kw, a.x, a.y + a.h * 0.5 + (1 - k) * fs * 0.4, fs, th, { family: fam, weight: 900, color: th.accent, alpha: k })
    return
  }
  if (r === 'Q') {
    const text = s.quote || plain(s.title ?? '') + plain(s.title2 ?? '')
    if (!text) return
    g.save()
    g.fillStyle = th.accent
    rrPath(g, { x: b.x, y: b.y, w: u * 10, h: b.h }, 0)
    g.restore()
    const fs0 = Math.min(b.h * 0.34, b.w * 0.07, u * 96)
    let fs = fs0,
      rows: string[] = []
    for (let i = 0; i < 6; i += 1) {
      setFont(g, fs, 900, fam)
      rows = wrapText(g, text, b.w - pad * 2, Math.max(3, Math.floor((b.h - pad * 2) / (fs * 1.3))))
      if (rows.length * fs * 1.3 <= b.h - pad * 2 - (s.quoteNote ? fs * 0.8 : 0)) break
      fs *= 0.86
    }
    const y0 = b.y + (b.h - rows.length * fs * 1.3) / 2 + fs * 0.62 - (s.quoteNote ? fs * 0.3 : 0)
    rows.forEach((row, i) => {
      const k = clamp01((ts - i * 0.18) / 0.4)
      ocText(g, row, b.x + pad, y0 + i * fs * 1.3 + (1 - k) * fs * 0.4, fs, th, { family: fam, weight: 900, alpha: k })
    })
    if (s.quoteNote) ocText(g, s.quoteNote, b.x + pad, y0 + rows.length * fs * 1.3, fs * 0.42, th, { family: fam, weight: 700, color: th.accent, alpha: clamp01((ts - 0.6) / 0.4) })
    return
  }
  if (r === 'N') {
    // 这一段没写数据：数据卡显示章节进度环（不画示例数字）
    if (!s.statData && !s.statDemo) {
      const chs = f.look.chapters
      if (!chs.length) return
      return drawOcDemo(g, 'e02', inset(b, pad), { items: chs.map((c) => c.name), hi: chapterAt(f.look, f.t) }, ts, th, u, { family: fam })
    }
    return drawOcDemo(g, s.statDemo ?? 'e05', inset(b, pad), s.statData ?? {}, ts, th, u, { family: fam, pics: f.pics })
  }
  if (r === 'P') {
    const ib = inset(b, u * 12)
    const pic = f.pics[s.pic ?? 0] ?? f.pics[0] ?? null
    g.save()
    rrPath(g, ib, f.look.radius * S * 0.7)
    g.clip()
    if (pic) {
      const sc = Math.max(ib.w / pic.iw, ib.h / pic.ih)
      const w = pic.iw * sc,
        h = pic.ih * sc
      // 素材慢慢横移，不放大
      const drift = (w - ib.w) * (0.5 + 0.5 * Math.sin(ts * 0.25))
      g.drawImage(pic.img, ib.x - drift, ib.y + (ib.h - h) / 2, w, h)
    } else {
      g.fillStyle = th.soft
      g.fillRect(ib.x, ib.y, ib.w, ib.h)
      ocIcon(g, 'film', ib.x + ib.w / 2, ib.y + ib.h / 2, Math.min(ib.w, ib.h) * 0.3, th.accent)
    }
    g.restore()
    if (s.picCap) ocPill(g, s.picCap, ib.x + u * 16, ib.y + ib.h - u * 32, Math.min(u * 26, ib.h * 0.07), th, { bg: '#FFFFFF', fg: th.ink, maxW: ib.w * 0.8 })
    return
  }
  // M 主卡：标签 + 两行标题 + 演示（参考图）
  const small = b.h < S * 0.3 || b.w < S * 0.4
  let top = b.y + pad
  if (s.tag && !small) {
    const fs = Math.min(u * 28, b.w * 0.04)
    ocPill(g, s.tag, b.x + pad, top + fs, fs, th, { maxW: b.w - pad * 2 })
    top += fs * 2.6
  }
  if ((s.title || s.title2) && b.h > S * 0.22) {
    const fs0 = Math.min(b.w * 0.075, b.h * (small ? 0.12 : 0.095), u * 82)
    ;[s.title, s.title2].forEach((tx, i) => {
      if (!tx) return
      const fs = fitSize(g, tx, b.w - pad * 2, fs0, 900, fam, 0.5)
      const k = clamp01((ts - 0.05 - i * 0.12) / 0.4)
      g.save()
      g.beginPath()
      g.rect(b.x, top - fs * 0.1, b.w, fs * 1.3)
      g.clip()
      ocText(g, tx, b.x + pad, top + fs * 0.55 + (1 - easeInOut(k)) * fs * 1.1, fs, th, { family: fam, weight: 900, color: i ? th.accent : th.ink })
      g.restore()
      top += fs * 1.24
    })
    top += u * 10
  }
  const body = { x: b.x + pad, y: top, w: b.w - pad * 2, h: b.y + b.h - pad - top }
  const maxH = body.w * 0.85
  if (body.h > maxH) {
    body.y += (body.h - maxH) / 2
    body.h = maxH
  }
  if (body.h > u * 40) drawOcDemo(g, s.demo ?? 'e01', body, s.data ?? {}, ts - 0.25, th, u, { family: fam, pics: s.pic !== undefined ? [f.pics[s.pic] ?? null] : f.pics })
}

function drawAgenda(g: Ctx, b: Box, f: OcFrameIn, u: number): void {
  const th = f.look.th,
    fam = f.look.family
  const chs = f.look.chapters,
    ci = chapterAt(f.look, f.t)
  const pad = Math.min(b.h * 0.28, u * 22),
    fs = Math.min(b.h * (b.w < b.h * 2.2 ? 0.2 : 0.3), u * 32)
  ocText(g, f.look.agendaTitle, b.x + pad, b.y + b.h * 0.3, fs, th, { family: fam, weight: 900 })
  if (f.look.timer) ocText(g, mmss(f.t) + ' / ' + mmss(f.dur), b.x + b.w - pad, b.y + b.h * 0.3, fs, th, { family: OC_MONO, weight: 600, align: 'right' })
  if (!chs.length) return
  const row = { x: b.x + pad, y: b.y + b.h * 0.56, w: b.w - pad * 2, h: Math.min(b.h * 0.34, u * 44) }
  g.save()
  g.fillStyle = th.panel
  rrPath(g, row, row.h * 0.25)
  g.fill()
  const n = chs.length,
    tw = row.w / n
  const k = easeInOut(prog(f.t - chs[ci]!.t, 0, 0.5))
  const at = lerp(Math.max(0, ci - 1), ci, k)
  g.fillStyle = th.soft
  rrPath(g, { x: row.x + at * tw, y: row.y, w: tw, h: row.h }, row.h * 0.25)
  g.fill()
  g.fillStyle = th.accent
  g.fillRect(row.x + at * tw + tw - u * 2.5, row.y + row.h * 0.15, u * 2.5, row.h * 0.7)
  g.restore()
  chs.forEach((c, i) => ocText(g, c.name, row.x + (i + 0.5) * tw, row.y + row.h / 2, row.h * 0.46, th, { family: fam, align: 'center', weight: i === ci ? 900 : 500, color: i === ci ? th.accent : i < ci ? th.ink : th.mute, maxW: tw * 0.86, min: 0.5 }))
}
/** 竖排章节栏：每章一格，当前章橙底白字，已讲完的打勾 */
function drawRail(g: Ctx, b: Box, f: OcFrameIn, u: number, pad: number): void {
  const th = f.look.th,
    fam = f.look.family
  const chs = f.look.chapters,
    ci = chapterAt(f.look, f.t)
  const fs = Math.min(b.w * 0.13, u * 30)
  ocText(g, f.look.agendaTitle, b.x + pad, b.y + pad + fs * 0.6, fs, th, { family: fam, weight: 900, maxW: b.w - pad * 2 })
  if (f.look.timer) ocText(g, mmss(f.t), b.x + pad, b.y + pad + fs * 1.9, fs * 0.8, th, { family: OC_MONO, weight: 600, color: th.accent })
  if (!chs.length) return
  const top = b.y + pad + fs * 3,
    h = (b.y + b.h - pad - top) / chs.length
  chs.forEach((c, i) => {
    const r = { x: b.x + pad * 0.6, y: top + i * h + u * 3, w: b.w - pad * 1.2, h: h - u * 6 }
    const now = i === ci
    if (now) {
      g.save()
      g.fillStyle = th.accent
      rrPath(g, r, u * 12)
      g.fill()
      g.restore()
    }
    ocText(g, String(i + 1).padStart(2, '0'), r.x + u * 12, r.y + r.h * 0.32, Math.min(r.h * 0.24, u * 22), th, { family: OC_MONO, weight: 600, color: now ? '#FFFFFF' : th.mute })
    if (i < ci) ocCheck(g, r.x + r.w - u * 30, r.y + r.h * 0.18, u * 20, th.ok)
    ocText(g, c.name, r.x + u * 12, r.y + r.h * 0.7, Math.min(r.h * 0.3, u * 30), th, { family: fam, weight: now ? 900 : 700, color: now ? '#FFFFFF' : i < ci ? th.ink : th.mute, maxW: r.w - u * 24 })
  })
}
/** 进度条：当前章节名 + 整片进度百分比 + 章节刻度 */
function drawProgress(g: Ctx, b: Box, f: OcFrameIn, u: number): void {
  const th = f.look.th,
    fam = f.look.family
  const chs = f.look.chapters,
    ci = chapterAt(f.look, f.t)
  const pad = Math.min(b.h * 0.3, u * 22)
  const fs = Math.min(b.h * 0.3, u * 30)
  const narrow = b.h > b.w * 0.25
  const name = chs[ci]?.name ?? f.look.agendaTitle
  const nw = ocText(g, (chs.length ? String(ci + 1).padStart(2, '0') + ' ' : '') + name, b.x + pad, b.y + (narrow ? b.h * 0.3 : b.h / 2), fs, th, { family: fam, weight: 900, maxW: b.w * 0.4 })
  const pct = clamp01(f.t / Math.max(0.1, f.dur))
  const bar = narrow ? { x: b.x + pad, y: b.y + b.h * 0.62, w: b.w - pad * 2, h: Math.min(b.h * 0.14, u * 14) } : { x: b.x + pad + nw + u * 24, y: b.y + b.h / 2 - u * 7, w: b.w - pad * 2 - nw - u * 130, h: u * 14 }
  g.save()
  g.fillStyle = th.panel
  rrPath(g, bar, bar.h / 2)
  g.fill()
  g.fillStyle = th.accent
  rrPath(g, { ...bar, w: Math.max(bar.h, bar.w * pct) }, bar.h / 2)
  g.fill()
  chs.forEach((c) => {
    const x = bar.x + bar.w * clamp01(c.t / Math.max(0.1, f.dur))
    g.fillStyle = '#FFFFFF'
    g.fillRect(x - u, bar.y, u * 2, bar.h)
  })
  g.restore()
  ocText(g, Math.round(pct * 100) + '%', b.x + b.w - pad, narrow ? b.y + b.h * 0.3 : b.y + b.h / 2, fs * 0.9, th, { family: OC_MONO, weight: 600, align: 'right', color: th.accent })
}
function drawPoints(g: Ctx, s: OcScene, b: Box, ts: number, f: OcFrameIn, u: number, pad: number): void {
  const th = f.look.th,
    fam = f.look.family,
    S = Math.min(f.W, f.H)
  const ci = chapterAt(f.look, f.t)
  const items = s.side?.length ? s.side : f.look.chapters.map((c) => c.name)
  if (!items.length) return
  const hi = s.hi ?? (s.side?.length ? items.length - 1 : ci)
  const fs = Math.min(b.w * 0.1, b.h * 0.1, u * 44)
  setFont(g, fs * 1.25, 'italic 400', '"Noto Serif SC", serif')
  g.fillStyle = th.accent
  g.textBaseline = 'middle'
  const no = String(hi + 1).padStart(2, '0')
  g.fillText(no, b.x + pad, b.y + pad + fs * 0.6)
  const nw = g.measureText(no).width
  ocText(g, s.sideTitle || '要点', b.x + pad + nw + fs * 0.4, b.y + pad + fs * 0.62, fs * 0.78, th, { family: fam, weight: 900, maxW: b.w - pad * 2 - nw })
  const list = { x: b.x + pad, y: b.y + pad + fs * 1.5, w: b.w - pad * 2, h: b.h - pad * 2 - fs * 1.5 }
  const room = Math.max(2, Math.min(6, Math.floor(list.h / (S * 0.07))))
  const wide = b.w > b.h * 1.8 && items.length > 3
  if (wide) {
    // 扁的要点卡分两列；条目多时只取当前这条前后的一段（每列放得下的条数）
    const per = Math.max(2, Math.min(3, Math.floor(list.h / (S * 0.07))))
    const from0 = Math.max(0, Math.min(items.length - per * 2, hi - 1))
    const part = items.slice(from0, from0 + per * 2)
    const h0 = hi - from0
    const half = Math.ceil(part.length / 2)
    drawOcDemo(g, 'e01', { ...list, w: list.w / 2 - u * 10 }, { items: part.slice(0, half), hi: h0 < half ? h0 : half, start: from0 }, ts, th, u, { family: fam })
    drawOcDemo(g, 'e01', { ...list, x: list.x + list.w / 2 + u * 10, w: list.w / 2 - u * 10 }, { items: part.slice(half), hi: h0 - half, start: from0 + half }, ts, th, u, { family: fam })
    return
  }
  const from = Math.max(0, Math.min(items.length - room, hi - 1))
  drawOcDemo(g, 'e01', list, { items: items.slice(from, from + room), hi: hi - from, start: from }, ts, th, u, { family: fam })
}
function drawAlt(g: Ctx, s: OcScene, b: Box, ts: number, f: OcFrameIn, u: number): void {
  const th = f.look.th
  const pad = Math.min(b.w, b.h) * 0.07 + u * 10
  if (s.alt) return drawOcDemo(g, s.alt, inset(b, pad), s.altData ?? {}, ts, th, u, { family: f.look.family, pics: f.pics })
  const r = Math.min(b.w, b.h)
  g.save()
  g.fillStyle = th.soft
  g.beginPath()
  g.arc(b.x + b.w / 2, b.y + b.h * 0.45, r * 0.3, 0, Math.PI * 2)
  g.fill()
  g.restore()
  ocIcon(g, s.icon || 'star', b.x + b.w / 2, b.y + b.h * 0.45, r * 0.32, th.accent, clamp01(ts / 0.4))
  const label = s.kw || s.title2 || ''
  if (label) ocText(g, label, b.x + b.w / 2, b.y + b.h * 0.85, Math.min(r * 0.1, u * 40), th, { family: f.look.family, weight: 900, align: 'center', maxW: b.w - pad * 2 })
}
/** 字幕卡：白卡黑字，重点词橙色（dark = 黑卡白字） */
function drawCaption(g: Ctx, W: number, H: number, f: OcFrameIn, u: number): void {
  const th = f.look.th
  const fr = skFrame(W, H, { gap: 0.022 })
  const b = fr.sub,
    S = Math.min(W, H)
  const k = easeInOut(clamp01(f.subT / 0.22))
  const dark = f.look.capStyle === 'dark'
  const bb = { ...b, y: b.y + (1 - k) * u * 12 }
  g.save()
  g.globalAlpha *= clamp01(k * 1.5)
  ocCard(g, bb, th, { r: Math.min(b.h * 0.4, f.look.radius * S * 1.2), shadow: f.look.shadow, fill: dark ? th.ink : th.card, edge: f.look.edge })
  const fs0 = Math.min(b.h * (fr.portrait ? 0.4 : 0.56), S * 0.062) * f.look.capSize
  setFont(g, fs0, 900, f.look.family)
  const lines = fr.portrait ? wrapText(g, f.sub, b.w * 0.9, 2) : [plain(f.sub)]
  const fs = lines.length > 1 ? fs0 * 0.86 : fitSize(g, f.sub, b.w * 0.92, fs0, 900, f.look.family, 0.5)
  setFont(g, fs, 900, f.look.family)
  const keys = f.sub.split('**').filter((_, i) => i % 2 === 1)
  lines.forEach((l, i) => {
    let marked = l
    for (const kk of keys) marked = marked.replace(kk, '**' + kk + '**')
    ocText(g, marked, bb.x + bb.w / 2, bb.y + bb.h / 2 + (i - (lines.length - 1) / 2) * fs * 1.25, fs, th, { family: f.look.family, weight: 900, align: 'center', color: dark ? '#FFFFFF' : th.ink })
  })
  g.restore()
}
export { mix }
