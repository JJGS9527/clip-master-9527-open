/**
 * 读书展示 风格1「绘本长卷」：背景横向卷动 + 前景条视差 + 最多 3 个走路的角色 + 2 个弹出的道具 + 2 个拟声气泡 + 标题。
 * 参数表在 fxE12ScrollParams.ts。
 */
import type { Ctx } from './fxWgKit'
import { clamp, E } from './motionLib/kit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'
import { drawBubble, drawBurstLines, drawCloud, drawGrain, drawGrass, drawKid, drawSprite, drawStalk, E12_INK, E12_PAPER, hash, popScale, spriteOf, type BubbleShape, type Placed, type Sprite } from './fxE12Kit'
import { ACTOR_DEFAULTS, PROP_DEFAULTS } from './fxE12ScrollParams'
import { drawTitle, drawTransitions } from './fxE12Trans'

export type Look = (path: string) => CanvasImageSource | null

const ease = (mode: string, t: number): number => (mode === 'lin' ? t : mode === 'out' ? E.out3(t) : E.io2(t))

export function paintScroll(c: Ctx, W: number, H: number, v: MotionValues, t: number, dur: number, look: Look, host: CanvasImageSource | null): void {
  const n = (k: string, d: number): number => numParam(v, k, d)
  const s = (k: string, d: string): string => strParam(v, k, d)
  const b = (k: string, d: boolean): boolean => boolParam(v, k, d)
  const paper = s('paper', E12_PAPER)
  const ink = s('ink', E12_INK)
  const short = Math.min(W, H)
  const sprite = (key: string): Sprite | null => {
    const p = s(key, '').trim()
    return p ? spriteOf(look(p)) : null
  }
  c.fillStyle = paper
  c.fillRect(0, 0, W, H)

  // ── 背景：铺满或横带，按 panFrom→panTo 卷 ──
  const band = s('fit', 'cover') === 'band'
  const vy = band ? H * n('bandY', 0.48) - (H * n('bandH', 0.56)) / 2 : 0
  const vh = band ? H * n('bandH', 0.56) : H
  const u = ease(s('panEase', 'lin'), clamp(dur > 0 ? t / dur : 0))
  const bgPath = s('bg', '').trim()
  const bgImg = bgPath ? look(bgPath) : host
  const bgSp = spriteOf(bgImg)
  // 没给长卷、用的是片段自己的画面（和画面一样宽）：至少放大 1.25 倍，留出卷动和上下取景的余量
  const zoom = (n('zoom', 1) + (n('zoomTo', 1) - n('zoom', 1)) * u) * (bgPath ? 1 : 1.25)
  let dh = vh, dw = W, ox = 0, oy = vy, range = 0
  if (bgSp) {
    const k = Math.max(W / bgSp.iw, vh / bgSp.ih) * zoom
    dw = bgSp.iw * k
    dh = bgSp.ih * k
    range = Math.max(0, dw - W)
    const pan = n('panFrom', 0) + (n('panTo', 0.4) - n('panFrom', 0)) * u
    ox = -range * clamp(pan)
    oy = vy - (dh - vh) * n('viewY', 0.5)
    c.save()
    c.beginPath()
    c.rect(0, vy, W, vh)
    c.clip()
    const sway = n('sway', 0)
    c.drawImage(bgSp.img, ox, oy + Math.sin(t * 1.3) * sway * vh, dw, dh)
    c.restore()
  } else {
    c.fillStyle = '#E9E1CC'
    c.fillRect(0, vy, W, vh)
  }
  if (band && n('bandLine', 0.004) > 0) {
    c.strokeStyle = ink
    c.lineWidth = short * n('bandLine', 0.004)
    c.beginPath()
    c.moveTo(0, vy)
    c.lineTo(W, vy)
    c.moveTo(0, vy + vh)
    c.lineTo(W, vy + vh)
    c.stroke()
  }
  const groundY = oy + dh * n('ground', 0.85)
  const scrolled = -ox
  const squash = n('squash', 0.12)

  // ── 远景：飘过天空的云（比背景卷得慢，自己还往前飘） ──
  const panAt = (time: number): number => {
    const uu = ease(s('panEase', 'lin'), clamp(dur > 0 ? time / dur : 0))
    return range * clamp(n('panFrom', 0) + (n('panTo', 0.4) - n('panFrom', 0)) * uu)
  }
  const clouds = Math.round(n('clouds', 0))
  if (clouds > 0) {
    const cloud = sprite('cloudImg')
    const ch = dh * n('cloudH', 0.1)
    const span = W + ch * 6
    c.save()
    c.beginPath()
    c.rect(0, vy, W, vh)
    c.clip()
    for (let i = 0; i < clouds; i++) {
      const r = hash(i * 5.7 + 1)
      const k = 0.75 + r * 0.5
      const base = ((i + 0.5) / clouds) * span
      let x = base - scrolled * n('cloudDepth', 0.35) + t * n('cloudDrift', 0.02) * W * (0.7 + r * 0.6)
      x = ((x % span) + span) % span - ch * 3
      const y = vy + vh * n('cloudY', 0.12) + (hash(i * 9.1) - 0.5) * vh * 0.1 + Math.sin(t * 0.9 + i) * ch * 0.08
      if (cloud) drawSprite(c, cloud, x, y + ch * k / 2, ch * k)
      else drawCloud(c, x, y, ch * k * 0.6, ink)
    }
    c.restore()
  }

  const placed: Record<string, Placed | undefined> = {}
  const props = Math.round(n('props', 0))
  c.save()
  c.beginPath()
  c.rect(0, band ? vy : 0, W, band ? vh : H)
  c.clip()
  type Mate = { x: number; y: number; h: number; w: number; press: number; lift: number; step: number; dir: number }
  const mates: Record<string, Mate> = {}
  const pulse: Record<string, number> = {}
  const actorDraws: Array<() => void> = []
  // ── 角色：从后往前画（3 在最后面）。跑动 = 每一步蹦起、落脚压扁、腾空拉长、身子前后摆，A/B 两帧按步换 ──
  const actors = Math.round(clamp(n('actors', 1), 1, 3))
  const dust = b('dust', true)
  const dustColor = s('dustColor', '#FFFDF6')
  const puffs: Array<{ x: number; y: number; r: number; a: number }> = []
  for (let i = actors; i >= 1; i--) {
    const k = (x: string): string => `a${i}${x}`
    const d = ACTOR_DEFAULTS[i - 1]
    const delay = n(k('delay'), d.delay)
    const lt = t - delay
    if (lt < 0) continue
    const x0 = n(k('x0'), d.x0), x1 = n(k('x1'), d.x1)
    const moveSec = n(k('move'), 1.8) > 0 ? n(k('move'), 1.8) : Math.max(0.1, dur - delay)
    const timed = n(k('move'), 1.8) > 0
    // 限定了用时：先跑得快、到点放慢停住（out2）；走满整页：匀速
    const along = (u: number): number => (timed ? E.out2(clamp(u)) : clamp(u))
    const mu = clamp(lt / moveSec)
    const x = W * (x0 + (x1 - x0) * along(mu))
    const hgt = dh * n(k('h'), 0.3)
    const walk = n(k('walk'), 3.4)
    const flip = b(k('flip'), false)
    const dir = flip ? -1 : 1
    // 到终点以后：继续原地跑（背景在后面卷，像镜头跟着人走）或停下做小动作
    const moving = walk > 0 && (mu < 1 || x0 === x1 || (timed && s(k('after'), 'run') === 'run'))
    // 每个角色错开半步多一点，三个人不会一起蹦
    const phase = moving ? lt * walk + (i - 1) * 0.37 : 0
    const step = Math.abs(Math.sin(phase * Math.PI))
    let y = groundY + dh * n(k('dy'), 0)
    let sx = 1, sy = 1, rot = 0
    if (moving) {
      y -= Math.pow(step, 0.8) * n(k('bob'), 0.1) * hgt
      const land = Math.pow(1 - step, 4) * squash
      sx = 1 + land
      sy = (1 - land) * (1 + step * squash * 0.35)
      const lean = (n(k('lean'), 4) * Math.PI) / 180
      rot = dir * (lean * 0.6 + Math.sin(phase * Math.PI * 2) * lean * 0.4)
      if (dust) {
        // 最近两次落脚扬起的尘土：留在落脚那一刻的地面位置（跟着背景卷走）
        for (let back = 0; back < 2; back++) {
          const contact = Math.floor(phase) - back
          const age = (phase - contact) / walk
          if (contact < 0 || age > 0.5) continue
          const at = delay + (contact - (i - 1) * 0.37) / walk
          const xAt = W * (x0 + (x1 - x0) * along((at - delay) / moveSec)) - (scrolled - (panAt(at) - range * clamp(n('panFrom', 0))))
          const p = age / 0.5
          puffs.push({ x: xAt - dir * hgt * 0.14 - dir * p * hgt * 0.1, y: groundY + dh * n(k('dy'), 0) - p * hgt * 0.05, r: hgt * (0.035 + p * 0.05), a: 1 - p })
        }
      }
    } else {
      const idle = s(k('idle'), 'breath')
      const ph = t * 3 + i * 1.3
      if (idle === 'breath') { const q = Math.sin(ph) * 0.025; sy = 1 + q; sx = 1 - q * 0.6 }
      else if (idle === 'hop') {
        const hop = Math.abs(Math.sin(ph * 1.2))
        y -= hop * 0.07 * hgt
        const land = Math.pow(1 - hop, 6) * squash * 0.7
        sx = 1 + land
        sy = 1 - land
      } else if (idle === 'sway') rot = Math.sin(ph * 0.8) * 0.07
    }
    const enter = s(k('enter'), 'appear')
    const ep = clamp(lt / 0.5)
    if (enter === 'pop' && ep < 1) { const q = popScale(ep, squash); sx *= q.s * q.sx; sy *= q.s * q.sy }
    if (enter === 'drop' && ep < 1) {
      y -= (1 - E.outBounce(ep)) * H * 0.6
      const land = ep > 0.36 && ep < 0.6 ? Math.sin(((ep - 0.36) / 0.24) * Math.PI) * squash * 1.6 : 0
      sx *= 1 + land
      sy *= 1 - land
    }
    const frameB = moving && Math.floor(phase) % 2 === 1
    const sp = (frameB ? sprite(k('b')) : null) ?? sprite(k(''))
    // 这一帧角色在哪、压得多扁：道具按它联动（被踩到的地方跟着颤、顶在头上的跟着蹦）
    const press = Math.max(0, sx - 1)
    mates['a' + i] = { x, y, h: hgt, w: sp ? (sp.box.w / sp.box.h) * hgt * sx : hgt * 0.7 * sx, press, lift: groundY + dh * n(k('dy'), 0) - y, step: moving ? step : 1, dir }
    actorDraws.push(() => {
      placed['a' + i] = sp
        ? drawSprite(c, sp, x, y, hgt, { flip, sx, sy, rot })
        : drawKid(c, x, y, hgt, phase, i - 1, { flip, sx, sy, rot, ink })
    })
  }
  // ── 道具 ──
  const drawProp = (i: number): void => {
    const k = (x: string): string => `p${i}${x}`
    const d = PROP_DEFAULTS[i - 1]
    const at = n(k('at'), 0.6 + i * 0.5)
    const lt = t - at
    if (lt < 0) return
    const hgt = dh * n(k('h'), 0.22)
    let x = W * n(k('x'), d.x)
    if (b(k('world'), false)) x -= scrolled - (range * n('panFrom', 0))
    let y = H * n(k('y'), d.y)
    let sx = 1, sy = 1, alpha = 1, rot = 0
    const mode = s(k('pop'), 'pop')
    const p = clamp(lt / 0.55)
    if (mode === 'pop') { const q = popScale(p, squash); sx = q.s * q.sx; sy = q.s * q.sy }
    else if (mode === 'drop') {
      const q = E.outBounce(p)
      y -= (1 - q) * H * 0.5
      const land = p > 0.36 && p < 0.56 ? Math.sin(((p - 0.36) / 0.2) * Math.PI) * squash : 0
      sx = 1 + land; sy = 1 - land
    } else if (mode === 'grow') { sy = E.outBack(p); sx = 0.6 + 0.4 * E.out3(p) }
    else alpha = E.out2(p)
    const idle = s(k('idle'), 'float'), amp = n(k('amp'), 0.04)
    if (p >= 1) {
      if (idle === 'float') y -= Math.sin(lt * 2.2) * amp * hgt
      else if (idle === 'wobble') rot = Math.sin(lt * 3) * amp * 3
      else if (idle === 'breath') { const q = Math.sin(lt * 3.4) * amp; sx *= 1 + q; sy *= 1 - q; pulse['p' + i] = q / Math.max(0.001, amp) }
    }
    // 联动：跟着某个角色或道具 1 变形
    const link = s(k('link'), 'none')
    const mate = mates[link]
    const react = s(k('react'), 'bump')
    const force = n(k('force'), 1)
    if (mate && react === 'ride') {
      // 顶在角色头上：跟着蹦，落脚那一下压得更扁，蹦起时慢半拍被甩高一点（跟随动作）
      x = mate.x + mate.dir * mate.w * n(k('rideX'), 0)
      y = mate.y - mate.h * (1 - n(k('rideY'), 0.08)) - Math.max(0, mate.lift * 0.35 * force * (1 - mate.step))
      const land = mate.press * 2.2 * force
      sx *= 1 + land
      sy *= 1 - land
      rot += -mate.dir * (1 - mate.step) * 0.06 * force
    } else if (mate && react === 'bump') {
      // 被经过 / 被踩：离得越近压得越扁、往远离角色的方向歪
      const reach = Math.max(hgt, mate.w) * 1.1
      const near = clamp(1 - Math.abs(mate.x - x) / reach)
      if (near > 0) {
        const hit = near * (0.35 + mate.press * 6) * force
        sx *= 1 + hit * squash
        sy *= 1 - hit * squash * 1.3
        rot += Math.sign(x - mate.x || 1) * near * 0.22 * force + Math.sin(t * 14) * near * 0.04 * force
      }
    } else if (link === 'p1' && i !== 1 && pulse.p1 !== undefined) {
      // 跟着道具 1 一伸一缩（锅一压，蒸汽就往上冲）
      const q = pulse.p1 * force
      sy *= 1 + Math.max(0, q) * 0.35
      sx *= 1 - Math.max(0, q) * 0.12
      y -= Math.max(0, q) * hgt * 0.18
    }
    const sp = sprite(k(''))
    if (sp) placed['p' + i] = drawSprite(c, sp, x, y, hgt, { sx, sy, rot, alpha })
    else {
      c.save()
      c.globalAlpha *= alpha
      c.translate(x, y)
      c.rotate(rot)
      c.scale(sx, sy)
      drawGrain(c, 0, -hgt / 2, hgt, i === 1 ? '#FBF8F0' : '#E8B23A', ink)
      c.restore()
      placed['p' + i] = { x: x - hgt * 0.35, y: y - hgt, w: hgt * 0.7, h: hgt }
    }
  }

  const riding = (i: number): boolean => s(`p${i}react`, 'bump') === 'ride' && s(`p${i}link`, 'none').startsWith('a')
  for (let i = 1; i <= props; i++) if (!riding(i)) drawProp(i)
  for (const draw of actorDraws) draw()
  for (let i = 1; i <= props; i++) if (riding(i)) drawProp(i)
  if (puffs.length) {
    c.save()
    c.strokeStyle = ink
    for (const pf of puffs) {
      c.globalAlpha = clamp(pf.a)
      c.lineWidth = Math.max(1, pf.r * 0.18)
      c.fillStyle = dustColor
      c.beginPath()
      c.arc(pf.x, pf.y - pf.r, pf.r, 0, Math.PI * 2)
      c.arc(pf.x + pf.r * 1.1, pf.y - pf.r * 0.7, pf.r * 0.7, 0, Math.PI * 2)
      c.fill()
      c.stroke()
    }
    c.restore()
  }

  // ── 近景稻穗：比背景卷得快，一直在摇 ──
  const stalks = Math.round(n('stalks', 0))
  if (stalks > 0) {
    const st = sprite('stalkImg')
    const sh = dh * n('stalkH', 0.34)
    const span = W + sh * 2
    const sway = (n('stalkSway', 6) * Math.PI) / 180
    for (let i = 0; i < stalks; i++) {
      const r = hash(i * 3.3 + 7)
      const k = 0.8 + r * 0.4
      let x = ((i + 0.3 + r * 0.4) / stalks) * span - scrolled * n('stalkDepth', 2.2)
      x = ((x % span) + span) % span - sh
      const y = vy + vh + dh * n('stalkDrop', 0.06)
      const rot = Math.sin(t * 1.7 + i * 1.9) * sway + Math.sin(t * 4.3 + i) * sway * 0.25
      if (st) drawSprite(c, st, x, y, sh * k, { rot, flip: r > 0.6 })
      else drawStalk(c, x, y, sh * k, rot, ink)
    }
  }

  // ── 前景条：卷得比背景快 ──
  const fgAlpha = n('fgAlpha', 1)
  if (fgAlpha > 0) {
    const fh = dh * n('fgH', 0.34)
    const fy = vy + vh - fh + dh * n('fgDrop', 0.04)
    const shift = scrolled * n('fgSpeed', 1.7)
    const fg = sprite('fg')
    c.save()
    c.globalAlpha *= fgAlpha
    if (fg) {
      const k = fh / fg.ih
      const fw = fg.iw * k
      let x0 = -(shift % fw)
      if (x0 > 0) x0 -= fw
      for (let x = x0; x < W; x += fw) c.drawImage(fg.img, x, fy, fw, fh)
    } else {
      const tile = fh * 3
      let x0 = -(shift % tile)
      if (x0 > 0) x0 -= tile
      for (let x = x0, i = 0; x < W; x += tile, i++) drawGrass(c, x, fy + fh * 0.35, tile, fh * 0.65, ink, 3)
    }
    c.restore()
  }
  c.restore()

  // ── 拟声气泡：弹出时头上冒冲击线，停着时轻轻晃 ──
  const bubbles = Math.round(n('bubbles', 1))
  for (let i = 1; i <= bubbles; i++) {
    const k = (x: string): string => `b${i}${x}`
    const text = s(k(''), i === 1 ? '嘿咻！' : '好啦！')
    const at = n(k('at'), i === 1 ? 1.0 : 2.4)
    const lt = t - at
    const stay = n(k('dur'), 1.4)
    if (!text || lt < 0 || lt > stay) continue
    const inP = clamp(lt / 0.35), outP = clamp((stay - lt) / 0.25)
    const scale = Math.min(E.outBack2(inP) * (1 + Math.sin(lt * 7) * 0.03 * inP), E.out2(outP))
    const px = short * n('bubbleSize', 0.045)
    const on = s(k('on'), i === 1 ? 'a1' : 'a2')
    const target = placed[on]
    let cx: number, cy: number, tx: number, ty: number
    if (on === 'free' || !target) {
      cx = W * n(k('x'), 0.5)
      cy = H * n(k('y'), 0.3)
      tx = cx
      ty = cy + px * 2
    } else {
      tx = target.x + target.w * 0.62
      ty = target.y + target.h * 0.08
      cx = tx + px * 1.6
      cy = ty - px * 1.5
    }
    cy = Math.max(px * 1.2, cy)
    cx = clamp(cx, px * 2.5, W - px * 2.5)
    const lines = Math.round(n('bubbleLines', 5))
    if (lines > 0 && target && on !== 'free') drawBurstLines(c, target.x + target.w * 0.5, target.y + target.h * 0.2, Math.min(target.w * 0.6, target.h * 0.45), lines, s('bubbleInk', E12_INK), lt / 0.55, px * 0.12)
    const wig = (n('bubbleWiggle', 4) * Math.PI) / 180
    c.save()
    c.translate(cx, cy)
    c.rotate(Math.sin(lt * 3.2 + i) * wig)
    c.translate(-cx, -cy)
    drawBubble(c, text, cx, cy + Math.sin(lt * 5) * px * 0.06, tx, ty, px, {
      fill: s('bubbleFill', '#FFFDF6'), ink: s('bubbleInk', E12_INK), font: s('bubbleFont', 'kuaile'),
      shape: s(k('shape'), i === 1 ? 'round' : 'burst') as BubbleShape, scale, line: px * 0.09,
    })
    c.restore()
  }

  // ── 标题 ──
  const title = s('title', '')
  if (title) {
    const px = short * n('titleSize', 0.1)
    const lt = t - n('titleAt', 0.3)
    if (lt > 0) {
      const align = s('titleAlign', 'center') as CanvasTextAlign
      const plate = b('titlePlate', false)
      const bottom = drawTitle(c, title, W * n('titleX', 0.5), H * n('titleY', 0.06), px, {
        font: s('titleFont', 'serif'), color: s('titleColor', E12_INK), t: lt, stagger: n('titleStagger', 0.07),
        enter: s('titleEnter', 'pop'), align, lineGap: 1.18, wave: n('titleWave', 0.06), ...(plate ? { plate: paper, plateInk: s('titleColor', E12_INK) } : {}),
      })
      const sub = s('sub', '')
      if (sub) {
        const count = [...title.replace(/[|｜\n]/g, '')].length
        drawTitle(c, sub, W * n('titleX', 0.5), bottom + px * 0.25, short * n('subSize', 0.04), {
          font: s('titleFont', 'serif'), color: s('subColor', '#E0673C'), t: lt - count * n('titleStagger', 0.07), stagger: 0.04,
          enter: 'pop', align, lineGap: 1.25,
        })
      }
    }
  }
  drawTransitions(c, W, H, t, dur, v)
}
