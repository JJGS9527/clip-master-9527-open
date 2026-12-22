/**
 * aitutorial 镜头之间的转场（宣传展示 风格46「AI 教程」）。每一帧只由时间决定：apply(type, o, n, k, ov) 按进度 k（0..1）摆样子。
 *   o = 出场那一镜的元素（可能没有），n = 进场那一镜，ov = 盖在画面上的转场层（色条 / 圆形 / 扫光边用）。
 * 类型（TRANSITIONS）：
 *   push 推走（带动感模糊）· slide 侧滑叠进 · zoom 缩放穿越 · whip 甩镜头 · wipe 斜切扫屏（品牌色边）· iris 圆形展开 ·
 *   flip 翻牌 · cube 立方体转面 · swing 从上方翻下来 · blinds 百叶窗 · bars 三色条扫屏 · circle 色块圆扩散 ·
 *   rise 上浮淡入 · blur 虚化交叠 · glitch 故障闪切 · spin 旋转缩放 · drop 落下弹一下 · split 中间劈开
 * 进场那一镜自己的入场动画照常在跑（转场和入场叠在一起，画面有层次）。
 */
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const easeInOut = (x) => {
  const t = clamp01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
const easeInOut5 = (x) => {
  const t = clamp01(x)
  return t < 0.5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2
}
const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3)
const easeIn = (x) => Math.pow(clamp01(x), 3)
const easeOutBack = (x, s = 1.6) => {
  const t = clamp01(x) - 1
  return 1 + (s + 1) * t * t * t + s * t * t
}
const easeOutBounce = (x) => {
  const t = clamp01(x)
  const n = 7.5625
  const d = 2.75
  if (t < 1 / d) return n * t * t
  if (t < 2 / d) return n * (t - 1.5 / d) ** 2 + 0.75
  if (t < 2.5 / d) return n * (t - 2.25 / d) ** 2 + 0.9375
  return n * (t - 2.625 / d) ** 2 + 0.984375
}
const f = (v, d = 3) => Number(v).toFixed(d)

/** 每种转场多长（秒）、配什么音效 */
export const TRANSITIONS = {
  push: { d: 0.62, sfx: 'whoosh-soft' },
  slide: { d: 0.6, sfx: 'swipe' },
  zoom: { d: 0.6, sfx: 'zoom' },
  whip: { d: 0.42, sfx: 'whip' },
  wipe: { d: 0.68, sfx: 'swipe' },
  iris: { d: 0.66, sfx: 'whoosh-up' },
  flip: { d: 0.7, sfx: 'whoosh-cloth' },
  cube: { d: 0.72, sfx: 'whoosh' },
  swing: { d: 0.7, sfx: 'whoosh-down' },
  blinds: { d: 0.62, sfx: 'swipe-text' },
  bars: { d: 0.86, sfx: 'whoosh' },
  circle: { d: 0.84, sfx: 'whoosh-up' },
  rise: { d: 0.5, sfx: 'whoosh-soft' },
  blur: { d: 0.56, sfx: 'whoosh-soft' },
  glitch: { d: 0.42, sfx: 'glitch-cut' },
  spin: { d: 0.62, sfx: 'whoosh' },
  drop: { d: 0.74, sfx: 'whoosh-down' },
  split: { d: 0.66, sfx: 'whoosh-heavy' }
}

/** 转场层（盖在讲解动画上、顶栏下面）：三根色条、一个圆、一道扫光边 */
export function makeOverlay(root, mk) {
  const box = mk('div', 'at-tr', root)
  const bars = [0, 1, 2].map((i) => mk('i', `at-tr-bar b${i}`, box))
  const disc = mk('i', 'at-tr-disc', box)
  const edge = mk('i', 'at-tr-edge', box)
  return { box, bars, disc, edge }
}

export const TRANS_CSS = `
.at-stage{perspective:240rem;perspective-origin:50% 45%}
.at-tr{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:4}
.at-tr i{position:absolute;display:block;opacity:0}
.at-tr-bar{top:-10%;bottom:-10%;left:-15%;width:130%;transform:skewX(-12deg)}
.at-tr-bar.b0{background:var(--accent)}
.at-tr-bar.b1{background:var(--accent2)}
.at-tr-bar.b2{background:var(--panel)}
.at-tr-disc{left:50%;top:50%;width:10rem;height:10rem;margin:-5rem 0 0 -5rem;border-radius:50%;background:linear-gradient(135deg,var(--accent),var(--accent2))}
.at-tr-edge{top:-20%;bottom:-20%;width:2.2rem;margin-left:-1.1rem;background:linear-gradient(90deg,transparent,var(--accent) 45%,#fff 50%,var(--accent) 55%,transparent);filter:blur(.2rem);transform:skewX(-14deg)}
`

function reset(el) {
  if (!el) return
  el.style.transform = ''
  el.style.opacity = ''
  el.style.filter = ''
  el.style.clipPath = ''
  el.style.webkitMaskImage = ''
  el.style.maskImage = ''
  el.style.transformOrigin = ''
  el.style.visibility = ''
}
function hideOverlay(ov) {
  if (!ov) return
  for (const b of ov.bars) b.style.opacity = '0'
  ov.disc.style.opacity = '0'
  ov.edge.style.opacity = '0'
}
/** 不在转场里：两镜的样式清掉（进场那一镜在 aitutorial.js 里另外摆漂移） */
export function clearTransition(o, n, ov) {
  reset(o)
  reset(n)
  hideOverlay(ov)
}

/**
 * 摆一帧转场。dir = 1 / -1（往左 / 往右），cx/cy = 圆形展开的中心（0..1）。
 * 返回进场那一镜的透明度乘数（上层的漂移、出场之类可以再叠）。
 */
export function applyTransition(type, o, n, k0, ov, opt = {}) {
  const k = clamp01(k0)
  const dir = opt.dir === -1 ? -1 : 1
  reset(o)
  reset(n)
  hideOverlay(ov)
  if (o) o.style.visibility = k >= 1 ? 'hidden' : ''
  switch (type) {
    case 'push': {
      const e = easeInOut(k)
      const bl = Math.sin(Math.PI * k) * 0.5
      if (o) {
        o.style.transform = `translate3d(${f(-dir * e * 105)}%,0,0) scale(${f(1 - 0.06 * Math.sin(Math.PI * k), 4)})`
        o.style.filter = `blur(${f(bl)}rem)`
      }
      n.style.transform = `translate3d(${f(dir * (1 - e) * 105)}%,0,0) scale(${f(1 - 0.06 * Math.sin(Math.PI * k), 4)})`
      n.style.filter = `blur(${f(bl)}rem)`
      break
    }
    case 'slide': {
      // 新的一镜从侧面滑进来盖住旧的，旧的往后退、变暗
      const e = easeInOut5(k)
      if (o) {
        o.style.transform = `translate3d(${f(-dir * e * 18)}%,0,0) scale(${f(1 - 0.08 * e, 4)})`
        o.style.opacity = f(1 - e * 0.85)
      }
      n.style.transform = `translate3d(${f(dir * (1 - e) * 100)}%,0,0)`
      break
    }
    case 'zoom': {
      if (o) {
        const a = easeIn(clamp01(k / 0.62))
        o.style.transform = `scale(${f(1 + a * 0.7, 4)})`
        o.style.opacity = f(1 - a)
        o.style.filter = `blur(${f(a * 0.9)}rem)`
      }
      const b = easeOut(clamp01((k - 0.3) / 0.7))
      n.style.transform = `scale(${f(0.55 + 0.45 * b, 4)})`
      n.style.opacity = f(b)
      n.style.filter = `blur(${f((1 - b) * 0.7)}rem)`
      break
    }
    case 'whip': {
      const e = easeInOut5(k)
      const bl = Math.sin(Math.PI * k) * 2.4
      if (o) {
        o.style.transform = `translate3d(${f(-dir * e * 70)}%,0,0)`
        o.style.filter = `blur(${f(bl)}rem)`
        o.style.opacity = f(1 - easeIn(k))
      }
      n.style.transform = `translate3d(${f(dir * (1 - e) * 70)}%,0,0)`
      n.style.filter = `blur(${f(bl)}rem)`
      n.style.opacity = f(easeOut(k * 1.4))
      break
    }
    case 'wipe': {
      // 斜切扫屏：新的一镜从左往右（dir=-1 反过来）被一道斜边扫出来，边上一道品牌色的光
      const e = easeInOut(k)
      const x = -30 + e * 165
      const sk = 22
      const poly = dir > 0 ? `polygon(-40% -40%, ${f(x)}% -40%, ${f(x - sk)}% 140%, -40% 140%)` : `polygon(140% -40%, ${f(100 - x)}% -40%, ${f(100 - x + sk)}% 140%, 140% 140%)`
      n.style.clipPath = poly
      if (o) o.style.transform = `translate3d(${f(-dir * e * 6)}%,0,0)`
      if (ov) {
        ov.edge.style.opacity = f(Math.sin(Math.PI * k))
        // 扫光边按整个画面定位（转场层盖满画面；讲解区左右各留 6%，换算一下）
        const px = dir > 0 ? 6 + 0.88 * (x - sk / 2) : 6 + 0.88 * (100 - x + sk / 2)
        ov.edge.style.left = `${f(px)}%`
        ov.edge.style.transform = `skewX(${dir > 0 ? -15 : 15}deg)`
      }
      break
    }
    case 'iris': {
      const e = easeInOut(k)
      const cx = (opt.cx ?? 0.5) * 100
      const cy = (opt.cy ?? 0.5) * 100
      n.style.clipPath = `circle(${f(e * 120)}% at ${f(cx)}% ${f(cy)}%)`
      if (o) {
        o.style.transform = `scale(${f(1 + 0.12 * e, 4)})`
        o.style.filter = `brightness(${f(1 - 0.25 * e)}) blur(${f(e * 0.3)}rem)`
      }
      break
    }
    case 'flip': {
      // 翻牌：前一半旧的转到侧面，后一半新的从另一侧转回来；中间往后退一点
      const back = Math.sin(Math.PI * k) * 0.12
      if (k < 0.5) {
        const a = easeIn(k / 0.5)
        if (o) o.style.transform = `scale(${f(1 - back, 4)}) rotateY(${f(-dir * a * 90)}deg)`
        n.style.opacity = '0'
      } else {
        const a = easeOut((k - 0.5) / 0.5)
        if (o) o.style.visibility = 'hidden'
        n.style.transform = `scale(${f(1 - back, 4)}) rotateY(${f(dir * (1 - a) * 90)}deg)`
      }
      break
    }
    case 'cube': {
      const e = easeInOut(k)
      if (o) {
        o.style.transformOrigin = dir > 0 ? '100% 50%' : '0% 50%'
        o.style.transform = `translate3d(${f(-dir * e * 100)}%,0,0) rotateY(${f(-dir * e * 90)}deg)`
        o.style.filter = `brightness(${f(1 - 0.35 * e)})`
      }
      n.style.transformOrigin = dir > 0 ? '0% 50%' : '100% 50%'
      n.style.transform = `translate3d(${f(dir * (1 - e) * 100)}%,0,0) rotateY(${f(dir * (1 - e) * 90)}deg)`
      n.style.filter = `brightness(${f(0.65 + 0.35 * e)})`
      break
    }
    case 'swing': {
      // 新的一镜像一块牌子从上面翻下来（带一点回弹），旧的往下沉、虚掉
      const a = easeOutBack(k, 1.3)
      n.style.transformOrigin = '50% 0%'
      n.style.transform = `rotateX(${f((1 - a) * 80)}deg)`
      n.style.opacity = f(clamp01(k * 3))
      if (o) {
        o.style.transform = `translate3d(0,${f(easeIn(k) * 12)}%,0) scale(${f(1 - 0.1 * easeIn(k), 4)})`
        o.style.opacity = f(1 - easeIn(k))
        o.style.filter = `blur(${f(easeIn(k) * 0.6)}rem)`
      }
      break
    }
    case 'blinds': {
      // 百叶窗：斜着一条条打开
      const e = easeInOut(k)
      const w = 11
      const open = f(e * w * 1.02, 2)
      const m = `repeating-linear-gradient(${dir > 0 ? 105 : 75}deg, #000 0rem, #000 ${open}rem, transparent ${open}rem, transparent ${w}rem)`
      n.style.webkitMaskImage = m
      n.style.maskImage = m
      if (k >= 0.999) {
        n.style.webkitMaskImage = ''
        n.style.maskImage = ''
      }
      if (o) o.style.opacity = f(1 - e * 0.6)
      break
    }
    case 'bars': {
      // 三根色条依次扫过整个画面，盖满的那一下换镜头
      if (ov) {
        ov.bars.forEach((b, i) => {
          const t = clamp01((k - i * 0.08) / 0.84)
          const inK = easeInOut(clamp01(t / 0.5))
          const outK = easeInOut(clamp01((t - 0.5) / 0.5))
          const x = dir > 0 ? -135 + inK * 135 + outK * 135 : 135 - inK * 135 - outK * 135
          b.style.opacity = t > 0 && t < 1 ? '1' : '0'
          b.style.transform = `translate3d(${f(x)}%,0,0) skewX(-12deg)`
        })
      }
      if (k < 0.55) n.style.opacity = '0'
      else {
        if (o) o.style.visibility = 'hidden'
        const e = easeOut((k - 0.55) / 0.45)
        n.style.transform = `translate3d(${f(dir * (1 - e) * 6)}%,0,0)`
      }
      if (o && k < 0.55) o.style.transform = `translate3d(${f(-dir * easeIn(k / 0.55) * 5)}%,0,0)`
      break
    }
    case 'circle': {
      // 一个品牌色的圆从角上长大盖满画面，再缩回中心露出新的一镜
      if (ov) {
        const big = 34
        const d = ov.disc
        d.style.opacity = k > 0 && k < 1 ? '1' : '0'
        if (k < 0.5) {
          const e = easeIn(k / 0.5)
          const sx = (opt.cx ?? 0.82) * 100
          const sy = (opt.cy ?? 0.8) * 100
          d.style.left = `${f(sx + (50 - sx) * e)}%`
          d.style.top = `${f(sy + (50 - sy) * e)}%`
          d.style.transform = `scale(${f(0.2 + e * big, 3)})`
        } else {
          const e = easeOut((k - 0.5) / 0.5)
          d.style.left = '50%'
          d.style.top = '50%'
          d.style.transform = `scale(${f((1 - e) * big, 3)})`
        }
      }
      if (k < 0.5) {
        n.style.opacity = '0'
        if (o) o.style.transform = `scale(${f(1 - easeIn(k / 0.5) * 0.06, 4)})`
      } else {
        if (o) o.style.visibility = 'hidden'
        n.style.transform = `scale(${f(1.06 - easeOut((k - 0.5) / 0.5) * 0.06, 4)})`
      }
      break
    }
    case 'blur': {
      const e = easeInOut(k)
      if (o) {
        o.style.opacity = f(1 - e)
        o.style.filter = `blur(${f(e * 1.4)}rem)`
        o.style.transform = `scale(${f(1 + 0.04 * e, 4)})`
      }
      n.style.opacity = f(e)
      n.style.filter = `blur(${f((1 - e) * 1.4)}rem)`
      n.style.transform = `scale(${f(0.96 + 0.04 * e, 4)})`
      break
    }
    case 'glitch': {
      // 故障闪切：几帧红蓝错位 + 横向抖动，中间一下切过去
      const step = Math.floor(k * 9)
      const jit = [0, 3, -4, 2, -2, 5, -1, 1, 0][step] || 0
      const sp = Math.sin(Math.PI * k) * 0.9
      const rgb = `drop-shadow(${f(-sp)}rem 0 0 rgba(255,40,90,.75)) drop-shadow(${f(sp)}rem 0 0 rgba(0,200,255,.75))`
      if (k < 0.45) {
        if (o) {
          o.style.transform = `translate3d(${jit}%,0,0)`
          o.style.filter = rgb
        }
        n.style.opacity = '0'
      } else {
        if (o) o.style.visibility = 'hidden'
        n.style.transform = `translate3d(${-jit}%,0,0)`
        n.style.filter = k < 0.95 ? rgb : ''
        n.style.clipPath = step % 3 === 1 ? 'inset(0 0 46% 0)' : ''
      }
      break
    }
    case 'spin': {
      if (o) {
        const a = easeIn(clamp01(k / 0.6))
        o.style.transform = `rotate(${f(-dir * a * 14)}deg) scale(${f(1 - a * 0.45, 4)})`
        o.style.opacity = f(1 - a)
      }
      const b = easeOutBack(clamp01((k - 0.3) / 0.7), 1.4)
      n.style.transform = `rotate(${f(dir * (1 - b) * 14)}deg) scale(${f(0.6 + 0.4 * b, 4)})`
      n.style.opacity = f(clamp01((k - 0.3) / 0.3))
      break
    }
    case 'drop': {
      const b = easeOutBounce(clamp01(k / 0.92))
      n.style.transform = `translate3d(0,${f((1 - b) * -110)}%,0)`
      if (o) {
        const a = easeIn(clamp01(k / 0.5))
        o.style.transform = `translate3d(0,${f(a * 18)}%,0) scale(${f(1 - a * 0.08, 4)})`
        o.style.opacity = f(1 - a)
      }
      break
    }
    case 'split': {
      // 从中间劈开：新的一镜从中线向上下两边打开，旧的往两边推
      const e = easeInOut(k)
      const h = f((1 - e) * 50, 2)
      n.style.clipPath = `inset(${h}% -20% ${h}% -20%)`
      n.style.transform = `scale(${f(1.05 - 0.05 * e, 4)})`
      if (o) {
        o.style.transform = `scale(${f(1 + 0.06 * e, 4)})`
        o.style.filter = `brightness(${f(1 - 0.4 * e)})`
      }
      break
    }
    default: {
      // rise：上浮淡入（最轻的一种）
      const e = easeOut(k)
      if (o) {
        o.style.opacity = f(1 - easeInOut(k))
        o.style.transform = `translate3d(0,${f(-easeInOut(k) * 1.6)}rem,0)`
      }
      n.style.opacity = f(clamp01(k * 1.6))
      n.style.transform = `translate3d(0,${f((1 - e) * 2.6)}rem,0) scale(${f(0.985 + 0.015 * e, 4)})`
    }
  }
  if (k >= 1) {
    reset(n)
    hideOverlay(ov)
  }
}

/**
 * 给每一镜挑一个转场：不连着用同一种；章节卡用大的（色条 / 圆 / 立方体），窗口类镜头多用推、侧滑、立方体、翻下来，
 * 文字卡多用缩放、圆形展开、虚化、劈开。shot.trans 写了就用写的（'none' = 硬切）。方向交替。
 */
export function planTransitions(shots) {
  const BIG = ['bars', 'circle', 'cube', 'wipe']
  const WIN = ['push', 'cube', 'swing', 'slide', 'whip', 'flip', 'drop']
  const TEXT = ['zoom', 'iris', 'blur', 'split', 'spin', 'wipe', 'blinds', 'rise']
  const DIAG = ['wipe', 'blinds', 'flip', 'iris', 'push', 'glitch', 'split']
  const MEDIA = ['zoom', 'whip', 'iris', 'slide', 'glitch', 'cube']
  let prev = ''
  const used = {}
  return shots.map((s, i) => {
    const want = s.trans
    let t
    if (typeof want === 'string' && (TRANSITIONS[want] || want === 'none')) t = want
    else {
      const kind = String((s.demo && s.demo.type) || '')
      const pool = kind === 'chapter' ? BIG : ['code', 'terminal', 'codex', 'browser', 'web'].includes(kind) ? WIN : ['diagram', 'flow', 'timeline', 'files', 'params', 'logos', 'material', 'compare', 'checklist', 'bullets'].includes(kind) ? DIAG : ['media', 'camera', 'sphere', 'curve'].includes(kind) ? MEDIA : TEXT
      // 同一种用得多了往后排：在池子里挑用得最少、又不和上一镜一样的（一样多的按镜号轮着来）
      const order = pool
        .map((x, j) => ({ x, u: used[x] || 0, r: (j + i * 5) % pool.length }))
        .sort((a, b) => a.u - b.u || a.r - b.r)
        .map((y) => y.x)
      t = order.find((x) => x !== prev) || order[0]
    }
    used[t] = (used[t] || 0) + 1
    prev = t
    return { type: t, dir: i % 2 === 0 ? 1 : -1, cx: 0.3 + ((i * 37) % 40) / 100, cy: 0.35 + ((i * 53) % 30) / 100 }
  })
}
