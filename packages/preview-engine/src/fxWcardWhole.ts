/**
 * 白卡讲解整片效果 fx-er2-s5 的画法：按卡片段落切版式（人物窗 / 卡片区 / 配图区平滑过渡），叠标签条、人名条、字幕胶囊、免责条。
 */
import { boolParam, numParam, strParam } from './motionParams'
import type { Eb3Painter } from './fxEb3'
import { faceRect, frameOf, timeOf } from './fxWgKit'
import { clamp01, easeInOut, lerp, lerpBox, prog } from './fxCleanKit'
import { drawWcardPaper, wcardTheme, type Ctx, type WcardMark, type WcardTheme } from './fxWcardKit'
import { wcardCaption, wcardChip, wcardLegal, wcardName } from './fxWcardTags'
import { drawWcardCard } from './fxWcardCards'
import { MEDIA_LAYOUTS, layoutSpec, wcardPlan, wcardSegments, type Plan, type Seg, type Spec } from './fxWcardPlan'
import { areaOf, mediaAll, mediaInto, plate } from './fxWcardHost'
import { LAYOUT_IDS, type Scene } from './fxWcardPlan'
import { contentOf, wcardLookOf } from './fxWcardKnobs'
import type { WcardLook } from './fxWcardStack'
import { WCARD_BY_ID, type WcardCardId } from '@kb/project-schema'

type Tools = Parameters<Eb3Painter>[5]

export const paintWcardWhole: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H, S, land } = frameOf(work),
    t = timeOf(item)
  const dur = Math.max(0.1, item.duration ?? 5)
  const plan = wcardPlan(v)
  const state: Record<string, string> = {}
  for (const l of plan.looks) {
    if (l.t > t) break
    Object.assign(state, l.set)
  }
  const th = wcardTheme(state.accent || strParam(v, 'accent', 'green'), state.paper || strParam(v, 'paper', 'warm'))
  const talk = (state.talk || strParam(v, 'talk', 'full')) === 'inset' ? 'talk-inset' : 'talk'
  const mg = boolParam(v, 'mg', false)
  const look = wcardLookOf(v)
  const hold = numParam(v, 'hold', 7)
  // 没有编排（从效果面板直接拖进来）：开头、结尾是真人，中间出外层参数里的那张卡
  const scenes = plan.scenes.length ? plan.scenes : [demoScene(v, dur, hold)]
  const segs = wcardSegments(scenes, dur, hold, mg).map((s) => (s.lay === 'talk' ? { ...s, lay: talk } : s))
  const after = segs.findIndex((s) => s.t > t + 1e-6)
  const ci = Math.max(0, (after < 0 ? segs.length : after) - 1)
  const cur = segs[ci]!,
    prev = segs[ci - 1]
  const morph = numParam(v, 'morph', 0.45)
  const k = prev ? easeInOut(prog(t - cur.t, 0, morph)) : 1
  const host = mg ? null : tools.snapshot('er2-wcard', work)
  const face = faceRect(item, box)
  const area = areaOf(box, W, H)
  const move = plan.moves.filter((m) => m.t <= t && t < m.t + m.sec).at(-1)
  const pulse = move ? Math.sin(Math.PI * clamp01((t - move.t) / move.sec)) : 0
  const zoom = move?.kind === 'push' ? 1 + pulse * 0.12 : move?.kind === 'shake' ? 1.04 : 1
  const sway = move?.kind === 'shake' ? S * 0.012 * Math.sin((t - move.t) * 58) * pulse : 0
  const sp0 = layoutSpec(prev?.lay ?? cur.lay, W, H, S, land, mg),
    sp1 = layoutSpec(cur.lay, W, H, S, land, mg)
  const pb = lerpBox(sp0.person, sp1.person, k)
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  drawWcardPaper(c, W, H, th, t)
  const curMedia = MEDIA_LAYOUTS.has(cur.lay)
  // 配图接配图：上一段垫在下面只到变形结束，之后淡掉（不然配图分屏 / 双配图露出来的纸面一直是上一段的整屏配图）
  drawMedia(c, prev, sp0, W, H, S, curMedia ? 1 - prog(t - cur.t, morph, 0.25) : 1 - k, t, th, v, tools, plan)
  drawMedia(c, cur, sp1, W, H, S, k, t, th, v, tools, plan)
  plate(c, host, W, H, area, face, { ...pb, x: pb.x + sway }, lerp(sp0.r, sp1.r, k) * numParam(v, 'winCorner', 1), lerp(sp0.a, sp1.a, k), S, zoom, numParam(v, 'winShadow', 1))
  if (prev?.scene && prev.scene !== cur.scene && t - cur.t < 0.3) {
    c.save()
    c.globalAlpha *= 1 - prog(t - cur.t, 0, 0.3)
    sceneCard(c, prev, sp0, t, S, th, mg, v, tools, look, plan)
    c.restore()
  }
  const drawn = sceneCard(c, cur, sp1, t, S, th, mg, v, tools, look, plan)
  const sub = boolParam(v, 'subs', true) ? strParam(v, '__sub', '') : ''
  const quiet = mg && cur.lay.startsWith('talk')
  if (quiet && sub) {
    const full = layoutSpec('full', W, H, S, land, true)
    drawWcardCard(c, { id: 'quote', title: sub, kicker: strParam(v, 'kicker', ''), note: '', items: [], box: full.card!, valign: 'center', t: numParam(v, '__subT', 1), S, th, look })
  }
  // 标签条：时间串里的优先，没有就用配图那段的标题
  const chip = plan.chips.filter((x) => x.t <= t && t < x.t + x.sec).at(-1)
  const ca = sp1.chip
  if (chip) wcardChip(c, chip.text, ca.x, ca.y, S * 0.038, chip.mark, th, prog(t - chip.t, 0, 0.3) * (1 - prog(t, chip.t + chip.sec - 0.25, 0.25)), W * 0.88, ca.align)
  else if (cur.scene?.id === 'broll' && cur.scene.title)
    wcardChip(c, cur.scene.title, ca.x, ca.y, S * 0.038, cur.scene.mark, th, prog(t - cur.t, 0.25, 0.3) * (1 - prog(t, cur.end - 0.2, 0.2)), W * 0.88, ca.align)
  const name = plan.names.filter((x) => x.t <= t && t < x.t + x.sec).at(-1)
  if (name) {
    const below = drawn && cur.lay === 'overlay' ? drawn.y + drawn.h + S * 0.025 : 0
    const a = prog(t - name.t, 0, 0.45) * (1 - prog(t, name.t + name.sec - 0.3, 0.3)) * lerp(sp0.name ? 1 : 0, sp1.name ? 1 : 0, k)
    wcardName(c, name.style, name.name, name.role, name.note, W * (land ? 0.05 : 0.06), Math.max(below, H * (land ? 0.07 : 0.05)), W * (land ? 0.42 : 0.8), S, a, th)
  }
  if (sub && !quiet) wcardCaption(c, sub, lerp(sp0.cap.x, sp1.cap.x, k), lerp(sp0.cap.y, sp1.cap.y, k), lerp(sp0.cap.w, sp1.cap.w, k), S * numParam(v, 'capSize', 1), th)
  const legal = plan.legals.filter((x) => x.t <= t).at(-1)
  wcardLegal(c, legal ? legal.text : strParam(v, 'legal', ''), W, H, S, legal ? prog(t - legal.t, 0, 0.3) : 1)
  c.restore()
}

/** 这段之前的配图段（配图版式、实拍卡）一共用了几个素材位：素材起点对不上时按它顺次取素材 */
const ORDINALS = new WeakMap<Plan, Map<Scene, number>>()
function mediaOrdinal(plan: Plan, scene: Scene): number {
  let map = ORDINALS.get(plan)
  if (!map) {
    map = new Map()
    let used = 0
    for (const s of plan.scenes) {
      map.set(s, used)
      used += s.layout === 'duo' ? 2 : MEDIA_LAYOUTS.has(s.layout) || s.id === 'shot' ? 1 : 0
    }
    ORDINALS.set(plan, map)
  }
  return map.get(scene) ?? 0
}
function drawMedia(c: Ctx, seg: Seg | undefined, sp: Spec, W: number, H: number, S: number, a: number, t: number, th: WcardTheme, v: Parameters<Eb3Painter>[4], tools: Tools, plan: Plan): void {
  if (!seg?.scene || !MEDIA_LAYOUTS.has(seg.lay) || a <= 0.001 || !sp.media.length) return
  const pics = mediaAll(v, seg.scene.t, seg.scene.media, sp.media.length, tools, mediaOrdinal(plan, seg.scene))
  const drift = (t - seg.t) / Math.max(1, seg.end - seg.t)
  sp.media.forEach((b, i) => {
    mediaInto(c, pics[i] ?? null, b, W, H, S, a, drift, th.accent)
    const label = sp.media.length > 1 ? seg.scene?.items[i] : undefined
    if (label?.text) wcardChip(c, label.text, b.x + S * 0.025, b.y + b.h - S * 0.025, S * 0.032, label.mark as WcardMark, th, a * prog(t - seg.t, 0.3 + i * 0.2, 0.3), b.w - S * 0.05)
  })
}

/** 没有编排时的那张卡：外层 card / layout / 字段参数（字段都不填用卡片示例），1 秒后出现，停 hold 秒 */
function demoScene(v: Parameters<Eb3Painter>[4], dur: number, hold: number): Scene {
  const id = (WCARD_BY_ID.has(strParam(v, 'card', 'list')) ? strParam(v, 'card', 'list') : 'list') as WcardCardId
  const lay = strParam(v, 'layout', 'split')
  return { t: Math.min(1, dur * 0.2), id, ...contentOf(id, v), target: '', layout: LAYOUT_IDS.has(lay) ? lay : 'split', mark: '', hold }
}

function sceneCard(c: Ctx, seg: Seg, sp: Spec, t: number, S: number, th: WcardTheme, mg: boolean, v: Parameters<Eb3Painter>[4], tools: Tools, look: WcardLook, plan: Plan) {
  const s = seg.scene
  if (!s || s.id === 'broll' || !sp.card) return null
  const image = s.id === 'shot' ? (mediaAll(v, s.t, s.media, 1, tools, mediaOrdinal(plan, s))[0] ?? null) : null
  return drawWcardCard(c, { ...s, box: sp.card, valign: sp.valign, t: t - s.t, S, th, onFootage: sp.onFootage && !mg, image, look })
}
