/**
 * 律动图文 风格5「白卡讲解」的视频效果画法：整片（fxWcardWhole.ts）、15 种独立版式、重点推近、字幕胶囊，以及效果面板缩略图。
 * 效果清单在 fxWcardDefs.ts；卡片在 fxWcardCards.ts；版式几何在 fxWcardPlan.ts。
 */
import { WCARD_BY_ID, WCARD_EFFECT_ID, WCARD_LAYOUTS, type WcardCardId } from '@kb/project-schema'
import { boolParam, numParam, strParam } from './motionParams'
import type { Eb3Painter } from './fxEb3'
import { faceRect, frameOf, pictOf, timeOf } from './fxWgKit'
import { clamp01, easeInOut, fillRR, hostInto, lerpBox, prog } from './fxCleanKit'
import { drawWcardPaper, wcardItems, wcardTheme, type WcardMark } from './fxWcardKit'
import { wcardCaption, wcardChip } from './fxWcardTags'
import { drawWcardCard } from './fxWcardCards'
import { MEDIA_LAYOUTS, layoutSpec } from './fxWcardPlan'
import { areaOf, mediaInto, plate } from './fxWcardHost'
import { LAYOUT_CARD, LAYOUT_PREFIX, WCARD_EFFECT_IDS } from './fxWcardDefs'
import { contentOf, wcardLookOf } from './fxWcardKnobs'
import { paintWcardWhole } from './fxWcardWhole'

export { WCARD_EFFECTS, WCARD_EFFECT_IDS } from './fxWcardDefs'


const layoutEffect =
  (lay: string): Eb3Painter =>
    (work, c, box, item, v, tools) => {
      const { W, H, S, land } = frameOf(work),
        t = timeOf(item),
        len = Math.max(0.3, item.duration ?? 4)
      const th = wcardTheme(strParam(v, 'accent', 'green'), strParam(v, 'paper', 'warm'))
      const host = tools.snapshot('er2-wcard-' + lay, work)
      const face = faceRect(item, box)
      const edge = Math.min(0.4, len * 0.25)
      const k = easeInOut(prog(t, 0, Math.min(numParam(v, 'inSec', 0.45), len * 0.3))) * (1 - easeInOut(prog(t, len - edge, edge)))
      const winR = numParam(v, 'winCorner', 1),
        winSh = numParam(v, 'winShadow', 1)
      const sp = layoutSpec(lay, W, H, S, land, false),
        talk = layoutSpec('talk', W, H, S, land, false)
      const pb = lerpBox(talk.person, sp.person, k)
      c.save()
      c.setTransform(1, 0, 0, 1, 0, 0)
      drawWcardPaper(c, W, H, th, t)
      if (MEDIA_LAYOUTS.has(lay)) {
        sp.media.forEach((b, i) => {
          const path = strParam(v, i ? 'img2' : 'img', '')
          mediaInto(c, pictOf(path ? (tools.image(path) ?? null) : null), b, W, H, S, k, t / len, th.accent, numParam(v, 'push', 0.04))
        })
        plate(c, host, W, H, areaOf(box, W, H), face, pb, sp.r * k * winR, 1, S, 1, winSh)
        const mark = strParam(v, 'mark', 'ok')
        wcardChip(c, strParam(v, 'text', ''), sp.chip.x, sp.chip.y, S * 0.038 * numParam(v, 'chipSize', 1), (mark === 'none' ? '' : mark) as WcardMark, th, prog(t, 0.35, 0.3) * k, W * 0.88, sp.chip.align)
      } else {
        plate(c, host, W, H, areaOf(box, W, H), face, pb, sp.r * k * winR, lay === 'full' ? 1 - k : 1, S, 1, winSh)
        const id = strParam(v, 'card', LAYOUT_CARD[lay] ?? 'list') as WcardCardId
        c.save()
        c.globalAlpha *= clamp01(k * 1.5)
        if (sp.card) drawWcardCard(c, { id, ...contentOf(id, v), box: sp.card, valign: sp.valign, t: t - numParam(v, 'inSec', 0.45) * 0.2, S, th, onFootage: sp.onFootage, look: wcardLookOf(v) })
        c.restore()
      }
      c.restore()
    }

const punch: Eb3Painter = (work, c, box, item, v, tools) => {
  const { W, H } = frameOf(work),
    t = timeOf(item),
    len = Math.max(0.3, item.duration ?? 1.5)
  const host = tools.snapshot('er2-wcard-punch', work)
  if (!host) return
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  hostInto(c, host, W, H, faceRect(item, box), { x: 0, y: 0, w: W, h: H }, { zoom: 1 + Math.sin(Math.PI * clamp01(t / len)) * numParam(v, 'strength', 0.12) })
  c.restore()
}

const caption: Eb3Painter = (work, c, _box, _item, v) => {
  const { W, H, S } = frameOf(work)
  const text = (boolParam(v, 'subs', true) ? strParam(v, '__sub', '') : '') || strParam(v, 'text', '')
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  wcardCaption(c, text, W / 2, H * numParam(v, 'capY', 0.8), W * 0.86, S * numParam(v, 'capSize', 1), wcardTheme(strParam(v, 'accent', 'green')), 1, numParam(v, 'capBg', 0.86))
  c.restore()
}

export const WCARD_PAINTERS: Record<string, Eb3Painter> = {
  [WCARD_EFFECT_ID]: paintWcardWhole,
  ...Object.fromEntries(WCARD_LAYOUTS.map(([id]) => [LAYOUT_PREFIX + id, layoutEffect(id)])),
  [LAYOUT_PREFIX + 'punch']: punch,
  [LAYOUT_PREFIX + 'caption']: caption
}

export function paintWcardThumb(c: CanvasRenderingContext2D, id: string, W: number, H: number): boolean {
  if (!WCARD_EFFECT_IDS.has(id)) return false
  const S = Math.min(W, H),
    land = W > H * 1.05
  const th = wcardTheme('green', 'warm')
  const lay = id === WCARD_EFFECT_ID ? 'split' : id.slice(LAYOUT_PREFIX.length)
  const known = layoutSpec(lay, W, H, S, land, false)
  const sp = lay === 'punch' || lay === 'caption' ? layoutSpec('talk', W, H, S, land, false) : known
  c.save()
  drawWcardPaper(c, W, H, th, 1)
  sp.media.forEach((b) => mediaInto(c, null, b, W, H, S, 1, 0, th.accent))
  const p = sp.person
  if (lay !== 'full') {
    fillRR(c, p, sp.r, '#5d6670')
    c.fillStyle = '#c9cfd4'
    c.beginPath()
    c.ellipse(p.x + p.w / 2, p.y + p.h * 0.4, Math.min(p.w, p.h) * 0.16, Math.min(p.w, p.h) * 0.2, 0, 0, Math.PI * 2)
    c.fill()
  }
  const card = id === WCARD_EFFECT_ID ? 'list' : LAYOUT_CARD[lay] ?? 'list'
  const ex = WCARD_BY_ID.get(card)
  if (sp.card && ex) drawWcardCard(c, { id: ex[0], title: ex[4], kicker: ex[6], note: ex[7], items: wcardItems(ex[5]), box: sp.card, valign: sp.valign, t: 4, S, th, onFootage: sp.onFootage })
  else if (MEDIA_LAYOUTS.has(lay)) wcardChip(c, '配图标签', sp.chip.x, sp.chip.y, S * 0.05, 'ok', th, 1, W * 0.9, sp.chip.align)
  else wcardCaption(c, lay === 'punch' ? '重点推近' : '字幕胶囊', W / 2, H * 0.75, W * 0.86, S * 1.4, th)
  c.restore()
  return true
}
