/**
 * 剪辑高手9527 · MG 场景运行时（注入到每个场景页面 <head> 的最前面，早于任何作者脚本）。
 *
 * 目标：同一份场景代码，第 N 帧永远画成同一个样子，和机器快慢、截图耗时无关。
 *
 * 做法：接管页面里所有「时间来源」，换成由宿主逐帧推进的虚拟时钟：
 * - performance.now / Date.now / new Date() → 虚拟时间（Date 固定从 2026-01-01 起算）
 * - requestAnimationFrame → 虚拟帧：宿主每推进一帧，排队的回调执行一次（GSAP / anime / three / ECharts 的内部循环都靠它）
 * - setTimeout / setInterval / requestIdleCallback → 虚拟定时器，按虚拟时间触发
 * - Math.random → 带种子的 mulberry32（同一个种子，同一串随机数）
 * - CSS 动画 / 过渡 / WAAPI → 每帧把 currentTime 写成虚拟时间并暂停（它们跑在浏览器自己的时钟上，不接管就会乱）
 * - SVG SMIL → setCurrentTime；<video> → currentTime 对齐并等 seeked；Lottie → goToAndStop
 *
 * 宿主协议（window.__mg）：先 await __mg.ready()，然后按帧号**递增**调用 await __mg.seek(frame)，每次之后截图。
 * 往回跳不支持（模拟类动画带状态，倒回去算不出来）——宿主每次新请求都重新加载页面，从 0 帧开始推。
 *
 * 作者 API（window.MG）：MG.config / MG.params / MG.asset(名字) / MG.time / MG.frame / MG.add(动画) / MG.onFrame(fn) / MG.onRender(fn) / MG.delay(promise) / MG.random(seed) / MG.progress(a, b) / MG.warn(提醒)
 * 声音（页面里不发声，只记下来，渲染完由程序合成进视频）：MG.sfx(音效id, { at, gain, pan, pitch, dur, align }) / MG.music({ style, bpm, chords… }) / MG.beat(n) / MG.bar(n)
 * 高层工具包（kb-mg://lib/mg/kit/*.js）挂在 window.MGKit 上：geo 地图 / draw 手绘 / stickman 火柴人 / math 数学 / diagram 图解 / ui 界面演示 / collage 纸拼贴 / finance 财经行情；globe3d 三维地球、product3d 三维产品展示是 ES 模块
 */
; (() => {
  'use strict'
  if (window.__mg) return
  const CFG = window.__MG_CONFIG__ || {}
  const FPS = Number(CFG.fps) > 0 ? Number(CFG.fps) : 30
  const DURATION = Number(CFG.duration) > 0 ? Number(CFG.duration) : 5
  const BASE_EPOCH = Date.UTC(2026, 0, 1, 0, 0, 0)

  const native = {
    Date: window.Date,
    setTimeout: window.setTimeout.bind(window),
    clearTimeout: window.clearTimeout.bind(window),
    raf: window.requestAnimationFrame.bind(window)
  }

  /** 虚拟时间（秒） */
  let T = 0
  let frameNo = -1
  const errors = []
  const warnings = []
  const MAX_ERRORS = 40

  /** 警告去重、限量（循环里反复触发的同一条只记一次） */
  function warn(message) {
    const text = String(message)
    if (warnings.length >= MAX_ERRORS || warnings.includes(text)) return
    warnings.push(text)
  }

  function report(kind, err, where) {
    if (errors.length >= MAX_ERRORS) return
    const message = err && err.message ? String(err.message) : String(err)
    const stack = err && err.stack ? String(err.stack).split('\n').slice(0, 4).join('\n') : ''
    errors.push({ kind, message: message.slice(0, 400), where: where || '', stack: stack.slice(0, 600), t: Number(T.toFixed(3)) })
  }

  // ── 确定性随机 ──────────────────────────────────────────────────────
  function mulberry32(seed) {
    let a = seed >>> 0
    return function random() {
      a = (a + 0x6d2b79f5) | 0
      let t = Math.imul(a ^ (a >>> 15), 1 | a)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
  }
  const seed0 = Number.isFinite(Number(CFG.seed)) ? Number(CFG.seed) : 20260927
  Math.random = mulberry32(seed0)

  // ── 时间来源 ────────────────────────────────────────────────────────
  const nowMs = () => T * 1000
  try {
    Object.defineProperty(performance, 'now', { configurable: true, writable: true, value: nowMs })
  } catch (e) {
    report('runtime', e, 'performance.now')
  }
  function VDate(...args) {
    if (!new.target) return new native.Date(BASE_EPOCH + nowMs()).toString()
    if (args.length === 0) return new native.Date(BASE_EPOCH + nowMs())
    return new native.Date(...args)
  }
  VDate.prototype = native.Date.prototype
  VDate.now = () => BASE_EPOCH + nowMs()
  VDate.parse = native.Date.parse
  VDate.UTC = native.Date.UTC
  window.Date = VDate

  // ── 虚拟帧（rAF） ──────────────────────────────────────────────────
  let rafSeq = 0
  const rafQueue = new Map()
  window.requestAnimationFrame = (cb) => {
    rafSeq += 1
    rafQueue.set(rafSeq, cb)
    return rafSeq
  }
  window.cancelAnimationFrame = (id) => {
    rafQueue.delete(id)
  }

  // ── 虚拟定时器 ─────────────────────────────────────────────────────
  const TIMER_BASE = 1e9
  let timerSeq = TIMER_BASE
  const timers = new Map()
  function addTimer(fn, ms, args, every) {
    timerSeq += 1
    const delay = Math.max(0, Number(ms) || 0)
    timers.set(timerSeq, { id: timerSeq, at: nowMs() + delay, fn, args, every: every ? Math.max(1, delay) : null })
    return timerSeq
  }
  window.setTimeout = (fn, ms, ...args) => (typeof fn === 'function' ? addTimer(fn, ms, args, false) : 0)
  window.setInterval = (fn, ms, ...args) => (typeof fn === 'function' ? addTimer(fn, ms, args, true) : 0)
  window.clearTimeout = window.clearInterval = (id) => {
    timers.delete(id)
  }
  window.requestIdleCallback = (cb) => addTimer(() => cb({ didTimeout: false, timeRemaining: () => 12 }), 0, [], false)
  window.cancelIdleCallback = (id) => timers.delete(id)

  function fireTimers() {
    const now = nowMs() + 1e-6
    for (let guard = 0; guard < 20000; guard += 1) {
      let next = null
      for (const tm of timers.values()) {
        if (tm.at <= now && (!next || tm.at < next.at || (tm.at === next.at && tm.id < next.id))) next = tm
      }
      if (!next) return
      if (next.every != null) next.at += next.every
      else timers.delete(next.id)
      try {
        next.fn(...(next.args || []))
      } catch (e) {
        report('timer', e)
      }
    }
    warn('定时器在同一帧里触发了 20000 次以上，已截断（是不是 setInterval(fn, 0)？）')
  }

  function runRaf() {
    if (!rafQueue.size) return
    const list = [...rafQueue.values()]
    rafQueue.clear()
    const ts = nowMs()
    for (const cb of list) {
      try {
        cb(ts)
      } catch (e) {
        report('raf', e)
      }
    }
  }

  // ── 作者 API ───────────────────────────────────────────────────────
  const seekables = []
  const frameFns = []
  const renderFns = []
  const delays = []
  /** MG.add 注册的 GSAP 时间线（读动画事件用） */
  const gsapRoots = []

  function toSeekable(x) {
    if (!x) return null
    if (typeof x === 'function') return x
    // GSAP 时间线 / 补间：暂停后按总时间往前推，事件照常触发（onStart / onComplete / tl.call 都能用）。
    // 第一次对齐前先静默地往前挪 1ms 再回到 0：暂停的时间线里 0 秒处的 set / 零时长补间不会自己渲染，
    // 不挪一下第 0 帧会少掉它们。之后只往前走（宿主保证帧号递增），不再来回挪——来回挪会把回调吞掉。
    if (typeof x.totalTime === 'function' && typeof x.pause === 'function') {
      try {
        x.pause()
      } catch (e) {
        report('gsap', e)
      }
      let primed = false
      return (t) => {
        if (!primed) {
          primed = true
          x.totalTime(0.001, true)
          x.totalTime(0, true)
        }
        if (t !== x.totalTime()) x.totalTime(t, false)
      }
    }
    // Lottie
    if (typeof x.goToAndStop === 'function') return (t) => x.goToAndStop(t * 1000, false)
    // anime.js v4
    if (typeof x.seek === 'function') {
      try {
        if (typeof x.pause === 'function') x.pause()
      } catch (e) {
        report('anime', e)
      }
      return (t) => x.seek(t * 1000)
    }
    return null
  }

  const PARAMS = CFG.params && typeof CFG.params === 'object' ? CFG.params : {}
  const ASSETS = PARAMS.__assets && typeof PARAMS.__assets === 'object' ? PARAMS.__assets : {}

  // ── 声音 ───────────────────────────────────────────────────────────
  // 页面里**不发声**：这里只记下「什么时候响什么」。整段渲染完，程序用自研音效引擎合成音效、
  // 用钢琴卷帘的引擎编配乐，混好后放进视频——声音和画面出自同一份代码，时间天然对齐。
  const MAX_CUES = 400
  const soundCues = []
  let musicSpec = null
  /** 配乐风格 → 速度（主进程从 shared/mgMusicStyles.ts 传进来；匹配规则和那边的 matchMusicStyle 一致） */
  const STYLES = Array.isArray(CFG.music) ? CFG.music : []
  const normText = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, '')
  function musicStyleOf(text) {
    const q = normText(text)
    if (!q) return null
    return (
      STYLES.find((s) => s.id === q || (s.aliases || []).some((a) => normText(a) === q)) ||
      STYLES.find((s) => (s.aliases || []).some((a) => q.includes(normText(a)))) ||
      STYLES.find((s) => (s.aliases || []).some((a) => normText(a).includes(q))) ||
      null
    )
  }
  const round3 = (v) => Math.round(v * 1000) / 1000
  function soundNum(v, lo, hi) {
    if (v === undefined || v === null || v === '') return undefined
    const n = Number(v)
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : undefined
  }
  function tempo() {
    const bpm = musicSpec && musicSpec.bpm ? musicSpec.bpm : 120
    const from = musicSpec && Number.isFinite(musicSpec.from) ? musicSpec.from : 0
    return { bpm, from }
  }

  const MG = {
    config: Object.freeze({
      width: Number(CFG.width) || 1920,
      height: Number(CFG.height) || 1080,
      fps: FPS,
      duration: DURATION,
      seed: seed0,
      transparent: Boolean(CFG.transparent),
      params: PARAMS,
      /** 本机已安装的地图数据包 id（china / china-city / history），见 mg_data */
      data: Object.freeze(Array.isArray(CFG.data) ? CFG.data.slice() : [])
    }),
    /** write_mg_scene 传进来的参数（文案、数字、颜色…） */
    get params() {
      return PARAMS
    },
    /** write_mg_scene 的 assets 里声明的素材地址：MG.asset('封面') → 'kb-media://…'；没声明返回 '' 并记一条警告 */
    asset(key) {
      const url = ASSETS[key]
      if (typeof url === 'string' && url) return url
      const known = Object.keys(ASSETS)
      warn(`MG.asset('${String(key)}') 没有这个素材${known.length ? `（已声明：${known.join('、')}）` : '（write_mg_scene 的 assets 里没声明任何素材）'}`)
      return ''
    },
    get time() {
      return T
    },
    get frame() {
      return Math.max(0, frameNo)
    },
    /** 注册可 seek 的动画（GSAP 时间线 / anime 实例 / Lottie / (t)=>void）。注册后由运行时按帧对齐 */
    add(x) {
      const s = toSeekable(x)
      if (s) seekables.push(s)
      else warn('MG.add 收到一个不认识的对象（要 GSAP 时间线 / anime 实例 / Lottie / 函数）')
      // GSAP 时间线记下来：它的本地时间 = 场景时间（按帧 totalTime(T) 推），读动画事件时从这里往下找
      if (s && x && typeof x.getChildren === 'function' && typeof x.totalTime === 'function') gsapRoots.push(x)
      return x
    },
    /** 每一帧都调用：fn(t 秒, frame, dt)。画 Canvas / three.js / 物理模拟就用它 */
    onFrame(fn) {
      if (typeof fn === 'function') frameFns.push(fn)
      return fn
    },
    /**
     * 每一帧在所有时间线 / 补间都对齐之后、截图之前调用：fn(t 秒, frame)。
     * 画面由 GSAP 补间的数值决定的渲染（three.js 相机被 tl 推着走、kit 里的骨骼 / 地球）放这里，不会慢一帧
     */
    onRender(fn) {
      if (typeof fn === 'function') renderFns.push(fn)
      return fn
    },
    /** 渲染前要等的异步准备（图片 / 数据 / 模型）。所有 delay 都完成后才开始出第一帧 */
    delay(p) {
      if (p && typeof p.then === 'function') delays.push(Promise.resolve(p).catch((e) => report('delay', e)))
      return p
    },
    /** 记一条提醒（去重）：write / preview 的返回结果里会带上「提醒」。kit 用它报「数据包没装」这类事 */
    warn(message) {
      warn(message)
    },
    /** 带种子的随机数发生器：const r = MG.random(7); r() */
    random(seed) {
      return mulberry32(Number.isFinite(Number(seed)) ? Number(seed) : seed0)
    },
    /** 时间窗进度：t 在 [a, b] 里的 0..1（夹紧） */
    progress(a, b, t = T) {
      if (b <= a) return t >= b ? 1 : 0
      return Math.min(1, Math.max(0, (t - a) / (b - a)))
    },
    /**
     * 音效点：MG.sfx('whoosh', { at: 0.4, gain: -3 }) / MG.sfx('pop', 1.2)。
     * at 是**重音点**（画面上要对上的那一刻）：前面带铺垫的（气流、上升、标题砸入）合成时自动提前起声，最响处落在 at；
     * align: 'start' = 就从 at 开始响，'peak' = 强制最响处落在 at。
     * 不给 at = 调用的这一刻（写在 tl.call / onComplete 里，按触发帧的时间记，最多晚 1 帧——要卡准就写 at）。
     * 返回这个音效点的时间（方便接着排动画）。
     */
    sfx(id, opts) {
      const o = typeof opts === 'number' ? { at: opts } : opts && typeof opts === 'object' ? opts : {}
      const name = String(id == null ? '' : id).trim()
      if (!name) {
        warn('MG.sfx 要给音效 id（mg_reference topic=sound 查常用的，list_sfx 查全部）')
        return T
      }
      const timed = o.at !== undefined && o.at !== null
      const at = timed ? Number(o.at) : T
      if (!Number.isFinite(at)) {
        warn(`MG.sfx('${name}') 的 at 不是数字`)
        return T
      }
      if (at < 0 || at > DURATION + 0.001) warn(`MG.sfx('${name}') 在 ${round3(at)}s，超出了场景（0–${DURATION}s），不会响`)
      const cue = {
        id: name.slice(0, 80),
        at: round3(Math.max(0, at)),
        gain: soundNum(o.gain, -60, 12),
        pan: soundNum(o.pan, -1, 1),
        pitch: soundNum(o.pitch, -24, 24),
        variation: soundNum(o.variation, 0, 1),
        seed: soundNum(o.seed, 0, 4294967295),
        dur: soundNum(o.dur, 0.05, 30),
        align: o.align === 'start' || o.align === 'peak' ? o.align : undefined,
        timed
      }
      if (o.align !== undefined && o.align !== 'auto' && !cue.align) warn(`MG.sfx('${name}') 的 align 只能是 'start' / 'peak'（不写 = 自动）`)
      // 同一时刻同一个音效重复登记（顶层写了一次、回调里又写一次）只算一次
      if (soundCues.some((c) => c.id === cue.id && Math.abs(c.at - cue.at) < 0.002 && c.gain === cue.gain)) return cue.at
      if (soundCues.length >= MAX_CUES) {
        warn(`音效点超过 ${MAX_CUES} 个，后面的不要了（是不是在 onFrame 里每帧都调了 MG.sfx？）`)
        return cue.at
      }
      soundCues.push(cue)
      return cue.at
    },
    /**
     * 配乐（一个场景一段）：MG.music({ style: 'tech' }) 按风格自动编曲（钢琴卷帘引擎、内置音色），
     * 也可以写 bpm / key / chords / drums / gain / from / to / ending / instruments，或 { song: '钢琴卷帘里的曲名' }。
     * 多次调用以最后一次为准。返回实际用的 { bpm, from }（MG.beat / MG.bar 按它算）。
     */
    music(spec) {
      if (spec === null || spec === false || spec === 'none') {
        musicSpec = null
        return tempo()
      }
      const s = typeof spec === 'string' ? { style: spec } : spec && typeof spec === 'object' ? spec : {}
      if (musicSpec) warn('MG.music 调用了不止一次，以最后一次为准')
      const style = musicStyleOf(s.style)
      if (s.style && !style && STYLES.length) warn(`MG.music 的 style「${String(s.style)}」不认识，按 120 BPM 自动编（风格清单见 mg_reference topic=sound）`)
      const bpm = soundNum(s.bpm, 40, 220) || (style ? style.bpm : 120)
      const next = {
        style: s.style !== undefined ? String(s.style).slice(0, 40) : undefined,
        bpm,
        key: s.key !== undefined ? String(s.key).slice(0, 40) : undefined,
        chords: s.chords !== undefined ? String(s.chords).slice(0, 300) : undefined,
        drums: typeof s.drums === 'string' ? s.drums.slice(0, 20) : s.drums && typeof s.drums === 'object' ? JSON.parse(JSON.stringify(s.drums)) : undefined,
        gain: soundNum(s.gain, -40, 12),
        from: soundNum(s.from, 0, DURATION),
        to: soundNum(s.to, 0, DURATION),
        fadeIn: soundNum(s.fadeIn, 0, 30),
        fadeOut: soundNum(s.fadeOut, 0, 30),
        ending: s.ending === 'fade' || s.ending === 'ring' || s.ending === 'hit' ? s.ending : undefined,
        song: s.song !== undefined ? String(s.song).slice(0, 80) : undefined,
        bank: s.bank !== undefined ? String(s.bank).slice(0, 80) : undefined,
        instruments: s.instruments && typeof s.instruments === 'object' ? JSON.parse(JSON.stringify(s.instruments)) : undefined,
        intensity: soundNum(s.intensity, 0, 1),
        swing: soundNum(s.swing, 0, 0.6),
        // 风格模板的原片声音（resources/mg/styles/<名>/audio.m4a）铺底：不编曲，gain / from / to / fadeIn / fadeOut 照样生效
        track: typeof s.track === 'string' && /^[a-z0-9][a-z0-9-]{0,47}$/.test(s.track) ? s.track : undefined
      }
      if (s.track !== undefined && !next.track) warn('MG.music 的 track 只能写风格模板的名字（如 flat-vector，见 resources/mg/styles）')
      if (next.from !== undefined && next.to !== undefined && next.to <= next.from) warn('MG.music 的 to 要大于 from')
      musicSpec = next
      return tempo()
    },
    /** 第 n 拍的时间（秒）：按 MG.music 的速度和 from 算；没写配乐按 120 BPM。动作卡拍子用 */
    beat(n = 0) {
      const { bpm, from } = tempo()
      return round3(from + (Number(n) || 0) * (60 / bpm))
    },
    /** 第 n 小节开头的时间（秒，4/4 拍） */
    bar(n = 0) {
      const { bpm, from } = tempo()
      return round3(from + (Number(n) || 0) * 4 * (60 / bpm))
    }
  }
  window.MG = MG
  // HyperFrames 兼容：window.__timelines = { id: timeline }
  window.__timelines = window.__timelines || {}

  // ── 浏览器自己的时钟：CSS 动画 / 过渡 / WAAPI、SMIL、视频、Lottie ──
  const animStart = new WeakMap()
  function syncAnimations() {
    let list = []
    try {
      list = document.getAnimations ? document.getAnimations() : []
    } catch (e) {
      report('waapi', e)
    }
    const now = nowMs()
    for (const a of list) {
      if (!animStart.has(a)) animStart.set(a, now)
      try {
        a.pause()
        a.currentTime = Math.max(0, now - animStart.get(a))
      } catch (e) {
        // 无限循环且还没解析的动画偶尔会拒绝写 currentTime，忽略
      }
    }
    for (const svg of document.querySelectorAll('svg')) {
      if (svg.ownerSVGElement || typeof svg.setCurrentTime !== 'function') continue
      try {
        svg.pauseAnimations()
        svg.setCurrentTime(T)
      } catch (e) {
        report('smil', e)
      }
    }
  }

  function syncLottie() {
    const L = window.lottie || window.bodymovin
    if (!L || typeof L.getRegisteredAnimations !== 'function') return
    for (const a of L.getRegisteredAnimations()) {
      if (a.__mgOwned) continue
      try {
        a.pause()
        const fr = a.frameRate || 30
        const total = Math.max(1, (a.totalFrames || 1) - 1)
        const f = (T * fr) % (a.loop === false ? Infinity : total + 1)
        a.goToAndStop(Math.min(total, f), true)
      } catch (e) {
        report('lottie', e)
      }
    }
  }

  function syncVideos() {
    const waits = []
    for (const v of document.querySelectorAll('video')) {
      const start = Number(v.dataset.start || 0)
      const rate = Number(v.dataset.rate || 1)
      /**
       * 多加 0.1 毫秒：T 是「帧号 / 帧率」，减掉整数秒的起点后正好落在视频帧的边界上，
       * 浮点误差决定落在边界哪一边 —— 实测 2.3 − 2 = 0.29999…98 取到第 8 帧、8.3 − 8 = 0.30000…07 取到第 9 帧，
       * 同一个「镜头里第 0.3 秒」两处画面差一帧。往后挪一点点，边界上一律取后面那帧（帧区间是左闭右开）。
       */
      let target = Math.max(0, (T - start) * rate) + 1e-4
      if (Number.isFinite(v.duration) && v.duration > 0) {
        target = v.loop ? target % v.duration : Math.min(target, Math.max(0, v.duration - 0.001))
      }
      v.muted = true
      if (!v.paused) v.pause()
      if (Math.abs(v.currentTime - target) < 0.5 / FPS) continue
      waits.push(
        new Promise((resolve) => {
          let done = false
          const finish = () => {
            if (done) return
            done = true
            v.removeEventListener('seeked', finish)
            resolve()
          }
          v.addEventListener('seeked', finish)
          native.setTimeout(finish, 3000)
          v.currentTime = target
        })
      )
    }
    return waits.length ? Promise.all(waits) : null
  }

  // ── 推进 ───────────────────────────────────────────────────────────
  function step(t, dt) {
    T = t
    fireTimers()
    runRaf()
    for (const fn of frameFns) {
      try {
        fn(T, Math.round(T * FPS), dt)
      } catch (e) {
        report('onFrame', e)
      }
    }
  }

  /** 时间线 / 补间 / CSS 动画 / Lottie 对齐到当前时间（不含 onRender 的整帧绘制） */
  function applyTimelines() {
    for (const s of seekables) {
      try {
        s(T)
      } catch (e) {
        report('seek', e)
      }
    }
    for (const key of Object.keys(window.__timelines)) {
      const tl = window.__timelines[key]
      if (tl && !tl.__mgSeek) tl.__mgSeek = toSeekable(tl)
      if (tl && tl.__mgSeek) {
        try {
          tl.__mgSeek(T)
        } catch (e) {
          report('seek', e)
        }
      }
    }
    syncAnimations()
    syncLottie()
  }

  function applyExact() {
    applyTimelines()
    for (const fn of renderFns) {
      try {
        fn(T, Math.round(T * FPS))
      } catch (e) {
        report('onRender', e)
      }
    }
  }

  const nextPaint = () => new Promise((resolve) => native.raf(() => resolve()))

  async function waitImages() {
    const imgs = [...document.images].filter((img) => img.src && !img.complete)
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise((resolve) => {
            img.addEventListener('load', resolve, { once: true })
            img.addEventListener('error', () => {
              report('image', new Error('图片加载失败：' + img.src))
              resolve()
            }, { once: true })
            native.setTimeout(resolve, 8000)
          })
      )
    )
    await Promise.all([...document.images].map((img) => (img.decode ? img.decode().catch(() => { }) : null)))
  }

  async function waitVideos() {
    const vids = [...document.querySelectorAll('video')]
    await Promise.all(
      vids.map(
        (v) =>
          new Promise((resolve) => {
            v.muted = true
            v.preload = 'auto'
            if (v.readyState >= 2) return resolve()
            v.addEventListener('loadeddata', resolve, { once: true })
            v.addEventListener('error', () => {
              report('video', new Error('视频加载失败：' + (v.currentSrc || v.src)))
              resolve()
            }, { once: true })
            native.setTimeout(resolve, 10000)
          })
      )
    )
  }

  async function waitFonts() {
    if (!document.fonts) return
    try {
      const faces = []
      document.fonts.forEach((f) => faces.push(f))
      await Promise.all(faces.map((f) => f.load().catch(() => { })))
      await document.fonts.ready
    } catch (e) {
      report('font', e)
    }
  }

  let readyPromise = null
  let started = false

  // 内联模块脚本（<script type="module">）的「跑完了」报到：宿主在每个模块末尾补了 __mg.moduleDone(i)。
  // 带顶层 await 的模块会跑到 load 事件之后，不等它们，第一帧开始时场景还没搭好。
  const EXPECTED_MODULES = Number(CFG.modules) || 0
  const modulesDone = new Set()
  const sleepReal = (ms) => new Promise((r) => native.setTimeout(r, ms))
  /**
   * 准备阶段的「空转」：时间停在当前（第 0 帧之前就是 0 秒），只把到点的定时器（setTimeout 0 之类）和排队的 rAF 回调跑掉。
   * 很多库的异步初始化要靠一两次 rAF / setTimeout(0) 才能走完（three-globe 的 onGlobeReady、部分图表库），
   * 而正式出帧要等准备完成才开始——不空转就互相等死。时间不动，所以按时间算的动画不会被提前推进。
   */
  function idleTick() {
    fireTimers()
    runRaf()
  }
  async function pumpUntil(isDone, timeoutMs, onTimeout) {
    const started = Date.now()
    while (!isDone()) {
      if (Date.now() - started > timeoutMs) {
        if (onTimeout) onTimeout()
        return
      }
      idleTick()
      await sleepReal(15)
    }
  }
  async function waitModules() {
    await pumpUntil(
      // 模块抛错就不会报到：已经有脚本错误时不再干等
      () => modulesDone.size >= EXPECTED_MODULES || errors.some((e) => e.kind === 'error' || e.kind === 'promise'),
      30000,
      () => warn(`有 ${EXPECTED_MODULES - modulesDone.size} 个模块脚本 30 秒内没跑完（一直在 await 什么？）`)
    )
  }
  async function waitDelays() {
    // delay 里可能又登记了新的 delay：循环到清空为止
    for (let round = 0; round < 8 && delays.length; round += 1) {
      const batch = delays.splice(0, delays.length)
      let settled = false
      Promise.all(batch).then(() => { settled = true }, () => { settled = true })
      await pumpUntil(() => settled, 45000, () => warn('MG.delay 里的准备 45 秒还没完成（数据 / 模型 / 贴图一直没加载好？）'))
    }
  }

  // ── 动画事件：把 GSAP 补间 / CSS 动画读成「什么时候、什么东西、怎么动」 ──────────
  // 给声音用：写的音效有没有对上动作（写入 / 预览时检查），没写音效的关键动作程序按动作自动配（render audio:'auto'）。
  // 全局时间线上的补间播完会被 GSAP 自动回收，所以每次调用都把**新看到的**记下来累积：
  // 宿主在加载完、推进完各调一次，拿到的就是整段的全部事件。
  const eventLog = new Map()
  const tweenIds = new WeakMap()
  let tweenSeq = 0
  const EVENT_SKIP = new Set([
    'duration', 'delay', 'ease', 'stagger', 'repeat', 'repeatDelay', 'repeatRefresh', 'yoyo', 'yoyoEase', 'onStart', 'onUpdate', 'onComplete', 'onRepeat',
    'onReverseComplete', 'onInterrupt', 'callbackScope', 'paused', 'immediateRender', 'lazy', 'overwrite', 'id', 'data', 'runBackwards', 'startAt',
    'keyframes', 'inherit', 'reversed', 'parent', 'defaults', 'onStartParams', 'onUpdateParams', 'onCompleteParams', 'onRepeatParams', 'modifiers',
    'snap', 'scrollTrigger', 'transformOrigin', 'force3D', 'svgOrigin', 'smoothOrigin', 'clearProps', 'autoRound', 'roundProps', 'motionPath', 'zIndex'
  ])
  const MOVE_KEYS = ['x', 'y', 'left', 'top', 'right', 'bottom', 'translateX', 'translateY', 'z']
  const PCT_MOVE_KEYS = ['xPercent', 'yPercent']
  const SCALE_KEYS = ['scale', 'scaleX', 'scaleY']
  const ROT_KEYS = ['rotation', 'rotate', 'rotationX', 'rotationY', 'rotationZ', 'skewX', 'skewY']
  const FADE_KEYS = ['opacity', 'autoAlpha', 'alpha']
  const COUNT_KEYS = ['innerText', 'textContent', 'innerHTML']
  const DRAW_KEYS = ['strokeDashoffset', 'drawSVG', 'strokeDasharray']
  const REVEAL_KEYS = ['clipPath', 'webkitClipPath', 'width', 'height', 'maxWidth', 'maxHeight', 'backgroundPosition', 'inset']
  const numOf = (v) => {
    if (typeof v === 'number') return v
    if (typeof v === 'string') {
      const m = /^\s*([+-]=)?\s*(-?\d*\.?\d+)/.exec(v)
      return m ? Number(m[2]) * (m[1] === '-=' ? -1 : 1) : NaN
    }
    return NaN
  }
  const pick = (obj, keys) => {
    if (!obj) return undefined
    for (const k of keys) if (obj[k] !== undefined) return obj[k]
    return undefined
  }
  function elementSize(el) {
    if (!el) return null
    try {
      // 用布局尺寸（不含 transform）：from() 补间一加载就把元素缩成 0，量包围盒会是 0
      if (typeof el.offsetWidth === 'number' && (el.offsetWidth || el.offsetHeight)) return { w: el.offsetWidth, h: el.offsetHeight }
      if (typeof el.getBBox === 'function') {
        const b = el.getBBox()
        return { w: b.width, h: b.height }
      }
      if (typeof el.getBoundingClientRect === 'function') {
        const r = el.getBoundingClientRect()
        return { w: r.width, h: r.height }
      }
    } catch (e) {
      // getBBox 在没挂进文档的 SVG 上会抛错
    }
    return null
  }
  function labelOf(el) {
    if (!el || typeof el !== 'object') return ''
    if (!el.tagName) {
      if (el.isObject3D || el.isCamera) return el.name || '3D 物体'
      if (el.isVector3 || el.isEuler || el.isQuaternion) return '3D 物体'
      if (el.isColor) return '3D 材质'
      return '对象'
    }
    const id = el.id ? '#' + el.id : ''
    const cls = !id && el.classList && el.classList.length ? '.' + el.classList[0] : ''
    const tag = !id && !cls ? String(el.tagName).toLowerCase() : ''
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 14)
    return (id || cls || tag) + (text ? `「${text}」` : '')
  }
  /** 缓动的速度曲线：最快在哪（0–1）、第一次到位在哪、有没有冲过头、结束时是不是还很快（砸停） */
  function easeProfile(ease) {
    let fn = typeof ease === 'function' ? ease : null
    if (!fn) {
      try {
        fn = window.gsap.parseEase(ease === undefined ? 'power1.out' : ease)
      } catch (e) {
        fn = null
      }
    }
    if (typeof fn !== 'function') fn = (p) => p
    const N = 48
    let prev = fn(0)
    let maxV = 0
    let minV = Infinity
    let peakP = 0
    let maxY = -Infinity
    let arriveP = 1
    let endV = 0
    for (let i = 1; i <= N; i += 1) {
      const p = i / N
      const y = fn(p)
      const v = Math.abs((y - prev) * N)
      // 比当前最快的快出 1% 才算新的峰：线性缓动每一格都一样快，浮点误差会把「最快」随机挑到中间某格
      if (v > maxV * 1.01) {
        maxV = v
        peakP = (i - 0.5) / N
      }
      minV = Math.min(minV, v)
      if (y > maxY) maxY = y
      if (arriveP === 1 && y >= 0.985) arriveP = p
      if (i === N) endV = v
      prev = y
    }
    // 匀速（线性）：「最快」就是一开始
    if (maxV - minV < 0.05 * Math.max(1e-6, maxV)) peakP = 0
    return { peakP, arriveP, overshoot: maxY > 1.02, abrupt: maxV > 0 && endV >= 0.6 * maxV }
  }
  function staggerStep(stagger, n) {
    if (typeof stagger === 'number') return stagger
    if (stagger && typeof stagger === 'object') {
      if (Number.isFinite(Number(stagger.each))) return Number(stagger.each)
      if (Number.isFinite(Number(stagger.amount)) && n > 1) return Number(stagger.amount) / (n - 1)
    }
    return 0
  }
  /**
   * 一个补间 → 一条事件。t0 / t1 = 起止（场景秒），at = 声音该对在哪（弹出 = 刚出现、砸下 = 到位那一下、
   * 飞入飞出 = 动得最快的时候、计数 / 打字 / 描线 = 开始），hits = 逐个错开的每一下（stagger）。
   */
  function describeTween(tween, toScene) {
    const vars = tween.vars || {}
    let targets = []
    try {
      targets = typeof tween.targets === 'function' ? tween.targets() : []
    } catch (e) {
      targets = []
    }
    const props = {}
    const collect = (obj) => {
      for (const [k, v] of Object.entries(obj || {})) {
        if (EVENT_SKIP.has(k) || typeof v === 'function') continue
        if ((k === 'css' || k === 'attr') && v && typeof v === 'object') collect(v)
        else props[k] = v
      }
    }
    collect(vars)
    if (Array.isArray(vars.keyframes)) for (const kf of vars.keyframes) collect(kf)
    else if (vars.keyframes && typeof vars.keyframes === 'object') collect(vars.keyframes)
    const isFrom = Boolean(vars.runBackwards)
    const start = vars.startAt && typeof vars.startAt === 'object' ? vars.startAt : null
    const fromVals = isFrom ? props : start
    const toVals = isFrom ? null : props
    const n = Math.max(1, targets.length)
    const el = targets.find((t) => t && typeof t === 'object' && t.nodeType === 1) || null
    const size = elementSize(el)
    const stageArea = Math.max(1, MG.config.width * MG.config.height)
    const stageSide = Math.max(MG.config.width, MG.config.height)
    let area = 0
    for (const t of targets.slice(0, 40)) {
      const s = t && t.nodeType === 1 ? elementSize(t) : null
      if (s) area += Math.max(0, s.w) * Math.max(0, s.h)
    }
    area = el ? Math.min(1, area / stageArea) : 0.08

    // 各类属性变了多少
    const fadeFrom = numOf(pick(fromVals, FADE_KEYS))
    const fadeTo = numOf(pick(toVals, FADE_KEYS))
    const scaleFrom = numOf(pick(fromVals, SCALE_KEYS))
    const scaleTo = numOf(pick(toVals, SCALE_KEYS))
    let move = 0
    for (const k of MOVE_KEYS) {
      const a = numOf(fromVals ? fromVals[k] : undefined)
      const b = numOf(toVals ? toVals[k] : undefined)
      // fromTo 算差值；from() 的值就是离开终点多远；to() 不知道起点，按「从 0 / 相对值」算
      const d = Number.isFinite(a) && Number.isFinite(b) ? b - a : Number.isFinite(a) ? a : Number.isFinite(b) ? b : 0
      move = Math.max(move, Math.abs(d) / stageSide)
    }
    for (const k of PCT_MOVE_KEYS) {
      const v = numOf(pick(fromVals, [k])) || numOf(pick(toVals, [k])) || 0
      const side = size ? (k === 'xPercent' ? size.w : size.h) : stageSide * 0.2
      move = Math.max(move, (Math.abs(v) / 100) * side / stageSide)
    }
    let rotate = 0
    for (const k of ROT_KEYS) {
      const v = numOf(pick(fromVals, [k])) || numOf(pick(toVals, [k])) || 0
      rotate = Math.max(rotate, Math.abs(v))
    }
    const has = (keys) => keys.some((k) => props[k] !== undefined)
    const plainObject = targets.length > 0 && !targets.some((t) => t && t.nodeType === 1)
    const counting = has(COUNT_KEYS) || (plainObject && typeof vars.onUpdate === 'function' && Object.values(props).some((v) => Number.isFinite(numOf(v))) && !targets.some((t) => t && (t.isObject3D || t.isCamera || t.isVector3)))
    const typing = typeof props.text === 'string' || (props.text && typeof props.text === 'object')
    let kind = 'style'
    if (counting) kind = 'count'
    else if (typing) kind = 'type'
    else if (has(DRAW_KEYS)) kind = 'draw'
    else if ((Number.isFinite(fadeTo) && fadeTo <= 0.05 && !(Number.isFinite(fadeFrom) && fadeFrom <= 0.05)) || (Number.isFinite(scaleTo) && scaleTo <= 0.05)) kind = 'exit'
    else if (Number.isFinite(scaleFrom) && scaleFrom >= 1.3 && (!Number.isFinite(scaleTo) || scaleTo < scaleFrom)) kind = 'slam'
    else if (Number.isFinite(scaleFrom) && scaleFrom <= 0.6) kind = 'pop'
    else if ((Number.isFinite(fadeFrom) && fadeFrom <= 0.05) || (!isFrom && !start && Number.isFinite(fadeTo) && fadeTo >= 0.9)) kind = move >= 0.015 ? 'enter' : 'fade-in'
    else if (move >= 0.04) kind = 'move'
    else if (rotate >= 45) kind = 'spin'
    else if (has(REVEAL_KEYS)) kind = 'reveal'
    else if (has(SCALE_KEYS)) kind = 'scale'
    else if (plainObject && targets.some((t) => t && (t.isObject3D || t.isCamera || t.isVector3 || t.isEuler))) kind = 'move3d'
    // three.js 材质颜色在变（产品换色号、灯光变色）：画面上是很显眼的一下，和 DOM 上细碎的变色不一样
    if (kind === 'style' && targets.some((t) => t && t.isColor)) kind = 'recolor'

    const itemDur = Number.isFinite(Number(vars.duration)) ? Math.max(0, Number(vars.duration)) : Math.max(0, tween.duration ? tween.duration() : 0.5)
    const step = vars.stagger !== undefined && n > 1 ? Math.max(0, staggerStep(vars.stagger, n)) : 0
    /**
     * 缓动：写了就按写的解析。stagger 补间外层是个线性的包装（真正的缓动在里面逐个的子补间上），
     * 用 _ease 会读成线性；没写 ease 时才退回补间实际用的（继承自时间线 defaults 的也在这里）。
     */
    const prof = easeProfile(vars.ease !== undefined ? vars.ease : typeof tween._ease === 'function' && !step ? tween._ease : undefined)
    const t0 = toScene(0)
    const total = step ? step * (n - 1) + itemDur : itemDur
    const t1 = toScene(total)
    const impactP = prof.abrupt ? 1 : prof.overshoot || prof.arriveP < 0.95 ? prof.arriveP : 1
    const offset = {
      pop: Math.min(0.06, itemDur * 0.15),
      slam: impactP * itemDur,
      enter: prof.peakP * itemDur,
      exit: prof.peakP * itemDur,
      move: prof.peakP * itemDur,
      spin: prof.peakP * itemDur,
      move3d: prof.peakP * itemDur,
      reveal: itemDur * 0.3
    }[kind] || 0
    const hits = []
    for (let k = 0; k < (step ? Math.min(n, 60) : 1); k += 1) hits.push(round3(toScene(k * step + offset)))
    // 动作到位时是不是「砸」下来的（ease 结尾还很快 / 冲过头再回弹）：弹出、飞入也可能带一下落定声
    const landing = prof.abrupt || prof.overshoot ? round3(toScene(impactP * itemDur)) : undefined
    let weight = 0.15 + 0.9 * Math.sqrt(area) + Math.min(0.3, move * 1.2)
    if (kind === 'slam') weight += 0.35
    else if (kind === 'pop' || kind === 'enter') weight += 0.12
    // 数字滚动 / 打字几乎总是画面焦点（补间的对象是个普通 {v}，量不到元素大小）
    else if (kind === 'count' || kind === 'type' || kind === 'recolor') weight += 0.2
    else if (kind === 'fade-in' || kind === 'style' || kind === 'scale') weight -= 0.2
    else if (kind === 'exit') weight -= 0.05
    if (n > 1) weight += Math.min(0.15, 0.03 * n)
    let reps = 0
    try {
      reps = typeof tween.repeat === 'function' ? tween.repeat() : 0
    } catch (e) {
      reps = 0
    }
    if (reps < 0 || reps > 2) weight -= 0.3
    const label = labelOf(el || targets[0])
    return {
      kind,
      t0: round3(t0),
      t1: round3(t1),
      at: hits[0],
      ...(hits.length > 1 ? { hits, step: round3(step) } : {}),
      ...(landing !== undefined && landing !== hits[0] ? { land: landing } : {}),
      dur: round3(Math.max(0, t1 - t0)),
      n,
      target: label.slice(0, 40),
      ease: typeof vars.ease === 'string' ? vars.ease.slice(0, 24) : undefined,
      ...(reps ? { repeat: reps } : {}),
      weight: round3(Math.max(0.02, Math.min(1, weight))),
      src: 'gsap'
    }
  }
  function recordTween(tween, toScene) {
    let id = tweenIds.get(tween)
    if (!id) {
      id = ++tweenSeq
      tweenIds.set(tween, id)
    }
    let t0 = 0
    try {
      t0 = toScene(0)
    } catch (e) {
      return
    }
    const key = `${id}@${round3(t0)}`
    if (eventLog.has(key) || eventLog.size >= 2000) return
    try {
      const ev = describeTween(tween, toScene)
      if (ev && ev.t0 <= DURATION + 0.05) eventLog.set(key, ev)
    } catch (e) {
      eventLog.set(key, null)
    }
  }
  function walkTimeline(tl, toScene, depth) {
    if (!tl || depth > 12 || typeof tl.getChildren !== 'function') return
    let children = []
    try {
      children = tl.getChildren(false, true, true)
    } catch (e) {
      return
    }
    for (const child of children) {
      let start = 0
      let scale = 1
      try {
        start = child.startTime()
        scale = (typeof child.timeScale === 'function' ? child.timeScale() : 1) || 1
      } catch (e) {
        continue
      }
      // 时间线带 repeat：每一轮都算一遍（最多到场景结束、最多 8 轮）
      let reps = 0
      let cycle = 0
      if (typeof child.getChildren === 'function') {
        try {
          reps = child.repeat()
          cycle = child.duration() + (child.repeatDelay ? child.repeatDelay() : 0)
        } catch (e) {
          reps = 0
        }
      }
      const rounds = reps && cycle > 0 ? Math.min(8, reps < 0 ? 8 : reps + 1) : 1
      for (let k = 0; k < rounds; k += 1) {
        const map = (t) => toScene(start + (k * cycle + t) / scale)
        if (map(0) > DURATION + 0.05) break
        if (typeof child.getChildren === 'function') walkTimeline(child, map, depth + 1)
        else recordTween(child, map)
      }
    }
  }
  function collectEvents() {
    const g = window.gsap
    if (g && g.globalTimeline) {
      const roots = new Set(gsapRoots)
      for (const key of Object.keys(window.__timelines || {})) {
        const tl = window.__timelines[key]
        if (tl && typeof tl.getChildren === 'function') roots.add(tl)
      }
      // 注册过的时间线：本地时间就是场景时间
      for (const root of roots) walkTimeline(root, (t) => t, 0)
      // 没注册、直接挂在全局时间线上的补间 / 时间线：全局时间 ≈ 场景时间（虚拟时钟从 0 开始走）
      let top = []
      try {
        top = g.globalTimeline.getChildren(false, true, true)
      } catch (e) {
        top = []
      }
      for (const child of top) {
        if (roots.has(child)) continue
        const start = child.startTime()
        const scale = (typeof child.timeScale === 'function' ? child.timeScale() : 1) || 1
        const map = (t) => start + t / scale
        if (typeof child.getChildren === 'function') walkTimeline(child, map, 1)
        else recordTween(child, map)
      }
    }
    // CSS 动画 / 过渡 / WAAPI：开始时间 = 运行时第一次看到它的时刻 + delay
    let anims = []
    try {
      anims = document.getAnimations ? document.getAnimations() : []
    } catch (e) {
      anims = []
    }
    for (const a of anims.slice(0, 200)) {
      try {
        const effect = a.effect
        if (!effect || typeof effect.getComputedTiming !== 'function') continue
        const timing = effect.getComputedTiming()
        const base = (animStart.has(a) ? animStart.get(a) : nowMs()) / 1000
        const t0 = base + (Number(timing.delay) || 0) / 1000
        const dur = (Number(timing.duration) || 0) / 1000
        const key = `css:${a.id || ''}:${labelOf(effect.target)}:${round3(t0)}`
        if (eventLog.has(key)) continue
        const frames = typeof effect.getKeyframes === 'function' ? effect.getKeyframes() : []
        const first = frames[0] || {}
        const last = frames[frames.length - 1] || {}
        const tf = String(first.transform || '')
        const fadeIn = Number(first.opacity) === 0
        const fadeOut = Number(last.opacity) === 0 && Number(first.opacity) !== 0
        const kind = fadeOut ? 'exit' : /scale\(\s*0(\.\d+)?/.test(tf) ? 'pop' : /translate/.test(tf) ? (fadeIn ? 'enter' : 'move') : fadeIn ? 'fade-in' : 'style'
        const size = elementSize(effect.target)
        const area = size ? Math.min(1, (size.w * size.h) / Math.max(1, MG.config.width * MG.config.height)) : 0.05
        const iterations = Number(timing.iterations)
        eventLog.set(key, {
          kind,
          t0: round3(t0),
          t1: round3(t0 + dur),
          at: round3(kind === 'pop' ? t0 + Math.min(0.06, dur * 0.15) : t0),
          dur: round3(dur),
          n: 1,
          target: labelOf(effect.target).slice(0, 40),
          ...(iterations > 1 || !Number.isFinite(iterations) ? { repeat: Number.isFinite(iterations) ? iterations - 1 : -1 } : {}),
          weight: round3(Math.max(0.02, Math.min(1, 0.15 + 0.9 * Math.sqrt(area) - (iterations > 2 || !Number.isFinite(iterations) ? 0.3 : 0) - (kind === 'style' || kind === 'fade-in' ? 0.2 : 0)))),
          src: 'css'
        })
      } catch (e) {
        // 读不了时序的动画（还没解析的无限循环）跳过
      }
    }
  }

  // ── 画面自检：宿主推进到每个抽帧点后调 __mg.audit() ───────────────────────────
  // 纯 DOM 检查，只读不改：文字出框 / 太小 / 重叠 / 被自己的框裁掉、SVG 路径是 NaN、SVG 没画出东西、图片坏了。
  // 不碰 canvas（对没用过的 canvas 调 getContext 会让之后的 WebGL 初始化失败）——画布内容交给宿主的像素统计。
  // 正在动的元素（补间进行中 / 等着入场）不查位置：入场途中出框、叠在一起是正常的。
  const SVG_NS = 'http://www.w3.org/2000/svg'
  const AUDIT_SKIP = new Set(['script', 'style', 'noscript', 'template', 'title', 'desc', 'metadata', 'option', 'textarea'])
  const GEO_KEYS = new Set([
    'x', 'y', 'z', 'xPercent', 'yPercent', 'left', 'top', 'right', 'bottom', 'translateX', 'translateY', 'transform', 'scale', 'scaleX', 'scaleY',
    'rotation', 'rotate', 'rotationX', 'rotationY', 'rotationZ', 'skewX', 'skewY', 'motionPath', 'width', 'height', 'inset', 'margin', 'marginLeft', 'marginTop',
    'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'y1', 'x2', 'y2', 'd', 'points', 'morphSVG'
  ])
  const MAX_FINDINGS = 12
  const areaOf = (r) => Math.max(0, r.r - r.l) * Math.max(0, r.b - r.t)
  const clipTo = (r, c) => ({ l: Math.max(r.l, c.l), t: Math.max(r.t, c.t), r: Math.min(r.r, c.r), b: Math.min(r.b, c.b) })
  const unionOf = (list) => list.reduce((u, r) => ({ l: Math.min(u.l, r.l), t: Math.min(u.t, r.t), r: Math.max(u.r, r.r), b: Math.max(u.b, r.b) }), { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity })
  const isSvgEl = (el) => Boolean(el) && el.namespaceURI === SVG_NS
  const hasWords = (s) => /[\p{L}\p{N}]/u.test(s)
  /** 给人看的元素描述：tag#id.class「前 16 个字」 */
  function describeEl(el) {
    if (!el || !el.tagName) return '?'
    const tag = String(el.localName || el.tagName).toLowerCase()
    const id = el.id ? '#' + String(el.id).slice(0, 30) : ''
    let cls = ''
    try {
      const list = el.classList ? Array.from(el.classList).slice(0, 2) : []
      if (list.length) cls = '.' + list.join('.')
    } catch (e) {
      cls = ''
    }
    const text = String(el.textContent || '').replace(/\s+/g, ' ').trim()
    return tag + id + cls + (text ? `「${text.slice(0, 16)}${text.length > 16 ? '…' : ''}」` : '')
  }
  function touchesGeometry(vars, depth) {
    if (!vars || typeof vars !== 'object' || depth > 3) return false
    for (const k of Object.keys(vars)) {
      if (GEO_KEYS.has(k)) return true
      const v = vars[k]
      if ((k === 'css' || k === 'attr' || k === 'startAt') && touchesGeometry(v, depth + 1)) return true
      if (k === 'keyframes' && v && typeof v === 'object') {
        const frames = Array.isArray(v) ? v : [v, ...Object.values(v).filter((x) => x && typeof x === 'object')]
        if (frames.some((kf) => touchesGeometry(kf, depth + 1))) return true
      }
    }
    return false
  }
  /**
   * 现在正在动的元素（补间进行中、from / fromTo 还没开始（元素停在起点）、循环位移）和已经被补间挪走的元素（出场）。
   * 它们的位置是动画的中间状态，出框 / 重叠不算问题。
   */
  function motionSets() {
    const moving = new Set()
    const exited = new Set()
    /** 不管现在到没到，有补间 / CSS 动画会动它位置的元素（放在画外等着飞进来的、镜头会推过去的） */
    const animated = new Set()
    const g = window.gsap
    if (g && g.globalTimeline) {
      const tweens = new Set()
      const roots = [g.globalTimeline, ...gsapRoots]
      for (const key of Object.keys(window.__timelines || {})) roots.push(window.__timelines[key])
      for (const root of roots) {
        if (!root || typeof root.getChildren !== 'function') continue
        let list = []
        try {
          list = root.getChildren(true, true, false)
        } catch (e) {
          list = []
        }
        for (const tw of list) {
          if (tweens.size >= 5000) break
          tweens.add(tw)
        }
      }
      for (const tw of tweens) {
        let targets = []
        let p = 0
        let rep = 0
        let dur = 0
        try {
          targets = typeof tw.targets === 'function' ? tw.targets() : []
          p = tw.progress()
          rep = typeof tw.repeat === 'function' ? tw.repeat() : 0
          dur = tw.duration()
        } catch (e) {
          continue
        }
        const els = targets.filter((t) => t && t.nodeType === 1)
        if (!els.length) continue
        const vars = tw.vars || {}
        const isFrom = Boolean(vars.runBackwards) || Boolean(vars.startAt)
        const geo = touchesGeometry(vars, 0)
        if (geo && dur > 0) for (const el of els) animated.add(el)
        let state = ''
        if (rep !== 0) state = geo ? 'moving' : ''
        else if (p > 0 && p < 1) state = 'moving'
        else if (p === 0 && isFrom && dur > 0) state = 'moving'
        else if (p === 1 && !vars.runBackwards && dur > 0 && geo) state = 'exited'
        if (!state) continue
        for (const el of els) (state === 'moving' ? moving : exited).add(el)
      }
    }
    let anims = []
    try {
      anims = document.getAnimations ? document.getAnimations() : []
    } catch (e) {
      anims = []
    }
    for (const a of anims.slice(0, 400)) {
      try {
        const eff = a.effect
        const el = eff && eff.target
        if (!el || el.nodeType !== 1 || typeof eff.getComputedTiming !== 'function') continue
        const tm = eff.getComputedTiming()
        const frames = typeof eff.getKeyframes === 'function' ? eff.getKeyframes() : []
        const geo = frames.some((k) => ['transform', 'translate', 'scale', 'rotate', 'left', 'top', 'right', 'bottom', 'offsetDistance'].some((p) => k[p] !== undefined))
        const local = Number(tm.localTime)
        if (geo) animated.add(el)
        if (!Number.isFinite(Number(tm.iterations))) {
          if (geo) moving.add(el)
        } else if (Number.isFinite(local) && local < Number(tm.endTime)) moving.add(el)
        else if (geo) exited.add(el)
      } catch (e) {
        // 读不了时序的动画跳过
      }
    }
    return { moving, exited, animated }
  }
  const alphaOfColor = (c) => {
    const s = String(c || '').trim()
    if (!s || s === 'transparent' || s === 'none') return 0
    const m = /rgba?\(([^)]*)\)/.exec(s)
    if (!m) return 1
    const parts = m[1].split(/[\s,/]+/).filter(Boolean)
    return parts.length >= 4 ? (parts[3].endsWith('%') ? parseFloat(parts[3]) / 100 : parseFloat(parts[3])) : 1
  }

  /**
   * 文字：出框 / 太小 / 重叠 / 被自己的框裁掉。
   * 返回 { texts: 看得见的文字元素个数, ok: 这一帧停稳了、没毛病的文字块 }——宿主拿 ok 判断别的帧里的问题是不是入场途中的一瞬间
   */
  function auditTexts(W, H, add, motion) {
    const body = document.body
    if (!body) return { texts: 0, ok: [] }
    const CANVAS = { l: 0, t: 0, r: W, b: H }
    const flagged = new Set()
    const styles = new Map()
    const css = (el) => {
      let s = styles.get(el)
      if (!s) {
        s = getComputedStyle(el)
        styles.set(el, s)
      }
      return s
    }
    const opacities = new Map()
    const opacityOf = (el) => {
      const chain = []
      let acc = 1
      for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
        if (opacities.has(e)) {
          acc = opacities.get(e)
          break
        }
        chain.push(e)
      }
      for (let i = chain.length - 1; i >= 0; i -= 1) {
        const o = parseFloat(css(chain[i]).opacity)
        acc *= Number.isFinite(o) ? o : 1
        opacities.set(chain[i], acc)
      }
      return acc
    }
    const boxes = new Map()
    const boxOf = (el) => {
      let r = boxes.get(el)
      if (!r) {
        r = el.getBoundingClientRect()
        boxes.set(el, r)
      }
      return r
    }
    const motionOf = (el) => {
      let out = ''
      for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
        if (motion.moving.has(e)) return 'moving'
        if (motion.exited.has(e)) out = 'exited'
        else if (!out && motion.animated && motion.animated.has(e)) out = 'animated'
      }
      return out
    }
    /** 文字属于哪一块：SplitText 拆出来的字、行内 span 都归到所在的块（报一次，不按字刷屏） */
    const blockOf = (el) => {
      if (isSvgEl(el)) return (el.closest && el.closest('text')) || el
      let e = el
      for (let i = 0; i < 8 && e.parentElement && e.parentElement !== body; i += 1) {
        const d = css(e).display
        if (!/^inline/.test(d) && d !== 'contents') return e
        e = e.parentElement
      }
      return e
    }

    // 直接带文字的元素
    const byEl = new Map()
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
    let scanned = 0
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      scanned += 1
      if (scanned > 20000 || byEl.size >= 1200) break
      const el = node.parentElement
      if (!el || AUDIT_SKIP.has(el.localName) || !/\S/.test(node.nodeValue || '')) continue
      let list = byEl.get(el)
      if (!list) byEl.set(el, (list = []))
      if (list.length < 12) list.push(node)
    }

    const range = document.createRange()
    const items = []
    for (const [el, nodes] of byEl) {
      const s = css(el)
      if (s.visibility !== 'visible' || s.display === 'none') continue
      const op = opacityOf(el)
      if (op <= 0.05) continue
      let lines = []
      for (const node of nodes) {
        try {
          range.selectNodeContents(node)
        } catch (e) {
          continue
        }
        const list = range.getClientRects()
        for (let i = 0; i < list.length && lines.length < 24; i += 1) {
          const rc = list[i]
          if (rc.width >= 1 && rc.height >= 1) lines.push({ l: rc.left, t: rc.top, r: rc.right, b: rc.bottom })
        }
      }
      if (!lines.length && isSvgEl(el)) {
        const rc = boxOf(el)
        if (rc.width >= 1 && rc.height >= 1) lines = [{ l: rc.left, t: rc.top, r: rc.right, b: rc.bottom }]
      }
      if (!lines.length) continue
      // 被 overflow 不是 visible 的祖先（html / body 除外）裁掉的部分不算：那是容器的事（遮罩揭示、跑马灯条、卡片）
      let clip = null
      for (let e = el.parentElement; e && e !== body && e !== document.documentElement; e = e.parentElement) {
        const cs = css(e)
        const hx = cs.overflowX !== 'visible'
        const hy = cs.overflowY !== 'visible'
        if (!hx && !hy) continue
        const rc = boxOf(e)
        if (!clip) clip = { l: -Infinity, t: -Infinity, r: Infinity, b: Infinity }
        if (hx) {
          clip.l = Math.max(clip.l, rc.left)
          clip.r = Math.min(clip.r, rc.right)
        }
        if (hy) {
          clip.t = Math.max(clip.t, rc.top)
          clip.b = Math.min(clip.b, rc.bottom)
        }
      }
      // 裁切范围只是画面里的一小块（卡片、跑马灯条、遮罩）= 「窗口」：窗口外的字本来就看不见，不算出框；
      // 裁切范围差不多就是整个画面（#stage{overflow:hidden}）：被它裁掉的正好是跑出画面的那部分，要算
      const windowed = Boolean(clip) && areaOf(clipTo(clip, CANVAS)) < 0.9 * W * H
      const shown = windowed ? lines.map((r) => clipTo(r, clip)).filter((r) => areaOf(r) > 0) : lines
      const area = shown.reduce((a, r) => a + areaOf(r), 0)
      if (area < 4) continue
      const inCanvas = shown.reduce((a, r) => a + areaOf(clipTo(clip && !windowed ? clipTo(r, clip) : r, CANVAS)), 0)
      const text = nodes.map((n) => n.nodeValue).join('').replace(/\s+/g, ' ').trim()
      items.push({
        el,
        s,
        op,
        lines: shown,
        area,
        inCanvas,
        text,
        windowed,
        motion: motionOf(el),
        unit: blockOf(el)
      })
    }
    const texts = items.filter((it) => it.inCanvas > 0).length

    // (a) 出框：按块算（整块文字有多少在画面外）
    const units = new Map()
    for (const it of items) {
      if (it.motion === 'moving' || it.windowed) continue
      let u = units.get(it.unit)
      if (!u) units.set(it.unit, (u = { lines: [], area: 0, inCanvas: 0, exited: false }))
      u.lines.push(...it.lines)
      u.area += it.area
      u.inCanvas += it.inCanvas
      // 出过场 / 有动画会挪它（放在画外等着飞进来）：整块在画外是正常的
      if (it.motion === 'exited' || it.motion === 'animated') u.exited = true
    }
    let offscreen = 0
    for (const [unit, u] of units) {
      const outside = 1 - u.inCanvas / Math.max(1, u.area)
      if (outside < 0.08) continue
      if (outside > 0.98 && u.exited) continue
      const b = unionOf(u.lines)
      const sides = []
      if (b.l < -1) sides.push('左')
      if (b.r > W + 1) sides.push('右')
      if (b.t < -1) sides.push('上')
      if (b.b > H + 1) sides.push('下')
      flagged.add(unit)
      offscreen += 1
      if (offscreen > 4) continue
      if (outside > 0.98) {
        add('text-offscreen', 'error', `文字完全在画面外（在 x=${Math.round(b.l)}、y=${Math.round(b.t)}，画面 ${W}×${H}）：${describeEl(unit)}——检查 left / top / transform 的数值（百分比写成了像素？）`, describeEl(unit), { full: true })
      } else {
        add(
          'text-offscreen',
          outside >= 0.2 ? 'error' : 'warn',
          `文字超出画面${sides.join('、') || '边缘'}边 ${Math.round(outside * 100)}%：${describeEl(unit)}——往里挪、限宽（max-width + 换行）或缩小字号`,
          describeEl(unit)
        )
      }
    }

    /** 字本身有多「实」：元素不透明度 × 文字颜色的不透明度（淡淡的装饰字、水印不算） */
    const inkAlpha = (it) => {
      const s = it.s
      if (isSvgEl(it.el)) {
        const fo = parseFloat(s.fillOpacity)
        return it.op * alphaOfColor(s.fill) * (Number.isFinite(fo) ? fo : 1)
      }
      let a = alphaOfColor(s.webkitTextFillColor || s.color)
      if (a < 0.5 && (s.webkitBackgroundClip === 'text' || s.backgroundClip === 'text')) a = 1
      if (a < 0.5 && parseFloat(s.webkitTextStrokeWidth) > 0) a = Math.max(a, alphaOfColor(s.webkitTextStrokeColor))
      return it.op * a
    }
    for (const it of items) it.ink = inkAlpha(it)

    // (b) 字太小：按画面短边折算（1080 → 18px；HUD 角标、注释 18–20px 是常见的有意设计，不报）；SVG 里的字按 viewBox 缩放算实际像素
    const minPx = (18 * Math.min(W, H)) / 1080
    const small = new Map()
    for (const it of items) {
      if (it.inCanvas <= 0 || it.motion === 'moving' || it.ink < 0.3 || !hasWords(it.text)) continue
      const fs = parseFloat(it.s.fontSize) || 0
      if (!fs) continue
      let k = 1
      if (isSvgEl(it.el)) {
        try {
          const m = it.el.getCTM()
          if (m) k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
        } catch (e) {
          k = 1
        }
      } else {
        const w = it.el.offsetWidth
        const h = it.el.offsetHeight
        if (w > 2 && h > 2) {
          const rc = boxOf(it.el)
          const kk = Math.sqrt((rc.width * rc.height) / (w * h))
          // offsetWidth 是整数、包围盒带小数：差几个百分点是取整误差，不是真的缩放
          if (kk > 0.05 && kk < 20 && Math.abs(kk - 1) > 0.05) k = kk
        }
      }
      const px = fs * k
      if (px >= minPx - 0.25) continue
      const prev = small.get(it.unit)
      if (!prev || px < prev) small.set(it.unit, px)
    }
    if (small.size) {
      const list = [...small.entries()].sort((a, b) => a[1] - b[1])
      for (const [u] of list) flagged.add(u)
      const body40 = Math.round((40 * Math.min(W, H)) / 1080)
      add(
        'text-small',
        'warn',
        `${list.length} 处文字太小（最小 ${Math.round(list[0][1])}px；这个画面的字至少要 ${Math.round(minPx)}px，正文最好 ${body40}px 以上）：${list.slice(0, 3).map(([u, px]) => `${describeEl(u)} ${Math.round(px)}px`).join('、')}${list.length > 3 ? ' 等' : ''}——视频在手机上看，把字号放大`,
        list.map(([u]) => describeEl(u)).slice(0, 3).join(' '),
        { items: list.slice(0, 20).map(([u, px]) => ({ el: describeEl(u), px: Math.round(px * 10) / 10 })), minPx: Math.round(minPx) }
      )
    }

    // (c) 两段文字叠在一起：同一块 / 祖孙 / 同一个 .mgs-item / 同一个公式 / 同样的字（描边、故障效果的叠字）都不算
    const hasCover = (e) => {
      if (opacityOf(e) < 0.85) return false
      const s = css(e)
      if (isSvgEl(e)) {
        // 带粗描边衬底的字（paint-order: stroke，地图标注常用）：衬底把下面的字盖住了
        if (e.localName === 'text' || e.localName === 'tspan') return s.stroke !== 'none' && parseFloat(s.strokeWidth) >= 2 && /^stroke/.test(s.paintOrder || '') && alphaOfColor(s.stroke) >= 0.5
        if (!/^(rect|path|circle|ellipse|polygon|image|use)$/.test(e.localName)) return false
        return s.fill !== 'none' && alphaOfColor(s.fill) >= 0.85 && (parseFloat(s.fillOpacity) || 0) >= 0.85
      }
      if (/^(img|video|canvas)$/.test(e.localName)) return true
      return (s.backgroundImage && s.backgroundImage !== 'none') || alphaOfColor(s.backgroundColor) >= 0.85
    }
    // 字形的实际笔画（ink）比行框小：行框上下各留了字体的内部行距，大标题上方的小字常常压在标题的行框里却没碰到字
    const inkOf = (r) => {
      const dy = (r.b - r.t) * 0.18
      const dx = (r.r - r.l) * 0.02
      return { l: r.l + dx, t: r.t + dy, r: r.r - dx, b: r.b - dy }
    }
    const cand = items.filter((it) => it.inCanvas > 0 && it.motion !== 'moving' && it.ink >= 0.4 && hasWords(it.text)).slice(0, 400)
    for (const it of cand) {
      it.inkLines = it.lines.map(inkOf)
      it.inkArea = it.inkLines.reduce((a, r) => a + areaOf(r), 0)
      it.u = unionOf(it.inkLines)
      it.mgs = it.el.closest ? it.el.closest('.mgs-item') : null
      it.math = it.el.closest ? it.el.closest('.katex, mjx-container, .MathJax') : null
    }
    const pairs = new Map()
    for (let i = 0; i < cand.length && pairs.size < 8; i += 1) {
      for (let j = i + 1; j < cand.length && pairs.size < 8; j += 1) {
        const A = cand[i]
        const B = cand[j]
        if (A.u.r <= B.u.l || B.u.r <= A.u.l || A.u.b <= B.u.t || B.u.b <= A.u.t) continue
        if (A.unit === B.unit || A.unit.contains(B.unit) || B.unit.contains(A.unit) || A.el.contains(B.el) || B.el.contains(A.el)) continue
        if ((A.mgs && A.mgs === B.mgs) || (A.math && A.math === B.math) || A.text === B.text) continue
        let inter = 0
        let best = null
        let bestArea = 0
        for (const a of A.inkLines) {
          for (const b of B.inkLines) {
            const c = clipTo(a, b)
            const ar = areaOf(c)
            if (ar <= 0) continue
            inter += ar
            if (ar > bestArea) {
              bestArea = ar
              best = c
            }
          }
        }
        const frac = inter / Math.max(1, Math.min(A.inkArea, B.inkArea))
        if (frac <= 0.3 || !best) continue
        // 上面那段有不透明的底（卡片、标签、横幅）把下面的挡住了：画面上看不到叠字
        let stack = []
        try {
          stack = document.elementsFromPoint((best.l + best.r) / 2, (best.t + best.b) / 2)
        } catch (e) {
          stack = []
        }
        const ia = stack.findIndex((e) => e === A.el || A.el.contains(e))
        const ib = stack.findIndex((e) => e === B.el || B.el.contains(e))
        if (ia >= 0 && ib >= 0) {
          const low = ia > ib ? A.el : B.el
          let covered = false
          for (let k = Math.min(ia, ib); k < Math.max(ia, ib); k += 1) {
            const e = stack[k]
            if (e.contains(low)) continue
            if (hasCover(e)) {
              covered = true
              break
            }
          }
          if (covered) continue
        }
        const key = describeEl(A.unit) + '|' + describeEl(B.unit)
        if (!pairs.has(key)) pairs.set(key, { A, B, frac })
      }
    }
    let shownPairs = 0
    for (const { A, B, frac } of pairs.values()) {
      flagged.add(A.unit)
      flagged.add(B.unit)
      if (shownPairs >= 3) continue
      shownPairs += 1
      const a = describeEl(A.unit)
      const b = describeEl(B.unit)
      add('text-overlap', 'warn', `两段文字叠在一起（重叠 ${Math.round(Math.min(1, frac) * 100)}%）：${a} 和 ${b}——拉开位置（top / margin / gap）或错开出现时间`, a + ' ' + b, { els: [a, b] })
    }

    // (d) 文字被自己的框裁掉：overflow:hidden 的框装不下（写了 text-overflow:ellipsis / line-clamp 的是有意截断，不算）
    const seen = new Set()
    let clipped = 0
    for (const it of items) {
      if (clipped >= 3) break
      if (it.motion === 'moving' || it.inCanvas <= 0 || isSvgEl(it.el) || !hasWords(it.text)) continue
      const own = [it.el]
      if (it.s.display === 'inline' && it.el.parentElement && it.el.parentElement !== body) own.push(it.el.parentElement)
      for (const E of own) {
        if (seen.has(E)) continue
        seen.add(E)
        const s = css(E)
        const hx = s.overflowX === 'hidden' || s.overflowX === 'clip'
        const hy = s.overflowY === 'hidden' || s.overflowY === 'clip'
        if ((!hx && !hy) || s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none')) continue
        const fs = parseFloat(s.fontSize) || 16
        const overX = hx && E.clientWidth > 0 ? E.scrollWidth - E.clientWidth : 0
        const overY = hy && E.clientHeight > 0 ? E.scrollHeight - E.clientHeight : 0
        if (overX <= Math.max(2, fs * 0.1) && overY <= Math.max(4, fs * 0.25)) continue
        clipped += 1
        flagged.add(it.unit)
        const what = overX > Math.max(2, fs * 0.1) ? `框宽 ${E.clientWidth}px，文字要 ${E.scrollWidth}px` : `框高 ${E.clientHeight}px，文字要 ${E.scrollHeight}px`
        add('text-clipped', 'warn', `文字被自己的框裁掉了（${what}）：${describeEl(E)}——加宽 / 加高框、缩小字号或允许换行（别靠 overflow:hidden 硬裁）`, describeEl(E))
        break
      }
    }
    // 这一帧停稳了、看得见、没毛病的文字块：别的帧里它们的问题只是入场 / 出场途中的一瞬间
    const ok = new Set()
    for (const it of items) {
      if (ok.size >= 200) break
      if (it.motion === 'moving' || it.inCanvas <= 0 || flagged.has(it.unit)) continue
      ok.add(describeEl(it.unit))
    }
    return { texts, ok: [...ok] }
  }

  /** SVG：路径 / 属性是 NaN、整个 SVG 没画出东西、内容画在可视范围外。返回这一帧检查过、没毛病的 SVG */
  function auditSvg(W, H, add, motion) {
    const ok = []
    const BAD = ['NaN', 'Infinity', 'undefined']
    const ATTRS = ['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'width', 'height', 'transform', 'points', 'dx', 'dy']
    const sel = []
    for (const a of ATTRS) for (const b of BAD) sel.push(`svg [${a}*="${b}"]`)
    for (const b of BAD) sel.push(`svg[width*="${b}"]`, `svg[height*="${b}"]`, `svg[viewBox*="${b}"]`)
    let bad = []
    try {
      bad = document.querySelectorAll(sel.join(','))
    } catch (e) {
      bad = []
    }
    let nanPaths = 0
    let nanShapes = 0
    let pathSample = null
    let shapeSample = null
    const badRe = /NaN|Infinity|undefined/
    for (const el of bad) {
      if (el.localName === 'path' && badRe.test(el.getAttribute('d') || '')) {
        nanPaths += 1
        if (!pathSample) pathSample = el
        continue
      }
      nanShapes += 1
      if (!shapeSample) {
        const attr = [...ATTRS, 'viewBox'].find((a) => badRe.test(el.getAttribute(a) || ''))
        shapeSample = { el, attr, value: attr ? String(el.getAttribute(attr)).slice(0, 40) : '' }
      }
    }
    if (nanPaths) {
      const d = String(pathSample.getAttribute('d') || '').slice(0, 36)
      add('svg-nan', 'error', `${nanPaths} 条 SVG 路径的 d 里是 NaN（${describeEl(pathSample)} d="${d}…"），这些形状画不出来：数据没读到 / 字段名不对 / 投影或比例尺算出 NaN——console.log 一条数据和 projection([经度, 纬度]) 看看；d3 地图用 projection.fitSize([宽, 高], geojson)`, describeEl(pathSample))
    }
    if (nanShapes) {
      add('svg-nan', 'error', `${nanShapes} 个 SVG 图形的属性是 NaN / undefined（${describeEl(shapeSample.el)} ${shapeSample.attr}="${shapeSample.value}"）：比例尺的 domain 或数据字段不对（d3.extent / max 拿到了 undefined？）`, describeEl(shapeSample.el))
    }
    // 整个 SVG 自己、祖先或里面的元素正在动（角色从画外跳进来、图形在长出来）：这一帧的空白 / 出框不算
    const inMotion = (svg) => {
      for (let e = svg; e && e.nodeType === 1; e = e.parentElement) if (motion.moving.has(e)) return true
      for (const m of motion.moving) if (svg.contains(m)) return true
      return false
    }
    let checked = 0
    for (const svg of document.getElementsByTagName('svg')) {
      if (checked >= 24) break
      if (svg.ownerSVGElement) continue
      const rc = svg.getBoundingClientRect()
      if (rc.width < 80 || rc.height < 80 || rc.right <= 0 || rc.bottom <= 0 || rc.left >= W || rc.top >= H) continue
      const cs = getComputedStyle(svg)
      if (cs.visibility !== 'visible' || cs.display === 'none') continue
      let op = 1
      for (let e = svg; e && e.nodeType === 1; e = e.parentElement) op *= parseFloat(getComputedStyle(e).opacity) || 0
      if (op <= 0.05 || inMotion(svg)) continue
      checked += 1
      let bb = null
      try {
        bb = svg.getBBox()
      } catch (e) {
        bb = null
      }
      if (!bb) continue
      const label = describeEl(svg).replace(/「.*$/, '')
      if (bb.width === 0 && bb.height === 0) {
        add('svg-empty', 'error', `SVG 没画出东西（${label}，${Math.round(rc.width)}×${Math.round(rc.height)}px，里面的图形总尺寸是 0）：数据没读到、路径全是 NaN，或者画之前脚本就出错了`, label)
        continue
      }
      const vb = svg.viewBox && svg.viewBox.baseVal
      const view = vb && vb.width > 0 && vb.height > 0 ? { l: vb.x, t: vb.y, r: vb.x + vb.width, b: vb.y + vb.height } : { l: 0, t: 0, r: svg.clientWidth || rc.width, b: svg.clientHeight || rc.height }
      const box = { l: bb.x, t: bb.y, r: bb.x + Math.max(bb.width, 1), b: bb.y + Math.max(bb.height, 1) }
      const inView = areaOf(clipTo(box, view))
      if (inView / Math.max(1, areaOf(box)) < 0.02) {
        add('svg-offview', 'error', `SVG 里的东西都画在它的可视范围外（内容在 x ${Math.round(box.l)}–${Math.round(box.r)}、y ${Math.round(box.t)}–${Math.round(box.b)}，可视范围 ${Math.round(view.l)} ${Math.round(view.t)} ${Math.round(view.r - view.l)}×${Math.round(view.b - view.t)}）：${label}——投影 / 比例尺没对准画布（d3 用 projection.fitSize([宽, 高], geojson)），或检查 translate / viewBox`, label)
      } else if (svg.getElementsByTagName('path').length >= 20 && inView / Math.max(1, areaOf(view)) < 0.015) {
        add('svg-tiny', 'warn', `SVG 画的东西只占它的 ${Math.max(0.1, Math.round((inView / areaOf(view)) * 1000) / 10)}%（${label}）：投影 / 比例尺没按画布放大——d3 用 projection.fitSize([宽, 高], geojson) 或 fitExtent`, label)
      } else ok.push(label)
    }
    return ok
  }

  function auditImages(add) {
    const broken = []
    for (const img of document.images) {
      if (broken.length >= 20) break
      const src = img.getAttribute('src')
      if (src && img.complete && img.naturalWidth === 0) broken.push(img)
    }
    if (!broken.length) return
    const src = String(broken[0].currentSrc || broken[0].src || '').slice(0, 90)
    add('img-broken', 'error', `${broken.length} 张图片没加载出来（${describeEl(broken[0])} ${src}）：路径不对或被拦截（场景里不许联网）——用户素材用 write_mg_scene 的 assets 传、代码里 MG.asset('名字')；场景自带的图放进 files 用相对路径`, describeEl(broken[0]))
  }

  /**
   * 这一帧的画面自检。永远不抛错，最多 12 条（错误在前）。
   * ok = 这一帧停稳了、没毛病的文字块 / SVG（描述和 findings 里的 el 同一种写法）：宿主据此把「只在入场途中出现一下」的问题去掉
   */
  function audit() {
    const started = native.Date.now()
    const findings = []
    const add = (kind, level, msg, el, extra) => {
      if (findings.length < 40) findings.push({ kind, level, msg: String(msg).slice(0, 300), el: String(el || '').slice(0, 120), ...(extra || {}) })
    }
    const W = MG.config.width
    const H = MG.config.height
    let texts = 0
    let ok = []
    let motion = { moving: new Set(), exited: new Set(), animated: new Set() }
    try {
      motion = motionSets()
    } catch (e) {
      // 读不了动画状态就当都停着
    }
    try {
      const r = auditTexts(W, H, add, motion)
      texts = r.texts
      ok = r.ok
    } catch (e) {
      // 自检自己出错不影响出片
    }
    try {
      ok = ok.concat(auditSvg(W, H, add, motion))
    } catch (e) {
      // 同上
    }
    try {
      auditImages(add)
    } catch (e) {
      // 同上
    }
    const rank = { error: 0, warn: 1, info: 2 }
    findings.sort((a, b) => (rank[a.level] ?? 3) - (rank[b.level] ?? 3))
    return { texts, findings: findings.slice(0, MAX_FINDINGS), ok: ok.slice(0, 240), ms: native.Date.now() - started }
  }

  /** MGStudio 的报告（window.__mgStudio），转成可以跨进程传的纯数据 */
  /** 场景自己写下的报告（window.__mgExtra，例如歌词动效的行 / 镜头清单），转成能跨进程传的纯数据；太大就不带 */
  function extraReport() {
    const s = window.__mgExtra
    if (!s || typeof s !== 'object') return null
    try {
      const text = JSON.stringify(s)
      if (text && text.length < 400000) return JSON.parse(text)
    } catch (e) {
      report('extra', e)
    }
    return null
  }

  function studioReport() {
    const s = window.__mgStudio
    if (!s || typeof s !== 'object') return null
    try {
      const text = JSON.stringify(s)
      if (text && text.length < 200000) return JSON.parse(text)
    } catch (e) {
      // 带循环引用 / 太大：只留问题清单
    }
    try {
      return JSON.parse(JSON.stringify({ error: s.error, duration: s.duration, missingFonts: s.missingFonts, issues: Array.isArray(s.issues) ? s.issues.slice(0, 60) : [] }))
    } catch (e) {
      return null
    }
  }

  const __mg = {
    version: 1,
    /** ready() 现在卡在哪一步（宿主等超时的时候拿它说清楚原因） */
    phase: '未开始',
    /**
     * 场景里的动画事件（GSAP 补间 + CSS 动画），按时间排好：
     * { kind: pop/slam/enter/exit/move/spin/move3d/count/type/draw/reveal/fade-in/scale/style, t0, t1, at（声音该对的那一刻）,
     *   hits（stagger 逐个的每一下）, land（到位砸停的那一下）, n, target, weight 0–1（这个动作在画面里有多显眼）}。
     * 每次调用都把新出现的补间累积进来：宿主加载完调一次、推进完再调一次。
     */
    events() {
      try {
        collectEvents()
      } catch (e) {
        report('events', e)
      }
      return [...eventLog.values()].filter(Boolean).sort((a, b) => a.t0 - b.t0 || b.weight - a.weight).slice(0, 400)
    },
    errors,
    warnings,
    /** 宿主补在每个内联模块脚本末尾：这个模块跑完了（含顶层 await） */
    moduleDone(i) {
      modulesDone.add(i)
    },
    get time() {
      return T
    },
    /** 场景声明的声音：MG.sfx 的音效点 + MG.music 的配乐（宿主抽帧 / 渲染完读走，按时间排好） */
    sound() {
      const cues = soundCues.map((c) => {
        const out = {}
        for (const [k, v] of Object.entries(c)) if (v !== undefined) out[k] = v
        return out
      })
      cues.sort((a, b) => a.at - b.at)
      let music = null
      if (musicSpec) {
        music = {}
        for (const [k, v] of Object.entries(musicSpec)) if (v !== undefined) music[k] = v
      }
      return { cues, music }
    },
    /**
     * 当前这一帧的画面自检（宿主 seek 完调用）：{ texts: 看得见的文字元素数, findings: [{ kind, level, msg, el }], ms }。
     * kind：text-offscreen / text-small / text-overlap / text-clipped / svg-nan / svg-empty / svg-offview / svg-tiny / img-broken
     */
    audit() {
      try {
        return audit()
      } catch (e) {
        return { texts: 0, findings: [], ms: 0 }
      }
    },
    /** 等页面、字体、图片、视频、MG.delay 全部就绪。返回诊断信息 */
    ready() {
      if (readyPromise) return readyPromise
      readyPromise = (async () => {
        __mg.phase = '页面 load 事件'
        if (document.readyState !== 'complete') await new Promise((r) => window.addEventListener('load', r, { once: true }))
        __mg.phase = `模块脚本跑完（${modulesDone.size}/${EXPECTED_MODULES}）`
        await waitModules()
        __mg.phase = '字体'
        await waitFonts()
        __mg.phase = '图片'
        await waitImages()
        __mg.phase = '视频'
        await waitVideos()
        __mg.phase = 'MG.delay 里的准备'
        await waitDelays()
        // 准备里新插进来的图片（地图、图标、贴图）也要等解码完
        __mg.phase = '准备阶段新加的图片'
        await waitImages()
        await waitFonts()
        __mg.phase = '就绪'
        await nextPaint()
        return __mg.info()
      })()
      return readyPromise
    },
    /** 推进到第 frame 帧（只能往前）。返回 false = 要求宿主重新加载页面 */
    async seek(frame) {
      const f = Math.max(0, Math.floor(frame))
      if (f < frameNo) return false
      const dt = 1 / FPS
      if (!started) {
        started = true
        frameNo = 0
        step(0, 0)
      }
      // 跳着往前（预览某个时间点）也逐帧对齐时间线：tl.call 里 setOption 的 ECharts、
      // 靠 rAF 推进的库（anime / Matter / 自己写的累积动画）才会在「调用之后」继续走帧，和整段渲染逐帧一致。
      // 中间帧不跑 onRender（整帧绘制只在要截图的这一帧做一次）
      while (frameNo < f) {
        frameNo += 1
        step(frameNo / FPS, dt)
        if (frameNo < f) applyTimelines()
      }
      /**
       * 视频先对齐到这一帧再整帧绘制。把 <video> 画进 canvas 的场景（图文片的视频底，kit/reel.js）
       * 在 onRender 里读的是视频「当前」那一帧：先画后对齐的话，画进去的永远是上一次 seek 的那一帧，
       * 跳着往前预览（中间帧不对齐视频）时更是一直停在第 0 帧。DOM 里直接摆的 <video> 不受影响
       * （截图在 seek 返回之后）；绘制里新建的 <video> 由后面那次对齐接住，已经对齐过的不会再 seek。
       */
      const pre = syncVideos()
      if (pre) await pre
      applyExact()
      const vw = syncVideos()
      if (vw) await vw
      for (let round = 0; round < 4 && delays.length; round += 1) {
        const batch = delays.splice(0, delays.length)
        await Promise.all(batch)
      }
      return true
    },
    info() {
      const g = window.gsap
      let gsapDuration = null
      try {
        if (g && g.globalTimeline) {
          let end = 0
          let child = g.globalTimeline.getChildren ? g.globalTimeline.getChildren(false, true, true) : []
          for (const c of child) end = Math.max(end, c.startTime() + c.totalDuration())
          gsapDuration = Number(end.toFixed(3))
        }
      } catch (e) {
        report('info', e)
      }
      let registeredEnd = 0
      for (const key of Object.keys(window.__timelines)) {
        const tl = window.__timelines[key]
        if (tl && typeof tl.totalDuration === 'function') registeredEnd = Math.max(registeredEnd, tl.totalDuration())
      }
      return {
        width: MG.config.width,
        height: MG.config.height,
        fps: FPS,
        duration: DURATION,
        // 按库的 API 判断，不能只看 window.xxx：id="d3" 的元素也会出现在 window.d3 上（DOM 具名访问）
        libs: {
          gsap: typeof (window.gsap && window.gsap.timeline) === 'function',
          anime: Boolean(window.anime && (typeof window.anime.animate === 'function' || typeof window.anime.createTimeline === 'function')),
          d3: typeof (window.d3 && window.d3.select) === 'function',
          echarts: typeof (window.echarts && window.echarts.init) === 'function',
          lottie: typeof ((window.lottie || window.bodymovin) || {}).loadAnimation === 'function',
          matter: typeof (window.Matter && window.Matter.Engine) === 'object',
          rough: typeof (window.rough && window.rough.svg) === 'function',
          three: [...document.querySelectorAll('script[type="module"]')].some((s) => /from\s+['"](three|kb-mg:\/\/lib\/mg\/kit\/(globe3d|product3d))/.test(s.textContent || '')),
          katex: typeof (window.katex && window.katex.render) === 'function',
          mathjax: typeof (window.MathJax && window.MathJax.tex2svg) === 'function',
          dagre: typeof (window.dagre && window.dagre.layout) === 'function',
          hljs: typeof (window.hljs && window.hljs.highlight) === 'function',
          xkcd: typeof window.chartXkcd === 'object' && Boolean(window.chartXkcd)
        },
        kits: window.MGKit ? Object.keys(window.MGKit) : [],
        gsapEnd: gsapDuration,
        registeredEnd: Number(registeredEnd.toFixed(3)),
        seekables: seekables.length,
        onFrame: frameFns.length,
        onRender: renderFns.length,
        rafPending: rafQueue.size,
        timers: timers.size,
        animations: document.getAnimations ? document.getAnimations().length : 0,
        videos: document.querySelectorAll('video').length,
        images: document.images.length,
        elements: document.body ? document.body.getElementsByTagName('*').length : 0,
        textSample: document.body ? (document.body.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 160) : '',
        sound: { cues: soundCues.length, music: Boolean(musicSpec) },
        // 声明式分镜层 MGStudio 搭完写下的报告（时长、镜头、问题、缺的字体）；没用它是 null
        studio: studioReport(),
        extra: extraReport(),
        errors: errors.slice(),
        warnings: warnings.slice()
      }
    }
  }
  window.__mg = __mg

  window.addEventListener('error', (e) => {
    if (e && e.target && e.target !== window && e.target.tagName) {
      report('resource', new Error('资源加载失败：<' + e.target.tagName.toLowerCase() + '> ' + (e.target.src || e.target.href || '')))
      return
    }
    report('error', e.error || e.message, e.filename ? e.filename.split('/').pop() + ':' + e.lineno : '')
  }, true)
  window.addEventListener('unhandledrejection', (e) => report('promise', e.reason))
  const origError = console.error.bind(console)
  console.error = (...args) => {
    report('console', args.map((a) => (a && a.message) || String(a)).join(' '))
    origError(...args)
  }
})()
