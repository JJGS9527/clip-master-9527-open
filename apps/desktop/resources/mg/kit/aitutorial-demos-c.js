/**
 * aitutorial 讲解动画（三）：屏幕类 —— code 代码编辑器、terminal 终端、browser 浏览器（模拟页面 / 视频）、web 官网录屏、media 效果回放。
 * 视频：每一帧按镜头里的时间算出视频该在第几秒，写进 <video> 的 data-start（运行时按它对齐），所以能变速、能停在最后一帧。
 */
import { arc, clamp01, CURSOR_SVG, cueTimes, easeInOut, easeOut, esc, fx, hlJs, icon, lerp, mk, pop, rise, seg, slideX, typed, windowCard } from './aitutorial-util.js'

export const CSS_C = `
.at-win{position:relative;border-radius:1.8rem;overflow:hidden;background:#0b0f19;border:1px solid rgba(255,255,255,.1);box-shadow:var(--win-shadow)}
.at-win-bar{height:5.4rem;display:flex;align-items:center;gap:2rem;padding:0 2.2rem;background:#121828;border-bottom:1px solid rgba(255,255,255,.06)}
.at-win-dots{display:flex;gap:1rem}
.at-win-dots i{width:1.5rem;height:1.5rem;border-radius:50%;background:#ff5f57}
.at-win-dots i:nth-child(2){background:#febc2e}
.at-win-dots i:nth-child(3){background:#28c840}
.at-win-title{font:600 2rem/1 'ATInter','ATSans';color:#9aa6bd}
.at-win-body{position:relative}

.at-code{position:relative;width:136rem;max-width:100%}
.at-code-tab{display:flex;align-items:center;gap:1rem;height:100%;padding:0 2rem;margin-left:1rem;background:#0b0f19;border-radius:1rem 1rem 0 0;font:600 2rem/1 'ATMono';color:#e5ecf8;align-self:flex-end;height:4.4rem}
.at-code-tab .at-ico{width:2.4rem;height:2.4rem;color:#f7df1e}
.at-code-body{display:flex;padding:2.6rem 0 3rem}
.at-code-gut{width:7rem;text-align:right;padding-right:2rem;color:#3f4a63;font-family:'ATMono';user-select:none}
.at-code-src{flex:1;padding-right:3rem;font-family:'ATMono';color:#d7deec;white-space:pre}
.at-code-ln{position:relative;border-radius:.6rem;transition:none}
.at-code-ln.hl::before{content:'';position:absolute;left:-1.2rem;right:-1.6rem;top:-.1em;bottom:-.1em;border-radius:.8rem;
  background:color-mix(in srgb,var(--accent) 16%,transparent);box-shadow:inset .5rem 0 0 var(--accent);opacity:var(--hk,0)}
.at-code-ln.dim{opacity:.42}
.tk-k{color:#ff7ab2}.tk-s{color:#a5e88b}.tk-n{color:#ffb86c}.tk-c{color:#64748b;font-style:italic}.tk-t{color:#7dd3fc}.tk-f{color:#c4b5fd}.tk-v{color:#e2e8f0}.tk-p{color:#94a3b8}
.at-code-note{position:absolute;left:8rem;top:calc(100% + 2.6rem);padding:1.8rem 2.6rem;border-radius:1.4rem;background:var(--accent);color:#fff;font:700 3.2rem/1.3 'ATSans';
  box-shadow:0 1.6rem 4rem var(--shadow);white-space:nowrap;isolation:isolate}
/* 尖角：一个转 45° 的小方块，一半压在气泡里（同一个底色、在文字下面），和气泡连成一体，不会露出一道缝 */
.at-code-note::before{content:'';position:absolute;left:3.6rem;top:-1rem;width:2.4rem;height:2.4rem;border-radius:.4rem;background:var(--accent);transform:rotate(45deg);z-index:-1}
.at-code.has-note{margin-bottom:9rem}

.at-term{position:relative;width:126rem;max-width:100%}
.at-term .at-win{background:#080b12}
.at-term-body{padding:3rem 3.6rem 3.6rem;font:500 3.4rem/1.65 'ATMono';color:#d7deec;min-height:32rem}
.at-term-ln{white-space:pre-wrap;word-break:break-all}
.at-term-ps{color:var(--green);margin-right:1.2rem}
.at-term-ps b{color:#7dd3fc;font-weight:500}
.at-term-ln.ok{color:var(--green)}.at-term-ln.accent{color:#ff8fab}.at-term-ln.dim{color:#64748b}

.at-br{position:relative;width:112rem;max-width:100%;margin-bottom:8rem}
.at-br .at-win{background:#fff}
.at-br-tabs{height:5rem;display:flex;align-items:flex-end;gap:1rem;padding:0 1.6rem 0 11rem;background:#dfe3ea;position:relative}
.at-br-tabs .at-win-dots{position:absolute;left:2.2rem;top:1.8rem}
.at-br-tab{height:4rem;padding:0 2.4rem;border-radius:1.2rem 1.2rem 0 0;background:#fff;display:flex;align-items:center;gap:1rem;font:600 1.9rem/1 'ATInter','ATSans';color:#1f2937;min-width:28rem}
.at-br-fav{width:2rem;height:2rem;border-radius:.5rem;background:linear-gradient(135deg,var(--accent),var(--accent2))}
.at-br-bar{height:6rem;display:flex;align-items:center;gap:1.8rem;padding:0 2rem;background:#fff;border-bottom:1px solid #e5e7eb}
.at-br-nav{display:flex;gap:1.2rem;color:#6b7280}
.at-br-nav .at-ico{width:2.6rem;height:2.6rem}
.at-br-url{flex:1;height:4rem;border-radius:99rem;background:#f1f3f6;display:flex;align-items:center;gap:1rem;padding:0 2rem;font:500 2.1rem/1 'ATInter';color:#374151}
.at-br-url .at-ico{width:2rem;height:2rem;color:#6b7280}
.at-br-load{position:absolute;left:0;height:.4rem;background:var(--blue);top:11rem}
.at-br-view{position:relative;aspect-ratio:16/9;background:#000;overflow:hidden}
/* 浅色配色：页面还没出来时是浅灰的空白页（不是一块黑） */
.at-light .at-br-view{background:#f3f4f7}
.at-br-view video,.at-br-view img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;transform-origin:var(--fx,50%) var(--fy,40%)}
.at-br-cap{position:absolute;left:0;right:0;bottom:-8.6rem;margin:auto;width:fit-content;white-space:nowrap;display:flex;align-items:center;gap:1.2rem;
  font:700 3.2rem/1 'ATSans';color:var(--text);padding:1.6rem 2.6rem;border-radius:99rem;background:var(--soft);border:1px solid var(--line)}
.at-light .at-br-cap{background:#fff;box-shadow:0 1rem 2.6rem rgba(15,23,42,.08)}
.at-br-cap i{width:1.2rem;height:1.2rem;border-radius:50%;background:var(--accent)}
.at-cursor{position:absolute;width:4.2rem;height:4.2rem;z-index:5;pointer-events:none;filter:drop-shadow(0 .4rem .8rem rgba(0,0,0,.4))}
.at-cursor svg{width:100%;height:100%}
.at-ripple{position:absolute;width:8rem;height:8rem;margin:-4rem 0 0 -4rem;border-radius:50%;border:.4rem solid var(--accent);z-index:4;opacity:0}

.at-pg{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.at-pg-node{background:radial-gradient(90% 90% at 50% 0%,#1f3a2c,#0b1510)}
.at-pg-node h1{font:900 6.4rem/1.1 'ATInter';color:#fff;margin:0}
.at-pg-node p{font:500 2.6rem/1.4 'ATInter';color:#a7c4b5;margin:2rem 0 4rem}
.at-pg-btn{display:inline-flex;align-items:center;gap:1.2rem;padding:2rem 3.4rem;border-radius:1.2rem;font:800 2.6rem/1 'ATInter';color:#fff;background:#3c873a}
.at-pg-btn small{font:600 1.8rem/1 'ATInter';opacity:.8}
.at-pg-node .at-pg-logo{font:900 3rem/1 'ATInter';color:#8cc84b;margin-bottom:3rem;letter-spacing:.04em}
.at-pg-vite{background:#242424}
.at-pg-vite .logos{display:flex;gap:6rem;margin-bottom:4rem}
.at-pg-vite .lg{width:14rem;height:14rem;border-radius:2rem}
.at-pg-vite .lg.v{background:linear-gradient(135deg,#41d1ff,#bd34fe);clip-path:polygon(50% 100%,0 0,100% 0)}
.at-pg-vite .lg.j{background:#f7df1e;border-radius:1.4rem;display:flex;align-items:flex-end;justify-content:flex-end;padding:1.2rem;font:900 4.2rem/1 'ATInter';color:#000}
.at-pg-vite h1{font:800 6.4rem/1 'ATInter';color:rgba(255,255,255,.87);margin:0 0 4rem}
.at-pg-vite .btn{padding:1.8rem 3rem;border-radius:1.2rem;background:#1a1a1a;border:.2rem solid #646cff;font:600 2.6rem/1 'ATInter';color:#fff}

.at-media{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
.at-media-top{width:106rem;max-width:100%;display:flex;align-items:baseline;justify-content:space-between;margin-bottom:2.4rem}
.at-media-frame{position:relative;width:106rem;max-width:100%;aspect-ratio:16/9;border-radius:2rem;overflow:hidden;background:#000;
  box-shadow:var(--win-shadow),0 0 0 1px rgba(255,255,255,.1)}
.at-light .at-media-frame{box-shadow:var(--win-shadow),0 0 0 .6rem #fff}
.at-media-frame video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.at-media-cap{margin-top:2.6rem;font:600 3.4rem/1.3 'ATSans';color:var(--muted);text-align:center}
.at-media-tl{position:absolute;left:2.4rem;right:2.4rem;bottom:2rem;display:flex;gap:.6rem;height:1rem}
.at-media-tl i{flex:var(--w);border-radius:1rem;background:rgba(255,255,255,.25)}
.at-media-tl i.on{background:var(--accent);box-shadow:0 0 1.2rem var(--accent)}
.at-media-badge{position:absolute;left:2.4rem;top:2.4rem;padding:1rem 1.6rem;border-radius:1rem;background:rgba(0,0,0,.55);font:700 2rem/1 'ATMono';color:#fff;display:flex;gap:1rem;align-items:center}
.at-media-badge i{width:1.2rem;height:1.2rem;border-radius:50%;background:var(--red)}
.at-web-label{position:absolute;right:-3rem;top:7rem;z-index:6;padding:1.6rem 2.6rem;border-radius:1.2rem;background:var(--accent);color:#fff;font:800 3.2rem/1 'ATSans';box-shadow:0 1.4rem 3rem var(--shadow)}
`

/** 开场效果的六段（和 aitut3d.js 的 BEATS 对得上），media 镜头下面那条小时间轴用 */
const SHOW_SEGS = [[0, 3], [3, 5.6], [5.6, 6.2], [6.2, 12.2], [12.2, 14.6], [14.6, 17.2]]

/**
 * 一段视频按镜头时间播放：from 起，speed 倍速；给了 to 就在 to 停住（to 之前播完的话按镜头长度自动放慢，最慢 0.4 倍）。
 * 返回 { v, ready, set(lt, d, T) }：每帧算好视频该在第几秒，写进 data-start（运行时按 (T − start) × rate 对齐）。
 */
function clipPlayer(ctx, src, p) {
  const url = ctx.assetUrl(src)
  if (!url) return null
  const { v, ready } = ctx.makeVideo(url)
  const from = Number(p.from) || 0
  const to = Number.isFinite(Number(p.to)) ? Number(p.to) : null
  return {
    v,
    ready,
    set(lt, d, T) {
      let rate = Number(p.speed) || 1
      if (to != null && to > from) rate = Math.max(0.4, Math.min(rate, (to - from) / Math.max(0.5, d)))
      let vt = from + lt * rate
      if (to != null) vt = Math.min(vt, to)
      v.dataset.rate = '1'
      v.dataset.start = String(T - vt)
    }
  }
}

function codeDemo(el, p, ctx) {
  const wrap = mk('div', 'at-code', el)
  const { win, bar, body } = windowCard(wrap, '')
  bar.querySelector('.at-win-title').remove()
  const tab = mk('div', 'at-code-tab', bar)
  icon('brand-javascript', '', tab)
  mk('span', '', tab, esc(p.file || 'main.js'))
  bar.style.alignItems = 'flex-end'
  bar.querySelector('.at-win-dots').style.alignSelf = 'center'
  const lines = String(p.code || '').replace(/\r/g, '').split('\n')
  // 字号：按行数（高度装得下）和最长那行（宽度装得下，等宽字约 0.6 字宽）取小的
  const longest = Math.max(20, ...lines.map((l) => Array.from(l).reduce((n, ch) => n + (/[\u2e80-\uffff]/.test(ch) ? 1.67 : 1), 0)))
  const fs = Math.min(3, (p.note ? 46 : 54) / Math.max(6, lines.length * 1.62), 121 / (longest * 0.61))
  const cb = mk('div', 'at-code-body', body)
  cb.style.fontSize = `${fs}rem`
  cb.style.lineHeight = '1.62'
  const gut = mk('div', 'at-code-gut', cb)
  const src = mk('div', 'at-code-src', cb)
  const hl = new Set((p.hl || []).map(Number))
  const lnEls = lines.map((ln, i) => {
    mk('div', '', gut, String(i + 1))
    const e = mk('div', `at-code-ln${hl.has(i + 1) ? ' hl' : ''}`, src)
    e.dataset.full = ln
    return e
  })
  let note = null
  if (p.note) {
    wrap.classList.add('has-note')
    note = mk('div', 'at-code-note', wrap, esc(p.note))
  }
  const total = lines.reduce((s, l) => s + Array.from(l).length + 1, 0)
  return {
    update(lt, d) {
      rise(wrap, seg(lt, 0, 0.45), 2.4, 0.02)
      // 打字：总长按字数算，最多用掉镜头的 55%
      const typeDur = Math.min(Math.max(0.6, d * 0.55), 0.35 + total * 0.022)
      const k = seg(lt, 0.3, 0.3 + typeDur)
      let left = Math.round(k * total)
      lnEls.forEach((e, i) => {
        const full = Array.from(e.dataset.full)
        const n = Math.max(0, Math.min(full.length, left))
        left -= full.length + 1
        const shown = full.slice(0, n).join('')
        const typing = n < full.length && n >= 0 && left < 0 && left + full.length + 1 > 0
        e.innerHTML = (shown ? hlJs(shown) : '&nbsp;') + (typing && k < 1 ? '<span class="at-caret"></span>' : '')
      })
      // 打完：高亮行亮起，其余压暗
      const hk = easeOut(seg(lt, 0.3 + typeDur + 0.1, 0.3 + typeDur + 0.5))
      lnEls.forEach((e, i) => {
        e.style.setProperty('--hk', fx(hk))
        e.classList.toggle('dim', hl.size > 0 && hk > 0.5 && !hl.has(i + 1))
      })
      if (note) {
        const nk = seg(lt, 0.3 + typeDur + 0.35, 0.3 + typeDur + 0.8)
        note.style.opacity = fx(clamp01(nk * 2))
        note.style.transform = `translate3d(0,${fx((1 - easeOut(nk)) * -1.5)}rem,0)`
      }
    },
    sfx(add) {
      const typeDur = Math.min(Math.max(0.6, ctx.shot.d * 0.55), 0.35 + total * 0.022)
      add('keyboard', 0.3, -20)
      if (typeDur > 1.6) add('keyboard', 0.3 + typeDur * 0.5, -22)
      if (hl.size) add('light-sweep', 0.3 + typeDur + 0.1, -22)
    }
  }
}

function termDemo(el, p, ctx) {
  const wrap = mk('div', 'at-term', el)
  const { body } = windowCard(wrap, p.title || '终端 — logo-burst')
  const tb = mk('div', 'at-term-body', body)
  const lines = (p.lines || []).map((x) => (typeof x === 'string' ? { cmd: x } : x))
  const els = lines.map((ln) => {
    const e = mk('div', `at-term-ln${ln.tone ? ' ' + ln.tone : ''}`, tb)
    return { e, ln }
  })
  // 时间表：命令按字数打（每字 0.045 秒），打完 0.25 秒出输出
  const plan = (d) => {
    const cmdChars = lines.reduce((s, l) => s + (l.cmd ? l.cmd.length : 0), 0)
    const outs = lines.filter((l) => !l.cmd).length
    const budget = Math.max(1, d * 0.75 - 0.4)
    const per = Math.min(0.055, (budget - outs * 0.3 - lines.length * 0.15) / Math.max(1, cmdChars))
    let t = 0.4
    return lines.map((l) => {
      const a = t
      if (l.cmd) {
        t += Math.max(0.25, l.cmd.length * Math.max(0.02, per)) + 0.3
      } else t += 0.28
      return { a, b: l.cmd ? t - 0.3 : a + 0.1 }
    })
  }
  return {
    group: 'terminal',
    update(lt, d) {
      rise(wrap, seg(lt, 0, 0.45), 2.4, 0.02)
      const pl = plan(d)
      let lastShown = -1
      els.forEach((x, i) => {
        const { a, b } = pl[i]
        if (lt < a) {
          x.e.style.display = 'none'
          return
        }
        x.e.style.display = 'block'
        lastShown = i
        if (x.ln.cmd) {
          const k = seg(lt, a, b)
          const caret = k < 1 || i === els.length - 1 || (pl[i + 1] && lt < pl[i + 1].a)
          x.e.innerHTML = `<span class="at-term-ps">PS <b>~\\logo-burst</b>&gt;</span>${esc(typed(x.ln.cmd, k))}${caret ? '<span class="at-caret"></span>' : ''}`
        } else {
          x.e.textContent = x.ln.out || ''
          x.e.style.opacity = fx(seg(lt, a, a + 0.15))
        }
      })
    },
    sfx(add) {
      plan(ctx.shot.d).forEach((x, i) => {
        if (lines[i].cmd) add('keyboard', x.a, -19)
        else if (lines[i].tone === 'ok') add('notify-soft', x.a, -24)
      })
    }
  }
}

/** 模拟网页：node（Node.js 官网）/ vite（Vite 欢迎页） */
function mockPage(view, kind) {
  if (kind === 'node') {
    const pg = mk('div', 'at-pg at-pg-node', view)
    mk('div', 'at-pg-logo', pg, '⬢ node')
    mk('h1', '', pg, 'Run JavaScript Everywhere')
    mk('p', '', pg, 'Node.js® is a free, open-source, cross-platform JavaScript runtime environment.')
    const btn = mk('div', 'at-pg-btn', pg, 'Download Node.js (LTS) <small>v22</small>')
    return { pg, btn }
  }
  const pg = mk('div', 'at-pg at-pg-vite', view)
  mk('div', 'logos', pg, '<div class="lg v"></div><div class="lg j">JS</div>')
  mk('h1', '', pg, 'Hello Vite!')
  const btn = mk('div', 'btn', pg, 'count is 0')
  return { pg, btn, vite: true }
}

function browserDemo(el, p, ctx, opts = {}) {
  const wrap = mk('div', 'at-br', el)
  const win = mk('div', 'at-win', wrap)
  const tabs = mk('div', 'at-br-tabs', win)
  mk('div', 'at-win-dots', tabs, '<i></i><i></i><i></i>')
  const tab = mk('div', 'at-br-tab', tabs)
  mk('div', 'at-br-fav', tab)
  mk('span', '', tab, esc(p.title || 'localhost'))
  const bar = mk('div', 'at-br-bar', win)
  const nav = mk('div', 'at-br-nav', bar)
  icon('arrow-right', '', nav).style.transform = 'scaleX(-1)'
  icon('arrow-right', '', nav)
  const reload = icon('refresh', '', nav)
  const url = mk('div', 'at-br-url', bar)
  icon('lock', '', url)
  const urlT = mk('span', '', url)
  const load = mk('div', 'at-br-load', win)
  const view = mk('div', 'at-br-view', win)
  let player = null
  let page = null
  if (p.src) {
    player = clipPlayer(ctx, p.src, p)
    if (!player && window.MG && MG.warn) MG.warn(`aitutorial：素材「${p.src}」没有，浏览器里是空的`)
  } else page = mockPage(view, p.page || 'vite')
  let cap = null
  if (p.caption) {
    cap = mk('div', 'at-br-cap', wrap, `<i></i>${esc(p.caption)}`)
  }
  let label = null
  if (opts.label && p.label) label = mk('div', 'at-web-label', wrap, esc(p.label))
  const cursor = mk('div', 'at-cursor', wrap, CURSOR_SVG)
  const ripple = mk('div', 'at-ripple', wrap)
  const fullUrl = String(p.url || 'http://localhost:5173')
  return {
    videos: player ? [player.v] : [],
    attach() {
      if (player && !player.v.parentNode) view.appendChild(player.v)
    },
    ready: player ? player.ready : null,
    update(lt, d, T) {
      rise(wrap, seg(lt, 0, 0.45), 2.4, 0.02)
      // 官网录屏（web）：地址栏打得快、画面早点出来（这种镜头常常只有两三秒，录屏要多露一会儿）
      const urlDur = opts.push ? Math.min(0.45, fullUrl.length * 0.012) : Math.min(1, fullUrl.length * 0.03)
      const tk = seg(lt, 0.2, 0.2 + urlDur)
      urlT.textContent = typed(fullUrl.replace(/^https?:\/\//, ''), tk)
      const lk = seg(lt, 0.25 + urlDur, (opts.push ? 0.6 : 0.9) + urlDur)
      load.style.width = `${fx(easeOut(lk) * 100, 1)}%`
      load.style.opacity = fx(lk < 1 ? 1 : 1 - seg(lt, 1.3, 1.6))
      reload.style.transform = `rotate(${fx(lk * 360)}deg)`
      const show = opts.push ? seg(lt, 0.3 + urlDur, 0.6 + urlDur) : seg(lt, 0.55 + urlDur, 1 + urlDur)
      if (player) {
        player.set(Math.max(0, lt - (opts.push ? 0.35 : 0.8)), d, T)
        player.v.style.opacity = fx(show)
        // 慢慢推近
        const z = opts.push ? 1 + 0.12 * easeInOut(seg(lt, 1, d)) : 1
        player.v.style.transform = `scale(${fx(z, 4)})`
      }
      if (page) {
        page.pg.style.opacity = fx(show)
        // 光标移到按钮上点一下
        const br = wrap.getBoundingClientRect()
        const bb = page.btn.getBoundingClientRect()
        const target = [bb.left - br.left + bb.width * 0.55, bb.top - br.top + bb.height * 0.6]
        const start = [br.width * 0.82, br.height * 0.9]
        const ck = seg(lt, 1.4, 2.4)
        const [x, y] = arc(start, target, ck)
        cursor.style.left = `${x}px`
        cursor.style.top = `${y}px`
        cursor.style.opacity = fx(seg(lt, 1.2, 1.5))
        const clickT = 2.5
        const rk = seg(lt, clickT, clickT + 0.5)
        ripple.style.left = `${target[0]}px`
        ripple.style.top = `${target[1]}px`
        ripple.style.opacity = fx(rk > 0 && rk < 1 ? 1 - rk : 0)
        ripple.style.transform = `scale(${fx(0.4 + rk)})`
        page.btn.style.transform = `scale(${fx(lt > clickT && lt < clickT + 0.15 ? 0.95 : 1)})`
        if (page.vite) page.btn.textContent = `count is ${lt > clickT ? Math.min(9, 1 + Math.floor((lt - clickT) / 0.6)) : 0}`
      } else cursor.style.opacity = '0'
      if (cap) rise(cap, seg(lt, 1, 1.5), 1.4)
      if (label) pop(label, seg(lt, 1.2, 1.6))
    },
    sfx(add) {
      add('type', 0.3, -24)
      if (page) add('mouse-click', 2.5, -12)
    }
  }
}

function mediaDemo(el, p, ctx) {
  const box = mk('div', 'at-media', el)
  const top = mk('div', 'at-media-top', box)
  const h = mk('div', 'at-h', top, esc(p.title || ''))
  h.style.fontSize = '4rem'
  const frame = mk('div', 'at-media-frame', box)
  const badge = mk('div', 'at-media-badge', frame, '<i></i><span></span>')
  const badgeT = badge.querySelector('span')
  const player = clipPlayer(ctx, p.src || '@showcase', p)
  let tl = null
  let segEls = []
  if (Array.isArray(p.seg)) {
    tl = mk('div', 'at-media-tl', frame)
    segEls = SHOW_SEGS.map(([a, b], i) => {
      const e = mk('i', '', tl)
      e.style.setProperty('--w', String(b - a))
      return { e, i }
    })
  }
  const cap = mk('div', 'at-media-cap', box, esc(p.caption || ''))
  return {
    videos: player ? [player.v] : [],
    attach() {
      if (player && !player.v.parentNode) frame.insertBefore(player.v, frame.firstChild)
    },
    ready: player ? player.ready : null,
    update(lt, d, T) {
      rise(top, seg(lt, 0, 0.4), 1.4)
      rise(frame, seg(lt, 0.05, 0.55), 2.4, 0.03)
      rise(cap, seg(lt, 0.4, 0.9), 1.2)
      if (player) {
        player.set(lt, d, T)
        const vt = T - Number(player.v.dataset.start || 0)
        badgeT.textContent = `${vt.toFixed(1)}s`
        segEls.forEach((s) => s.e.classList.toggle('on', s.i >= p.seg[0] && s.i < p.seg[1]))
      }
    }
  }
}

export const DEMOS_C = {
  code: { build: codeDemo },
  terminal: { build: termDemo },
  browser: { build: (el, p, ctx) => browserDemo(el, p, ctx) },
  web: { build: (el, p, ctx) => browserDemo(el, p, ctx, { label: true, push: true }) },
  media: { build: mediaDemo }
}
