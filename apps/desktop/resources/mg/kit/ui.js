/**
 * MGKit.ui —— 界面演示：手机 / 浏览器 / 窗口外框、聊天记录、代码打字、鼠标点击、通知、搜索、弹幕、进度条、数字计数。依赖 GSAP。
 *
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/hljs/highlight.min.js"></script>        （U.code 要语法高亮才引入）
 *   <script src="kb-mg://lib/mg/kit/ui.js"></script>
 *
 * 外框（返回 { el, screen / content }：往 screen / content 里放自己的内容）：
 *   U.phone(parent, { x, y, width: 440, theme: 'light' | 'dark', time: '9:41' })
 *   U.browser(parent, { x, y, width, height, url, title, theme }) / U.window(parent, { x, y, width, height, title, theme })
 * 聊天记录（微信 / iMessage / 暗色；消息多了自动往上滚）：
 *   const chat = U.chat(phone.screen, { theme: 'wechat' | 'imessage' | 'dark', title: '相亲相爱一家人(5)' })
 *   chat.msg(tl, { from: 'me' | 'them', text, name, avatar: '妈' 或 图片地址, at, typing: 0.8 })  typing = 先显示「正在输入」几秒
 *   chat.time(tl, '昨天 21:30', { at }) 时间分隔；chat.image(tl, { from, src, at, width })
 * 代码：
 *   const c = U.code(parent, 源码, { x, y, width, language: 'javascript', theme: 'dark' | 'light', fontSize: 28, title: 'main.js', lineNumbers: true })
 *   c.type(tl, { at, cps: 28 }) 逐字打出来（带光标）；c.highlight(tl, [3, 4], { at }) 高亮几行（其余变暗）；c.clear(tl, { at }) 取消高亮
 * 鼠标：const cur = U.cursor(parent, { x, y, type: 'arrow' | 'hand' })
 *   cur.move(tl, x, y, { at, duration, curve })；cur.click(tl, { at })（按下 + 波纹）；cur.drag(tl, x, y, { at, duration })
 * 其它：
 *   U.type(tl, el, '文字', { at, cps, caret }) 打字机；U.count(tl, el, 0, 12800, { at, duration, decimals, prefix, suffix, zh: true }) 数字滚动
 *   U.notify(parent, { app: '微信', title, text, icon }) → { el, show(tl, { at, duration }) } 顶部通知横幅
 *   U.search(parent, { x, y, width, query, results: ['…'] }) → { el, run(tl, { at }) } 搜索框打字 + 结果出现
 *   U.danmaku(parent, ['弹幕1', { text, color, at }, …], { at, duration, rows, top, fontSize, speed }) 弹幕从右往左飘（自动分行不重叠；duration = 在这段时间里陆续发出）
 *   U.progress(parent, { x, y, width, label, color }) → { el, to(tl, 0.75, { at, duration }) }
 *   U.button(parent, { x, y, text, color }) → { el, press(tl, { at }) }
 */
; (function () {
  'use strict'
  const K = (window.MGKit = window.MGKit || {})
  const G = () => {
    if (!window.gsap) throw new Error('MGKit.ui 要先引入 GSAP')
    return window.gsap
  }
  const $ = (x) => (typeof x === 'string' ? document.querySelector(x) : x && x.el instanceof Element ? x.el : x)
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
  const FONT = '"Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif'
  const MONO = '"Cascadia Code","JetBrains Mono","Consolas","Microsoft YaHei",monospace'
  const div = (css, parent, html) => {
    const d = document.createElement('div')
    if (css) Object.assign(d.style, css)
    if (html !== undefined) d.innerHTML = html
    if (parent) parent.appendChild(d)
    return d
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const host = (parent) => $(parent) || document.body
  const place = (o) => (o.x !== undefined || o.y !== undefined ? { position: 'absolute', left: `${o.x || 0}px`, top: `${o.y || 0}px` } : { position: 'relative' })

  // ── 外框 ───────────────────────────────────────────────────────────
  const ICON = {
    signal: '<svg width="36" height="22" viewBox="0 0 36 22"><rect x="0" y="14" width="6" height="8" rx="1.5"/><rect x="9" y="10" width="6" height="12" rx="1.5"/><rect x="18" y="5" width="6" height="17" rx="1.5"/><rect x="27" y="0" width="6" height="22" rx="1.5"/></svg>',
    wifi: '<svg width="30" height="22" viewBox="0 0 30 22"><path d="M15 21 l-4.5-5.2 a6.5 6.5 0 0 1 9 0z"/><path d="M4.6 10.4 a14.5 14.5 0 0 1 20.8 0 l-2.9 3.3 a10.2 10.2 0 0 0-15 0z"/><path d="M0 5.5 a21 21 0 0 1 30 0 l-2.8 3.2 a16.8 16.8 0 0 0-24.4 0z"/></svg>',
    battery: '<svg width="46" height="22" viewBox="0 0 46 22"><rect x="1" y="1" width="39" height="20" rx="6" fill="none" stroke="currentColor" stroke-width="2" opacity=".45"/><rect x="4" y="4" width="30" height="14" rx="3.5"/><rect x="42" y="7" width="3" height="8" rx="1.5" opacity=".45"/></svg>'
  }
  function phone(parent, opts) {
    const o = Object.assign({ width: 480, theme: 'light', time: '9:41', bezel: '#111317', screenColor: null, statusBar: true, island: true, shadow: true }, opts)
    const w = o.width
    const h = Math.round(w * 2.16)
    const b = Math.round(w * 0.035)
    const el = div(Object.assign(place(o), { width: `${w}px`, height: `${h}px`, borderRadius: `${w * 0.16}px`, background: o.bezel, boxShadow: o.shadow ? '0 30px 80px rgba(0,0,0,.35), inset 0 0 0 2px #2c2f36' : 'inset 0 0 0 2px #2c2f36', boxSizing: 'border-box', padding: `${b}px` }), host(parent))
    el.className = 'mg-phone'
    const dark = o.theme === 'dark'
    const screen = div({ position: 'relative', width: '100%', height: '100%', borderRadius: `${w * 0.13}px`, overflow: 'hidden', background: o.screenColor || (dark ? '#000' : '#fff'), color: dark ? '#fff' : '#111' }, el)
    screen.className = 'mg-phone-screen'
    const sbH = Math.round(w * 0.12)
    if (o.statusBar) {
      const sb = div({ position: 'absolute', left: '0', right: '0', top: '0', height: `${sbH}px`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: `0 ${w * 0.085}px`, boxSizing: 'border-box', zIndex: '5', fontFamily: '"Segoe UI",sans-serif', fontWeight: '700', fontSize: `${w * 0.04}px`, color: dark ? '#fff' : '#111', fill: 'currentColor' }, screen)
      sb.innerHTML = `<span>${esc(o.time)}</span><span style="display:flex;gap:${w * 0.012}px;align-items:center;transform:scale(${w / 520});transform-origin:right center">${ICON.signal}${ICON.wifi}${ICON.battery}</span>`
    }
    if (o.island) div({ position: 'absolute', left: '50%', top: `${w * 0.028}px`, width: `${w * 0.29}px`, height: `${w * 0.082}px`, marginLeft: `${-w * 0.145}px`, borderRadius: `${w}px`, background: '#000', zIndex: '6' }, screen)
    return { el, screen, statusBarHeight: o.statusBar ? sbH : 0, width: w - b * 2, height: h - b * 2 }
  }
  function browser(parent, opts) {
    const o = Object.assign({ width: 1280, height: 760, url: 'example.com', title: '新标签页', theme: 'light' }, opts)
    const dark = o.theme === 'dark'
    const el = div(Object.assign(place(o), { width: `${o.width}px`, height: `${o.height}px`, borderRadius: '14px', overflow: 'hidden', background: dark ? '#202124' : '#fff', boxShadow: '0 24px 70px rgba(0,0,0,.28), 0 0 0 1px rgba(0,0,0,.08)', fontFamily: FONT }), host(parent))
    el.className = 'mg-browser'
    const bar = div({ height: '96px', background: dark ? '#35363a' : '#dee1e6', position: 'relative' }, el)
    bar.innerHTML = `<div style="position:absolute;left:20px;top:18px;display:flex;gap:10px">${['#ff5f57', '#febc2e', '#28c840'].map((c) => `<i style="width:15px;height:15px;border-radius:50%;background:${c};display:block"></i>`).join('')}</div>
      <div style="position:absolute;left:110px;top:8px;height:40px;width:260px;border-radius:10px 10px 0 0;background:${dark ? '#202124' : '#fff'};color:${dark ? '#e8eaed' : '#333'};font-size:17px;line-height:40px;padding:0 16px;box-sizing:border-box;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(o.title)}</div>
      <div style="position:absolute;left:0;right:0;top:48px;height:48px;background:${dark ? '#202124' : '#fff'}"></div>
      <div class="mg-url" style="position:absolute;left:110px;right:24px;top:55px;height:34px;border-radius:17px;background:${dark ? '#35363a' : '#f1f3f4'};color:${dark ? '#e8eaed' : '#333'};font-size:17px;line-height:34px;padding:0 18px">🔒 ${esc(o.url)}</div>`
    const content = div({ position: 'absolute', left: '0', right: '0', top: '96px', bottom: '0', overflow: 'hidden', color: dark ? '#e8eaed' : '#202124' }, el)
    return { el, content, url: el.querySelector('.mg-url') }
  }
  function windowFrame(parent, opts) {
    const o = Object.assign({ width: 1100, height: 680, title: '', theme: 'dark' }, opts)
    const dark = o.theme === 'dark'
    const el = div(Object.assign(place(o), { width: `${o.width}px`, height: `${o.height}px`, borderRadius: '14px', overflow: 'hidden', background: dark ? '#1e1f24' : '#fafafa', boxShadow: '0 24px 70px rgba(0,0,0,.35), 0 0 0 1px rgba(255,255,255,.06)', fontFamily: FONT }), host(parent))
    el.className = 'mg-window'
    div({ height: '52px', background: dark ? '#2a2c33' : '#e9e9ec', display: 'flex', alignItems: 'center', justifyContent: 'center', color: dark ? '#c7cad1' : '#444', fontSize: '18px', position: 'relative' }, el, `<div style="position:absolute;left:20px;top:18px;display:flex;gap:10px">${['#ff5f57', '#febc2e', '#28c840'].map((c) => `<i style="width:15px;height:15px;border-radius:50%;background:${c};display:block"></i>`).join('')}</div>${esc(o.title)}`)
    const content = div({ position: 'absolute', left: '0', right: '0', top: '52px', bottom: '0', overflow: 'hidden', color: dark ? '#e6e6e6' : '#222' }, el)
    return { el, content }
  }

  // ── 出现动画 ───────────────────────────────────────────────────────
  function pop(tl, node, at, opts) {
    const o = Object.assign({ duration: 0.38, from: 'bottom', scale: 0.6 }, opts)
    node.style.opacity = '0'
    node.style.transformOrigin = o.origin || '50% 100%'
    tl.fromTo(node, { opacity: 0, scale: o.scale, y: o.from === 'bottom' ? 18 : 0 }, { opacity: 1, scale: 1, y: 0, duration: o.duration, ease: 'back.out(1.8)', immediateRender: false }, at)
  }

  // ── 聊天记录 ───────────────────────────────────────────────────────
  const CHAT = {
    wechat: { bg: '#ededed', bar: '#ededed', barText: '#111', me: '#95ec69', meText: '#111', them: '#ffffff', themText: '#111', avatarMe: '#5b8def', avatarThem: '#f2a93b', name: '#888', radius: 10, tail: true, square: true },
    imessage: { bg: '#ffffff', bar: '#f6f6f6', barText: '#111', me: '#0b84ff', meText: '#fff', them: '#e9e9eb', themText: '#111', avatarMe: '#5b8def', avatarThem: '#a0a4ad', name: '#8e8e93', radius: 22, tail: false, square: false, noAvatar: true },
    dark: { bg: '#111318', bar: '#181b21', barText: '#eee', me: '#3d6df2', meText: '#fff', them: '#262a33', themText: '#eee', avatarMe: '#3d6df2', avatarThem: '#7bd88f', name: '#8a93a5', radius: 16, tail: false, square: false }
  }
  function chat(parent, opts) {
    const o = Object.assign({ theme: 'wechat', title: '聊天', width: null, height: null, fontSize: null, top: null, input: true }, opts)
    const th = Object.assign({}, CHAT[o.theme] || CHAT.wechat, o.colors)
    const box = host(parent)
    const W = o.width || box.clientWidth || 400
    const H = o.height || box.clientHeight || 860
    // 视频里手机只占画面一小块：字号比真机大一些才看得清（1080p 下 ≥ 22px）
    const fs = o.fontSize || Math.max(22, Math.round(W * 0.05))
    const topPad = o.top ?? (box.classList.contains('mg-phone-screen') ? Math.round(W * 0.12) : 0)
    const el = div({ position: 'absolute', left: '0', top: '0', width: `${W}px`, height: `${H}px`, background: th.bg, overflow: 'hidden', fontFamily: FONT }, box)
    el.className = 'mg-chat'
    const barH = Math.round(fs * 2.6)
    const bar = div({ position: 'absolute', left: '0', right: '0', top: `${topPad}px`, height: `${barH}px`, background: th.bar, color: th.barText, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: `${fs * 1.05}px`, fontWeight: '700', zIndex: '3', borderBottom: '1px solid rgba(0,0,0,.08)' }, el, `<span style="position:absolute;left:${fs * 0.8}px;font-size:${fs * 1.5}px;font-weight:400">‹</span>${esc(o.title)}<span style="position:absolute;right:${fs * 0.9}px;font-weight:900;letter-spacing:2px">···</span>`)
    const inputH = o.input ? Math.round(fs * 2.9) : 0
    if (o.input) div({ position: 'absolute', left: '0', right: '0', bottom: '0', height: `${inputH}px`, background: th.bar, borderTop: '1px solid rgba(0,0,0,.08)', zIndex: '3', display: 'flex', alignItems: 'center', padding: `0 ${fs * 0.6}px`, gap: `${fs * 0.5}px`, boxSizing: 'border-box' }, el, `<i style="width:${fs * 1.4}px;height:${fs * 1.4}px;border-radius:50%;border:2px solid ${th.name};display:block;flex:none"></i><div style="flex:1;height:${fs * 1.8}px;border-radius:${fs * 0.3}px;background:${o.theme === 'dark' ? '#262a33' : '#fff'}"></div><i style="width:${fs * 1.4}px;height:${fs * 1.4}px;border-radius:50%;border:2px solid ${th.name};display:block;flex:none"></i>`)
    const viewTop = topPad + barH
    const viewH = H - viewTop - inputH
    const view = div({ position: 'absolute', left: '0', right: '0', top: `${viewTop}px`, height: `${viewH}px`, overflow: 'hidden' }, el)
    const list = div({ position: 'absolute', left: '0', right: '0', top: '0', padding: `${fs * 0.8}px ${fs * 0.7}px`, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: `${fs * 0.9}px` }, view)
    const items = []
    let scrollAt = 0
    const avatarBox = (who, avatar, name) => {
      const size = fs * 2.3
      const bg = who === 'me' ? th.avatarMe : th.avatarThem
      const a = div({ width: `${size}px`, height: `${size}px`, flex: 'none', borderRadius: th.square ? `${fs * 0.3}px` : '50%', background: bg, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '800', fontSize: `${fs * 0.95}px`, overflow: 'hidden' })
      if (avatar && /^(kb-|data:|https?:|blob:)/.test(avatar)) a.innerHTML = `<img src="${esc(avatar)}" style="width:100%;height:100%;object-fit:cover">`
      else a.textContent = avatar || (name ? [...name][0] : who === 'me' ? '我' : 'Ta')
      return a
    }
    const row = (who, name, avatar) => {
      const r = div({ display: 'flex', flexDirection: who === 'me' ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: `${fs * 0.5}px` }, list)
      if (!th.noAvatar) r.appendChild(avatarBox(who, avatar, name))
      const col = div({ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: who === 'me' ? 'flex-end' : 'flex-start', maxWidth: '72%' }, r)
      if (name && who !== 'me') div({ fontSize: `${fs * 0.7}px`, color: th.name, margin: `0 0 ${fs * 0.2}px 2px` }, col).textContent = name
      return { r, col }
    }
    const bubbleCss = (who) => ({ position: 'relative', background: who === 'me' ? th.me : th.them, color: who === 'me' ? th.meText : th.themText, fontSize: `${fs}px`, lineHeight: '1.45', padding: `${fs * 0.5}px ${fs * 0.7}px`, borderRadius: `${th.radius}px`, wordBreak: 'break-word', whiteSpace: 'pre-wrap' })
    const tailHtml = (who) => (th.tail ? `<i style="position:absolute;top:${fs * 0.75}px;${who === 'me' ? 'right' : 'left'}:${-fs * 0.36}px;width:0;height:0;border:${fs * 0.4}px solid transparent;border-${who === 'me' ? 'left' : 'right'}-color:${who === 'me' ? th.me : th.them};border-${who === 'me' ? 'right' : 'left'}-width:0"></i>` : '')
    /** 让最新的一条露出来：按排好的布局算出每条出现时列表要往上挪多少 */
    const scrollTo = (tl, node, at) => {
      const bottom = node.offsetTop + node.offsetHeight + fs * 0.8
      const shift = Math.max(0, bottom - viewH)
      if (shift > scrollAt) {
        tl.to(list, { y: -shift, duration: 0.35, ease: 'power2.out', immediateRender: false }, at)
        scrollAt = shift
      }
    }
    const api = {
      el,
      view,
      list,
      msg(tl, m) {
        const q = Object.assign({ from: 'them', text: '', name: null, avatar: null, at: 0, typing: 0 }, m)
        const who = q.from === 'me' ? 'me' : 'them'
        const { r, col } = row(who, q.name, q.avatar)
        const b = div(bubbleCss(who), col)
        b.innerHTML = esc(q.text) + tailHtml(who)
        items.push(r)
        const origin = who === 'me' ? '100% 100%' : '0% 100%'
        if (q.typing > 0 && who !== 'me') {
          // 「正在输入」：头像先出来，气泡位置上是三个跳动的点，到点换成真正的消息
          const t0 = Math.max(0, q.at - q.typing)
          const dots = div(Object.assign(bubbleCss(who), { position: 'absolute', left: '0', display: 'flex', gap: `${fs * 0.25}px`, alignItems: 'center', height: `${fs * 1.45}px`, boxSizing: 'content-box' }), col)
          dots.innerHTML = [0, 1, 2].map(() => `<i style="width:${fs * 0.4}px;height:${fs * 0.4}px;border-radius:50%;background:${th.name};display:block"></i>`).join('') + tailHtml(who)
          dots.style.top = `${q.name ? fs * 0.7 * 1.5 + fs * 0.2 : 0}px`
          pop(tl, r, t0, { origin })
          b.style.opacity = '0'
          const ds = dots.querySelectorAll('i')
          const reps = Math.max(1, Math.floor((q.at - t0) / 0.36)) * 2 - 1
          ds.forEach((d, i) => tl.to(d, { y: -fs * 0.25, duration: 0.18, ease: 'sine.inOut', yoyo: true, repeat: reps, immediateRender: false }, t0 + 0.1 + i * 0.12))
          tl.to(dots, { opacity: 0, duration: 0.08, immediateRender: false }, q.at)
          tl.fromTo(b, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(1.8)', immediateRender: false, transformOrigin: origin }, q.at)
          scrollTo(tl, r, t0)
          return q.at + 0.4
        }
        pop(tl, r, q.at, { origin })
        scrollTo(tl, r, q.at)
        return q.at + 0.4
      },
      time(tl, text, topts) {
        const q = Object.assign({ at: 0 }, topts)
        const t = div({ alignSelf: 'center', fontSize: `${fs * 0.68}px`, color: th.name, padding: `${fs * 0.1}px ${fs * 0.5}px`, borderRadius: `${fs * 0.3}px`, background: o.theme === 'wechat' ? 'rgba(0,0,0,.04)' : 'transparent' }, list)
        t.textContent = text
        t.style.opacity = '0'
        tl.to(t, { opacity: 1, duration: 0.3, immediateRender: false }, q.at)
        scrollTo(tl, t, q.at)
        return q.at + 0.3
      },
      image(tl, m) {
        const q = Object.assign({ from: 'them', src: '', at: 0, width: W * 0.45, name: null, avatar: null }, m)
        const who = q.from === 'me' ? 'me' : 'them'
        const { r, col } = row(who, q.name, q.avatar)
        div({ width: `${q.width}px`, borderRadius: `${fs * 0.4}px`, overflow: 'hidden', lineHeight: '0' }, col, `<img src="${esc(q.src)}" style="width:100%">`)
        pop(tl, r, q.at, { origin: who === 'me' ? '100% 100%' : '0% 100%' })
        scrollTo(tl, r, q.at)
        return q.at + 0.4
      }
    }
    return api
  }

  // ── 打字 / 计数 ────────────────────────────────────────────────────
  function type(tl, target, text, opts) {
    const o = Object.assign({ at: 0, cps: 14, caret: true, caretColor: 'currentColor', hold: true }, opts)
    const node = $(target)
    const chars = [...String(text)]
    const span = document.createElement('span')
    node.textContent = ''
    node.appendChild(span)
    let caret = null
    if (o.caret) {
      caret = document.createElement('span')
      Object.assign(caret.style, { display: 'inline-block', width: '0.08em', height: '1.05em', background: o.caretColor, marginLeft: '0.04em', verticalAlign: '-0.12em', opacity: '0' })
      node.appendChild(caret)
    }
    const dur = chars.length / o.cps
    const proxy = { n: 0 }
    tl.to(proxy, {
      n: chars.length,
      duration: dur,
      ease: 'none',
      immediateRender: false,
      onUpdate: () => {
        span.textContent = chars.slice(0, Math.floor(proxy.n + 1e-6)).join('')
      }
    }, o.at)
    if (caret) {
      // 光标：打字时常亮，停下后一闪一闪（按时间算）
      const start = o.at
      const end = o.at + dur
      MG.onRender((t) => {
        if (t < start - 0.25) return (caret.style.opacity = '0')
        const on = t <= end ? 1 : Math.floor((t - end) / 0.5) % 2 === 0 ? 1 : 0
        caret.style.opacity = String(o.hold || t <= end ? on : 0)
      })
    }
    return o.at + dur
  }
  const zhNum = (v, decimals) => {
    const a = Math.abs(v)
    if (a >= 1e8) return (v / 1e8).toFixed(Math.max(1, decimals)) + '亿'
    if (a >= 1e4) return (v / 1e4).toFixed(Math.max(1, decimals)) + '万'
    return v.toFixed(decimals)
  }
  function count(tl, target, from, to, opts) {
    const o = Object.assign({ at: 0, duration: 1.4, decimals: 0, prefix: '', suffix: '', zh: false, sep: true, ease: 'power2.out' }, opts)
    const node = $(target)
    const fmt = (v) => {
      if (o.zh) return o.prefix + zhNum(v, o.decimals) + o.suffix
      const s = o.sep ? Number(v.toFixed(o.decimals)).toLocaleString('zh-CN', { minimumFractionDigits: o.decimals, maximumFractionDigits: o.decimals }) : v.toFixed(o.decimals)
      return o.prefix + s + o.suffix
    }
    node.style.fontVariantNumeric = 'tabular-nums'
    node.textContent = fmt(from)
    const p = { v: from }
    tl.to(p, { v: to, duration: o.duration, ease: o.ease, immediateRender: false, onUpdate: () => (node.textContent = fmt(p.v)) }, o.at)
    return o.at + o.duration
  }

  // ── 代码 ───────────────────────────────────────────────────────────
  const CODE_THEME = {
    dark: { bg: '#1e222a', bar: '#252a33', text: '#d7dae0', num: '#5c6370', hl: 'rgba(97,175,239,.16)', hlBar: '#61afef', kw: '#c678dd', str: '#98c379', com: '#7f8896', numlit: '#d19a66', fn: '#61afef', type: '#e5c07b', attr: '#e06c75', builtin: '#56b6c2', meta: '#56b6c2' },
    light: { bg: '#fbfbfc', bar: '#eef0f3', text: '#24292f', num: '#a0a7b1', hl: 'rgba(9,105,218,.10)', hlBar: '#0969da', kw: '#cf222e', str: '#0a3069', com: '#6e7781', numlit: '#0550ae', fn: '#8250df', type: '#953800', attr: '#116329', builtin: '#0550ae', meta: '#0550ae' }
  }
  function codeCss(th, cls) {
    return `.${cls}{color:${th.text}}.${cls} .hljs-keyword,.${cls} .hljs-selector-tag,.${cls} .hljs-literal,.${cls} .hljs-doctag{color:${th.kw}}
.${cls} .hljs-string,.${cls} .hljs-regexp,.${cls} .hljs-addition,.${cls} .hljs-template-string{color:${th.str}}
.${cls} .hljs-comment,.${cls} .hljs-quote{color:${th.com};font-style:italic}.${cls} .hljs-number,.${cls} .hljs-symbol,.${cls} .hljs-bullet{color:${th.numlit}}
.${cls} .hljs-title,.${cls} .hljs-title.function_,.${cls} .hljs-section{color:${th.fn}}.${cls} .hljs-type,.${cls} .hljs-title.class_,.${cls} .hljs-class .hljs-title{color:${th.type}}
.${cls} .hljs-attr,.${cls} .hljs-attribute,.${cls} .hljs-variable,.${cls} .hljs-template-variable,.${cls} .hljs-tag,.${cls} .hljs-name,.${cls} .hljs-selector-id,.${cls} .hljs-selector-class{color:${th.attr}}
.${cls} .hljs-built_in,.${cls} .hljs-property{color:${th.builtin}}.${cls} .hljs-meta,.${cls} .hljs-params{color:${th.meta}}.${cls} .hljs-deletion{color:${th.attr}}`
  }
  /** 高亮后的 HTML 按行拆开（跨行的 span 在行尾关上、下一行重新打开） */
  function splitLines(html) {
    const lines = []
    let cur = ''
    const stack = []
    const re = /(<span[^>]*>)|(<\/span>)|(\n)|([^<\n]+|<)/g
    let m
    while ((m = re.exec(html))) {
      if (m[1]) {
        stack.push(m[1])
        cur += m[1]
      } else if (m[2]) {
        stack.pop()
        cur += m[2]
      } else if (m[3]) {
        cur += '</span>'.repeat(stack.length)
        lines.push(cur)
        cur = stack.join('')
      } else cur += m[4]
    }
    lines.push(cur)
    return lines
  }
  let codeSeq = 0
  function code(parent, source, opts) {
    const o = Object.assign({ width: 1100, language: null, theme: 'dark', fontSize: 28, lineNumbers: true, title: null, padding: 28 }, opts)
    const th = Object.assign({}, CODE_THEME[o.theme] || CODE_THEME.dark, o.colors)
    const src = String(source).replace(/\t/g, '  ').replace(/\s+$/, '')
    const rawLines = src.split('\n')
    let html
    if (window.hljs && o.language) {
      try {
        html = window.hljs.highlight(src, { language: o.language, ignoreIllegals: true }).value
      } catch (e) {
        html = esc(src)
      }
    } else if (window.hljs && o.language !== false) {
      html = window.hljs.highlightAuto(src).value
    } else html = esc(src)
    const lines = splitLines(html)
    const cls = `mgcode${++codeSeq}`
    const style = document.createElement('style')
    style.textContent = codeCss(th, cls)
    document.head.appendChild(style)
    const el = div(Object.assign(place(o), { width: `${o.width}px`, borderRadius: '16px', overflow: 'hidden', background: th.bg, boxShadow: '0 24px 70px rgba(0,0,0,.35)', fontFamily: MONO }), host(parent))
    el.className = `mg-code ${cls}`
    if (o.title !== null && o.title !== false) {
      div({ height: `${o.fontSize * 1.9}px`, background: th.bar, display: 'flex', alignItems: 'center', padding: `0 ${o.fontSize * 0.8}px`, gap: `${o.fontSize * 0.35}px`, color: th.num, fontSize: `${o.fontSize * 0.72}px`, fontFamily: FONT }, el, `${['#ff5f57', '#febc2e', '#28c840'].map((c) => `<i style="width:${o.fontSize * 0.5}px;height:${o.fontSize * 0.5}px;border-radius:50%;background:${c};display:block"></i>`).join('')}<span style="margin-left:${o.fontSize * 0.5}px">${esc(o.title || '')}</span>`)
    }
    const body = div({ position: 'relative', padding: `${o.padding}px 0`, fontSize: `${o.fontSize}px`, lineHeight: '1.55' }, el)
    const gutter = o.lineNumbers ? String(rawLines.length).length + 2 : 1
    const rows = lines.map((ln, i) => {
      const r = div({ position: 'relative', display: 'flex', whiteSpace: 'pre', padding: `0 ${o.padding}px 0 0` }, body)
      const hl = div({ position: 'absolute', left: '0', right: '0', top: '0', bottom: '0', background: th.hl, opacity: '0', borderLeft: `5px solid ${th.hlBar}` }, r)
      const num = div({ width: `${gutter}ch`, flex: 'none', textAlign: 'right', paddingRight: '1.2ch', color: th.num, userSelect: 'none', position: 'relative' }, r, o.lineNumbers ? String(i + 1) : '')
      const txt = div({ position: 'relative', whiteSpace: 'pre' }, r, ln || ' ')
      return { r, hl, num, txt, len: [...rawLines[i]].length }
    })
    const caret = div({ position: 'absolute', width: '0.12em', height: '1.2em', background: th.hlBar, opacity: '0', left: '0', top: '0' }, body)
    return {
      el,
      lines: rows,
      /** 逐字打出来（等宽字体：按列数裁每一行） */
      type(tl, topts) {
        const q = Object.assign({ at: 0, cps: 28, lineDelay: 0.12 }, topts)
        let t = 0
        const sched = rows.map((row) => {
          const s = t
          const d = row.len / q.cps
          t += d + q.lineDelay
          return { s, d }
        })
        rows.forEach((row) => {
          row.txt.style.clipPath = 'inset(0 100% 0 0)'
          row.num.style.opacity = '0'
        })
        const total = t
        const proxy = { t: 0 }
        tl.to(proxy, {
          t: total,
          duration: total,
          ease: 'none',
          immediateRender: false,
          onUpdate: () => {
            let active = null
            rows.forEach((row, i) => {
              const sc = sched[i]
              const k = sc.d > 0 ? clamp01((proxy.t - sc.s) / sc.d) : proxy.t >= sc.s ? 1 : 0
              const n = Math.floor(k * row.len + 1e-6)
              row.num.style.opacity = proxy.t >= sc.s ? '1' : '0'
              row.txt.style.clipPath = k >= 1 ? 'none' : `inset(-2px calc(100% - ${n}ch) -2px 0)`
              if (proxy.t >= sc.s) active = { row, n: k >= 1 ? row.len : n }
            })
            if (active) {
              caret.style.opacity = proxy.t < total ? '1' : '0'
              caret.style.left = `calc(${gutter + 1.2}ch + ${active.n}ch)`
              caret.style.top = `${active.row.r.offsetTop + 2}px`
            }
          }
        }, q.at)
        return q.at + total
      },
      highlight(tl, nums, hopts) {
        const q = Object.assign({ at: 0, duration: 0.35, dim: 0.35 }, hopts)
        const set = new Set(nums)
        rows.forEach((row, i) => {
          const on = set.has(i + 1)
          tl.to(row.hl, { opacity: on ? 1 : 0, duration: q.duration, immediateRender: false }, q.at)
          tl.to([row.txt, row.num], { opacity: on ? 1 : q.dim, duration: q.duration, immediateRender: false }, q.at)
        })
        return q.at + q.duration
      },
      clear(tl, copts) {
        const q = Object.assign({ at: 0, duration: 0.3 }, copts)
        rows.forEach((row) => {
          tl.to(row.hl, { opacity: 0, duration: q.duration, immediateRender: false }, q.at)
          tl.to([row.txt, row.num], { opacity: 1, duration: q.duration, immediateRender: false }, q.at)
        })
        return q.at + q.duration
      }
    }
  }

  // ── 鼠标 ───────────────────────────────────────────────────────────
  const CURSOR = {
    arrow: '<svg width="38" height="50" viewBox="0 0 38 50"><path d="M3 2 L3 40 L12.5 31 L19 46 L25.5 43 L19 28.5 L32 28.5 Z" fill="#111" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>',
    hand: '<svg width="44" height="50" viewBox="0 0 44 50"><path d="M15 26 V7 a4 4 0 0 1 8 0 V21 V17 a4 4 0 0 1 8 0 V22 V19 a4 4 0 0 1 8 0 V32 c0 9 -6 16 -15 16 h-2 c-6 0 -10 -3 -13 -8 L3 30 a4 4 0 0 1 6.5 -4.6 Z" fill="#fff" stroke="#111" stroke-width="3" stroke-linejoin="round"/></svg>'
  }
  function cursor(parent, opts) {
    const o = Object.assign({ x: 960, y: 540, type: 'arrow', scale: 1, ripple: 'rgba(79,195,247,.55)', z: 80 }, opts)
    const el = div({ position: 'absolute', left: '0', top: '0', width: '0', height: '0', zIndex: String(o.z), pointerEvents: 'none' }, host(parent))
    el.className = 'mg-cursor'
    const tipX = o.type === 'hand' ? 19 : 3
    const tipY = o.type === 'hand' ? 3 : 2
    const art = div({ position: 'absolute', left: `${-tipX * o.scale}px`, top: `${-tipY * o.scale}px`, transform: `scale(${o.scale})`, transformOrigin: `${tipX}px ${tipY}px`, filter: 'drop-shadow(0 4px 6px rgba(0,0,0,.35))' }, el, CURSOR[o.type] || CURSOR.arrow)
    const state = { x: o.x, y: o.y }
    G().set(el, { x: o.x, y: o.y })
    return {
      el,
      move(tl, x, y, mopts) {
        const q = Object.assign({ at: 0, duration: 0.8, ease: 'power2.inOut', curve: 0.18 }, mopts)
        const x0 = state.x
        const y0 = state.y
        state.x = x
        state.y = y
        const p = { k: 0 }
        // 走一条略弯的弧线（人手移动鼠标不是直线）
        const cx = (x0 + x) / 2 - (y - y0) * q.curve
        const cy = (y0 + y) / 2 + (x - x0) * q.curve
        tl.to(p, {
          k: 1,
          duration: q.duration,
          ease: q.ease,
          immediateRender: false,
          onUpdate: () => {
            const k = p.k
            const bx = (1 - k) * (1 - k) * x0 + 2 * (1 - k) * k * cx + k * k * x
            const by = (1 - k) * (1 - k) * y0 + 2 * (1 - k) * k * cy + k * k * y
            G().set(el, { x: bx, y: by })
          }
        }, q.at)
        return q.at + q.duration
      },
      click(tl, copts) {
        const q = Object.assign({ at: 0, color: o.ripple, size: 90 }, copts)
        const rp = div({ position: 'absolute', left: `${-q.size / 2}px`, top: `${-q.size / 2}px`, width: `${q.size}px`, height: `${q.size}px`, borderRadius: '50%', border: `4px solid ${q.color}`, background: q.color.replace(/[\d.]+\)$/, '0.18)'), boxSizing: 'border-box', opacity: '0' }, el)
        el.insertBefore(rp, art)
        tl.to(art, { scale: o.scale * 0.82, duration: 0.08, yoyo: true, repeat: 1, ease: 'power1.inOut', immediateRender: false }, q.at)
        tl.fromTo(rp, { scale: 0.2, opacity: 1 }, { scale: 1.3, opacity: 0, duration: 0.55, ease: 'power2.out', immediateRender: false }, q.at + 0.05)
        return q.at + 0.6
      },
      drag(tl, x, y, dopts) {
        const q = Object.assign({ at: 0, duration: 0.9 }, dopts)
        tl.to(art, { scale: o.scale * 0.88, duration: 0.1, immediateRender: false }, q.at)
        this.move(tl, x, y, { at: q.at + 0.1, duration: q.duration, curve: 0.05 })
        tl.to(art, { scale: o.scale, duration: 0.1, immediateRender: false }, q.at + q.duration + 0.1)
        return q.at + q.duration + 0.2
      }
    }
  }

  // ── 通知 / 搜索 / 弹幕 / 进度 / 按钮 ────────────────────────────────
  function notify(parent, opts) {
    const o = Object.assign({ app: '消息', title: '', text: '', icon: '💬', iconBg: '#07c160', time: '现在', width: null, top: 18, theme: 'light' }, opts)
    const box = host(parent)
    const W = o.width || Math.min(box.clientWidth ? box.clientWidth - 30 : 760, 760)
    const dark = o.theme === 'dark'
    const el = div({ position: 'absolute', left: '50%', top: `${o.top}px`, width: `${W}px`, marginLeft: `${-W / 2}px`, borderRadius: `${W * 0.06}px`, background: dark ? 'rgba(40,42,48,.88)' : 'rgba(250,250,252,.92)', backdropFilter: 'blur(18px)', boxShadow: '0 16px 40px rgba(0,0,0,.25)', padding: `${W * 0.035}px ${W * 0.04}px`, boxSizing: 'border-box', display: 'flex', gap: `${W * 0.03}px`, alignItems: 'center', fontFamily: FONT, color: dark ? '#f2f2f2' : '#111', zIndex: '20', opacity: '0' }, box)
    const s = W / 400
    el.innerHTML = `<div style="width:${38 * s}px;height:${38 * s}px;border-radius:${9 * s}px;background:${o.iconBg};flex:none;display:flex;align-items:center;justify-content:center;font-size:${22 * s}px">${o.icon}</div>
      <div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;font-size:${12 * s}px;opacity:.6"><span>${esc(o.app)}</span><span>${esc(o.time)}</span></div>
      <div style="font-size:${14.5 * s}px;font-weight:700;margin-top:${2 * s}px">${esc(o.title)}</div><div style="font-size:${14 * s}px;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(o.text)}</div></div>`
    return {
      el,
      show(tl, sopts) {
        const q = Object.assign({ at: 0, duration: 2.4 }, sopts)
        tl.fromTo(el, { y: -140, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'back.out(1.4)', immediateRender: false }, q.at)
        if (q.duration > 0) tl.to(el, { y: -140, opacity: 0, duration: 0.35, ease: 'power2.in', immediateRender: false }, q.at + q.duration)
        return q.at + q.duration + 0.35
      }
    }
  }
  function search(parent, opts) {
    const o = Object.assign({ x: 460, y: 300, width: 1000, query: '', placeholder: '搜索', results: [], fontSize: 34, theme: 'light', accent: '#4e6ef2' }, opts)
    const dark = o.theme === 'dark'
    const el = div(Object.assign(place(o), { width: `${o.width}px`, fontFamily: FONT }), host(parent))
    el.className = 'mg-search'
    const boxEl = div({ height: `${o.fontSize * 2.1}px`, borderRadius: `${o.fontSize * 1.05}px`, border: `3px solid ${o.accent}`, background: dark ? '#1f2229' : '#fff', display: 'flex', alignItems: 'center', padding: `0 ${o.fontSize * 0.8}px`, gap: `${o.fontSize * 0.5}px`, boxShadow: '0 10px 30px rgba(0,0,0,.12)', fontSize: `${o.fontSize}px`, color: dark ? '#eee' : '#222' }, el)
    boxEl.innerHTML = `<svg width="${o.fontSize}" height="${o.fontSize}" viewBox="0 0 24 24" fill="none" stroke="${o.accent}" stroke-width="2.6" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 L21 21"/></svg>`
    const input = div({ flex: '1', whiteSpace: 'nowrap', overflow: 'hidden' }, boxEl)
    const ph = div({ position: 'absolute', opacity: '0.4' }, input, esc(o.placeholder))
    const typed = div({ display: 'inline' }, input)
    const btn = div({ background: o.accent, color: '#fff', borderRadius: `${o.fontSize}px`, padding: `${o.fontSize * 0.25}px ${o.fontSize * 0.8}px`, fontSize: `${o.fontSize * 0.8}px`, fontWeight: '700' }, boxEl, '搜索')
    const res = o.results.map((r) => {
      const d = div({ marginTop: `${o.fontSize * 0.5}px`, padding: `${o.fontSize * 0.5}px ${o.fontSize * 0.8}px`, borderRadius: `${o.fontSize * 0.4}px`, background: dark ? '#1f2229' : '#fff', boxShadow: '0 6px 18px rgba(0,0,0,.08)', fontSize: `${o.fontSize * 0.8}px`, color: dark ? '#ddd' : '#333', opacity: '0' }, el)
      d.innerHTML = typeof r === 'string' ? esc(r) : `<div style="color:${o.accent};font-weight:700">${esc(r.title)}</div><div style="opacity:.7;font-size:.85em;margin-top:.2em">${esc(r.text || '')}</div>`
      return d
    })
    return {
      el,
      run(tl, ropts) {
        const q = Object.assign({ at: 0, cps: 10 }, ropts)
        tl.to(ph, { opacity: 0, duration: 0.1, immediateRender: false }, q.at)
        const end = type(tl, typed, o.query, { at: q.at, cps: q.cps, caretColor: o.accent, hold: false })
        tl.to(btn, { scale: 0.9, duration: 0.08, yoyo: true, repeat: 1, immediateRender: false }, end + 0.15)
        res.forEach((d, i) => tl.fromTo(d, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power3.out', immediateRender: false }, end + 0.4 + i * 0.12))
        return end + 0.4 + res.length * 0.12 + 0.35
      }
    }
  }
  function danmaku(parent, items, opts) {
    const o = Object.assign({ at: 0, duration: 6, rows: 5, top: 60, height: null, fontSize: 40, speed: 260, colors: ['#ffffff', '#ffffff', '#ffffff', '#ffd23a', '#7bd88f', '#4fc3f7', '#ff8fa3'], stroke: true, seed: 5 }, opts)
    const box = host(parent)
    const W = (window.MG && MG.config.width) || 1920
    const rowH = o.fontSize * 1.5
    const layer = div({ position: 'absolute', left: '0', top: `${o.top}px`, width: `${W}px`, height: `${o.height || o.rows * rowH}px`, overflow: 'hidden', pointerEvents: 'none', zIndex: '30', fontFamily: FONT }, box)
    layer.className = 'mg-danmaku'
    const rnd = MG.random(o.seed)
    const n = items.length
    const rowFree = new Array(o.rows).fill(o.at)
    const plan = []
    items.forEach((it, i) => {
      const text = typeof it === 'string' ? it : it.text
      const color = (typeof it === 'object' && it.color) || o.colors[Math.floor(rnd() * o.colors.length)]
      const d = div({ position: 'absolute', left: '0', whiteSpace: 'nowrap', fontSize: `${o.fontSize}px`, fontWeight: '800', color, textShadow: o.stroke ? '0 0 3px #000, 0 0 3px #000, 0 2px 4px rgba(0,0,0,.6)' : 'none' }, layer)
      d.textContent = text
      const w = d.offsetWidth || text.length * o.fontSize
      // 找最早空出来的一行
      let r = 0
      for (let k = 1; k < o.rows; k++) if (rowFree[k] < rowFree[r]) r = k
      const start = Math.max(rowFree[r], o.at + (typeof it === 'object' && it.at !== undefined ? it.at : (i / n) * o.duration * 0.7))
      const travel = (W + w) / o.speed
      rowFree[r] = start + (w + o.fontSize * 2) / o.speed
      d.style.top = `${r * rowH}px`
      d.style.transform = `translateX(${W}px)`
      plan.push({ d, start, travel, w })
    })
    // 按时间直接算位置（不进 GSAP 时间线：弹幕飘出画面要好几秒，算进去会让「动画总长」虚高）
    MG.onRender((t) => {
      for (const p of plan) {
        const k = (t - p.start) / p.travel
        if (k < 0 || k > 1) {
          p.d.style.visibility = 'hidden'
          continue
        }
        p.d.style.visibility = ''
        p.d.style.transform = `translateX(${(W - k * (W + p.w + 20)).toFixed(1)}px)`
      }
    })
    return { el: layer }
  }
  function progress(parent, opts) {
    const o = Object.assign({ x: 560, y: 520, width: 800, height: 26, label: '', color: '#4fc3f7', track: 'rgba(255,255,255,.12)', fontSize: 30, text: '#ffffff' }, opts)
    const el = div(Object.assign(place(o), { width: `${o.width}px`, fontFamily: FONT, color: o.text }), host(parent))
    const head = div({ display: 'flex', justifyContent: 'space-between', fontSize: `${o.fontSize}px`, fontWeight: '700', marginBottom: `${o.fontSize * 0.35}px` }, el)
    head.innerHTML = `<span>${esc(o.label)}</span>`
    const pct = div({ fontVariantNumeric: 'tabular-nums' }, head, '0%')
    const track = div({ height: `${o.height}px`, borderRadius: `${o.height}px`, background: o.track, overflow: 'hidden' }, el)
    const bar = div({ height: '100%', width: '0%', borderRadius: `${o.height}px`, background: o.color, boxShadow: `0 0 18px ${o.color}` }, track)
    let cur = 0
    return {
      el,
      to(tl, v, topts) {
        const q = Object.assign({ at: 0, duration: 1.2, ease: 'power2.inOut' }, topts)
        const p = { v: cur }
        const from = cur
        cur = v
        tl.fromTo(p, { v: from }, { v, duration: q.duration, ease: q.ease, immediateRender: false, onUpdate: () => ((bar.style.width = `${(p.v * 100).toFixed(2)}%`), (pct.textContent = `${Math.round(p.v * 100)}%`)) }, q.at)
        return q.at + q.duration
      }
    }
  }
  function button(parent, opts) {
    const o = Object.assign({ x: 860, y: 600, text: '按钮', color: '#4e6ef2', fontSize: 34, textColor: '#fff' }, opts)
    const el = div(Object.assign(place(o), { background: o.color, color: o.textColor, fontFamily: FONT, fontSize: `${o.fontSize}px`, fontWeight: '800', padding: `${o.fontSize * 0.5}px ${o.fontSize * 1.2}px`, borderRadius: `${o.fontSize * 0.5}px`, boxShadow: `0 10px 26px ${o.color}66` }), host(parent), esc(o.text))
    return {
      el,
      press(tl, popts) {
        const q = Object.assign({ at: 0 }, popts)
        tl.to(el, { scale: 0.92, duration: 0.08, yoyo: true, repeat: 1, ease: 'power1.inOut', immediateRender: false }, q.at)
        return q.at + 0.16
      }
    }
  }

  K.ui = { phone, browser, window: windowFrame, chat, type, count, code, cursor, notify, search, danmaku, progress, button, splitLines }
})()
