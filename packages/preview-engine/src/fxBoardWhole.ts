/**
 * 讲解板整片效果（fx-er2-s3）的画法：一条效果条盖住整段口播，按编排一张张出卡。
 * - 干货风：A 卡叠在人物上（顶部压暗）；B 上面展开底色、人物整体下移；C 整屏底色、人物缩进左下圆角方窗。
 * - 白板风：顶部大字卡叠在人物上；其余整页纸面、人物缩进右下相框。整板运镜（camera board）时每张卡占大白板的一格，镜头在格子间移动，写过的留着。
 */
import { strParam, numParam, boolParam, type MotionValues } from './motionParams'
import type { Eb3Painter } from './fxEb3'
import { faceRect, frameOf, pictOf, timeOf } from './fxWgKit'
import { clamp, clamp01, lerp, type Box } from './fxCleanKit'
import { eInOut, ramp } from './fxBoardTheme'
import { boardMark, paintSurface } from './fxBoardKit'
import { cardSize, drawBoardCard, isWhiteCard, type BoardThemes } from './fxBoardCards'
import { specOf, type BoardSpec } from './fxBoardSpec'
import { studioEnter } from './fxBoardDraw'
import { plainText } from './fxBoardText'
import { geoOf, paintSubtitle, paintTag, presenterWindow, type Geo } from './fxBoardLayout'
import { themesOf } from './fxBoardLooks'
import { ACTIVE, BOARD_DEMO_BEATS, BOARD_DEMO_WHITE, openness, planOf, sceneAt, type Plan, type Scene } from './fxBoardPlan'

const slot = (i: number): string => (i === 0 ? 'img' : 'img' + (i + 1))
const HERO = new Set(['hook', 'question', 'hook-num', 'flip', 'chapter', 'quote', 'top-card', 'board-quote', 'outro'])
const SCRIM = new Set(['hook', 'question', 'hook-num', 'flip', 'chapter'])

function imageFor(v: MotionValues, s: Scene, tools: Parameters<Eb3Painter>[5]): ReturnType<typeof pictOf> {
  const at = strParam(v, '__materialAt', '')
    .split(',')
    .map((x) => (x.trim() ? Number(x) : Infinity))
  const want = s.media !== undefined ? s.media - 1 : at.reduce((best, x, i) => (Math.abs(x - s.t) < Math.min(0.55, Math.abs((at[best] ?? Infinity) - s.t)) ? i : best), -1)
  const path = strParam(v, slot(want >= 0 ? want : 0), '')
  return pictOf(path ? (tools.image(path) ?? null) : null)
}
function specFor(s: Scene, t: number, v: MotionValues, tools: Parameters<Eb3Painter>[5]): BoardSpec {
  const layout = s.mode === 'SA' || s.mode === 'WA' ? 'A' : s.mode === 'SC' ? 'C' : 'B'
  return {
    ...specOf(s.id, s.raw),
    t,
    dur: s.end - s.t,
    layout,
    image: s.id === 'shot' || s.id === 'board-shot' ? imageFor(v, s, tools) : null
  }
}
/** A 卡放在哪：身份条、提示条在胸口，其余在头顶上方 */
const aBoxOf = (g: Geo, id: string): Box => (id === 'nameplate' ? g.nameBox : id === 'warn' ? g.warnBox : g.aBox)

/** 白板整板运镜：第 i 格在大白板上的位置（蛇形，一行 3 格） */
function cellBox(g: Geo, i: number): Box {
  const gap = 90 * g.s
  const row = Math.floor(i / 3)
  const col = row % 2 === 0 ? i % 3 : 2 - (i % 3)
  return { x: col * (g.page.w + gap), y: row * (g.page.h + gap), w: g.page.w, h: g.page.h }
}
/** 镜头：board 坐标里的一块 → 画布上的 page 框（返回缩放和平移） */
function cameraFor(g: Geo, p: Plan, t: number, cur: Scene): { k: number; x: number; y: number; vis: number[] } {
  const target = cellBox(g, cur.cell)
  const prev = p.scenes.filter((s) => s.mode === 'WB' && s.cell === cur.cell - 1)[0]
  const fit = (b: Box): { k: number; x: number; y: number } => {
    const k = Math.min(g.page.w / b.w, g.page.h / b.h)
    return { k, x: g.page.x + (g.page.w - b.w * k) / 2 - b.x * k, y: g.page.y + (g.page.h - b.h * k) / 2 - b.y * k }
  }
  let cam = fit(target)
  const moveD = 0.9
  const age = t - cur.t
  if (prev && age < moveD) {
    // 从上一格拉远、平移、再推近到这一格
    const from = cellBox(g, prev.cell)
    const q = eInOut(age / moveD)
    const dip = 1 - 0.2 * Math.sin(Math.PI * q)
    const bx = lerp(from.x + g.page.w / 2, target.x + g.page.w / 2, q)
    const by = lerp(from.y + g.page.h / 2, target.y + g.page.h / 2, q)
    const k = cam.k * dip
    cam = { k, x: g.page.x + g.page.w / 2 - bx * k, y: g.page.y + g.page.h / 2 - by * k }
  } else if (!prev && age < moveD) {
    const k = cam.k * lerp(0.86, 1, eInOut(age / moveD))
    const bx = target.x + g.page.w / 2,
      by = target.y + g.page.h / 2
    cam = { k, x: g.page.x + g.page.w / 2 - bx * k, y: g.page.y + g.page.h / 2 - by * k }
  }
  const ov = p.moves.find((m) => m.kind === 'overview' && m.t <= t && t < m.t + m.sec)
  if (ov) {
    const n = cur.cell + 1
    const cols = Math.min(3, n),
      rows = Math.ceil(n / 3)
    const gap = 90 * g.s
    const all = { x: -gap, y: -gap, w: cols * g.page.w + (cols + 1) * gap, h: rows * g.page.h + (rows + 1) * gap }
    const k = Math.min((g.W * 0.94) / all.w, (g.page.h * 1.02) / all.h)
    const o = { k, x: (g.W - all.w * k) / 2 - all.x * k, y: g.page.y + (g.page.h - all.h * k) / 2 - all.y * k }
    const q = eInOut(Math.min((t - ov.t) / 0.8, (ov.t + ov.sec - t) / 0.8))
    cam = { k: lerp(cam.k, o.k, q), x: lerp(cam.x, o.x, q), y: lerp(cam.y, o.y, q) }
  }
  return { ...cam, vis: p.scenes.filter((s) => s.mode === 'WB' && s.cell <= cur.cell).map((s) => p.scenes.indexOf(s)) }
}

export const paintBoardWhole: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 5)
  const g = geoOf(W, H)
  const plan = planOf(strParam(v, 'beats', '') || (strParam(v, 'mode', 'studio') === 'board' ? BOARD_DEMO_WHITE : BOARD_DEMO_BEATS), strParam(v, 'looks', ''), strParam(v, 'moves', ''), strParam(v, 'marks', ''), numParam(v, 'hold', 6.5), dur)
  const state: Record<string, string> = {}
  for (const row of plan.looks) {
    if (row.t > t) break
    Object.assign(state, row.set)
  }
  const get = (k: string, def: string): string => state[k] ?? (k === 'tilt' ? String(numParam(v, 'tilt', 1)) : strParam(v, k, def))
  const th: BoardThemes = themesOf(get, strParam(v, 'title', ''))
  const mode = get('mode', 'studio')
  const camera = get('camera', 'page')
  const mg = boolParam(v, 'mg', false)
  const host = mg ? null : tools.snapshot('er2-board', work)
  const face = faceRect(item, box)
  const idx = sceneAt(plan, t)
  const cur = idx >= 0 ? plan.scenes[idx]! : null
  const sb = openness(plan, t, ACTIVE.SB)
  const sc = openness(plan, t, ACTIVE.SC, 0.4)
  const wb = openness(plan, t, ACTIVE.WB, 0.4)
  const age = cur ? t - cur.t : 0
  const out = cur ? 1 - clamp01((t - (cur.end - 0.24)) / 0.24) : 0

  const move = plan.moves.filter((m) => m.kind !== 'overview' && m.t <= t && t < m.t + m.sec).at(-1)
  const amt = move ? Math.sin(Math.PI * clamp01((t - move.t) / move.sec)) : 0
  const zoom = move?.kind === 'push' ? 1 + amt * 0.12 : 1
  const sway = move?.kind === 'shake' ? 12 * g.s * Math.sin((t - move.t) * 58) * amt : 0

  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  const surfStudio = get('base', 'carbon'),
    surfWhite = th.white.surface
  // ① 人物整屏（或没有真人时的底）
  if (host) {
    c.save()
    // 上卡下人：人物整体下移（横屏右移），至少移到脸露在底色下面
    const [sx0, sy0] = g.shift
    const sx = g.land ? clamp(g.panel.w + 24 * g.s - face.x, sx0, W * 0.45) : 0
    const sy = g.land ? 0 : clamp(g.panel.h + 36 * g.s - face.y, sy0, 600 * g.s)
    c.translate(sx * sb.k + sway, sy * sb.k)
    if (zoom > 1 || sway) {
      const z = zoom + (sway ? 0.03 : 0)
      const cx = face.x + face.w / 2,
        cy = face.y + face.h / 2
      c.drawImage(host, cx * (1 - z), cy * (1 - z), W * z, H * z)
    } else c.drawImage(host, 0, 0, W, H)
    c.restore()
  } else paintSurface(c, W, H, cur && isWhiteCard(cur.id) ? surfWhite : mode === 'board' && !cur ? surfWhite : surfStudio, th, g.s)
  // A 卡的顶部压暗
  if (cur && cur.mode === 'SA' && SCRIM.has(cur.id) && host) {
    const a = ramp(age, 0, 0.3) * out
    const grd = c.createLinearGradient(0, 0, 0, g.land ? H * 0.7 : 1000 * g.s)
    grd.addColorStop(0, `rgba(10,12,16,${0.82 * a})`)
    grd.addColorStop(0.34, `rgba(10,12,16,${0.54 * a})`)
    grd.addColorStop(1, 'rgba(10,12,16,0)')
    c.fillStyle = grd
    c.fillRect(0, 0, W, g.land ? H * 0.7 : 1000 * g.s)
  }
  // ② 干货风 B：底色从上往下展开
  if (sb.k > 0) {
    c.save()
    // 底色的外沿（竖屏底边、横屏右边）两角 48px 圆角，沿外沿一条 6px 强调色实线
    const p = g.panel
    const pw = g.land ? p.w * sb.k : W,
      ph = g.land ? H : p.h * sb.k
    const R = Math.min(48 * g.s, (g.land ? pw : ph) / 2)
    const edge = (): void => {
      c.beginPath()
      if (g.land) {
        c.moveTo(0, 0)
        c.lineTo(pw - R, 0)
        c.arcTo(pw, 0, pw, R, R)
        c.lineTo(pw, H - R)
        c.arcTo(pw, H, pw - R, H, R)
        c.lineTo(0, H)
      } else {
        c.moveTo(0, 0)
        c.lineTo(0, ph - R)
        c.arcTo(0, ph, R, ph, R)
        c.lineTo(W - R, ph)
        c.arcTo(W, ph, W, ph - R, R)
        c.lineTo(W, 0)
      }
    }
    edge()
    c.closePath()
    c.clip()
    paintSurface(c, W, H, surfStudio, th, g.s)
    c.beginPath()
    if (g.land) {
      c.moveTo(pw - R, 0)
      c.arcTo(pw, 0, pw, R, R)
      c.lineTo(pw, H - R)
      c.arcTo(pw, H, pw - R, H, R)
    } else {
      c.moveTo(0, ph - R)
      c.arcTo(0, ph, R, ph, R)
      c.lineTo(W - R, ph)
      c.arcTo(W, ph, W, ph - R, R)
    }
    c.strokeStyle = th.studio.accent
    c.lineWidth = 12 * g.s
    c.stroke()
    c.restore()
    paintTag(c, th.studio, g, true, sb.k)
  }
  // ③ 全屏：干货风 C 底色 / 白板风纸面（整板运镜时纸跟着镜头走）
  const fillK = Math.max(sc.k, wb.k)
  if (fillK > 0) {
    c.save()
    c.globalAlpha = Math.min(1, fillK * 2.5)
    if (sc.k >= wb.k) {
      paintSurface(c, W, H, surfStudio, th, g.s)
      paintTag(c, th.studio, g, true, 1)
    } else if (camera === 'board' && cur?.mode === 'WB') {
      const cam = cameraFor(g, plan, t, cur)
      c.save()
      c.translate(cam.x, cam.y)
      c.scale(cam.k, cam.k)
      // 只铺镜头看得到的那块纸，纹理按白板坐标对齐（跟着镜头走）
      const vx = -cam.x / cam.k,
        vy = -cam.y / cam.k
      c.save()
      c.translate(vx, vy)
      paintSurface(c, W / cam.k, H / cam.k, surfWhite, th, g.s, -vx, -vy, false)
      c.restore()
      for (const i of cam.vis) {
        const s = plan.scenes[i]!
        const local = s === cur ? age : s.end - s.t
        drawBoardCard(c, th, specFor(s, local, v, tools), cellBox(g, s.cell), { align: 'center' })
      }
      c.restore()
    } else paintSurface(c, W, H, surfWhite, th, g.s)
    c.restore()
  }
  // ④ 卡片
  if (cur && !(camera === 'board' && cur.mode === 'WB' && fillK > 0)) {
    const spec = specFor(cur, age, v, tools)
    c.save()
    c.globalAlpha *= out
    if (cur.mode === 'SA') drawBoardCard(c, th, spec, aBoxOf(g, cur.id))
    else if (cur.mode === 'WA') drawBoardCard(c, th, spec, g.wTop)
    else if (cur.mode === 'WB') drawBoardCard(c, th, spec, g.page, { align: 'center' })
    else {
      const area = cur.mode === 'SC' || (mg && cur.mode === 'SB') ? g.cBox : g.bCard
      const size = cardSize(spec, th)
      const k = Math.min(area.w / size.w, area.h / size.h)
      const vertical = cur.mode === 'SC' || mg
      const y = vertical ? area.y + Math.max(0, (area.h - size.h * k) / 2) * (cur.id === 'flow' || cur.id === 'end' ? 0.3 : 1) : area.y
      c.save()
      c.translate(area.x, y)
      // 底色正在展开时，卡片等它展开一半再进
      const delay = cur.mode === 'SB' && Math.abs(sb.from - cur.t) < 0.05 && !mg ? 0.2 : 0
      c.globalAlpha *= studioEnter(c, th.studio.motion, ramp(age, delay, 0.36), size.w * k, size.h * k)
      drawBoardCard(c, th, spec, { x: 0, y: 0, w: area.w, h: area.h })
      c.restore()
    }
    c.restore()
  }
  // ⑤ 人物小窗（压在纸面 / 底色上面）
  if (host && fillK > 0) {
    const studio = sc.k >= wb.k
    const frame = studio ? 'squircle' : th.white.frame
    presenterWindow(c, host, W, H, face, studio ? g.cCircle : g.wCircle, fillK, frame, th.white.ink, studio ? th.studio.accent : th.white.red, zoom)
  }
  // ⑥ 单独的手绘标记
  for (const m of plan.marks) {
    const dt = t - m.t
    if (dt < 0 || dt > 2.1) continue
    const x = m.where === 'tl' ? W * 0.12 : m.where === 'bl' ? W * 0.14 : m.where === 'mid' ? W * 0.5 : W * 0.86
    const y = m.where === 'mid' ? H * 0.42 : m.where === 'bl' || m.where === 'br' ? H * (g.land ? 0.78 : 0.62) : H * (g.land ? 0.16 : 0.14)
    c.save()
    c.globalAlpha *= 1 - clamp01((dt - 1.8) / 0.3)
    boardMark(c, m.id, x, y, 130 * g.s, clamp01(dt / 0.42), mode === 'board' || (cur && isWhiteCard(cur.id)) ? th.white.red : th.studio.accent, m.text)
    c.restore()
  }
  // ⑦ 字幕（画面上已经有同一句大字时不画）
  if (boolParam(v, 'subs', true)) {
    const raw = strParam(v, '__sub', '')
    const fam = cur ? (isWhiteCard(cur.id) ? 'board' : 'studio') : mode === 'board' ? 'board' : 'studio'
    const zone = fam === 'board' ? 'W' : !cur ? 'A' : cur.mode === 'SB' ? (mg ? 'C' : 'B') : cur.mode === 'SC' ? 'C' : 'A'
    const norm = (x: string): string => plainText(x).replace(/[\s，。！？、,.!?：:“”"]/g, '')
    const big = cur && HERO.has(cur.id) ? norm(String(cur.raw.title ?? '')) : ''
    const same = big && raw && (big.includes(norm(raw)) || norm(raw).includes(big))
    if (raw && !same) paintSubtitle(c, raw, g, zone, fam, th, fam === 'board' && (fillK > 0.5 || mg))
  }
  c.restore()
}
