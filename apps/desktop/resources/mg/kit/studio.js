/**
 * MGKit.studio —— 声明式 MG 分镜：写一份 JSON（主题 + 镜头 + 元素），排版、字体、配色、入场出场、镜头运动、转场、音效由程序按专业规则完成。依赖 GSAP。
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/mg/kit/studio.js"></script>      会自动带上主题 / 组件 / 转场分包（studio-*.js）
 *   <div id="stage"></div>
 *   <script>MGStudio.build(document.getElementById('stage'), MG.params.studio)</script>
 * 平时不用手写：compose_mg_scene 收分镜 JSON 自动生成场景。手写场景也能调用（build 返回 Promise，已自动 MG.delay）。
 *
 * 分镜 spec：
 *   theme     主题名：决定配色、字体、背景质感、动效性格、默认转场和音效（清单：mg_reference topic=studio）
 *   palette   可选，覆盖主题颜色 { bg, fg, muted, surface, border, accent, accent2, accent3 }
 *   sound     'auto'（默认，按元素配音效）| 'sparse' | 'rich' | 'none'
 *   outro     'hold'（默认，停在最后）| 'fade'（最后淡出）
 *   shots     镜头数组，每个镜头：
 *     dur        秒，默认 4（相邻镜头有转场时重叠转场的时长）
 *     layout     版式 title | center | split | visual | stack | grid | full | lower-third | free；不写按元素自动选
 *     side       split / title 里画面放哪边：right（默认）| left
 *     align      文字对齐 start | center | end
 *     camera     镜头运动 push | pull | drift | pan-left | pan-right | rise | zoom | shake | none
 *     transition 从上一镜头进入本镜头的转场：名字或 { type, dur }
 *     bg         主题的背景变体（可选）
 *     items      元素数组 { type, …组件参数, at?, dur?, enter?, exit?, slot? }
 * 文字写法：**重点** 用强调色；==高亮== 荧光笔划出；\n 换行。
 * 元素通用字段：at = 相对本镜头开头第几秒入场（不写就自动编排：错峰、换缓动、先主体后细节）；enter / exit = 预设名；slot = 放进版式哪一格。
 * 查询：MGStudio.catalog()（主题 / 版式 / 组件参数 / 转场 / 镜头 / 入场出场）；MGStudio.validate(spec) → { spec, issues, duration }。
 * 结果：window.__mgStudio = { duration, shots, issues, sounds }；问题同时进 MG.warn。
 */
; (function () {
  'use strict'
  const G = typeof window !== 'undefined' ? window : globalThis
  if (G.MGStudio && G.MGStudio.__core) return

  const VERSION = 1
  const KIT = 'kb-mg://lib/mg/kit/'
  const PARTS = ['studio-fx', 'studio-themes', 'studio-text', 'studio-data', 'studio-visual']
  const HAS_DOM = typeof document !== 'undefined' && typeof document.createElement === 'function'

  // ───────────── 小工具 ─────────────
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
  const r3 = (v) => Math.round(v * 1000) / 1000
  const clone = (v) => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v)
  function hash32(str) {
    let h = 2166136261 >>> 0
    const s = String(str)
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return h >>> 0
  }
  /** 无状态随机数：同样的 (seed, a, b) 永远同一个值，范围 [0,1) */
  function rand01(seed, a, b) {
    let t = ((seed >>> 0) ^ Math.imul((a | 0) + 1, 0x9e3779b1) ^ Math.imul((b | 0) + 7, 0x85ebca77)) >>> 0
    t = (t + 0x6d2b79f5) >>> 0
    let x = Math.imul(t ^ (t >>> 15), 1 | t)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
  function deepMerge(a, b) {
    const out = Object.assign({}, a)
    if (!isObj(b)) return out
    for (const [k, v] of Object.entries(b)) out[k] = isObj(v) && isObj(a && a[k]) ? deepMerge(a[k], v) : v
    return out
  }
  function lev(a, b) {
    if (a === b) return 0
    const m = a.length
    const n = b.length
    if (!m) return n
    if (!n) return m
    let prev = new Array(n + 1)
    let cur = new Array(n + 1)
    for (let j = 0; j <= n; j++) prev[j] = j
    for (let i = 1; i <= m; i++) {
      cur[0] = i
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      const tmp = prev
      prev = cur
      cur = tmp
    }
    return prev[n]
  }

  // ───────────── 注册表 ─────────────
  const R = { themes: {}, components: {}, layouts: {}, transitions: {}, cameras: {}, enters: {}, exits: {} }
  const ALIAS = { themes: {}, components: {}, layouts: {}, transitions: {}, cameras: {}, enters: {}, exits: {} }
  const KIND_LABEL = { themes: '主题', components: '组件', layouts: '版式', transitions: '转场', cameras: '镜头运动', enters: '入场预设', exits: '出场预设' }

  function register(kind, name, def) {
    if (!name || typeof name !== 'string') throw new Error('MGStudio：' + KIND_LABEL[kind] + '名字必须是字符串')
    const d = Object.assign({}, def, { name })
    R[kind][name] = d
    for (const a of def.aliases || []) ALIAS[kind][String(a).toLowerCase()] = name
    return d
  }

  /** 按名字找：原名 → 小写 → 别名 → 分隔符归一 → 编辑距离最近的（猜的会标 guessed） */
  function resolveName(kind, raw) {
    if (raw == null || raw === '') return { name: null }
    const s = String(raw).trim()
    const table = R[kind]
    if (table[s]) return { name: s }
    const low = s.toLowerCase()
    if (table[low]) return { name: low }
    if (ALIAS[kind][low]) return { name: ALIAS[kind][low], alias: true }
    const norm = low.replace(/[\s_]+/g, '-')
    if (table[norm]) return { name: norm }
    if (ALIAS[kind][norm]) return { name: ALIAS[kind][norm], alias: true }
    let best = null
    let score = Infinity
    for (const c of Object.keys(table).concat(Object.keys(ALIAS[kind]))) {
      const cl = c.toLowerCase()
      const contains = cl.includes(norm) || norm.includes(cl)
      const d = lev(norm, cl) - (contains ? Math.min(cl.length, norm.length) * 0.6 : 0)
      if (d < score) {
        score = d
        best = c
      }
    }
    const target = best && (table[best] ? best : ALIAS[kind][best.toLowerCase()])
    if (target && score <= Math.max(1.5, norm.length * 0.4)) return { name: target, guessed: true, from: s }
    return { name: null, unknown: s }
  }
  const namesOf = (kind, max) => Object.keys(R[kind]).slice(0, max || 60).join('、')

  function pushIssue(issues, level, path, msg, fix) {
    if (!issues) return
    if (issues.length > 200) return
    issues.push({ level, path: path || '', msg, fix: fix || '' })
  }

  // ───────────── 分镜校验（不碰 DOM：主进程也会在 Node 里跑这一段） ─────────────
  const COMMON_ITEM_FIELDS = new Set(['type', 'at', 'dur', 'enter', 'exit', 'slot', 'id', 'x', 'y', 'w', 'h', 'z', 'notes', 'role'])
  const SOUND_MODES = ['auto', 'sparse', 'rich', 'none']

  function normalizeSpec(raw, issues) {
    let spec = raw
    if (typeof spec === 'string') {
      try {
        spec = JSON.parse(spec)
      } catch (err) {
        pushIssue(issues, 'error', 'spec', '分镜不是合法 JSON：' + (err && err.message))
        spec = {}
      }
    }
    if (Array.isArray(spec)) spec = { shots: spec }
    if (!isObj(spec)) spec = {}
    const out = {}
    const fallbackTheme = R.themes.clean ? 'clean' : Object.keys(R.themes)[0] || 'clean'
    if (spec.theme == null || spec.theme === '') out.theme = fallbackTheme
    else {
      const th = resolveName('themes', spec.theme)
      if (!th.name) {
        pushIssue(issues, 'warn', 'theme', `没有主题「${spec.theme}」，先用 ${fallbackTheme}`, '可选：' + namesOf('themes'))
        out.theme = fallbackTheme
      } else {
        out.theme = th.name
        if (th.guessed) pushIssue(issues, 'info', 'theme', `主题「${th.from}」按「${th.name}」处理`)
      }
    }
    out.palette = isObj(spec.palette) ? spec.palette : null
    out.fonts = isObj(spec.fonts) ? spec.fonts : null
    out.seed = Number.isFinite(Number(spec.seed)) && spec.seed !== null && spec.seed !== '' ? Number(spec.seed) : null
    out.sound = spec.sound === false ? 'none' : SOUND_MODES.includes(spec.sound) ? spec.sound : 'auto'
    out.outro = spec.outro === 'fade' ? 'fade' : 'hold'
    let shots = spec.shots
    if (!Array.isArray(shots)) {
      if (Array.isArray(spec.items)) shots = [spec]
      else {
        pushIssue(issues, 'error', 'shots', '分镜里没有 shots（镜头数组）', '写成 { theme, shots:[{ dur, items:[…] }] }')
        shots = []
      }
    }
    if (shots.length > 40) {
      pushIssue(issues, 'warn', 'shots', `镜头太多（${shots.length} 个），只用前 40 个；长片拆成几个场景`)
      shots = shots.slice(0, 40)
    }
    out.shots = shots.map((s, i) => normalizeShot(s, i, issues))
    return out
  }

  function normalizeTransition(v, P, issues) {
    if (v == null || v === '') return null
    let type = v
    let dur = null
    if (isObj(v)) {
      type = v.type || v.name
      if (Number.isFinite(Number(v.dur))) dur = clamp(Number(v.dur), 0, 3)
    }
    const r = resolveName('transitions', type)
    if (!r.name) {
      pushIssue(issues, 'warn', P, `没有转场「${type}」，用主题默认`, '可选：' + namesOf('transitions'))
      return null
    }
    if (r.guessed) pushIssue(issues, 'info', P, `转场「${r.from}」按「${r.name}」处理`)
    return { name: r.name, dur }
  }

  function normalizeShot(s, i, issues) {
    const P = `shots[${i}]`
    if (!isObj(s)) {
      pushIssue(issues, 'error', P, '镜头必须是对象 { dur, items:[…] }')
      s = {}
    }
    const o = { index: i }
    let dur = Number(s.dur != null ? s.dur : s.duration != null ? s.duration : 4)
    if (!Number.isFinite(dur)) dur = 4
    if (dur < 0.6 || dur > 60) {
      pushIssue(issues, 'warn', P + '.dur', `镜头时长 ${dur}s 超出 0.6–60，已夹到范围内`)
      dur = clamp(dur, 0.6, 60)
    }
    o.dur = dur
    if (s.layout != null && s.layout !== '') {
      const r = resolveName('layouts', s.layout)
      if (r.name) {
        o.layout = r.name
        if (r.guessed) pushIssue(issues, 'info', P + '.layout', `版式「${r.from}」按「${r.name}」处理`)
      } else pushIssue(issues, 'warn', P + '.layout', `没有版式「${s.layout}」，按元素自动选`, '可选：' + namesOf('layouts'))
    }
    o.side = s.side === 'left' ? 'left' : 'right'
    o.align = ['start', 'center', 'end'].includes(s.align) ? s.align : null
    if (s.camera != null && s.camera !== '') {
      const r = resolveName('cameras', s.camera)
      if (r.name) o.camera = r.name
      else pushIssue(issues, 'warn', P + '.camera', `没有镜头运动「${s.camera}」，用主题默认`, '可选：' + namesOf('cameras'))
    }
    if (s.transition != null && s.transition !== '') {
      if (i === 0) pushIssue(issues, 'info', P + '.transition', '第一个镜头前面没有镜头，transition 不起作用（场景之间的转场在时间线上加）')
      else o.transition = normalizeTransition(s.transition, P + '.transition', issues)
    }
    o.bg = typeof s.bg === 'string' && s.bg ? s.bg : null
    o.exits = s.exits === 'auto' || s.exits === true ? 'auto' : null
    const items = Array.isArray(s.items) ? s.items : s.items ? [s.items] : []
    if (!items.length) pushIssue(issues, 'warn', P + '.items', `镜头 ${i + 1} 里没有元素`)
    o.items = []
    items.forEach((it, k) => {
      const n = normalizeItem(it, `${P}.items[${k}]`, issues)
      if (n) o.items.push(n)
    })
    if (Array.isArray(s.sfx))
      o.sfx = s.sfx
        .filter(isObj)
        .map((x) => ({ at: Math.max(0, Number(x.at) || 0), id: String(x.id || x.sfx || ''), gain: Number.isFinite(Number(x.gain)) && x.gain !== null ? Number(x.gain) : undefined }))
        .filter((x) => x.id)
    if (typeof s.notes === 'string') o.notes = s.notes
    return o
  }

  function aliasKeyOf(decl, key) {
    for (const [k, d] of Object.entries(decl)) if (d && d.alias && [].concat(d.alias).includes(key)) return k
    return null
  }

  function normalizeItem(it, P, issues) {
    if (typeof it === 'string') it = { type: 'text', text: it }
    if (!isObj(it)) {
      pushIssue(issues, 'warn', P, '元素必须是对象，已跳过')
      return null
    }
    const r = resolveName('components', it.type)
    if (!r.name) {
      pushIssue(issues, 'error', P + '.type', it.type ? `没有组件「${it.type}」，已跳过` : '元素缺 type，已跳过', '可选：' + namesOf('components', 90))
      return null
    }
    if (r.guessed) pushIssue(issues, 'info', P + '.type', `组件「${r.from}」按「${r.name}」处理`)
    const comp = R.components[r.name]
    const out = { type: r.name }
    if (it.at != null && it.at !== '') {
      const at = Number(it.at)
      if (Number.isFinite(at) && at >= 0) out.at = at
      else pushIssue(issues, 'warn', P + '.at', 'at 要写 ≥ 0 的秒数（相对本镜头开头），已改成自动编排')
    }
    if (it.dur != null && Number.isFinite(Number(it.dur))) out.dur = clamp(Number(it.dur), 0.05, 20)
    for (const k of ['enter', 'exit']) {
      if (it[k] == null || it[k] === '') continue
      const kind = k === 'enter' ? 'enters' : 'exits'
      const rr = resolveName(kind, it[k])
      if (rr.name) out[k] = rr.name
      else pushIssue(issues, 'warn', `${P}.${k}`, `没有${KIND_LABEL[kind]}「${it[k]}」，用默认`, '可选：' + namesOf(kind, 60))
    }
    if (typeof it.slot === 'string' && it.slot) out.slot = it.slot
    if (typeof it.id === 'string' && /^[A-Za-z][\w-]{0,40}$/.test(it.id)) out.id = it.id
    for (const k of ['x', 'y', 'w', 'h']) if (it[k] !== null && it[k] !== '' && it[k] !== undefined && Number.isFinite(Number(it[k]))) out[k] = Number(it[k])
    if (Number.isFinite(Number(it.z)) && it.z !== null && it.z !== '') out.z = Number(it.z)
    const decl = comp.props || {}
    const props = {}
    for (const [key, d] of Object.entries(decl)) {
      let v = it[key]
      if (v === undefined && d.alias) {
        for (const a of [].concat(d.alias)) {
          if (it[a] !== undefined) {
            v = it[a]
            break
          }
        }
      }
      if (v === undefined || v === null || v === '') {
        if (d.required) {
          pushIssue(issues, 'error', `${P}.${key}`, `组件 ${r.name} 缺必填参数 ${key}${d.desc ? '（' + d.desc + '）' : ''}，已跳过`, comp.example ? '例：' + JSON.stringify(comp.example) : '')
          return null
        }
        if (d.default !== undefined) props[key] = clone(d.default)
        continue
      }
      props[key] = coerceProp(v, d, `${P}.${key}`, issues)
    }
    const unknown = Object.keys(it).filter((k) => !COMMON_ITEM_FIELDS.has(k) && !(k in decl) && !aliasKeyOf(decl, k))
    if (unknown.length) pushIssue(issues, 'info', P, `组件 ${r.name} 不认识 ${unknown.join('、')}（它的参数：${Object.keys(decl).join('、') || '无'}）`)
    out.props = props
    return out
  }

  function coerceProp(v, d, P, issues) {
    switch (d.type) {
      case 'number': {
        const n = Number(v)
        if (!Number.isFinite(n)) {
          pushIssue(issues, 'warn', P, `要数字，收到 ${JSON.stringify(v)}`)
          return d.default !== undefined ? d.default : 0
        }
        let x = n
        if (d.min != null && x < d.min) x = d.min
        if (d.max != null && x > d.max) x = d.max
        if (x !== n) pushIssue(issues, 'info', P, `${n} 超出 ${d.min != null ? d.min : '-∞'}–${d.max != null ? d.max : '∞'}，按 ${x}`)
        return x
      }
      case 'boolean':
        return v === true || v === 'true' || v === 1 || v === '1'
      case 'enum': {
        const s = String(v)
        if (d.options.includes(s)) return s
        const low = s.toLowerCase()
        let hit = d.options.find((o) => String(o).toLowerCase() === low)
        if (!hit) {
          let best = null
          let score = Infinity
          for (const o of d.options) {
            const dd = lev(low, String(o).toLowerCase())
            if (dd < score) {
              score = dd
              best = o
            }
          }
          if (best != null && score <= Math.max(1, low.length * 0.34)) hit = best
        }
        if (hit != null) {
          pushIssue(issues, 'info', P, `「${s}」按「${hit}」处理`)
          return hit
        }
        pushIssue(issues, 'warn', P, `「${s}」不在可选值里（${d.options.join(' / ')}），用默认 ${d.default}`)
        return d.default
      }
      case 'text':
      case 'string':
      case 'color':
      case 'icon':
      case 'asset': {
        const s = typeof v === 'string' ? v : typeof v === 'number' ? String(v) : JSON.stringify(v)
        if (d.max && d.type === 'text' && Array.from(s.replace(/\*\*|==/g, '')).length > d.max)
          pushIssue(issues, 'warn', P, `文字 ${Array.from(s).length} 字，超过建议的 ${d.max} 字：视频里一眼读不完，删短或拆成两个元素`)
        return s
      }
      case 'list': {
        if (Array.isArray(v)) return v
        if (typeof v === 'string')
          return v
            .split(/\n|；|;|\|/)
            .map((x) => x.trim())
            .filter(Boolean)
        pushIssue(issues, 'warn', P, '要数组')
        return []
      }
      case 'array':
        return Array.isArray(v) ? v : [v]
      case 'object':
        return isObj(v) ? v : {}
      default:
        return v
    }
  }

  // ───────────── 镜头时间规划（转场重叠：总长 = Σ镜头 − Σ转场） ─────────────
  /** 主题默认转场；写成数组 = 轮换（第一个是主转场，其余是点缀：一种转场用 60–70% 的切换，1–2 种点缀） */
  function trDefault(theme, i) {
    let t = theme && theme.transition
    if (Array.isArray(t)) t = t.length ? t[((i || 1) - 1) % t.length] : null
    if (!t) return { name: 'fade', dur: null }
    if (typeof t === 'string') return { name: t, dur: null }
    return { name: t.type || t.name || 'fade', dur: Number.isFinite(Number(t.dur)) ? Number(t.dur) : null }
  }
  function planShots(shots, theme) {
    const plan = []
    let prevEnd = 0
    shots.forEach((s, i) => {
      let tr = { name: 'cut', dur: 0, def: R.transitions.cut || null }
      if (i > 0) {
        const want = s.transition || trDefault(theme, i)
        const def = R.transitions[want.name] || R.transitions.fade || null
        let d = want.dur != null ? want.dur : def && def.dur != null ? def.dur : 0.6
        d = Math.max(0, Math.min(d, plan[i - 1].dur * 0.45, s.dur * 0.45))
        tr = { name: def ? def.name : 'cut', dur: def ? d : 0, def }
      }
      const start = i === 0 ? 0 : prevEnd - tr.dur
      const end = start + s.dur
      plan.push({ index: i, spec: s, start, end, dur: s.dur, trIn: tr })
      prevEnd = end
    })
    return plan
  }

  // ───────────── DOM 小工具 ─────────────
  const UNITLESS = new Set(['opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flex', 'flexGrow', 'flexShrink', 'order', 'scale', 'fillOpacity', 'strokeOpacity'])
  function css(el, style) {
    if (!el || !style) return el
    for (const [k, v] of Object.entries(style)) {
      if (v == null) continue
      if (k.startsWith('--')) el.style.setProperty(k, String(v))
      else el.style[k] = typeof v === 'number' && !UNITLESS.has(k) ? v + 'px' : String(v)
    }
    return el
  }
  function mk(tag, cls, parent, style) {
    const el = document.createElement(tag)
    if (cls) el.className = cls
    if (style) css(el, style)
    if (parent) parent.appendChild(el)
    return el
  }
  const SVGNS = 'http://www.w3.org/2000/svg'
  function svgEl(tag, attrs, parent) {
    const el = document.createElementNS(SVGNS, tag)
    if (attrs) for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, String(v))
    if (parent) parent.appendChild(el)
    return el
  }
  function injectCss(id, text) {
    if (!HAS_DOM || !text) return
    if (document.getElementById(id)) return
    const st = document.createElement('style')
    st.id = id
    st.textContent = text
      ; (document.head || document.documentElement).appendChild(st)
  }

  // ───────────── 文字：**重点** / ==高亮== / 换行，逐字拆分（标点跟着前一个字，不落到行首） ─────────────
  const plainText = (text) =>
    String(text == null ? '' : text)
      .replace(/\\n/g, '\n')
      .replace(/\*\*|==/g, '')
  function richFragment(text) {
    const frag = document.createDocumentFragment()
    const lines = String(text == null ? '' : text)
      .replace(/\\n/g, '\n')
      .split('\n')
    for (const line of lines) {
      const holder = lines.length > 1 ? mk('span', 'mgs-line') : frag
      const re = /\*\*([^*]+?)\*\*|==([^=]+?)==/g
      let last = 0
      let m
      while ((m = re.exec(line))) {
        if (m.index > last) holder.appendChild(document.createTextNode(line.slice(last, m.index)))
        const s = mk('span', m[1] != null ? 'mgs-em' : 'mgs-mark')
        s.textContent = m[1] != null ? m[1] : m[2]
        holder.appendChild(s)
        last = re.lastIndex
      }
      if (last < line.length) holder.appendChild(document.createTextNode(line.slice(last)))
      if (holder !== frag) {
        if (!holder.childNodes.length) holder.appendChild(document.createTextNode('\u00a0'))
        frag.appendChild(holder)
      }
    }
    return frag
  }
  function setRich(el, text) {
    el.textContent = ''
    el.appendChild(richFragment(text))
    return el
  }
  const CJK_RE = /[\u2E80-\u9FFF\uF900-\uFAFF\uFE30-\uFE4F\uFF00-\uFFEF]/
  const CLOSE_P = '，。、；：？！」』）》〉】〕”’…—·％'
  const OPEN_P = '「『（《〈【〔“‘'
  /** 拆成可动画的单位：chars = 每个字（西文单词内的字母也拆），words = 西文按词、中文按字。结果缓存在元素上 */
  function splitUnits(root, mode) {
    const want = mode === 'words' ? 'words' : 'chars'
    const cache = root.__mgsSplit || (root.__mgsSplit = {})
    if (cache[want]) return cache[want]
    if (cache.done) {
      const list = Array.from(root.querySelectorAll(want === 'words' ? '.mgs-wd,.mgs-cj' : '.mgs-ch'))
      cache[want] = list
      return list
    }
    const units = []
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    const nodes = []
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n)
    for (const node of nodes) {
      const text = node.nodeValue
      if (!text) continue
      const chars = Array.from(text)
      const frag = document.createDocumentFragment()
      let i = 0
      while (i < chars.length) {
        const c = chars[i]
        if (/\s/.test(c)) {
          let j = i
          while (j < chars.length && /\s/.test(chars[j])) j++
          frag.appendChild(document.createTextNode(chars.slice(i, j).join('')))
          i = j
          continue
        }
        if (CJK_RE.test(c) || OPEN_P.includes(c)) {
          let j = i
          let s = ''
          while (j < chars.length && OPEN_P.includes(chars[j])) s += chars[j++]
          if (j < chars.length && !/\s/.test(chars[j])) s += chars[j++]
          while (j < chars.length && CLOSE_P.includes(chars[j])) s += chars[j++]
          const span = mk('span', 'mgs-ch mgs-cj')
          span.textContent = s
          frag.appendChild(span)
          units.push(span)
          i = j
          continue
        }
        let j = i
        while (j < chars.length && !/\s/.test(chars[j]) && !CJK_RE.test(chars[j]) && !OPEN_P.includes(chars[j])) j++
        const w = mk('span', 'mgs-wd')
        if (want === 'words') {
          w.textContent = chars.slice(i, j).join('')
          units.push(w)
        } else {
          for (const ch of chars.slice(i, j)) {
            const s = mk('span', 'mgs-ch')
            s.textContent = ch
            w.appendChild(s)
            units.push(s)
          }
        }
        frag.appendChild(w)
        i = j
      }
      node.parentNode.replaceChild(frag, node)
    }
    cache[want] = units
    cache.done = true
    return units
  }

  // ───────────── 字体：先加载，再看首选字体到底有没有 ─────────────
  const GENERIC = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'emoji', 'math', 'fangsong', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded'])
  const stackFamilies = (stack) =>
    String(stack || '')
      .split(',')
      .map((s) => s.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean)
  let measureCtx = null
  function fontAvailable(fam) {
    if (!HAS_DOM) return true
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d')
    const s = '永和九年岁在癸丑Hamburgefonstiv0123'
    for (const base of ['monospace', 'serif', 'sans-serif']) {
      measureCtx.font = `40px ${base}`
      const w0 = measureCtx.measureText(s).width
      measureCtx.font = `40px "${fam}", ${base}`
      if (Math.abs(measureCtx.measureText(s).width - w0) > 0.3) return true
    }
    return false
  }
  async function ensureFonts(theme) {
    if (!HAS_DOM || !document.fonts) return []
    const fams = new Set()
    for (const stack of Object.values(theme.fonts || {})) for (const f of stackFamilies(stack)) if (!GENERIC.has(f)) fams.add(f)
    const jobs = []
    for (const f of fams) for (const w of [400, 700, 900]) jobs.push(document.fonts.load(`${w} 40px "${f}"`, '永Aa').catch(() => null))
    await Promise.all(jobs)
    try {
      await document.fonts.ready
    } catch (err) {
      /* 忽略 */
    }
    const missing = []
    for (const [role, stack] of Object.entries(theme.fonts || {})) {
      const fam = stackFamilies(stack)
      const first = fam[0]
      if (first && !GENERIC.has(first) && !fontAvailable(first)) missing.push({ role, family: first, using: fam.find((f) => GENERIC.has(f) || fontAvailable(f)) || '系统默认' })
    }
    return missing
  }

  // ───────────── 字号 / 自动缩字 ─────────────
  const BASE_TYPE = { hero: 0.2, h1: 0.12, h2: 0.082, h3: 0.058, body: 0.042, small: 0.035, label: 0.031 }
  function sizePx(ctx, level) {
    const t = (ctx.theme && ctx.theme.type) || BASE_TYPE
    let f
    if (typeof level === 'number') f = level <= 1 ? level : level / Math.min(ctx.W, ctx.H)
    else f = t[level] != null ? t[level] : t.body
    const k = ctx.orient === 'portrait' && ['body', 'small', 'label', 'h3'].includes(level) ? 1.1 : 1
    return Math.round(f * Math.min(ctx.W, ctx.H) * k)
  }
  function availWidth(ctx) {
    if (!ctx.slot) return ctx.W
    if (ctx.slot.kind === 'stack' || ctx.slot.kind === 'free') return ctx.slot.rect.w
    return ctx.el && ctx.el.clientWidth ? ctx.el.clientWidth : ctx.slot.rect.w
  }
  /** 按位置宽度 / 行数 / 高度把字缩到放得下（最多缩到 min）。返回 { size, ok } */
  function fitText(ctx, el, o) {
    o = o || {}
    const cs = getComputedStyle(el)
    let size = o.max || parseFloat(cs.fontSize) || sizePx(ctx, 'h1')
    const min = Math.max(8, o.min || Math.max(sizePx(ctx, 'label'), size * 0.45))
    const avail = o.width || availWidth(ctx)
    const lines = o.lines || 3
    const maxH = o.height || 0
    const lhPx = parseFloat(cs.lineHeight)
    const fsPx = parseFloat(cs.fontSize)
    const ratio = lhPx && fsPx ? lhPx / fsPx : 1.2
    let ok = false
    for (let guard = 0; guard < 40; guard++) {
      el.style.fontSize = size + 'px'
      const w = el.scrollWidth
      const h = el.offsetHeight
      const n = Math.round(h / (size * ratio))
      ok = w <= avail + 1 && n <= lines && (!maxH || h <= maxH + 1)
      if (ok || size <= min) break
      size = Math.max(min, Math.floor(size * 0.93))
    }
    if (!ok && o.warn !== false) ctx.warn(`文字放不下（${Array.from(plainText(el.textContent)).length} 字），缩到 ${size}px 仍超出`, '删短、用 \\n 换行，或拆成两个镜头')
    // 短标题只差一点就能一行放下：宁可缩一点字号也不折成两行（oneLine = 最多缩到原来的几成）
    if (ok && o.oneLine && o.raw != null && !String(o.raw).replace(/\\n/g, '\n').includes('\n') && Math.round(el.offsetHeight / (size * ratio)) === 2) {
      const floor = Math.max(min, size * o.oneLine)
      let s2 = size
      while (s2 > floor) {
        s2 = Math.max(floor, Math.floor(s2 * 0.96))
        el.style.fontSize = s2 + 'px'
        if (Math.round(el.offsetHeight / (s2 * ratio)) === 1 && el.scrollWidth <= avail + 1) {
          size = s2
          break
        }
        if (s2 <= floor) {
          el.style.fontSize = size + 'px'
          break
        }
      }
    }
    if (o.smart !== false && o.raw != null) {
      const n = Math.round(el.offsetHeight / (size * ratio))
      if (n >= 2) smartLines(el, o.raw, n, avail)
    }
    return { size, ok }
  }
  /** 中文标题折行：优先在标点 / 空格后断开（「制度，/ 比疆域更长久」，而不是「比疆 / 域」）；两行尽量等长。作者自己写了 \n 就不动 */
  const BREAK_AFTER = '，。、；：！？…—,;:!?'
  // 没有标点可断时按词边界断（「大模型 / 为什么会胡说」，而不是「为什 / 么」）：不在 **重点** / ==高亮== 里面断，收尾标点不落到行首
  const NO_LINE_START = '，。、；：！？…—·）》」』】〕”’%,.;:!?)]}'
  const NO_LINE_END = '（《「『【〔“‘([{'
  let wordSeg = null
  function wordCands(text, cands) {
    if (wordSeg === null) {
      try {
        wordSeg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('zh-CN', { granularity: 'word' }) : false
      } catch (e) {
        wordSeg = false
      }
    }
    if (!wordSeg) return
    let plain = ''
    const rawAt = []
    const emAt = []
    const markAt = []
    let em = false
    let mk = false
    for (let i = 0; i < text.length; i++) {
      if (text.startsWith('**', i)) {
        em = !em
        i++
        continue
      }
      if (text.startsWith('==', i)) {
        mk = !mk
        i++
        continue
      }
      rawAt.push(i)
      emAt.push(em)
      markAt.push(mk)
      plain += text[i]
    }
    for (const seg of wordSeg.segment(plain)) {
      const k = seg.index
      if (k <= 0 || k >= plain.length) continue
      if (NO_LINE_START.includes(plain[k]) || NO_LINE_END.includes(plain[k - 1])) continue
      // 断点放在上一个字后面；紧跟着的收尾标记（** / ==）留在上一行，开头标记归下一行
      let p = rawAt[k - 1] + 1
      let e1 = emAt[k - 1]
      let m1 = markAt[k - 1]
      for (; ;) {
        if (e1 && text.startsWith('**', p)) {
          e1 = false
          p += 2
          continue
        }
        if (m1 && text.startsWith('==', p)) {
          m1 = false
          p += 2
          continue
        }
        break
      }
      if (e1 || m1) continue
      cands.push({ at: p, vis: k })
    }
  }
  function smartLines(el, raw, lines, avail) {
    const text = String(raw).replace(/\\n/g, '\n')
    if (text.includes('\n') || lines > 3) return false
    const cands = []
    let inEm = false
    let inMark = false
    let vis = 0
    const visAt = []
    for (let i = 0; i < text.length; i++) {
      if (text.startsWith('**', i)) {
        inEm = !inEm
        i++
        continue
      }
      if (text.startsWith('==', i)) {
        inMark = !inMark
        i++
        continue
      }
      vis++
      visAt[i] = vis
      if (inEm || inMark) continue
      const c = text[i]
      if (BREAK_AFTER.includes(c) || c === ' ') {
        let j = i + 1
        while (j < text.length && BREAK_AFTER.includes(text[j])) j++
        if (j < text.length) cands.push({ at: j, vis: visAt[i] })
      }
    }
    if (!cands.length) wordCands(text, cands)
    if (!cands.length) return false
    const total = vis
    const want = lines >= 3 ? 3 : 2
    let best = null
    if (want === 2) {
      for (const c of cands) {
        const d = Math.abs(c.vis - total / 2)
        if (!best || d < best.d) best = { d, cuts: [c.at] }
      }
    } else {
      for (let a = 0; a < cands.length; a++)
        for (let b = a + 1; b < cands.length; b++) {
          const l1 = cands[a].vis
          const l2 = cands[b].vis - cands[a].vis
          const l3 = total - cands[b].vis
          const d = Math.max(l1, l2, l3) - Math.min(l1, l2, l3)
          if (!best || d < best.d) best = { d, cuts: [cands[a].at, cands[b].at] }
        }
    }
    if (!best) return false
    const parts = []
    let from = 0
    for (const cut of best.cuts) {
      parts.push(text.slice(from, cut).trim())
      from = cut
    }
    parts.push(text.slice(from).trim())
    if (parts.some((p) => !p)) return false
    const keep = Array.from(el.childNodes)
    setRich(el, parts.join('\n'))
    el.querySelectorAll('.mgs-line').forEach((l) => (l.style.whiteSpace = 'nowrap'))
    if (el.scrollWidth > avail + 1) {
      el.textContent = ''
      for (const k of keep) el.appendChild(k)
      return false
    }
    return true
  }

  // ───────────── 缓动与节奏（主题的「动效性格」） ─────────────
  const TEMPOS = {
    calm: { fast: 0.5, base: 0.8, slow: 1.25, stagger: 0.22, enter: ['power2.out', 'sine.out', 'expo.out', 'power3.out'], exit: 'power2.in', move: 'sine.inOut', pop: 'back.out(1.3)' },
    standard: { fast: 0.35, base: 0.55, slow: 0.95, stagger: 0.15, enter: ['power3.out', 'expo.out', 'back.out(1.4)', 'power2.out'], exit: 'power2.in', move: 'power2.inOut', pop: 'back.out(1.7)' },
    snappy: { fast: 0.24, base: 0.4, slow: 0.7, stagger: 0.09, enter: ['expo.out', 'power4.out', 'back.out(1.8)', 'circ.out'], exit: 'power3.in', move: 'expo.inOut', pop: 'back.out(2)' },
    bouncy: { fast: 0.32, base: 0.55, slow: 0.9, stagger: 0.13, enter: ['back.out(1.8)', 'elastic.out(1,0.55)', 'back.out(2.4)', 'power3.out'], exit: 'back.in(1.6)', move: 'power2.inOut', pop: 'elastic.out(1,0.5)' }
  }
  function pickEase(ctx, kind) {
    const T = ctx.theme.tempoDef
    if (!kind || kind === 'enter') {
      const st = ctx.shotState || (ctx.shotState = { n: 0 })
      const e = T.enter[st.n % T.enter.length]
      st.n += 1
      return e
    }
    if (kind === 'exit') return T.exit
    if (kind === 'move') return T.move
    if (kind === 'pop') return T.pop
    return T.enter[0]
  }
  const staggerEach = (n, total, maxEach) => (n <= 1 ? 0 : Math.min(maxEach || 0.12, total / (n - 1)))

  // ───────────── 入场 / 出场预设 ─────────────
  function enterPreset(name, def) {
    return register('enters', name, typeof def === 'function' ? { fn: def } : def)
  }
  function exitPreset(name, def) {
    return register('exits', name, typeof def === 'function' ? { fn: def } : def)
  }
  function maskWrap(t) {
    if (t.__mgsMask) return t.__mgsMask
    const inner = document.createElement('div')
    inner.className = 'mgs-mask-inner'
    while (t.firstChild) inner.appendChild(t.firstChild)
    t.appendChild(inner)
    t.style.overflow = 'hidden'
    t.__mgsMask = inner
    return inner
  }
  const DIR4 = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] }
  const DIR_LABEL = { up: '上', down: '下', left: '左', right: '右' }

  enterPreset('none', { title: '直接出现', fn: (tl, t, at) => at })
  enterPreset('fade', {
    title: '淡入',
    fn(tl, t, at, o) {
      tl.fromTo(t, { opacity: 0 }, { opacity: 1, duration: o.dur, ease: 'power1.out' }, at)
      return at + o.dur
    }
  })
  for (const [dir, [dx, dy]] of Object.entries(DIR4)) {
    enterPreset('fade-' + dir, {
      title: '淡入并向' + DIR_LABEL[dir] + '移',
      fn(tl, t, at, o) {
        tl.fromTo(t, { opacity: 0, x: dx * o.dist, y: dy * o.dist }, { opacity: 1, x: 0, y: 0, duration: o.dur, ease: o.ease }, at)
        return at + o.dur
      }
    })
    enterPreset('slide-' + dir, {
      title: '从远处滑入（向' + DIR_LABEL[dir] + '）',
      fn(tl, t, at, o) {
        const d = (dx ? o.ctx.W : o.ctx.H) * 0.16
        tl.fromTo(t, { opacity: 0, x: dx * d, y: dy * d }, { opacity: 1, x: 0, y: 0, duration: o.dur * 1.1, ease: o.ease }, at)
        return at + o.dur * 1.1
      }
    })
  }
  enterPreset('rise', {
    title: '升起（带一点转角）',
    fn(tl, t, at, o) {
      tl.fromTo(t, { opacity: 0, y: o.dist * 1.6, rotation: 2, transformOrigin: '0% 100%' }, { opacity: 1, y: 0, rotation: 0, duration: o.dur * 1.1, ease: o.ease }, at)
      return at + o.dur * 1.1
    }
  })
  enterPreset('scale-in', {
    title: '放大出现',
    fn(tl, t, at, o) {
      tl.fromTo(t, { opacity: 0, scale: 0.86 }, { opacity: 1, scale: 1, duration: o.dur, ease: o.ease, transformOrigin: '50% 50%' }, at)
      return at + o.dur
    }
  })
  enterPreset('pop', {
    title: '弹出',
    fn(tl, t, at, o) {
      tl.fromTo(t, { opacity: 0 }, { opacity: 1, duration: Math.min(0.2, o.dur * 0.4), ease: 'power1.out' }, at)
      tl.fromTo(t, { scale: 0.35 }, { scale: 1, duration: o.dur * 1.1, ease: o.ctx.theme.tempoDef.pop, transformOrigin: '50% 50%' }, at)
      return at + o.dur * 1.1
    }
  })
  enterPreset('zoom-in', {
    title: '由大到小落定',
    fn(tl, t, at, o) {
      tl.fromTo(t, { opacity: 0, scale: 1.3, filter: 'blur(8px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: o.dur, ease: o.ease, transformOrigin: '50% 50%' }, at)
      return at + o.dur
    }
  })
  enterPreset('blur-in', {
    title: '模糊变清',
    fn(tl, t, at, o) {
      tl.fromTo(t, { opacity: 0, filter: 'blur(14px)', scale: 1.04 }, { opacity: 1, filter: 'blur(0px)', scale: 1, duration: o.dur * 1.2, ease: 'power2.out' }, at)
      return at + o.dur * 1.2
    }
  })
  enterPreset('mask-up', {
    title: '遮罩里推上来',
    fn(tl, t, at, o) {
      const inner = maskWrap(t)
      tl.fromTo(inner, { yPercent: 108 }, { yPercent: 0, duration: o.dur, ease: o.ease }, at)
      return at + o.dur
    }
  })
  const WIPE_FROM = { right: 'inset(0% 100% 0% 0%)', left: 'inset(0% 0% 0% 100%)', down: 'inset(0% 0% 100% 0%)', up: 'inset(100% 0% 0% 0%)' }
  for (const [dir, from] of Object.entries(WIPE_FROM)) {
    enterPreset('wipe-' + dir, {
      title: '向' + DIR_LABEL[dir] + '擦出',
      fn(tl, t, at, o) {
        const d = o.dur * 1.1
        tl.fromTo(t, { clipPath: from }, { clipPath: 'inset(0% 0% 0% 0%)', duration: d, ease: 'power3.inOut' }, at)
        tl.set(t, { clipPath: 'none' }, at + d)
        return at + d
      }
    })
  }
  enterPreset('iris', {
    title: '圆形展开',
    fn(tl, t, at, o) {
      const d = o.dur * 1.2
      tl.fromTo(t, { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)', duration: d, ease: 'power2.inOut' }, at)
      tl.set(t, { clipPath: 'none' }, at + d)
      return at + d
    }
  })
  enterPreset('brush', {
    title: '毛笔刷出（从左到右带软边）',
    fn(tl, t, at, o) {
      const m = 'linear-gradient(100deg, #000 calc(var(--mgs-p) * 1% - 18%), rgba(0,0,0,0) calc(var(--mgs-p) * 1%))'
      t.style.setProperty('--mgs-p', '-2')
      t.style.webkitMaskImage = m
      t.style.maskImage = m
      const d = Math.min(o.dur * 1.4, 1.3)
      tl.fromTo(t, { '--mgs-p': -2, filter: 'blur(2px)' }, { '--mgs-p': 122, filter: 'blur(0px)', duration: d, ease: 'power2.inOut' }, at)
      tl.set(t, { webkitMaskImage: 'none', maskImage: 'none' }, at + d)
      return at + d
    }
  })
  enterPreset('stamp', {
    title: '盖章（砸下 + 回弹）',
    fn(tl, t, at, o) {
      const rot = -6 + (o.ctx.rand(3) - 0.5) * 6
      tl.fromTo(t, { opacity: 0, scale: 2.1, rotation: rot - 10 }, { opacity: 1, scale: 1, rotation: rot, duration: 0.24, ease: 'power4.in', transformOrigin: '50% 50%' }, at)
      tl.to(t, { scale: 1.05, duration: 0.06, ease: 'power1.out' }, at + 0.24)
      tl.to(t, { scale: 1, duration: 0.3, ease: 'back.out(3)' }, at + 0.3)
      o.ctx.sfx('stamp', at + 0.24)
      return at + 0.6
    }
  })
  enterPreset('drop', {
    title: '从上面掉下来',
    fn(tl, t, at, o) {
      const d = o.dur * 1.25
      tl.fromTo(t, { opacity: 0 }, { opacity: 1, duration: 0.12 }, at)
      tl.fromTo(t, { y: -o.ctx.H * 0.12 }, { y: 0, duration: d, ease: 'bounce.out' }, at)
      o.ctx.sfx('impact', at + d * 0.36, { gain: -8 })
      return at + d
    }
  })
  enterPreset('flip-up', {
    title: '翻起',
    fn(tl, t, at, o) {
      tl.fromTo(t, { opacity: 0, rotationX: -80, transformPerspective: 900, transformOrigin: '50% 100%' }, { opacity: 1, rotationX: 0, duration: o.dur * 1.1, ease: o.ease }, at)
      return at + o.dur * 1.1
    }
  })
  function splitEnter(name, title, mode, fromVars, toExtra) {
    enterPreset(name, {
      title,
      fn(tl, t, at, o) {
        const u = o.ctx.split(t, mode)
        if (!u.length) return R.enters['fade-up'].fn(tl, t, at, o)
        const st = staggerEach(u.length, Math.min(0.55, o.dur * 0.9), 0.09)
        const d = o.dur * 0.85
        const from = typeof fromVars === 'function' ? fromVars(o) : fromVars
        tl.fromTo(u, from, Object.assign({ opacity: 1, x: 0, y: 0, yPercent: 0, xPercent: 0, rotation: 0, scale: 1, duration: d, ease: o.ease, stagger: st }, toExtra || {}), at)
        return at + d + st * (u.length - 1)
      }
    })
  }
  splitEnter('chars-up', '逐字上浮', 'chars', { opacity: 0, yPercent: 38 })
  splitEnter('chars-drop', '逐字落下', 'chars', (o) => ({ opacity: 0, yPercent: -90, rotation: () => (o.ctx.rand(9) - 0.5) * 24 }), { ease: 'back.out(1.8)' })
  splitEnter('chars-pop', '逐字弹出', 'chars', { opacity: 0, scale: 0.2 }, { ease: 'back.out(2.2)' })
  splitEnter('words-up', '逐词上浮', 'words', { opacity: 0, yPercent: 70 })
  enterPreset('chars-blur', {
    title: '逐字模糊显现',
    fn(tl, t, at, o) {
      const u = o.ctx.split(t, 'chars')
      if (!u.length) return R.enters['blur-in'].fn(tl, t, at, o)
      const st = staggerEach(u.length, Math.min(0.6, o.dur), 0.1)
      const d = o.dur
      tl.fromTo(u, { opacity: 0, filter: 'blur(12px)', scale: 1.25 }, { opacity: 1, filter: 'blur(0px)', scale: 1, duration: d, ease: 'power2.out', stagger: st }, at)
      return at + d + st * (u.length - 1)
    }
  })
  enterPreset('type', {
    title: '打字机',
    fn(tl, t, at, o) {
      const u = o.ctx.split(t, 'chars')
      if (!u.length) return at
      const per = clamp((o.dur * 1.8) / u.length, 0.03, 0.09)
      tl.fromTo(u, { opacity: 0 }, { opacity: 1, duration: 0.01, ease: 'none', stagger: per }, at)
      o.ctx.sfx('type', at, { dur: u.length * per })
      return at + u.length * per
    }
  })
  const SCR_CJK = '天地玄黄宇宙洪荒日月盈昃辰宿列张寒来暑往秋收冬藏云腾致雨露结为霜金生丽水玉出昆冈'
  const SCR_LAT = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789#%&*+=?'
  enterPreset('scramble', {
    title: '乱码解码',
    fn(tl, t, at, o) {
      const u = o.ctx.split(t, 'chars')
      if (!u.length) return at
      const finals = u.map((s) => s.textContent)
      const n = u.length
      const d = Math.max(0.6, o.dur * 1.6)
      const seed = o.ctx.seed
      const proxy = { p: 0 }
      const paint = () => {
        const p = proxy.p
        for (let i = 0; i < n; i++) {
          const visible = p >= (i / n) * 0.3
          u[i].style.opacity = visible ? '1' : '0'
          if (p >= ((i + 1) / n) * 0.85 + 0.1) {
            if (u[i].textContent !== finals[i]) u[i].textContent = finals[i]
          } else if (visible) {
            const pool = CJK_RE.test(finals[i]) ? SCR_CJK : SCR_LAT
            u[i].textContent = pool[Math.floor(rand01(seed, i, Math.floor(p * 40)) * pool.length)]
          }
        }
      }
      paint()
      tl.fromTo(proxy, { p: 0 }, { p: 1, duration: d, ease: 'none', onUpdate: paint }, at)
      o.ctx.sfx('glitch', at, { gain: -14 })
      return at + d
    }
  })
  enterPreset('draw', {
    title: '描线画出（SVG 线条）',
    fn(tl, t, at, o) {
      return drawStrokes(o.ctx, tl, t, at, o)
    }
  })

  exitPreset('none', { title: '不出场', fn: (tl, t, at) => at })
  exitPreset('fade', {
    title: '淡出',
    fn(tl, t, at, o) {
      tl.to(t, { opacity: 0, duration: o.dur, ease: 'power1.in' }, at)
      return at + o.dur
    }
  })
  for (const [dir, [dx, dy]] of Object.entries(DIR4)) {
    exitPreset('fade-' + dir, {
      title: '淡出并向' + DIR_LABEL[dir] + '移',
      fn(tl, t, at, o) {
        tl.to(t, { opacity: 0, x: -dx * o.dist, y: -dy * o.dist, duration: o.dur, ease: o.ease }, at)
        return at + o.dur
      }
    })
  }
  exitPreset('scale-out', {
    title: '缩小消失',
    fn(tl, t, at, o) {
      tl.to(t, { opacity: 0, scale: 0.9, duration: o.dur, ease: o.ease, transformOrigin: '50% 50%' }, at)
      return at + o.dur
    }
  })
  exitPreset('blur-out', {
    title: '模糊消失',
    fn(tl, t, at, o) {
      tl.to(t, { opacity: 0, filter: 'blur(12px)', duration: o.dur, ease: 'power1.in' }, at)
      return at + o.dur
    }
  })
  exitPreset('wipe-left', {
    title: '向左擦掉',
    fn(tl, t, at, o) {
      tl.fromTo(t, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 100% 0% 0%)', duration: o.dur, ease: 'power3.in', immediateRender: false }, at)
      return at + o.dur
    }
  })
  exitPreset('chars-out', {
    title: '逐字上飘消失',
    fn(tl, t, at, o) {
      const u = o.ctx.split(t, 'chars')
      if (!u.length) return R.exits.fade.fn(tl, t, at, o)
      const st = staggerEach(u.length, 0.3, 0.05)
      tl.to(u, { opacity: 0, yPercent: -50, duration: o.dur, ease: o.ease, stagger: st }, at)
      return at + o.dur + st * (u.length - 1)
    }
  })

  // ───────────── 荧光笔高亮、描线 ─────────────
  function playMarks(ctx, tl, root, at) {
    const marks = root.querySelectorAll('.mgs-mark')
    let t = at
    marks.forEach((m) => {
      tl.fromTo(m, { backgroundSize: '0% 100%' }, { backgroundSize: '100% 100%', duration: 0.5, ease: 'power2.inOut' }, t)
      ctx.sfx('highlight', t + 0.05)
      t += 0.28
    })
    return marks.length ? t + 0.22 : at
  }
  function drawStrokes(ctx, tl, root, at, o) {
    o = o || {}
    const sel = 'path,line,polyline,polygon,circle,ellipse,rect'
    const all = root.matches && root.matches(sel) ? [root] : Array.from(root.querySelectorAll(sel))
    const els = all.filter((e) => {
      if (e.closest('defs,clipPath,mask,pattern,symbol,marker')) return false
      if (e.getAttribute('stroke') === 'none') return false
      const cs = getComputedStyle(e)
      return cs.stroke && cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0
    })
    const dur = o.dur != null ? o.dur : ctx.dur('slow') * 1.2
    const total = o.total != null ? o.total : Math.min(1.2, dur * 0.9)
    const each = staggerEach(els.length, total, 0.14)
    els.forEach((e, i) => {
      let len = 0
      try {
        len = e.getTotalLength()
      } catch (err) {
        len = 0
      }
      if (!(len > 0)) {
        try {
          const b = e.getBBox()
          len = 2 * (b.width + b.height)
        } catch (err) {
          len = 100
        }
      }
      len = Math.ceil(len + 2)
      e.style.strokeDasharray = len + ' ' + len
      tl.fromTo(e, { strokeDashoffset: len }, { strokeDashoffset: 0, duration: dur, ease: o.ease || 'power2.inOut' }, at + i * each)
      const fill = getComputedStyle(e).fill
      if (o.fill !== false && fill && fill !== 'none' && !/rgba\(0, 0, 0, 0\)/.test(fill))
        tl.fromTo(e, { fillOpacity: 0 }, { fillOpacity: 1, duration: dur * 0.5, ease: 'power1.out' }, at + i * each + dur * 0.55)
    })
    if (els.length && o.sound !== false) ctx.sfx('draw', at)
    return at + (els.length ? (els.length - 1) * each + dur : 0)
  }

  // ───────────── 图标（Tabler，5000+ 线性图标） ─────────────
  const iconCache = new Map()
  function loadIcon(name, o) {
    o = o || {}
    const style = o.filled ? 'filled' : 'outline'
    const clean = String(name || '')
      .trim()
      .toLowerCase()
      .replace(/^ti[-_]/, '')
      .replace(/[\s_]+/g, '-')
    if (!clean || !HAS_DOM) return Promise.resolve(null)
    const key = style + '/' + clean
    if (!iconCache.has(key))
      iconCache.set(
        key,
        fetch(`kb-mg://lib/icons/icons/${style}/${clean}.svg`)
          .then((r) => (r.ok ? r.text() : null))
          .catch(() => null)
      )
    return iconCache.get(key).then((txt) => {
      if (!txt) return null
      const doc = new DOMParser().parseFromString(txt, 'image/svg+xml')
      const root = doc.documentElement
      if (!root || root.nodeName.toLowerCase() !== 'svg') return null
      const node = document.importNode(root, true)
      node.removeAttribute('width')
      node.removeAttribute('height')
      node.removeAttribute('class')
      node.querySelectorAll('path[stroke="none"]').forEach((p) => p.remove())
      return node
    })
  }

  // ───────────── 音效：组件报「语义」，主题映射成音效 id，统一去重限密度 ─────────────
  const DEFAULT_SFX = {
    whoosh: 'whoosh-soft',
    transition: 'whoosh',
    title: 'title-hit',
    pop: 'pop',
    tick: 'click',
    stamp: 'stamp',
    impact: 'impact',
    draw: 'swipe',
    count: 'number-roll',
    type: 'keyboard',
    highlight: 'light-sweep',
    success: 'ding',
    chapter: 'cinematic-hit',
    riser: 'riser',
    glitch: 'glitch',
    sparkle: 'sparkle',
    map: 'whoosh-soft',
    page: 'page',
    reveal: 'reveal'
  }
  const SFX_PRIO = { title: 5, chapter: 5, impact: 5, stamp: 4, transition: 4, count: 3, reveal: 3, success: 3, glitch: 3, riser: 3, pop: 2, whoosh: 2, type: 2, sparkle: 2, map: 2, page: 2, highlight: 1, tick: 1, draw: 1 }
  const SFX_GAIN = { tick: -14, highlight: -12, draw: -12, pop: -8, whoosh: -8, transition: -6, type: -10, count: -8, sparkle: -10, map: -8, page: -8, glitch: -10 }
  function addCue(ctx, sem, at, o) {
    o = o || {}
    const base = ctx.__base || ctx
    if (!base.cues || (base.spec && base.spec.sound === 'none')) return
    if (!Number.isFinite(at)) return
    base.cues.push({ sem, at, gain: o.gain, prio: o.prio != null ? o.prio : SFX_PRIO[sem] != null ? SFX_PRIO[sem] : 2, id: o.id, dur: o.dur })
  }
  function flushCues(base) {
    const MGr = G.MG
    if (!MGr || typeof MGr.sfx !== 'function' || base.spec.sound === 'none') return 0
    const mode = base.spec.sound
    const minGap = mode === 'rich' ? 0.1 : mode === 'sparse' ? 0.45 : 0.2
    const minPrio = mode === 'sparse' ? 3 : mode === 'rich' ? 0 : 1
    const cues = base.cues.filter((c) => c.prio >= minPrio && c.at >= 0 && c.at < base.D).sort((a, b) => a.at - b.at || b.prio - a.prio)
    const kept = []
    for (const c of cues) {
      const last = kept[kept.length - 1]
      if (last && c.at - last.at < minGap) {
        if (c.prio > last.prio) kept[kept.length - 1] = c
        continue
      }
      kept.push(c)
    }
    let n = 0
    for (const c of kept) {
      const id = c.id || base.theme.sfx[c.sem] || DEFAULT_SFX[c.sem]
      if (!id) continue
      const o = { at: r3(c.at) }
      const gain = c.gain != null ? c.gain : SFX_GAIN[c.sem]
      if (gain != null) o.gain = gain
      if (c.dur) o.dur = r3(c.dur)
      try {
        MGr.sfx(id, o)
        n++
      } catch (err) {
        /* 音效失败不影响画面 */
      }
    }
    return n
  }

  // ───────────── 镜头运动（作用在镜头的 cam 层；背景层按 depth 做视差） ─────────────
  function camera(name, def) {
    return register('cameras', name, def)
  }
  const CAM_EASE = 'sine.inOut'
  camera('none', { title: '固定', desc: '不动', fn() { } })
  camera('push', {
    title: '缓推',
    desc: '画面慢慢推近约 4%，默认',
    fn(tl, layers, s, e) {
      for (const L of layers) tl.fromTo(L.el, { scale: 1 }, { scale: 1 + 0.045 * L.depth, duration: e - s, ease: CAM_EASE, transformOrigin: '50% 50%' }, s)
    }
  })
  camera('pull', {
    title: '缓拉',
    desc: '从略近拉回来，适合揭示全貌',
    fn(tl, layers, s, e) {
      for (const L of layers) tl.fromTo(L.el, { scale: 1 + 0.06 * L.depth }, { scale: 1, duration: e - s, ease: CAM_EASE, transformOrigin: '50% 50%' }, s)
    }
  })
  camera('drift', {
    title: '漂移',
    desc: '轻微斜向漂移，安静的镜头',
    fn(tl, layers, s, e, c) {
      for (const L of layers)
        tl.fromTo(
          L.el,
          { x: -c.W * 0.008 * L.depth, y: c.H * 0.006 * L.depth, scale: 1 + 0.03 * L.depth },
          { x: c.W * 0.008 * L.depth, y: -c.H * 0.006 * L.depth, scale: 1 + 0.03 * L.depth, duration: e - s, ease: CAM_EASE, transformOrigin: '50% 50%' },
          s
        )
    }
  })
  for (const [name, dir, title] of [
    ['pan-left', -1, '画面向左移'],
    ['pan-right', 1, '画面向右移']
  ]) {
    camera(name, {
      title,
      desc: '横移，适合地图、长画面、时间轴',
      fn(tl, layers, s, e, c) {
        for (const L of layers)
          tl.fromTo(L.el, { x: -dir * c.W * 0.022 * L.depth, scale: 1 + 0.06 * L.depth }, { x: dir * c.W * 0.022 * L.depth, scale: 1 + 0.06 * L.depth, duration: e - s, ease: CAM_EASE, transformOrigin: '50% 50%' }, s)
      }
    })
  }
  camera('rise', {
    title: '画面上移',
    desc: '慢慢往上摇',
    fn(tl, layers, s, e, c) {
      for (const L of layers) tl.fromTo(L.el, { y: c.H * 0.02 * L.depth, scale: 1 + 0.05 * L.depth }, { y: -c.H * 0.02 * L.depth, scale: 1 + 0.05 * L.depth, duration: e - s, ease: CAM_EASE, transformOrigin: '50% 50%' }, s)
    }
  })
  camera('zoom', {
    title: '明显推近',
    desc: '推近约 14%，强调、紧张',
    fn(tl, layers, s, e) {
      for (const L of layers) tl.fromTo(L.el, { scale: 1 }, { scale: 1 + 0.14 * L.depth, duration: e - s, ease: 'power1.inOut', transformOrigin: '50% 50%' }, s)
    }
  })
  camera('shake', {
    title: '震一下再稳住',
    desc: '开头冲击震动，然后缓推；配重音',
    fn(tl, layers, s, e, c) {
      const amp = c.u * 0.9
      for (const L of layers) {
        const kf = []
        for (let i = 0; i < 7; i++) {
          const k = 1 - i / 7
          kf.push({ x: (rand01(c.seed, i, 1) - 0.5) * 2 * amp * k * L.depth, y: (rand01(c.seed, i, 2) - 0.5) * 2 * amp * k * L.depth, duration: 0.05 })
        }
        kf.push({ x: 0, y: 0, duration: 0.08 })
        tl.to(L.el, { keyframes: kf, ease: 'none' }, s + 0.05)
        tl.fromTo(L.el, { scale: 1.02 }, { scale: 1 + 0.05 * L.depth, duration: e - s, ease: CAM_EASE, transformOrigin: '50% 50%' }, s)
      }
    }
  })

  // ───────────── 转场（镜头之间；fn(ctx, tl, 上一镜头, 本镜头, 开始秒, 时长)） ─────────────
  function transition(name, def) {
    return register('transitions', name, def)
  }
  transition('cut', { title: '硬切', desc: '直接切，节奏快', dur: 0, energy: 'high', aliases: ['none', '无', '硬切', 'hard-cut'], fn() { } })
  transition('fade', {
    title: '叠化',
    desc: '柔和交叠，安静、抒情',
    dur: 0.6,
    energy: 'calm',
    aliases: ['dissolve', 'crossfade', '叠化', '淡入淡出'],
    fn(c, tl, a, b, at, d) {
      tl.fromTo(b, { opacity: 0 }, { opacity: 1, duration: d, ease: 'sine.inOut' }, at)
      tl.fromTo(a, { opacity: 1 }, { opacity: 0, duration: d, ease: 'sine.inOut', immediateRender: false }, at)
    }
  })
  const PUSH = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }
  for (const [dir, [dx, dy]] of Object.entries(PUSH)) {
    transition('push-' + dir, {
      title: '推走（向' + DIR_LABEL[dir] + '）',
      desc: '整个画面被推走，下一个跟着进来',
      dur: 0.65,
      energy: 'medium',
      aliases: dir === 'left' ? ['push', 'slide', '推', '推移'] : [],
      fn(c, tl, a, b, at, d) {
        const X = c.W * dx
        const Y = c.H * dy
        tl.fromTo(a, { x: 0, y: 0 }, { x: X, y: Y, duration: d, ease: 'power3.inOut', immediateRender: false }, at)
        tl.fromTo(b, { x: -X, y: -Y }, { x: 0, y: 0, duration: d, ease: 'power3.inOut' }, at)
      }
    })
  }
  transition('slide-over', {
    title: '新画面盖上来',
    desc: '下一个画面从下往上盖住，旧画面压暗后退',
    dur: 0.7,
    energy: 'medium',
    aliases: ['cover-up', '盖上'],
    fn(c, tl, a, b, at, d) {
      tl.fromTo(b, { y: c.H * 0.6, opacity: 0 }, { y: 0, opacity: 1, duration: d, ease: 'power3.out' }, at)
      tl.fromTo(a, { scale: 1, opacity: 1, filter: 'brightness(1)' }, { scale: 0.93, opacity: 0, filter: 'brightness(0.6)', duration: d * 0.8, ease: 'power2.out', immediateRender: false }, at)
    }
  })
  transition('zoom', {
    title: '冲进下一画面',
    desc: '旧画面放大虚化，新画面从小到正常；高能量',
    dur: 0.55,
    energy: 'high',
    aliases: ['zoom-through', 'zoom-in', '推进', '冲进'],
    fn(c, tl, a, b, at, d) {
      tl.fromTo(a, { scale: 1, opacity: 1, filter: 'blur(0px)' }, { scale: 1.35, opacity: 0, filter: 'blur(10px)', duration: d, ease: 'expo.in', immediateRender: false }, at)
      tl.fromTo(b, { scale: 0.8, opacity: 0, filter: 'blur(8px)' }, { scale: 1, opacity: 1, filter: 'blur(0px)', duration: d * 0.75, ease: 'expo.out' }, at + d * 0.25)
    }
  })
  // 注意：镜头本身是透明的（背景是全场共用的一层），所以「揭开」类转场要同时把上一个镜头按互补形状藏起来，
  // 否则旧镜头的字会从新镜头的空白处透出来，转场结束时再「啪」一下消失
  transition('iris', {
    title: '圆形展开',
    desc: '新画面从中心圆形扩开',
    dur: 0.7,
    energy: 'medium',
    aliases: ['circle', '圆形'],
    fn(c, tl, a, b, at, d) {
      const W = c.W
      const H = c.H
      const R = Math.hypot(W, H) / 2 + 4
      const P = { p: 0 }
      const ring = (r) => `M${W / 2 - r} ${H / 2}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
      const paint = () => {
        const r = Math.max(0.5, P.p * R)
        b.style.clipPath = P.p >= 1 ? 'none' : `path('${ring(r)}')`
        a.style.clipPath = P.p >= 1 ? 'none' : `path(evenodd, 'M0 0H${W}V${H}H0Z${ring(r)}')`
      }
      tl.fromTo(P, { p: 0 }, { p: 1, duration: d, ease: 'power2.inOut', onUpdate: paint, onStart: paint }, at)
      tl.set(b, { clipPath: 'none' }, at + d)
      tl.set(a, { clipPath: 'none' }, at + d)
    }
  })
  transition('wipe', {
    title: '擦除',
    desc: '从左到右擦出新画面',
    dur: 0.6,
    energy: 'medium',
    aliases: ['wipe-right', '擦除', '划变'],
    fn(c, tl, a, b, at, d) {
      tl.fromTo(b, { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: d, ease: 'power3.inOut' }, at)
      tl.fromTo(a, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 100%)', duration: d, ease: 'power3.inOut', immediateRender: false }, at)
      const edge = mk('div', 'mgs-tr-edge', c.layer, { position: 'absolute', top: 0, left: 0, width: Math.max(4, c.u * 0.5), height: '100%', background: 'var(--accent)', visibility: 'hidden' })
      tl.set(edge, { visibility: 'visible' }, at)
      tl.fromTo(edge, { x: 0 }, { x: c.W, duration: d, ease: 'power3.inOut' }, at)
      tl.set(edge, { visibility: 'hidden' }, at + d)
      tl.set(b, { clipPath: 'none' }, at + d)
      tl.set(a, { clipPath: 'none' }, at + d)
    }
  })
  transition('color-wipe', {
    title: '色块扫过',
    desc: '强调色色块横扫盖住，再露出新画面；章节切换',
    dur: 0.8,
    energy: 'medium',
    aliases: ['cover', 'panel', '色块'],
    fn(c, tl, a, b, at, d) {
      const p = mk('div', 'mgs-tr-panel', c.layer, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', background: 'var(--accent)', visibility: 'hidden' })
      tl.set(p, { visibility: 'visible' }, at)
      tl.fromTo(p, { xPercent: -101 }, { xPercent: 0, duration: d * 0.5, ease: 'power3.in' }, at)
      tl.set(b, { opacity: 0 }, at)
      tl.set(b, { opacity: 1 }, at + d * 0.5)
      tl.set(a, { opacity: 0 }, at + d * 0.5)
      tl.to(p, { xPercent: 101, duration: d * 0.5, ease: 'power3.out' }, at + d * 0.5)
      tl.set(p, { visibility: 'hidden' }, at + d)
    }
  })
  transition('flash', {
    title: '闪白',
    desc: '一下白闪切过去；重音、揭晓',
    dur: 0.36,
    energy: 'high',
    aliases: ['flash-white', '闪白', '白闪'],
    fn(c, tl, a, b, at, d) {
      const p = mk('div', 'mgs-tr-flash', c.layer, { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', background: (c.theme && c.theme.flash) || '#ffffff', opacity: 0 })
      tl.fromTo(p, { opacity: 0 }, { opacity: 1, duration: d * 0.35, ease: 'power2.in' }, at)
      tl.set(b, { opacity: 0 }, at)
      tl.set(b, { opacity: 1 }, at + d * 0.35)
      tl.set(a, { opacity: 0 }, at + d * 0.35)
      tl.to(p, { opacity: 0, duration: d * 0.65, ease: 'power2.out' }, at + d * 0.35)
    }
  })
  transition('blinds', {
    title: '百叶窗',
    desc: '一条条色带合上再打开',
    dur: 0.8,
    energy: 'medium',
    aliases: ['百叶窗', 'stripes'],
    fn(c, tl, a, b, at, d) {
      const n = 7
      const vertical = c.orient !== 'portrait'
      const bars = []
      for (let i = 0; i < n; i++) {
        const st = vertical
          ? { position: 'absolute', top: 0, height: '100%', left: (i * 100) / n + '%', width: 100 / n + 0.3 + '%', background: 'var(--fg)' }
          : { position: 'absolute', left: 0, width: '100%', top: (i * 100) / n + '%', height: 100 / n + 0.3 + '%', background: 'var(--fg)' }
        bars.push(mk('div', 'mgs-tr-bar', c.layer, st))
      }
      const prop = vertical ? 'scaleX' : 'scaleY'
      const each = (d * 0.1) / (n - 1)
      tl.fromTo(bars, { [prop]: 0, transformOrigin: vertical ? '0% 50%' : '50% 0%' }, { [prop]: 1, duration: d * 0.4, ease: 'power2.in', stagger: each }, at)
      tl.set(b, { opacity: 0 }, at)
      tl.set(b, { opacity: 1 }, at + d * 0.5)
      tl.set(a, { opacity: 0 }, at + d * 0.5)
      tl.to(bars, { [prop]: 0, transformOrigin: vertical ? '100% 50%' : '50% 100%', duration: d * 0.4, ease: 'power2.out', stagger: each }, at + d * 0.5)
    }
  })

  // ───────────── 版式（按画面方向算出每一格的位置，都在安全区以内） ─────────────
  function safeBox(W, H) {
    const orient = W >= H * 1.15 ? 'landscape' : H >= W * 1.15 ? 'portrait' : 'square'
    let l
    let t
    let b
    if (orient === 'landscape') {
      l = W * 0.065
      t = H * 0.085
      b = H * 0.1
    } else if (orient === 'portrait') {
      l = W * 0.075
      t = H * 0.1
      b = H * 0.17
    } else {
      l = W * 0.07
      t = H * 0.075
      b = H * 0.1
    }
    return { orient, x: l, y: t, w: W - 2 * l, h: H - t - b }
  }
  const rectIn = (bx, x, y, w, h) => ({ x: bx.x + bx.w * x, y: bx.y + bx.h * y, w: bx.w * w, h: bx.h * h })
  const frameRect = (c) => ({ x: 0, y: 0, w: c.W, h: c.H })
  function layout(name, def) {
    return register('layouts', name, def)
  }
  const ROLE_PREF = { text: ['text', 'head', 'main', 'full'], visual: ['visual', 'main', 'grid', 'full'], data: ['visual', 'main', 'grid', 'full'], full: ['full', 'main', 'visual'] }
  function defaultAssign(L, items) {
    const names = L.names || []
    return items.map((it) => {
      if (it.role === 'decor') return 'decor'
      if (it.role === 'overlay') return 'frame'
      for (const s of ROLE_PREF[it.role] || ['main']) if (names.includes(s)) return s
      return names[0] || 'full'
    })
  }
  function headMainAssign(mainName) {
    return (items) => {
      let seen = false
      return items.map((it) => {
        if (it.role === 'decor') return 'decor'
        if (it.role === 'overlay') return 'frame'
        if (it.role === 'text') return seen ? 'foot' : 'head'
        seen = true
        return mainName
      })
    }
  }
  layout('title', {
    title: '标题页',
    desc: '大标题为主，可配一个画面元素（插画 / 图标 / 印章 / 大数字）放在另一侧；开场、章节、金句、结论',
    names: ['text', 'visual'],
    slots(c) {
      const sb = c.sb
      const A = c.align || 'start'
      const P = c.orient === 'portrait'
      if (c.count.visual) {
        if (P) {
          // 竖屏：大数字 / 进度这类数据，读法是「先看标题、再看数字」——字在上、数字在下，整组压在画面中间；插画 / 图片 / 地图仍在上面
          const vis = (c.slotItems && c.slotItems.visual) || []
          const PIC_TOP = ['illustration', 'image', 'map', 'icon', 'seal', 'globe', 'ghost']
          // 数据、被挪到画面位的列表 / 引言这类「字」：先标题后内容；真正的图（插画、图片、地图、图标、印章）放上面
          const dataFirst = vis.length > 0 && vis.every((v) => !PIC_TOP.includes(v.type))
          if (dataFirst) return { text: { rect: rectIn(sb, 0, 0.1, 1, 0.42), kind: 'stack', align: A, justify: 'end' }, visual: { rect: rectIn(sb, 0.04, 0.56, 0.92, 0.36), kind: 'box' } }
          return { visual: { rect: rectIn(sb, 0.06, 0.04, 0.88, 0.42), kind: 'box' }, text: { rect: rectIn(sb, 0, 0.5, 1, 0.46), kind: 'stack', align: A, justify: 'start' } }
        }
        const left = c.side === 'left'
        return {
          text: { rect: rectIn(sb, left ? 0.44 : 0, 0.06, 0.56, 0.88), kind: 'stack', align: A, justify: 'center' },
          visual: { rect: rectIn(sb, left ? 0 : 0.6, 0.02, 0.4, 0.96), kind: 'box' }
        }
      }
      if (P) return { text: { rect: rectIn(sb, 0, 0.1, 1, 0.8), kind: 'stack', align: A, justify: 'center' } }
      return { text: { rect: rectIn(sb, 0, 0.04, 0.86, 0.92), kind: 'stack', align: A, justify: 'center' } }
    }
  })
  layout('center', {
    title: '居中',
    desc: '全部居中堆叠：金句、口号、片尾；图标 / 印章 / 数字跟文字一起居中',
    names: ['text'],
    assign(items) {
      return items.map((it) => (it.role === 'decor' ? 'decor' : it.role === 'overlay' ? 'frame' : it.role === 'full' ? 'full' : 'text'))
    },
    slots(c) {
      const P = c.orient === 'portrait'
      return { text: { rect: rectIn(c.sb, 0.04, P ? 0.08 : 0.03, 0.92, P ? 0.84 : 0.94), kind: 'stack', align: 'center', justify: 'center' } }
    }
  })
  layout('split', {
    title: '左右分栏',
    desc: '一边文字、一边画面（地图 / 图片 / 图表 / 插画）；讲解最常用。side 定画面在哪边；竖屏自动变成上画面下文字',
    names: ['text', 'visual', 'head'],
    needs: 'visual',
    // 竖屏：眉题 + 第一个标题放到画面上方（先读标题再看图），其余文字在画面下方；横屏照旧一边字一边图
    assign(items, base) {
      const P = base.orient === 'portrait'
      let titled = false
      return items.map((it) => {
        if (it.role === 'decor') return 'decor'
        if (it.role === 'overlay') return 'frame'
        if (it.role !== 'text') return 'visual'
        if (P && it.spec.type === 'kicker') return 'head'
        if (P && it.spec.type === 'title' && !titled) {
          titled = true
          return 'head'
        }
        return 'text'
      })
    },
    slots(c) {
      const sb = c.sb
      const A = c.align || 'start'
      if (c.orient === 'portrait') {
        if (c.count.head) {
          const vh = c.count.text ? 0.45 : 0.68
          return {
            head: { rect: rectIn(sb, 0, 0, 1, 0.24), kind: 'stack', align: A, justify: 'end' },
            visual: { rect: rectIn(sb, 0, 0.27, 1, vh), kind: 'box' },
            text: c.count.text ? { rect: rectIn(sb, 0, 0.27 + vh + 0.03, 1, 1 - (0.27 + vh + 0.03)), kind: 'stack', align: A, justify: 'start' } : null
          }
        }
        return { visual: { rect: rectIn(sb, 0, 0, 1, 0.52), kind: 'box' }, text: { rect: rectIn(sb, 0, 0.56, 1, 0.44), kind: 'stack', align: A, justify: 'start' } }
      }
      const left = c.side === 'left'
      const tw = c.orient === 'square' ? 0.46 : 0.42
      return {
        text: { rect: rectIn(sb, left ? 1 - tw : 0, 0.05, tw, 0.9), kind: 'stack', align: A, justify: 'center' },
        visual: { rect: rectIn(sb, left ? 0 : tw + 0.05, 0, 1 - tw - 0.05, 1), kind: 'box' }
      }
    }
  })
  layout('visual', {
    title: '满屏画面',
    desc: '画面铺满整屏（地图 / 图片 / 插画），文字压在下方一角并自动加压暗底',
    names: ['visual', 'text'],
    needs: 'visual',
    slots(c) {
      const sb = c.sb
      const P = c.orient === 'portrait'
      return {
        visual: { rect: frameRect(c), kind: 'box' },
        text: c.count.text ? { rect: P ? rectIn(sb, 0, 0.6, 1, 0.4) : rectIn(sb, 0, 0.55, 0.62, 0.45), kind: 'stack', align: c.align || 'start', justify: 'end', scrim: true } : null
      }
    }
  })
  function headMainSlots(mainName, mainKind) {
    return (c) => {
      const sb = c.sb
      const A = c.align || 'start'
      const P = c.orient === 'portrait'
      const headH = c.count.head ? (P ? 0.2 : 0.22) : 0
      const footH = c.count.foot ? (P ? 0.16 : 0.13) : 0
      const top = headH ? headH + 0.04 : 0
      const mainH = 1 - top - (footH ? footH + 0.03 : 0)
      const out = {
        head: headH ? { rect: rectIn(sb, 0, 0, 1, headH), kind: 'stack', align: A, justify: 'end' } : null,
        foot: footH ? { rect: rectIn(sb, 0, 1 - footH, 1, footH), kind: 'stack', align: A, justify: 'start' } : null
      }
      out[mainName] = { rect: rectIn(sb, 0, top, 1, mainH), kind: mainKind }
      return out
    }
  }
  layout('stack', {
    title: '上标题 · 下内容',
    desc: '标题在上，图表 / 时间轴 / 流程图 / 地图在下，适合横向展开的内容；画面后面的文字放到底部',
    names: ['head', 'main', 'foot'],
    assign: headMainAssign('main'),
    slots: headMainSlots('main', 'box')
  })
  layout('grid', {
    title: '网格',
    desc: '多个同类元素并排（数据卡、图标卡、人物卡），标题在上',
    names: ['head', 'grid', 'foot'],
    assign: headMainAssign('grid'),
    slots: headMainSlots('grid', 'grid')
  })
  layout('full', {
    title: '整块',
    desc: '复合组件独占安全区（章节卡、对比、时间轴、片尾卡…）',
    names: ['full'],
    assign(items) {
      return items.map((it) => (it.role === 'decor' ? 'decor' : it.role === 'overlay' ? 'frame' : 'full'))
    },
    slots(c) {
      return { full: { rect: c.sb, kind: c.count.full > 1 ? 'stack' : 'box', align: c.align || 'start', justify: 'center' } }
    }
  })
  layout('lower-third', {
    title: '人名条 / 角标',
    desc: '压在画面下方的一条信息，适合透明叠加层',
    names: ['text'],
    assign(items) {
      return items.map((it) => (it.role === 'decor' ? 'decor' : 'text'))
    },
    slots(c) {
      const sb = c.sb
      const P = c.orient === 'portrait'
      return { text: { rect: P ? rectIn(sb, 0, 0.68, 1, 0.32) : rectIn(sb, 0, 0.66, 0.66, 0.34), kind: 'stack', align: c.align || 'start', justify: 'end' } }
    }
  })
  layout('free', {
    title: '自由摆放',
    desc: '每个元素用 x / y（左上角，占画面宽高的比例 0–1）和 w / h 自己定位',
    names: ['free'],
    assign(items) {
      return items.map(() => 'free')
    },
    slots(c) {
      return { free: { rect: frameRect(c), kind: 'free' } }
    }
  })
  function autoLayout(items) {
    const n = (r) => items.filter((it) => it.role === r).length
    const vis = n('visual') + n('data')
    if (n('full')) return 'full'
    if (vis >= 2) return 'grid'
    if (vis === 1) {
      const pref = items.map((it) => it.comp.prefer).find(Boolean)
      if (pref && R.layouts[pref]) return pref
      return n('text') ? 'split' : 'visual'
    }
    return 'title'
  }
  function gridCols(n, orient) {
    if (n <= 1) return 1
    if (orient === 'portrait') return n === 3 ? 1 : 2
    if (orient === 'square') return n <= 3 ? n : n === 4 ? 2 : 3
    return n <= 4 ? n : n <= 6 ? 3 : 4
  }

  // ───────────── 基础样式 ─────────────
  const BASE_CSS = [
    '.mgs-stage{position:absolute;left:0;top:0;overflow:hidden;background:var(--bg);color:var(--fg);font-family:var(--font-body);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;font-kerning:normal}',
    '.mgs-stage *,.mgs-stage *::before,.mgs-stage *::after{box-sizing:border-box}',
    '.mgs-layer,.mgs-shot,.mgs-shot-bg,.mgs-cam,.mgs-content,.mgs-decor{position:absolute;left:0;top:0;width:100%;height:100%}',
    '.mgs-shot{visibility:hidden;overflow:hidden}',
    '.mgs-fg,.mgs-decor,.mgs-tr{pointer-events:none}',
    '.mgs-tr{position:absolute;left:0;top:0;width:100%;height:100%;z-index:60;overflow:hidden}',
    '.mgs-fg{z-index:70}',
    '.mgs-slot{position:absolute}',
    '.mgs-slot-stack{display:flex;flex-direction:column;gap:var(--gap)}',
    '.mgs-slot-stack>.mgs-item{max-width:100%;flex:none}',
    '.mgs-slot-grid{display:grid;gap:var(--gap)}',
    '.mgs-slot-grid>.mgs-item{min-height:0}',
    '.mgs-slot-box>.mgs-item{position:absolute;left:0;top:0;width:100%;height:100%}',
    '.mgs-slot-free>.mgs-item{position:absolute;left:0;top:0}',
    '.mgs-item{position:relative;min-width:0}',
    '.mgs-scrim{position:absolute;left:0;right:0;bottom:0;height:64%;background:linear-gradient(to top,color-mix(in srgb,var(--bg) 90%,transparent) 0%,color-mix(in srgb,var(--bg) 55%,transparent) 50%,transparent 100%)}',
    '.mgs-em{color:var(--accent)}',
    '.mgs-mark{background-image:linear-gradient(transparent 58%,var(--mark) 58%,var(--mark) 94%,transparent 94%);background-repeat:no-repeat;background-size:0% 100%;-webkit-box-decoration-break:clone;box-decoration-break:clone}',
    '.mgs-line{display:block}',
    '.mgs-ch,.mgs-wd{display:inline-block}',
    '.mgs-wd{white-space:nowrap}',
    '.mgs-title{margin:0;line-height:1.1;text-wrap:balance;line-break:strict;letter-spacing:.01em}',
    '.mgs-kicker{display:flex;align-items:center;white-space:nowrap}',
    '.mgs-text{line-height:1.55;text-wrap:pretty;line-break:strict}',
    '.mgs-subtitle{text-wrap:balance;line-break:strict}',
    // 正文优先在标点 / 空格处换行（「晶 / 体管」这种断法很难看），一整段没标点、实在放不下时才随便断；逐字拆开做动画的不管
    '.mgs-text:not(:has(.mgs-ch)),.mgs-quote-text:not(:has(.mgs-ch)),.mgs-subtitle:not(:has(.mgs-ch)),.mgs-list-row:not(:has(.mgs-ch)){word-break:keep-all;overflow-wrap:anywhere}',
    '.mgs-list{display:flex;flex-direction:column}',
    '.mgs-list-row{display:flex;align-items:baseline}',
    '.mgs-mask-inner{will-change:transform}'
  ].join('\n')

  // ───────────── 默认主题（没装主题包时也能用） ─────────────
  const DEFAULT_THEME = {
    title: '清爽讲解',
    desc: '浅灰白底 + 蓝色强调 + 橙色点缀：通用知识讲解、教程、商务',
    mood: ['通用', '教程', '科普', '商务'],
    dark: false,
    tokens: { bg: '#f5f6f9', fg: '#141824', muted: '#566074', surface: '#ffffff', border: '#d7dce8', accent: '#2f63f0', accent2: '#ff7a3d', accent3: '#13a88a' },
    fonts: {
      display: '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif',
      title: '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif',
      body: '"Noto Sans SC","Source Han Sans SC","Microsoft YaHei",sans-serif',
      serif: '"Noto Serif SC","Source Han Serif SC","SimSun",serif',
      hand: '"LXGW WenKai","KaiTi","STKaiti",serif',
      mono: '"JetBrains Mono",Consolas,"Courier New",monospace'
    },
    weights: { display: 900, title: 800, body: 400, serif: 700, hand: 400, mono: 500 },
    type: BASE_TYPE,
    tempo: 'standard',
    camera: 'push',
    transition: { type: 'push-left', dur: 0.6 },
    enter: { title: 'chars-up', kicker: 'fade-right', subtitle: 'fade-up', text: 'fade-up', visual: 'scale-in', data: 'rise', full: 'fade-up', decor: 'fade' },
    radius: 1.1,
    stroke: 0.2,
    gap: 2.2,
    sfx: {},
    background(ctx, layer) {
      const W = ctx.W
      const H = ctx.H
      const g1 = mk('div', '', layer, { position: 'absolute', left: -W * 0.15, top: -H * 0.35, width: W * 0.7, height: W * 0.7, borderRadius: '50%', background: 'radial-gradient(closest-side, color-mix(in srgb, var(--accent) 16%, transparent), transparent)' })
      const g2 = mk('div', '', layer, { position: 'absolute', left: W * 0.45, top: H * 0.35, width: W * 0.8, height: W * 0.8, borderRadius: '50%', background: 'radial-gradient(closest-side, color-mix(in srgb, var(--accent2) 11%, transparent), transparent)' })
      mk('div', '', layer, {
        position: 'absolute',
        left: 0,
        top: 0,
        width: '100%',
        height: '100%',
        backgroundImage: 'radial-gradient(color-mix(in srgb, var(--fg) 16%, transparent) 1.3px, transparent 1.6px)',
        backgroundSize: `${ctx.u * 3.2}px ${ctx.u * 3.2}px`,
        opacity: 0.5,
        webkitMaskImage: 'radial-gradient(ellipse at 50% 45%, #000 30%, transparent 80%)',
        maskImage: 'radial-gradient(ellipse at 50% 45%, #000 30%, transparent 80%)'
      })
      return {
        hold(tl, s, e) {
          tl.fromTo(g1, { x: 0, y: 0 }, { x: W * 0.06, y: H * 0.05, duration: e - s, ease: 'sine.inOut' }, s)
          tl.fromTo(g2, { x: 0, y: 0 }, { x: -W * 0.05, y: -H * 0.04, duration: e - s, ease: 'sine.inOut' }, s)
        }
      }
    }
  }
  register('themes', 'clean', DEFAULT_THEME)
  // 主题的中文叫法（弱模型常写「水墨」「科技风」「财经」）：主题包后注册，别名先登记好
  const THEME_ALIASES = {
    clean: ['清爽', '清爽讲解', '简约', '简洁', '通用', '默认', '白底', 'default', 'simple', 'minimal', 'light'],
    'paper-ink': ['国潮纸本', '水墨', '水墨风', '国风', '国潮', '纸本', '宣纸', '古风', '中国风', 'ink', 'chinese', 'paper'],
    'night-gold': ['暗金纪录', '暗金', '黑金', '史诗', '纪录片风', 'documentary', 'epic', 'gold'],
    'tech-dark': ['暗场科技', '科技', '科技风', '赛博', '未来', 'ai', 'tech', 'cyber', 'dark'],
    editorial: ['编辑部', '报刊', '杂志', '杂志风', '评论', '资讯', 'magazine', 'news'],
    cartoon: ['卡通纸感', '卡通', '可爱', '童趣', '少儿', '趣味', 'kids', 'cute', 'fun'],
    'nature-doc': ['自然纪录', '自然', '风景', '地理', 'bbc', 'nature'],
    finance: ['财经深蓝', '财经', '金融', '股市', '投资', '经济', 'stock', 'business', 'money'],
    kinetic: ['节拍字效', '节拍', '字效', '动态排版', '大字砸', '知识口播', '干货', '方法论', 'kinetic', 'typography'],
    'explainer-dark': ['暗场讲解', '黑底讲解', '黑底科普', '讲解', '原理', '科普黑底', 'explainer', 'explainer-dark']
  }
  for (const [n, list] of Object.entries(THEME_ALIASES)) for (const a of list) ALIAS.themes[a.toLowerCase()] = n

  function resolveTheme(spec) {
    const def = R.themes[spec.theme] || R.themes.clean
    const t = deepMerge(DEFAULT_THEME, def)
    t.name = def.name || 'clean'
    t.tokens = Object.assign({}, DEFAULT_THEME.tokens, def.tokens || {})
    t.fonts = Object.assign({}, DEFAULT_THEME.fonts, def.fonts || {})
    t.weights = Object.assign({}, DEFAULT_THEME.weights, def.weights || {})
    t.type = Object.assign({}, BASE_TYPE, def.type || {})
    t.enter = Object.assign({}, DEFAULT_THEME.enter, def.enter || {})
    t.sfx = Object.assign({}, DEFAULT_SFX, def.sfx || {})
    if (spec.palette) for (const [k, v] of Object.entries(spec.palette)) if (typeof v === 'string' && v.trim()) t.tokens[k] = v.trim()
    if (spec.fonts) for (const [k, v] of Object.entries(spec.fonts)) if (typeof v === 'string' && v.trim()) t.fonts[k] = v.trim()
    t.tempoDef = Object.assign({}, TEMPOS[t.tempo] || TEMPOS.standard, def.motion || {})
    return t
  }

  // ───────────── 组件注册 + 基础组件（文字类的完整版在 studio-text.js，会覆盖同名） ─────────────
  function component(type, def) {
    if (!def || typeof def.build !== 'function') throw new Error('MGStudio.component(' + type + ')：缺 build(ctx, props)')
    return register('components', type, def)
  }
  component('kicker', {
    title: '眉题 / 小标题',
    role: 'text',
    aliases: ['眉题', '小标题', 'eyebrow', 'label', '栏目', '章节标签'],
    desc: '标题上方的一行小字：章节号、栏目名、日期、地点',
    props: {
      text: { type: 'text', required: true, max: 24, desc: '小字内容' },
      // 默认纯文字：字前面单独一道短线看着像文字光标 / 占位（用户反馈），要线再显式写 line
      style: { type: 'enum', options: ['line', 'tag', 'plain'], default: 'plain', desc: 'plain = 纯文字（默认）；tag = 实色标签；line = 前面一道短线' }
    },
    example: { type: 'kicker', text: '第一章 · 起源' },
    build(ctx, p) {
      const fs = ctx.size('label')
      const el = mk('div', 'mgs-kicker mgs-kicker-' + p.style, ctx.el, { fontSize: fs, fontFamily: ctx.font('body'), fontWeight: 700, letterSpacing: '0.16em', color: 'var(--accent)', gap: fs * 0.7 })
      let bar = null
      if (p.style === 'line') bar = mk('span', 'mgs-kicker-bar', el, { display: 'inline-block', flex: 'none', width: fs * 2.2, height: Math.max(2, Math.round(fs * 0.12)), background: 'var(--accent)' })
      const t = mk('span', 'mgs-kicker-text', el)
      setRich(t, p.text)
      if (p.style === 'tag') css(el, { background: 'var(--accent)', color: 'var(--bg)', padding: `${Math.round(fs * 0.32)}px ${Math.round(fs * 0.75)}px`, borderRadius: 'var(--radius)', letterSpacing: '0.1em' })
      return {
        enterDur: ctx.dur('base'),
        enter(tl, at, o) {
          if (bar) tl.fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: o.dur, ease: 'power3.out', transformOrigin: '0% 50%' }, at)
          tl.fromTo(p.style === 'tag' ? el : t, { opacity: 0, x: -fs * 0.8 }, { opacity: 1, x: 0, duration: o.dur, ease: o.ease }, at + (bar ? 0.1 : 0))
          return at + o.dur + (bar ? 0.1 : 0)
        }
      }
    }
  })
  component('title', {
    title: '大标题',
    role: 'text',
    hero: true,
    aliases: ['标题', '大标题', '主标题', 'headline', 'heading', 'h1', '题目'],
    desc: '镜头的主标题。越短越有力：8 字以内最好，最多两行',
    props: {
      text: { type: 'text', required: true, max: 24, desc: '标题文字，可用 **重点** / ==高亮== / \\n 换行' },
      size: { type: 'enum', options: ['hero', 'h1', 'h2'], default: 'h1', desc: 'hero = 巨字（开场 / 金句）；h1 = 常规大标题；h2 = 较小' },
      font: { type: 'enum', options: ['display', 'title', 'serif', 'hand', 'body'], default: 'display', desc: '字体角色（具体字体由主题决定）' },
      color: { type: 'color', desc: '主题色名（fg / accent / accent2 …）或 #hex' }
    },
    example: { type: 'title', text: '三千年，**一条河**', size: 'hero' },
    build(ctx, p) {
      const fs = ctx.size(p.size)
      const el = mk('div', 'mgs-title mgs-title-' + p.size, ctx.el, { fontFamily: ctx.font(p.font), fontSize: fs, fontWeight: ctx.weight(p.font), color: p.color ? ctx.color(p.color) : 'var(--fg)' })
      setRich(el, p.text)
      ctx.fit(el, { max: fs, min: Math.round(fs * 0.5), lines: p.size === 'hero' ? 2 : 3, raw: p.text, oneLine: 0.82 })
      return { hero: true }
    }
  })
  component('subtitle', {
    title: '副标题',
    role: 'text',
    aliases: ['副标题', 'sub', 'subheading', 'deck'],
    desc: '标题下面一句补充',
    props: { text: { type: 'text', required: true, max: 40, desc: '一句话' }, color: { type: 'color' } },
    example: { type: 'subtitle', text: '有文字记载的中国历史' },
    build(ctx, p) {
      const fs = ctx.size('h3')
      const el = mk('div', 'mgs-subtitle', ctx.el, { fontFamily: ctx.font('title'), fontSize: fs, fontWeight: 500, lineHeight: 1.35, color: p.color ? ctx.color(p.color) : 'var(--muted)' })
      setRich(el, p.text)
      ctx.fit(el, { max: fs, min: Math.round(fs * 0.6), lines: 2, raw: p.text })
      return {}
    }
  })
  component('text', {
    title: '正文',
    role: 'text',
    aliases: ['正文', '段落', '说明', '文字', 'body', 'paragraph', 'desc', 'note'],
    desc: '一两句说明文字（视频里读不了长段落：30 字以内）',
    props: {
      text: { type: 'text', required: true, max: 60, desc: '一两句话' },
      size: { type: 'enum', options: ['body', 'small', 'h3'], default: 'body' },
      color: { type: 'color' }
    },
    example: { type: 'text', text: '秦统一六国，**书同文、车同轨**。' },
    build(ctx, p) {
      const fs = ctx.size(p.size)
      const el = mk('div', 'mgs-text', ctx.el, { fontFamily: ctx.font('body'), fontSize: fs, fontWeight: ctx.weight('body'), color: p.color ? ctx.color(p.color) : 'var(--muted)', maxWidth: '30em' })
      setRich(el, p.text)
      ctx.fit(el, { max: fs, min: Math.round(fs * 0.75), lines: 4 })
      return {}
    }
  })
  component('list', {
    title: '要点列表',
    role: 'text',
    aliases: ['列表', '要点', '清单', 'bullets', 'points', 'steps'],
    desc: '3–5 条要点，逐条出现（每条带音效点）',
    props: {
      items: { type: 'list', required: true, desc: '每条一句，建议 ≤ 14 字' },
      marker: { type: 'enum', options: ['dot', 'num', 'check', 'dash'], default: 'dot' },
      size: { type: 'enum', options: ['body', 'h3', 'small'], desc: '不写：放在文字栏用 body，单独占一格用 h3' }
    },
    example: { type: 'list', items: ['书同文', '车同轨', '统一度量衡'], marker: 'num' },
    promote: true,
    build(ctx, p) {
      const fs = ctx.size(p.size || (ctx.slot && ctx.slot.kind !== 'stack' ? 'h3' : 'body'))
      const box = mk('div', 'mgs-list', ctx.el, { gap: Math.round(fs * 0.55), fontFamily: ctx.font('body'), fontSize: fs, color: 'var(--fg)' })
      const all = p.items || []
      if (all.length > 8) ctx.warn('列表超过 8 条，只放前 8 条', '要点多就拆成两个镜头')
      const rows = all.slice(0, 8).map((txt, i) => {
        const row = mk('div', 'mgs-list-row', box, { gap: Math.round(fs * 0.6) })
        const mark = mk('span', 'mgs-list-mark', row, { flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', fontWeight: 800, minWidth: Math.round(fs * 1.1) })
        if (p.marker === 'num') mark.textContent = String(i + 1).padStart(2, '0')
        else if (p.marker === 'check') mark.textContent = '✓'
        else if (p.marker === 'dash') mark.textContent = '—'
        else css(mark, { width: Math.round(fs * 0.42), height: Math.round(fs * 0.42), minWidth: 0, borderRadius: '50%', background: 'var(--accent)', position: 'relative', top: '-0.1em' })
        const t = mk('span', 'mgs-list-text', row, { lineHeight: 1.4 })
        setRich(t, typeof txt === 'string' ? txt : (txt && (txt.text || txt.title)) || String(txt))
        return { mark, t }
      })
      ctx.fit(box, { max: fs, min: Math.round(fs * 0.7), lines: 99, height: ctx.slot ? ctx.slot.rect.h * 0.92 : 0, warn: false })
      return {
        enterDur: ctx.dur('base') + rows.length * 0.2,
        marks: false,
        enter(tl, at, o) {
          const each = Math.min(0.32, Math.max(0.16, (ctx.shot.dur * 0.4) / Math.max(1, rows.length)))
          rows.forEach((r, i) => {
            const t0 = at + i * each
            tl.fromTo(r.mark, { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1, duration: o.dur * 0.7, ease: ctx.ease('pop'), transformOrigin: '50% 50%' }, t0)
            tl.fromTo(r.t, { opacity: 0, x: fs * 0.9 }, { opacity: 1, x: 0, duration: o.dur, ease: o.ease }, t0 + 0.05)
            ctx.sfx('tick', t0 + 0.05)
          })
          const end = at + (rows.length - 1) * each + o.dur + 0.05
          return Math.max(end, ctx.marks(tl, box, end))
        }
      }
    }
  })
  component('spacer', {
    title: '留白',
    role: 'text',
    aliases: ['空白', 'gap'],
    desc: '在堆叠的文字之间多留一点空',
    props: { size: { type: 'number', default: 3, min: 0, max: 30, desc: '高度（画面短边的百分比）' } },
    build(ctx, p) {
      css(ctx.el, { height: ctx.u * p.size, width: 1 })
      return { enter: (tl, at) => at, marks: false, sfx: false }
    }
  })

  // ───────────── 组件拿到的 ctx ─────────────
  const CTX_PROTO = {
    mk,
    svg: svgEl,
    css,
    rich(text) {
      return richFragment(text)
    },
    setRich(el, text) {
      return setRich(el, text)
    },
    plain(text) {
      return plainText(text)
    },
    split(el, mode) {
      return splitUnits(el, mode)
    },
    size(level) {
      return sizePx(this, level)
    },
    font(kind) {
      const f = this.theme.fonts
      return f[kind] || f.body
    },
    weight(kind) {
      const w = this.theme.weights
      return w[kind] != null ? w[kind] : 400
    },
    color(name) {
      if (!name) return 'var(--fg)'
      return this.theme.tokens[name] != null ? `var(--${name})` : String(name)
    },
    fit(el, o) {
      return fitText(this, el, o)
    },
    ease(kind) {
      return pickEase(this, kind)
    },
    dur(kind) {
      const T = this.theme.tempoDef
      const k = kind || 'base'
      return T[k] != null ? T[k] : T.base
    },
    stagger(n, total, maxEach) {
      return staggerEach(n, total, maxEach)
    },
    rand(k) {
      return rand01(this.seed, this.__rk || 0, k || 0)
    },
    enter(tl, target, preset, at, o) {
      return runPreset('enters', this, tl, target, preset, at, o)
    },
    exit(tl, target, preset, at, o) {
      return runPreset('exits', this, tl, target, preset, at, o)
    },
    marks(tl, root, at) {
      return playMarks(this, tl, root, at)
    },
    draw(tl, root, at, o) {
      return drawStrokes(this, tl, root, at, o)
    },
    sfx(sem, at, o) {
      addCue(this, sem, at, o)
    },
    icon(name, o) {
      return loadIcon(name, o)
    },
    asset(key) {
      return G.MG && typeof G.MG.asset === 'function' ? G.MG.asset(key) : ''
    },
    warn(msg, fix) {
      pushIssue(this.issues, 'warn', this.path || '', msg, fix)
    },
    info(msg) {
      pushIssue(this.issues, 'info', this.path || '', msg)
    },
    box() {
      const r = this.slot ? this.slot.rect : frameRect(this)
      const w = this.el && this.el.clientWidth ? this.el.clientWidth : r.w
      const h = this.el && this.el.clientHeight ? this.el.clientHeight : r.h
      return { w, h }
    },
    delay(p) {
      if (G.MG && typeof G.MG.delay === 'function') G.MG.delay(p)
      return p
    }
  }
  function makeCtx(base, extra) {
    const ctx = Object.create(CTX_PROTO)
    Object.assign(ctx, base, extra)
    ctx.__base = base
    return ctx
  }
  function runPreset(kind, ctx, tl, target, preset, at, o) {
    o = o || {}
    const def = R[kind][preset] || R[kind][kind === 'enters' ? 'fade-up' : 'fade']
    const opts = { dur: o.dur != null ? o.dur : ctx.dur('base'), ease: o.ease || ctx.ease(kind === 'enters' ? 'enter' : 'exit'), dist: o.dist != null ? o.dist : ctx.u * 4.2, ctx, total: o.total, fill: o.fill, sound: o.sound }
    try {
      const end = def.fn(tl, target, at, opts)
      return Number.isFinite(end) ? end : at + opts.dur
    } catch (err) {
      ctx.warn(`${KIND_LABEL[kind]} ${preset} 出错：${err && err.message}`)
      return at
    }
  }
  function safeCall(fn, issues, label) {
    try {
      return fn()
    } catch (err) {
      pushIssue(issues, 'error', '', `${label} 出错：${err && err.message}`)
      if (typeof console !== 'undefined') console.warn('[MGStudio]', label, err)
      return undefined
    }
  }
  async function safeAsync(fn, issues, label) {
    try {
      return await fn()
    } catch (err) {
      pushIssue(issues, 'error', '', `${label} 出错：${err && err.message}`)
      if (typeof console !== 'undefined') console.warn('[MGStudio]', label, err)
      return null
    }
  }

  // ───────────── 搭镜头 ─────────────
  function setupStage(stage, base) {
    stage.classList.add('mgs-stage', 'mgs-theme-' + base.theme.name, 'mgs-' + base.orient)
    css(stage, { position: 'absolute', left: 0, top: 0, width: base.W, height: base.H })
    for (const [k, v] of Object.entries(base.theme.tokens)) stage.style.setProperty('--' + k, v)
    if (!base.theme.tokens.mark) stage.style.setProperty('--mark', 'color-mix(in srgb, var(--accent) 34%, transparent)')
    for (const [k, v] of Object.entries(base.theme.fonts)) stage.style.setProperty('--font-' + k, v)
    for (const [k, v] of Object.entries(base.theme.weights)) stage.style.setProperty('--w-' + k, String(v))
    stage.style.setProperty('--u', base.u + 'px')
    stage.style.setProperty('--gap', base.u * (base.theme.gap || 2.2) + 'px')
    stage.style.setProperty('--radius', base.u * (base.theme.radius != null ? base.theme.radius : 1.1) + 'px')
    stage.style.setProperty('--stroke', Math.max(1.5, base.u * (base.theme.stroke != null ? base.theme.stroke : 0.2)) + 'px')
    if (base.transparent) stage.style.background = 'transparent'
  }
  function makeSlot(parent, name, def, n, base) {
    let kind = def.kind || 'stack'
    if (kind === 'box' && n > 1) kind = 'grid'
    const el = mk('div', `mgs-slot mgs-slot-${kind} mgs-slot-name-${name}`, parent)
    const r = def.rect
    css(el, { left: r.x, top: r.y, width: r.w, height: r.h })
    const align = def.align || 'start'
    if (kind === 'stack')
      css(el, {
        alignItems: { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' }[align] || 'flex-start',
        justifyContent: { start: 'flex-start', center: 'center', end: 'flex-end' }[def.justify || 'center'] || 'center',
        textAlign: align === 'center' ? 'center' : align === 'end' ? 'right' : 'left'
      })
    if (kind === 'grid') css(el, { gridTemplateColumns: `repeat(${def.cols || gridCols(n, base.orient)}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)', alignItems: 'stretch' })
    return { name, el, rect: r, kind, align, justify: def.justify || 'center', def }
  }
  function placeFree(wrap, it, base) {
    if (it.x == null && it.y == null && it.w == null && it.h == null) {
      css(wrap, { left: 0, top: 0, width: '100%', height: '100%' })
      return
    }
    css(wrap, { left: (it.x != null ? it.x : 0) * base.W, top: (it.y != null ? it.y : 0) * base.H, width: it.w != null ? it.w * base.W : null, height: it.h != null ? it.h * base.H : null })
  }
  function defaultEnter(theme, bi) {
    const t = theme.enter || {}
    return t[bi.spec.type] || bi.it.comp.defaultEnter || t[bi.role] || 'fade-up'
  }

  async function buildShot(base, sh, parent) {
    const s = sh.spec
    const el = mk('div', 'mgs-shot', parent)
    el.dataset.shot = String(sh.index)
    const bgEl = mk('div', 'mgs-shot-bg', el)
    const cam = mk('div', 'mgs-cam', el)
    const content = mk('div', 'mgs-content', cam)
    const decorEl = mk('div', 'mgs-decor', cam)
    const shotState = { n: 0 }
    const items = s.items.map((it, k) => {
      const comp = R.components[it.type]
      return { spec: it, index: k, comp, role: comp.role || 'text', props: it.props }
    })
    // 纯文字镜头：把可「升格」的元素（列表、引用…）当成画面放到另一侧，形成两个视觉焦点，而不是一小团字挤在角上
    if ((!s.layout || s.layout === 'title' || s.layout === 'split') && !items.some((it) => it.role === 'visual' || it.role === 'data' || it.role === 'full')) {
      const cand = items.find((it) => it.comp.promote && !it.spec.slot)
      if (cand && items.filter((it) => it.role === 'text').length >= 2) cand.role = 'visual'
    }
    let layoutName = s.layout || autoLayout(items)
    let L = R.layouts[layoutName] || R.layouts.title
    const assign = () => (L.assign ? L.assign(items, base) : defaultAssign(L, items)).map((n, k) => items[k].spec.slot || n)
    let names = assign()
    let count = {}
    const recount = () => {
      count = {}
      for (const n of names) count[n] = (count[n] || 0) + 1
    }
    recount()
    if (L.needs && !count[L.needs]) {
      pushIssue(base.issues, 'info', `shots[${sh.index}].layout`, `版式 ${layoutName} 需要画面类元素，这个镜头没有，改用 title`)
      layoutName = 'title'
      L = R.layouts.title
      names = assign()
      recount()
    }
    // 每个位置里放了哪些组件（版式按内容微调：竖屏标题页里放大数字时字在上、数字在下）
    const slotItems = {}
    names.forEach((n, k) => (slotItems[n] = slotItems[n] || []).push({ type: items[k].spec.type, role: items[k].role }))
    const lc = Object.assign({}, base, { shot: s, side: s.side, align: s.align, count, slotItems })
    const defs = L.slots(lc) || {}
    const slots = {}
    for (const [name, def] of Object.entries(defs)) if (def) slots[name] = makeSlot(content, name, def, count[name] || 0, base)
    for (const n of new Set(names)) {
      if (slots[n]) continue
      if (n === 'decor') slots.decor = makeSlot(decorEl, 'decor', { rect: frameRect(base), kind: 'free' }, count.decor, base)
      else if (n === 'frame') slots.frame = makeSlot(content, 'frame', { rect: frameRect(base), kind: 'box' }, count.frame, base)
      else {
        if (!slots.full) slots.full = makeSlot(content, 'full', { rect: base.sb, kind: (count[n] || 0) > 1 ? 'stack' : 'box' }, count[n], base)
        if (n !== 'full') pushIssue(base.issues, 'info', `shots[${sh.index}]`, `版式 ${layoutName} 没有「${n}」这个位置，放进安全区`)
        slots[n] = slots.full
      }
    }
    if (defs.text && defs.text.scrim && !base.transparent && slots.text) content.insertBefore(mk('div', 'mgs-scrim'), slots.text.el)
    const sctx = (elx, path) => makeCtx(base, { shot: sh, el: elx, slot: { name: 'decor', el: elx, rect: frameRect(base), kind: 'free' }, shotState, path, layout: layoutName, __rk: sh.index * 131 + 97 })
    let decorRes = null
    if (typeof base.theme.decor === 'function') decorRes = await safeAsync(() => base.theme.decor(sctx(decorEl, `shots[${sh.index}].decor`), decorEl, s, layoutName), base.issues, '主题装饰')
    if (s.bg) {
      const fn = base.theme.backgrounds && base.theme.backgrounds[s.bg]
      if (typeof fn === 'function') await safeAsync(() => fn(sctx(bgEl, `shots[${sh.index}].bg`), bgEl), base.issues, '镜头背景')
      else pushIssue(base.issues, 'info', `shots[${sh.index}].bg`, `主题 ${base.theme.name} 没有背景变体「${s.bg}」` + (base.theme.backgrounds ? '（有：' + Object.keys(base.theme.backgrounds).join('、') + '）' : ''))
    }
    const builtItems = []
    let heroTaken = false
    for (let k = 0; k < items.length; k++) {
      const it = items[k]
      const slot = slots[names[k]] || slots.full || Object.values(slots)[0]
      if (!slot) continue
      const wrap = mk('div', `mgs-item mgs-item-${it.spec.type} mgs-role-${it.role}`, slot.el)
      if (it.spec.id) wrap.id = it.spec.id
      if (it.spec.z != null) wrap.style.zIndex = String(it.spec.z)
      if (slot.kind === 'free') placeFree(wrap, it.spec, base)
      if (slot.kind !== 'stack' && slot.kind !== 'free' && (it.comp.role || 'text') === 'text') css(wrap, { display: 'flex', flexDirection: 'column', justifyContent: 'center' })
      if (it.comp.css) injectCss('mgs-comp-css-' + it.spec.type, typeof it.comp.css === 'function' ? it.comp.css() : it.comp.css)
      const ictx = makeCtx(base, { shot: sh, slot, el: wrap, item: it, shotState, path: `shots[${sh.index}].items[${k}]`, layout: layoutName, __rk: sh.index * 131 + k * 7 + 1 })
      let res = null
      try {
        res = (await it.comp.build(ictx, it.props)) || {}
      } catch (err) {
        pushIssue(base.issues, 'error', ictx.path, `组件 ${it.spec.type} 出错：${err && err.message}`)
        if (typeof console !== 'undefined') console.warn('[MGStudio]', it.spec.type, err)
        wrap.remove()
        continue
      }
      let hero = false
      if (!heroTaken && (it.comp.hero || res.hero)) {
        hero = true
        heroTaken = true
      }
      builtItems.push({ it, spec: it.spec, role: it.role, ctx: ictx, res, wrap, target: res.target || wrap, slotName: slot.name, hero })
    }
    if (!heroTaken) {
      const first = builtItems.find((b) => b.role === 'visual' || b.role === 'data' || b.role === 'full') || builtItems[0]
      if (first) first.hero = true
    }
    const b = { sh, el, bgEl, cam, content, decorEl, slots, items: builtItems, layout: layoutName, decorRes, shotState }
    auditShot(base, b)
    return b
  }

  function auditShot(base, b) {
    const seen = new Set()
    for (const s of Object.values(b.slots)) {
      if (seen.has(s) || s.kind !== 'stack') continue
      seen.add(s)
      const kids = Array.from(s.el.children).filter((k) => k.classList.contains('mgs-item'))
      if (!kids.length) continue
      const gap = parseFloat(getComputedStyle(s.el).rowGap) || 0
      const need = kids.reduce((a, k) => a + k.offsetHeight, 0) + gap * (kids.length - 1)
      if (need > s.rect.h + 4)
        pushIssue(base.issues, 'warn', `shots[${b.sh.index}]`, `镜头 ${b.sh.index + 1} 的「${s.name}」区放不下：内容高 ${Math.round(need)}px，位置只有 ${Math.round(s.rect.h)}px`, '删减文字 / 列表项，换 stack、grid 版式，或拆成两个镜头')
      for (const k of kids)
        if (k.scrollWidth > s.rect.w + 2)
          pushIssue(base.issues, 'warn', `shots[${b.sh.index}]`, `镜头 ${b.sh.index + 1} 有元素比「${s.name}」区还宽（${Math.round(k.scrollWidth)}px > ${Math.round(s.rect.w)}px）`, '缩短文字或让它换行')
      autoFill(base, s, kids, need)
    }
  }
  /** 文字太少、位置太空时整块放大（视频画面要「撑满」，网页式的小字居中一角是大忌）；上限：最大字号不超过短边 26% */
  function autoFill(base, s, kids, need) {
    if (s.def.fill === false || need <= 0) return
    const maxW = kids.reduce((a, k) => Math.max(a, k.offsetWidth), 0)
    if (maxW <= 0) return
    const fillH = need / s.rect.h
    const fillW = maxW / s.rect.w
    if (fillH > 0.55 || fillW > 0.8) return
    let k = Math.min(1.6, 0.7 / fillH, 0.92 / fillW)
    let maxFont = 0
    for (const el of s.el.querySelectorAll('.mgs-item *')) {
      if (!el.firstChild || el.firstChild.nodeType !== 3) continue
      const f = parseFloat(getComputedStyle(el).fontSize) || 0
      if (f > maxFont) maxFont = f
    }
    if (maxFont > 0) k = Math.min(k, (0.26 * Math.min(base.W, base.H)) / maxFont)
    if (k < 1.08) return
    const ox = s.align === 'center' ? '50%' : s.align === 'end' ? '100%' : '0%'
    const oy = s.justify === 'start' ? '0%' : s.justify === 'end' ? '100%' : '50%'
    s.el.style.transformOrigin = `${ox} ${oy}`
    s.el.style.transform = `scale(${Math.round(k * 1000) / 1000})`
    s.scale = k
  }

  const POP_PRESETS = new Set(['pop', 'scale-in', 'zoom-in', 'chars-pop'])
  function scheduleShot(tl, base, b, prev, next) {
    const sh = b.sh
    const s = sh.start
    const e = sh.end
    const T = base.theme.tempoDef
    const visibleUntil = next ? next.sh.start + next.sh.trIn.dur : base.D
    if (sh.index === 0) b.el.style.visibility = 'visible'
    else tl.set(b.el, { visibility: 'visible' }, s)
    if (next) tl.set(b.el, { visibility: 'hidden' }, visibleUntil)
    // 转场进本镜头
    if (prev && sh.trIn.dur > 0 && sh.trIn.def && typeof sh.trIn.def.fn === 'function') {
      const tctx = makeCtx(base, { shot: sh, layer: base.trLayer, el: base.trLayer, path: `shots[${sh.index}].transition`, __rk: sh.index * 131 + 53 })
      safeCall(() => sh.trIn.def.fn(tctx, tl, prev.el, b.el, s, sh.trIn.dur), base.issues, '转场 ' + sh.trIn.name)
      addCue(tctx, 'transition', s + sh.trIn.dur * (sh.trIn.def.hit != null ? sh.trIn.def.hit : 0.45))
    }
    // 镜头运动
    const camName = sh.spec.camera || base.theme.camera || 'push'
    const cam = R.cameras[camName] || R.cameras.push
    if (cam && typeof cam.fn === 'function') safeCall(() => cam.fn(tl, [{ el: b.cam, depth: 1 }, { el: b.bgEl, depth: 0.45 }], s, visibleUntil, makeCtx(base, { shot: sh, __rk: sh.index * 131 + 71 })), base.issues, '镜头运动 ' + camName)
    // 自动编排入场时间：先主体后细节、同类错峰、换类多留一拍，总共压在镜头前 45% 以内
    const lead = sh.trIn.dur > 0 ? Math.min(0.45, sh.trIn.dur * 0.55) : 0.15
    let cursor = 0
    let prevRole = null
    const nominal = new Map()
    for (const bi of b.items) {
      if (bi.spec.at != null) continue
      if (prevRole != null) cursor += bi.role === prevRole ? T.stagger : T.stagger * 1.7
      nominal.set(bi, cursor)
      const est = bi.res.enterDur != null ? bi.res.enterDur : bi.hero ? T.slow : T.base
      cursor += Math.max(0, est * 0.3 - T.stagger * 0.5)
      prevRole = bi.role
    }
    const budget = Math.max(0.25, sh.dur * 0.45 - lead)
    const factor = cursor > budget ? budget / cursor : 1
    for (const bi of b.items) {
      let at
      if (bi.spec.at != null) {
        if (bi.spec.at > sh.dur - 0.25) pushIssue(base.issues, 'warn', bi.ctx.path + '.at', `at=${bi.spec.at}s 超出镜头时长 ${sh.dur}s，提前到镜头末尾`)
        at = s + Math.min(bi.spec.at, Math.max(0, sh.dur - 0.25))
      } else at = s + lead + (nominal.get(bi) || 0) * factor
      const dur = bi.spec.dur != null ? bi.spec.dur : bi.hero ? T.slow : T.base
      const o = { dur, ease: bi.ctx.ease('enter') }
      const custom = !bi.spec.enter && typeof bi.res.enter === 'function'
      let end
      if (custom) end = safeCall(() => bi.res.enter(tl, at, o), base.issues, '组件入场 ' + bi.spec.type)
      else {
        const preset = bi.spec.enter || defaultEnter(base.theme, bi)
        end = bi.ctx.enter(tl, bi.target, preset, at, o)
        if (bi.res.sfx !== false) {
          const sem = typeof bi.res.sfx === 'string' ? bi.res.sfx : bi.hero ? (bi.role === 'text' ? 'title' : 'whoosh') : POP_PRESETS.has(preset) ? 'pop' : null
          if (sem) addCue(bi.ctx, sem, at + Math.min(dur * 0.55, 0.45))
        }
      }
      if (!Number.isFinite(end)) end = at + dur
      if (bi.res.marks !== false && bi.role === 'text') end = Math.max(end, bi.ctx.marks(tl, bi.wrap, end + 0.05))
      bi.enterAt = at
      bi.enterEnd = end
    }
    // 出场 + 停留期的微动
    const exitAll = sh.spec.exits === 'auto'
    for (const bi of b.items) {
      let holdEnd = visibleUntil
      const want = bi.spec.exit || (exitAll ? bi.res.exitPreset || 'fade' : null)
      if (want) {
        const xd = T.fast
        const xat = Math.max(bi.enterEnd + 0.1, (next ? next.sh.start : e) - xd - 0.05)
        if (!bi.spec.exit && typeof bi.res.exit === 'function') safeCall(() => bi.res.exit(tl, xat, { dur: xd, ease: T.exit }), base.issues, '组件出场 ' + bi.spec.type)
        else bi.ctx.exit(tl, bi.target, want, xat, { dur: xd, ease: T.exit })
        holdEnd = xat
      }
      if (typeof bi.res.hold === 'function' && holdEnd > bi.enterEnd + 0.05) safeCall(() => bi.res.hold(tl, bi.enterEnd, holdEnd), base.issues, '组件停留动画 ' + bi.spec.type)
    }
    if (b.decorRes) {
      if (typeof b.decorRes.enter === 'function') safeCall(() => b.decorRes.enter(tl, s + lead * 0.4), base.issues, '主题装饰入场')
      if (typeof b.decorRes.hold === 'function') safeCall(() => b.decorRes.hold(tl, s, visibleUntil), base.issues, '主题装饰动画')
    }
    for (const c of sh.spec.sfx || []) base.cues.push({ id: c.id, at: s + c.at, gain: c.gain, prio: 9 })
  }

  async function build(stage, raw) {
    if (!HAS_DOM) throw new Error('MGStudio.build 只能在场景页面里调用')
    if (API.ready) {
      try {
        await API.ready
      } catch (err) {
        /* 分包没加载上也照常搭 */
      }
    }
    if (!G.gsap) throw new Error('没有加载 GSAP：先写 <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>')
    const MGr = G.MG || null
    const cfg = (MGr && MGr.config) || {}
    const W = cfg.width || 1920
    const H = cfg.height || 1080
    const issues = []
    const spec = normalizeSpec(raw, issues)
    const theme = resolveTheme(spec)
    const missingFonts = await ensureFonts(theme)
    if (missingFonts.length)
      pushIssue(issues, 'info', 'fonts', '主题首选字体没装：' + missingFonts.map((m) => `${m.family}（${m.role}，用 ${m.using} 代替）`).join('；'), '设置 → 字体 可以下载字体包')
    injectCss('mgs-base-css', BASE_CSS)
    if (theme.css) injectCss('mgs-theme-css-' + theme.name, typeof theme.css === 'function' ? theme.css() : theme.css)
    if (!stage) {
      stage = mk('div', '', document.body)
      stage.id = 'stage'
    }
    stage.textContent = ''
    const sb = safeBox(W, H)
    const base = { W, H, u: Math.min(W, H) / 100, sb, orient: sb.orient, theme, spec, issues, cues: [], transparent: !!cfg.transparent, seed: (spec.seed != null ? spec.seed : cfg.seed || 20260930) >>> 0 }
    setupStage(stage, base)
    const bgLayer = mk('div', 'mgs-layer mgs-bg', stage)
    const shotsLayer = mk('div', 'mgs-layer mgs-shots', stage)
    const trLayer = mk('div', 'mgs-tr', stage)
    const fgLayer = mk('div', 'mgs-layer mgs-fg', stage)
    base.stage = stage
    base.trLayer = trLayer
    const plan = planShots(spec.shots, theme)
    const D = plan.length ? plan[plan.length - 1].end : 1
    base.D = D
    const layerCtx = (el, path) => makeCtx(base, { el, slot: { name: path, el, rect: frameRect(base), kind: 'box' }, path, shotState: { n: 0 }, __rk: 7 })
    let bgRes = null
    if (!base.transparent && typeof theme.background === 'function') bgRes = await safeAsync(() => theme.background(layerCtx(bgLayer, 'theme.background'), bgLayer), issues, '主题背景')
    const built = []
    for (const sh of plan) built.push(await buildShot(base, sh, shotsLayer))
    let ovRes = null
    if (!base.transparent && typeof theme.overlay === 'function') ovRes = await safeAsync(() => theme.overlay(layerCtx(fgLayer, 'theme.overlay'), fgLayer), issues, '主题前景')
    const tl = G.gsap.timeline({ paused: true })
    built.forEach((b, i) => scheduleShot(tl, base, b, built[i - 1] || null, built[i + 1] || null))
    if (bgRes && typeof bgRes.hold === 'function') safeCall(() => bgRes.hold(tl, 0, D), issues, '主题背景动画')
    if (ovRes && typeof ovRes.hold === 'function') safeCall(() => ovRes.hold(tl, 0, D), issues, '主题前景动画')
    if (spec.outro === 'fade') {
      const fd = Math.min(0.6, D * 0.2)
      tl.to(shotsLayer, { opacity: 0, duration: fd, ease: 'power1.in' }, D - fd)
    }
    tl.set({}, {}, D)
    const sounds = flushCues(base)
    if (MGr && typeof MGr.add === 'function') MGr.add(tl)
    if (cfg.duration && Math.abs(cfg.duration - D) > 0.05)
      pushIssue(issues, cfg.duration < D ? 'warn' : 'info', 'duration', `场景时长 ${r3(cfg.duration)}s，分镜总长 ${r3(D)}s${cfg.duration < D ? '，后面会被截掉' : '，最后会停住'}`, '把场景时长设成 ' + r3(D))
    const report = {
      version: VERSION,
      theme: theme.name,
      width: W,
      height: H,
      orient: sb.orient,
      duration: r3(D),
      shots: built.map((b) => ({
        index: b.sh.index,
        start: r3(b.sh.start),
        end: r3(b.sh.end),
        layout: b.layout,
        camera: b.sh.spec.camera || theme.camera || 'push',
        transition: b.sh.trIn.name,
        items: b.items.map((bi) => ({ type: bi.spec.type, slot: bi.slotName, at: r3((bi.enterAt != null ? bi.enterAt : b.sh.start) - b.sh.start), end: r3((bi.enterEnd != null ? bi.enterEnd : b.sh.start) - b.sh.start) }))
      })),
      sounds,
      missingFonts,
      issues
    }
    G.__mgStudio = report
    if (MGr && typeof MGr.warn === 'function')
      for (const is of issues) if (is.level !== 'info') MGr.warn('[分镜] ' + (is.path ? is.path + '：' : '') + is.msg + (is.fix ? '（' + is.fix + '）' : ''))
    return report
  }
  function buildPublic(stage, raw) {
    const p = build(stage, raw).catch((err) => {
      const msg = 'MGStudio.build 失败：' + (err && err.message ? err.message : String(err))
      G.__mgStudio = { error: msg, issues: [] }
      if (typeof console !== 'undefined') console.error(msg, err && err.stack ? err.stack : '')
      return G.__mgStudio
    })
    if (G.MG && typeof G.MG.delay === 'function') G.MG.delay(p)
    return p
  }

  // ───────────── 校验 / 目录（不碰 DOM，主进程在 Node 里也能跑） ─────────────
  function validate(raw) {
    const issues = []
    const spec = normalizeSpec(raw, issues)
    const th = R.themes[spec.theme] || DEFAULT_THEME
    const plan = planShots(spec.shots, th)
    const duration = plan.length ? plan[plan.length - 1].end : 0
    return { spec, issues, duration: r3(duration), shots: plan.map((p) => ({ index: p.index, start: r3(p.start), end: r3(p.end), transition: p.trIn.name, transitionDur: r3(p.trIn.dur) })) }
  }
  function trName(t) {
    if (!t) return 'fade'
    if (Array.isArray(t)) return t.map(trName).join(' / ')
    return typeof t === 'string' ? t : t.type || t.name || 'fade'
  }
  function catalog() {
    return {
      version: VERSION,
      parts: Object.keys(API.parts),
      themes: Object.values(R.themes).map((t) => ({ name: t.name, title: t.title || t.name, desc: t.desc || '', mood: t.mood || [], dark: !!t.dark, tempo: t.tempo || 'standard', transition: trName(t.transition), camera: t.camera || 'push', backgrounds: Object.keys(t.backgrounds || {}), tokens: t.tokens || {}, fonts: t.fonts || {}, music: t.music || null, sfxStyle: t.sfxStyle || null })),
      layouts: Object.values(R.layouts).map((l) => ({ name: l.name, title: l.title || l.name, desc: l.desc || '', slots: l.names || [] })),
      components: Object.values(R.components).map((c) => ({ type: c.name, title: c.title || c.name, role: c.role || 'text', desc: c.desc || '', aliases: c.aliases || [], props: c.props || {}, example: c.example || null, prefer: c.prefer || null })),
      transitions: Object.values(R.transitions).map((t) => ({ name: t.name, title: t.title || t.name, desc: t.desc || '', dur: t.dur != null ? t.dur : 0.6, energy: t.energy || 'medium', aliases: t.aliases || [] })),
      cameras: Object.values(R.cameras).map((c) => ({ name: c.name, title: c.title || c.name, desc: c.desc || '' })),
      enters: Object.values(R.enters).map((x) => ({ name: x.name, title: x.title || x.name })),
      exits: Object.values(R.exits).map((x) => ({ name: x.name, title: x.title || x.name })),
      sounds: Object.keys(DEFAULT_SFX)
    }
  }

  // ───────────── 对外 ─────────────
  const API = {
    __core: true,
    version: VERSION,
    parts: {},
    ready: null,
    theme: (name, def) => register('themes', name, def),
    component,
    layout,
    transition,
    camera,
    enter: enterPreset,
    exit: exitPreset,
    part(name) {
      API.parts[name] = true
    },
    build: buildPublic,
    validate,
    catalog,
    registry: R,
    util: {
      mk,
      svg: svgEl,
      css,
      rich: richFragment,
      setRich,
      plainText,
      splitUnits,
      fitText,
      sizePx,
      loadIcon,
      drawStrokes,
      playMarks,
      rand01,
      hash32,
      clamp,
      lev,
      resolveName,
      stackFamilies,
      fontAvailable,
      injectCss,
      rectIn,
      safeBox,
      frameRect,
      TEMPOS,
      BASE_TYPE,
      DEFAULT_SFX,
      CJK_RE
    }
  }
  G.MGStudio = API
  const K = (G.MGKit = G.MGKit || {})
  K.studio = API

  // 分包自动加载：解析中就用 document.write（同步、按顺序）；页面已加载完就动态插入并 MG.delay
  function autoload() {
    if (!HAS_DOM || !document.scripts) return
    const have = new Set(Array.from(document.scripts).map((s) => s.getAttribute('src') || ''))
    const need = []
    if (!G.gsap && !Array.from(have).some((s) => /\/gsap(\.min)?\.js$/.test(s))) need.push('kb-mg://lib/gsap/dist/gsap.min.js')
    for (const p of PARTS) {
      const src = KIT + p + '.js'
      if (!have.has(src)) need.push(src)
    }
    if (!need.length) return
    if (document.readyState === 'loading') {
      for (const src of need) document.write('<script src="' + src + '"><\/script>')
      return
    }
    const load = (src) =>
      new Promise((res) => {
        const el = document.createElement('script')
        el.src = src
        el.onload = el.onerror = () => res()
        document.head.appendChild(el)
      })
    API.ready = need.reduce((p, src) => p.then(() => load(src)), Promise.resolve())
    if (G.MG && typeof G.MG.delay === 'function') G.MG.delay(API.ready)
  }
  autoload()
})()
