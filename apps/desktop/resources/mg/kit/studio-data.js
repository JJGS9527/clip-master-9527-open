/* studio-data.js —— MGStudio 数据组件：stat 大数字、bars 柱状、line 折线、pie 环形、progress 进度、compare 对比、timeline 时间轴、steps 步骤。
 * 规则：关键数据用强调色，其余压成中性色；数字滚动用等宽数字、最终值精确落定；按格子大小排版，横竖屏都能看。
 * 部分做法参考 HyperFrames（Apache-2.0）的 count-up / chart-story / conic-progress-ring 思路，代码为自写。
 */
(function () {
  const S = window.MGStudio
  if (!S || S.parts['studio-data']) return
  S.part('studio-data')
  const U = S.util
  const mk = (...a) => U.mk(...a)
  const MUTED_FILL = 'color-mix(in srgb, var(--fg) 22%, transparent)'

  // ───────────── 小工具 ─────────────
  function num(v) {
    if (typeof v === 'number') return v
    const n = Number(String(v == null ? '' : v).replace(/[,，\s]/g, '').replace(/[^\d.+-eE]/g, ''))
    return Number.isFinite(n) ? n : NaN
  }
  function decimalsOf(v) {
    const s = String(v)
    const i = s.indexOf('.')
    return i < 0 ? 0 : Math.min(3, s.length - i - 1)
  }
  /** 数字格式：plain 原样；comma 千分位；wan 自动万 / 亿；year 负数写成「公元前」 */
  function fmt(v, o) {
    o = o || {}
    const d = o.decimals != null ? o.decimals : 0
    if (o.format === 'year') {
      const y = Math.round(v)
      return y < 0 ? `公元前 ${-y}` : o.ad ? `公元 ${y}` : String(y)
    }
    if (o.format === 'wan') {
      const a = Math.abs(v)
      if (a >= 1e8) return (v / 1e8).toFixed(a >= 1e10 ? 0 : 2).replace(/\.?0+$/, '') + '亿'
      if (a >= 1e4) return (v / 1e4).toFixed(a >= 1e6 ? 0 : 1).replace(/\.?0+$/, '') + '万'
    }
    const s = v.toFixed(d)
    if (o.format === 'comma') {
      const [i, f] = s.split('.')
      return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f ? '.' + f : '')
    }
    return s
  }
  /** 数据写法宽容：[{label, value}] / [["标签", 12]] / ["标签:12", "标签 12"] / { 标签: 12 } */
  function parseData(raw, ctx) {
    let arr = raw
    if (arr && !Array.isArray(arr) && typeof arr === 'object') arr = Object.entries(arr).map(([k, v]) => ({ label: k, value: v }))
    if (typeof arr === 'string') arr = arr.split(/[\n;；|]/)
    if (!Array.isArray(arr)) return []
    const out = []
    for (const it of arr) {
      let label = ''
      let value = NaN
      let highlight = false
      let color = null
      if (Array.isArray(it)) {
        label = String(it[0])
        value = num(it[1])
      } else if (it && typeof it === 'object') {
        label = String(it.label != null ? it.label : it.name != null ? it.name : it.title != null ? it.title : it.x != null ? it.x : '')
        value = num(it.value != null ? it.value : it.v != null ? it.v : it.y != null ? it.y : it.num != null ? it.num : it.count)
        highlight = !!(it.highlight || it.hl || it.accent)
        color = it.color || null
      } else if (typeof it === 'string') {
        const m = /^(.*?)[\s:：=]+(-?[\d.,]+)\s*$/.exec(it.trim())
        if (m) {
          label = m[1].trim()
          value = num(m[2])
        } else label = it.trim()
      } else if (typeof it === 'number') value = it
      if (!Number.isFinite(value)) {
        if (ctx) ctx.warn(`数据「${label || JSON.stringify(it)}」没有数值，已跳过`, '写成 { label: "北京", value: 21.9 } 或 "北京:21.9"')
        continue
      }
      out.push({ label, value, highlight, color })
    }
    return out
  }
  function countTo(tl, el, from, to, at, dur, o) {
    const P = { v: from }
    const put = () => (el.textContent = fmt(P.v, o))
    put()
    tl.fromTo(P, { v: from }, { v: to, duration: dur, ease: o.ease || 'power2.out', onUpdate: put, onComplete: () => (el.textContent = fmt(to, o)) }, at)
  }
  /** 组件根：放在盒子 / 网格里就铺满，放在文字栏里就跟着排 */
  function rootOf(ctx, cls, style) {
    const inFlow = ctx.slot && (ctx.slot.kind === 'stack' || ctx.slot.kind === 'free')
    const el = mk('div', cls, ctx.el, Object.assign(inFlow ? { position: 'relative' } : { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' }, style || {}))
    const b = ctx.box()
    return { el, w: inFlow ? ctx.slot.rect.w : b.w, h: inFlow ? Math.min(ctx.slot.rect.h, ctx.H * 0.5) : b.h, inFlow }
  }
  const alignItems = (ctx) => (ctx.slot && ctx.slot.align === 'center' ? 'center' : ctx.slot && ctx.slot.align === 'end' ? 'flex-end' : 'flex-start')
  const tabular = { fontVariantNumeric: 'tabular-nums', fontFeatureSettings: '"tnum" 1' }

  // ───────────── stat 大数字 ─────────────
  S.component('stat', {
    title: '大数字',
    role: 'data',
    prefer: 'title',
    aliases: ['数字', '数据', '统计', '大数', 'number', 'counter', 'kpi', 'figure', 'year', '年份'],
    desc: '一个关键数字从起点滚到终点，带单位和说明；多个 stat 放一个镜头会自动排成网格。年份用 format:"year"（负数显示公元前）',
    props: {
      value: { type: 'number', required: true, desc: '最终数值' },
      from: { type: 'number', desc: '从几开始滚（默认 0；年份默认少 100）' },
      unit: { type: 'string', default: '', desc: '单位（年 / 万人 / % / 倍…）' },
      prefix: { type: 'string', default: '', desc: '前缀（约 / ¥ / +）' },
      label: { type: 'text', max: 18, desc: '数字下面的说明' },
      sub: { type: 'text', max: 24, desc: '更小的一行补充（来源 / 口径）' },
      decimals: { type: 'number', min: 0, max: 3, desc: '小数位（默认按 value 写法）' },
      format: { type: 'enum', options: ['plain', 'comma', 'wan', 'year'], default: 'plain', desc: 'comma 千分位；wan 自动万/亿；year 年份' },
      style: { type: 'enum', options: ['plain', 'ring', 'card', 'underline'], default: 'plain', desc: 'ring = 外圈进度环（配 max）；card = 卡片；underline = 下划线' },
      max: { type: 'number', desc: 'ring 的满值（默认：单位是 % 时 100，否则 value）' },
      color: { type: 'color', desc: '数字颜色（默认强调色）' }
    },
    example: { type: 'stat', value: 3000, unit: '年', label: '有文字记载的历史', prefix: '约' },
    css: '.mgs-stat{display:flex;flex-direction:column;justify-content:center}.mgs-stat-num{display:flex;align-items:baseline;white-space:nowrap;line-height:.95}.mgs-stat-unit{margin-left:.08em}',
    build(ctx, p) {
      const ringMode = p.style === 'ring'
      const R0 = () => (ringMode ? 'center' : alignItems(ctx))
      const R = rootOf(ctx, 'mgs-stat', { alignItems: R0() })
      const o = { decimals: p.decimals != null ? p.decimals : decimalsOf(p.value), format: p.format }
      const from = p.from != null ? p.from : p.format === 'year' ? p.value - 100 : 0
      // 估宽度（单位是字号的倍数）：数字 0.62、前缀按 0.42em 字号、单位按 0.36 / 0.5em 字号
      const w = (s, k) => Array.from(s || '').reduce((a, ch) => a + (/[\u2E80-\u9FFF]/.test(ch) ? 1 : 0.62) * k, 0)
      const chars = w(fmt(p.value, o), 1) + w(p.prefix, 0.42) + w(p.unit, /[\u2E80-\u9FFF]/.test(p.unit || '') ? 0.36 : 0.5) + 0.1
      const avail = ringMode ? Math.min(R.w, R.h) * 0.62 : R.w * 0.94
      const fs = Math.round(Math.max(ctx.size('h2'), Math.min(ctx.size('hero') * 1.25, avail / Math.max(1.5, chars), R.inFlow ? ctx.size('hero') : R.h * 0.42)))
      const box = mk('div', 'mgs-stat-box', R.el, { position: 'relative', display: 'flex', flexDirection: 'column', alignItems: R0(), gap: Math.round(fs * 0.12) })
      if (p.style === 'card') U.css(box, { background: 'var(--surface)', border: '2px solid var(--border)', borderRadius: 'calc(var(--radius) * 1.6)', padding: `${Math.round(fs * 0.28)}px ${Math.round(fs * 0.4)}px`, boxShadow: 'var(--shadow-hard, 0 18px 50px rgba(0,0,0,0.12))' })
      const line = mk('div', 'mgs-stat-num', box, Object.assign({ fontFamily: ctx.font('display'), fontWeight: ctx.weight('display'), fontSize: fs, color: p.color ? ctx.color(p.color) : 'var(--accent)' }, tabular))
      // 前缀和数字包在一起、按最终宽度占位并右对齐：滚动时单位不跳，「约」也紧贴着数字（不会隔一大段空白）
      const numWrap = mk('span', 'mgs-stat-numwrap', line, { display: 'inline-flex', alignItems: 'baseline', justifyContent: 'flex-end' })
      if (p.prefix) mk('span', 'mgs-stat-prefix', numWrap, { fontSize: '0.42em', marginRight: '0.12em', color: 'var(--fg)' }).textContent = p.prefix
      const n = mk('span', 'mgs-stat-value', numWrap)
      n.textContent = fmt(p.value, o)
      numWrap.style.minWidth = numWrap.offsetWidth + 1 + 'px'
      if (p.unit) mk('span', 'mgs-stat-unit', line, { fontSize: /[\u2E80-\u9FFF]/.test(p.unit) ? '0.36em' : '0.5em', color: 'var(--fg)', fontWeight: 700 }).textContent = p.unit
      let ring = null
      if (ringMode) {
        const D = Math.min(R.w, R.h) * 0.9
        const sw = Math.max(6, D * 0.045)
        const r = (D - sw) / 2
        const svg = U.svg('svg', { width: D, height: D, viewBox: `0 0 ${D} ${D}` }, box)
        U.css(svg, { position: 'absolute', left: '50%', top: '50%', marginLeft: -D / 2 + 'px', marginTop: -D / 2 + 'px', overflow: 'visible' })
        U.svg('circle', { cx: D / 2, cy: D / 2, r, style: `fill:none;stroke:${MUTED_FILL};stroke-width:${sw}` }, svg)
        const arc = U.svg('circle', { cx: D / 2, cy: D / 2, r, transform: `rotate(-90 ${D / 2} ${D / 2})`, style: `fill:none;stroke:var(--accent);stroke-width:${sw};stroke-linecap:round` }, svg)
        const L = 2 * Math.PI * r
        const max = p.max != null ? p.max : p.unit === '%' ? 100 : p.value || 1
        arc.style.strokeDasharray = `${L} ${L}`
        ring = { arc, L, frac: U.clamp(p.value / max, 0, 1) }
      }
      let under = null
      if (p.style === 'underline') under = mk('div', 'mgs-stat-under', box, { width: '100%', height: Math.max(4, Math.round(fs * 0.06)), background: 'var(--accent)', borderRadius: 2 })
      let label = null
      if (p.label) {
        label = mk('div', 'mgs-stat-label', box, { fontFamily: ctx.font('title'), fontWeight: 700, fontSize: Math.round(Math.max(ctx.size('small'), Math.min(ctx.size('h3'), fs * 0.3))), color: 'var(--fg)', lineHeight: 1.25, textAlign: ringMode ? 'center' : 'inherit' })
        ctx.setRich(label, p.label)
      }
      let sub = null
      if (p.sub) {
        sub = mk('div', 'mgs-stat-sub', box, { fontFamily: ctx.font('body'), fontSize: Math.round(Math.max(ctx.size('label'), fs * 0.18)), color: 'var(--muted)' })
        ctx.setRich(sub, p.sub)
      }
      return {
        enterDur: 1.4,
        enter(tl, at, op) {
          const d = Math.max(0.9, Math.min(1.8, ctx.shot.dur * 0.35))
          tl.fromTo(box, { opacity: 0, y: ctx.u * 3 }, { opacity: 1, y: 0, duration: op.dur, ease: op.ease }, at)
          countTo(tl, n, from, p.value, at + 0.05, d, Object.assign({ ease: 'power3.out' }, o))
          ctx.sfx('count', at + 0.05)
          if (ring) tl.fromTo(ring.arc, { strokeDashoffset: ring.L }, { strokeDashoffset: ring.L * (1 - ring.frac), duration: d, ease: 'power3.out' }, at + 0.05)
          if (under) tl.fromTo(under, { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'expo.out', transformOrigin: '0% 50%' }, at + d * 0.6)
          tl.fromTo(line, { scale: 1 }, { keyframes: [{ scale: 1.06, duration: 0.12, ease: 'power2.out' }, { scale: 1, duration: 0.3, ease: 'back.out(3)' }], transformOrigin: ringMode ? '50% 50%' : '0% 80%' }, at + 0.05 + d)
          if (label) tl.fromTo(label, { opacity: 0, y: ctx.u * 1.6 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, at + 0.25)
          if (sub) tl.fromTo(sub, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power1.out' }, at + 0.45)
          return at + 0.05 + d + 0.4
        }
      }
    }
  })

  // ───────────── bars 柱状 / 条形 ─────────────
  S.component('bars', {
    title: '柱状图 / 条形图',
    role: 'data',
    prefer: 'stack',
    aliases: ['柱状图', '条形图', '柱图', 'bar', 'barchart', 'bar-chart', 'chart', '图表', '排行', 'ranking', '排名'],
    desc: '2–8 项数据的横向条形（竖屏 / 项少时也可竖柱）；条从 0 长出来，数值跟着滚；highlight 的一项用强调色，其余是中性色',
    props: {
      data: { type: 'array', required: true, desc: '[{label:"北京", value:21.9, highlight:true}, …] 或 ["北京:21.9", …]' },
      unit: { type: 'string', default: '', desc: '数值单位' },
      orient: { type: 'enum', options: ['auto', 'h', 'v'], default: 'auto', desc: 'h 横向条形；v 竖柱；auto 按画面和项数选' },
      sort: { type: 'enum', options: ['none', 'desc', 'asc'], default: 'none' },
      decimals: { type: 'number', min: 0, max: 3 },
      format: { type: 'enum', options: ['plain', 'comma', 'wan'], default: 'plain' },
      rank: { type: 'boolean', default: false, desc: '每行前面加名次（排行榜）' }
    },
    example: { type: 'bars', data: [{ label: '唐', value: 1237 }, { label: '元', value: 1372, highlight: true }, { label: '清', value: 1316 }], unit: '万平方公里' },
    build(ctx, p) {
      let data = parseData(p.data, ctx)
      if (!data.length) {
        ctx.warn('bars 没有可用数据', '例：data:[{label:"甲",value:3},{label:"乙",value:5}]')
        return {}
      }
      if (data.length > 8) {
        ctx.warn(`bars 有 ${data.length} 项，只画前 8 项`, '项太多看不清，拆开或只留重点')
        data = data.slice(0, 8)
      }
      if (p.sort === 'desc') data.sort((a, b) => b.value - a.value)
      if (p.sort === 'asc') data.sort((a, b) => a.value - b.value)
      if (!data.some((d) => d.highlight)) data.reduce((m, d) => (d.value > m.value ? d : m), data[0]).highlight = true
      const R = rootOf(ctx, 'mgs-bars')
      const o = { decimals: p.decimals != null ? p.decimals : Math.max(...data.map((d) => decimalsOf(d.value))), format: p.format }
      const max = Math.max(...data.map((d) => d.value), 1e-9)
      const vert = p.orient === 'v' || (p.orient === 'auto' && ctx.orient !== 'portrait' && data.length <= 5 && R.h > R.w * 0.55)
      const bars = []
      if (!vert) {
        const n = data.length
        const rowH = Math.min((R.h * 0.9) / n, ctx.u * 11)
        const fs = Math.round(U.clamp(rowH * 0.36, ctx.size('label'), ctx.size('h3')))
        const labelW = Math.min(R.w * 0.3, Math.max(...data.map((d) => Array.from(d.label).length)) * fs * 1.05 + fs)
        const wrap = mk('div', 'mgs-bars-h', R.el, { position: R.inFlow ? 'relative' : 'absolute', left: 0, top: R.inFlow ? 0 : (R.h - rowH * n) / 2, width: '100%', height: rowH * n })
        data.forEach((d, i) => {
          const row = mk('div', 'mgs-bars-row', wrap, { position: 'absolute', left: 0, top: i * rowH, width: '100%', height: rowH, display: 'flex', alignItems: 'center', gap: fs * 0.6 })
          if (p.rank) mk('div', '', row, { width: fs * 1.4, flex: 'none', fontFamily: ctx.font('mono'), fontSize: fs * 0.9, fontWeight: 700, color: d.highlight ? 'var(--accent)' : 'var(--muted)' }).textContent = String(i + 1).padStart(2, '0')
          const lab = mk('div', 'mgs-bars-label', row, { width: labelW, flex: 'none', fontFamily: ctx.font('title'), fontWeight: 700, fontSize: fs, color: d.highlight ? 'var(--fg)' : 'var(--muted)', textAlign: 'right', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' })
          lab.textContent = d.label
          const track = mk('div', 'mgs-bars-track', row, { position: 'relative', flex: '1 1 auto', height: '100%', display: 'flex', alignItems: 'center' })
          const bar = mk('div', 'mgs-bars-bar', track, { height: Math.round(rowH * 0.56), width: (d.value / max) * 82 + '%', minWidth: 3, background: d.color || (d.highlight ? 'var(--accent)' : MUTED_FILL), borderRadius: `0 var(--radius) var(--radius) 0` })
          const val = mk('div', 'mgs-bars-val', track, Object.assign({ marginLeft: fs * 0.45, fontFamily: ctx.font('display'), fontWeight: 800, fontSize: Math.round(fs * 1.05), color: d.highlight ? 'var(--accent)' : 'var(--fg)', whiteSpace: 'nowrap' }, tabular))
          val.textContent = fmt(d.value, o) + (p.unit ? ' ' + p.unit : '')
          bars.push({ row, lab, bar, val, d })
        })
      } else {
        const n = data.length
        const colW = R.w / n
        const fs = Math.round(U.clamp(colW * 0.16, ctx.size('label'), ctx.size('h3')))
        const plotH = R.h * 0.66
        const wrap = mk('div', 'mgs-bars-v', R.el, { position: R.inFlow ? 'relative' : 'absolute', left: 0, top: R.inFlow ? 0 : R.h * 0.06, width: '100%', height: R.h * 0.88 })
        mk('div', 'mgs-bars-base', wrap, { position: 'absolute', left: 0, right: 0, top: R.h * 0.12 + plotH, height: Math.max(2, ctx.u * 0.18), background: 'color-mix(in srgb, var(--fg) 35%, transparent)' })
        data.forEach((d, i) => {
          const h = Math.max(3, (d.value / max) * plotH)
          const x = i * colW + colW * 0.18
          const bar = mk('div', 'mgs-bars-bar', wrap, { position: 'absolute', left: x, width: colW * 0.64, top: R.h * 0.12 + plotH - h, height: h, background: d.color || (d.highlight ? 'var(--accent)' : MUTED_FILL), borderRadius: `var(--radius) var(--radius) 0 0` })
          const val = mk('div', 'mgs-bars-val', wrap, Object.assign({ position: 'absolute', left: i * colW, width: colW, top: R.h * 0.12 + plotH - h - fs * 1.5, textAlign: 'center', fontFamily: ctx.font('display'), fontWeight: 800, fontSize: Math.round(fs * 1.1), color: d.highlight ? 'var(--accent)' : 'var(--fg)' }, tabular))
          val.textContent = fmt(d.value, o) + (p.unit && p.unit.length <= 2 ? p.unit : '')
          const lab = mk('div', 'mgs-bars-label', wrap, { position: 'absolute', left: i * colW, width: colW, top: R.h * 0.12 + plotH + fs * 0.5, textAlign: 'center', fontFamily: ctx.font('title'), fontWeight: 700, fontSize: fs, color: d.highlight ? 'var(--fg)' : 'var(--muted)' })
          lab.textContent = d.label
          bars.push({ bar, val, lab, d, vert: true })
        })
        if (p.unit && p.unit.length > 2) mk('div', '', wrap, { position: 'absolute', left: 0, top: 0, fontSize: ctx.size('label'), color: 'var(--muted)' }).textContent = '单位：' + p.unit
      }
      return {
        enterDur: 1.4,
        enter(tl, at, op) {
          const each = Math.min(0.16, (ctx.shot.dur * 0.3) / bars.length)
          const d = Math.max(0.7, Math.min(1.2, ctx.shot.dur * 0.25))
          bars.forEach((b, i) => {
            const t0 = at + i * each
            tl.fromTo(b.lab, { opacity: 0 }, { opacity: 1, duration: 0.35, ease: 'power1.out' }, t0)
            if (b.vert) tl.fromTo(b.bar, { scaleY: 0 }, { scaleY: 1, duration: d, ease: 'power3.out', transformOrigin: '50% 100%' }, t0)
            else tl.fromTo(b.bar, { scaleX: 0 }, { scaleX: 1, duration: d, ease: 'power3.out', transformOrigin: '0% 50%' }, t0)
            tl.fromTo(b.val, { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power1.out' }, t0 + d * 0.4)
            const unit = b.vert ? (p.unit && p.unit.length <= 2 ? p.unit : '') : p.unit ? ' ' + p.unit : ''
            const P = { v: 0 }
            tl.fromTo(P, { v: 0 }, { v: b.d.value, duration: d, ease: 'power3.out', onUpdate: () => (b.val.textContent = fmt(P.v, o) + unit), onComplete: () => (b.val.textContent = fmt(b.d.value, o) + unit) }, t0)
            ctx.sfx('tick', t0 + 0.05)
          })
          const hl = bars.find((b) => b.d.highlight)
          const end = at + (bars.length - 1) * each + d
          if (hl) {
            tl.fromTo(hl.bar, { filter: 'brightness(1)' }, { filter: 'brightness(1.25)', duration: 0.25, ease: 'power1.out', yoyo: true, repeat: 1 }, end + 0.05)
            ctx.sfx('highlight', end + 0.05)
          }
          return end + 0.3
        }
      }
    }
  })

  // ───────────── line 折线 ─────────────
  S.component('line', {
    title: '折线图',
    role: 'data',
    prefer: 'stack',
    aliases: ['折线图', '折线', '走势', '趋势', 'trend', 'line-chart', 'linechart', 'curve', '曲线'],
    desc: '趋势线从左画到右，前端带一个亮点，末尾标出最新值；mark 标出关键点（峰值 / 转折）',
    props: {
      data: { type: 'array', required: true, desc: '[{label:"2019", value:12}, …] 或纯数值数组' },
      unit: { type: 'string', default: '' },
      mark: { type: 'number', desc: '标注第几个点（从 0 数；默认最大值）' },
      markText: { type: 'text', max: 14, desc: '标注文字（默认显示数值）' },
      area: { type: 'boolean', default: true, desc: '线下面填一层淡色' },
      decimals: { type: 'number', min: 0, max: 3 },
      format: { type: 'enum', options: ['plain', 'comma', 'wan'], default: 'plain' }
    },
    example: { type: 'line', data: [{ label: '2019', value: 12 }, { label: '2020', value: 9 }, { label: '2021', value: 15 }, { label: '2022', value: 22 }], unit: '亿' },
    build(ctx, p) {
      const data = parseData(Array.isArray(p.data) && p.data.every((x) => typeof x === 'number') ? p.data.map((v, i) => ({ label: String(i + 1), value: v })) : p.data, ctx)
      if (data.length < 2) {
        ctx.warn('line 至少要 2 个点')
        return {}
      }
      const R = rootOf(ctx, 'mgs-line')
      const W = R.w
      const H = R.inFlow ? Math.min(R.h, ctx.H * 0.45) : R.h
      if (R.inFlow) R.el.style.height = H + 'px'
      const o = { decimals: p.decimals != null ? p.decimals : Math.max(...data.map((d) => decimalsOf(d.value))), format: p.format }
      const fs = Math.round(U.clamp(H * 0.07, ctx.size('label'), ctx.size('h3') * 0.9))
      const vals = data.map((d) => d.value)
      const last = data.length - 1
      let lo = Math.min(...vals)
      let hi = Math.max(...vals)
      if (lo > 0 && lo < hi * 0.5) lo = 0
      if (hi === lo) hi = lo + 1
      const mi = p.mark != null ? U.clamp(Math.round(p.mark), 0, last) : vals.indexOf(Math.max(...vals))
      // 末尾数值放右边要留多宽：放不下（竖屏 / 窄栏）就改放到最后一个点的左上 / 左下，右边只留一点边
      const emW = (s) => Array.from(String(s)).reduce((w, ch) => w + (/[\u2E80-\uFFFF]/.test(ch) ? 1 : 0.62), 0)
      const endFs = Math.round(fs * 1.5)
      const endStr = fmt(data[last].value, o) + (p.unit || '')
      const endW = emW(endStr) * endFs
      const narrow = endW + fs * 1.2 > W * 0.24
      const rising = data[last].value >= data[last - 1].value
      const markOnEnd = mi === last && !!p.markText
      const padL = fs * 0.6
      const padR = narrow ? fs * 0.8 : endW + fs * 1.2
      // 顶上留出标注（和窄栏时压在末点上方的数值）的高度，别顶到上面的标题
      const topIsEnd = vals[last] === hi
      const padT = fs * (narrow && rising && topIsEnd ? (markOnEnd ? 4.6 : 3.4) : 2.8)
      const padB = fs * 2
      const x = (i) => padL + ((W - padL - padR) * i) / (data.length - 1)
      const y = (v) => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo))
      const svg = U.svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` }, R.el)
      U.css(svg, { position: 'absolute', left: 0, top: 0, overflow: 'visible' })
      for (let k = 0; k <= 3; k++) {
        const yy = padT + ((H - padT - padB) * k) / 3
        U.svg('line', { x1: padL, x2: W - padR, y1: yy, y2: yy, style: `stroke:color-mix(in srgb, var(--fg) ${k === 3 ? 34 : 10}%, transparent);stroke-width:${k === 3 ? 2 : 1.2}` }, svg)
      }
      const pts = data.map((d, i) => [x(i), y(d.value)])
      const dLine = S.fx && S.fx.openSmooth ? S.fx.openSmooth(pts) : 'M' + pts.map((q) => q.join(' ')).join('L')
      let area = null
      if (p.area) {
        const gid = 'mgs-lg-' + Math.floor(ctx.rand(5) * 1e9)
        const defs = U.svg('defs', {}, svg)
        const lg = U.svg('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs)
        U.svg('stop', { offset: '0%', style: 'stop-color:var(--accent);stop-opacity:.32' }, lg)
        U.svg('stop', { offset: '100%', style: 'stop-color:var(--accent);stop-opacity:0' }, lg)
        area = U.svg('path', { d: `${dLine}L${pts[pts.length - 1][0]} ${H - padB}L${pts[0][0]} ${H - padB}Z`, fill: `url(#${gid})` }, svg)
      }
      const path = U.svg('path', { d: dLine, style: `fill:none;stroke:var(--accent);stroke-width:${Math.max(3, ctx.u * 0.45)};stroke-linecap:round;stroke-linejoin:round` }, svg)
      // 横轴标签：间距放不下就缩字号，缩到 label 还挤就隔几个标一个（从最后一个往回数，最新的一定在）
      const span = (W - padL - padR) / Math.max(1, last)
      const labEm = Math.max(1, ...data.map((d) => emW(d.label)))
      let lfs = Math.min(fs, Math.floor((span * 0.88) / labEm))
      let every = 1
      if (lfs < ctx.size('label')) {
        lfs = Math.min(fs, ctx.size('label'))
        every = Math.ceil((labEm * lfs) / (span * 0.88))
      }
      const labs = data
        .map((d, i) => {
          if ((last - i) % every !== 0) return null
          const t = U.svg('text', { x: x(i), y: H - padB + lfs * 1.35, 'text-anchor': 'middle', style: `fill:var(--muted);font-family:${ctx.font('body')};font-size:${lfs}px` }, svg)
          t.textContent = d.label
          return t
        })
        .filter(Boolean)
      const head = U.svg('circle', { r: Math.max(6, ctx.u * 0.9), cx: pts[0][0], cy: pts[0][1], style: 'fill:var(--accent);stroke:var(--bg);stroke-width:3' }, svg)
      const [ex, ey] = pts[last]
      // 末尾数值：右边放得下就放右边；窄的时候放左上（线是升上来的）或左下（线是降下来的），不出画、不压线
      const endPos = !narrow ? { x: ex + fs * 0.7, y: ey + fs * 0.4, anchor: 'start' } : rising ? { x: ex - fs * 0.5, y: ey - fs * 0.75, anchor: 'end' } : { x: ex - fs * 0.5, y: ey + endFs * 1.15, anchor: 'end' }
      const endT = U.svg('text', { x: endPos.x, y: endPos.y, 'text-anchor': endPos.anchor, style: `fill:var(--accent);font-family:${ctx.font('display')};font-weight:900;font-size:${endFs}px` }, svg)
      endT.textContent = endStr
      const markG = U.svg('g', {}, svg)
      U.svg('circle', { cx: pts[mi][0], cy: pts[mi][1], r: Math.max(8, ctx.u * 1.2), style: 'fill:var(--bg);stroke:var(--accent);stroke-width:4' }, markG)
      // 标注在末点上：窄的时候叠在末尾数值上面一行、右对齐；否则就在点的正上方
      const markPos = mi === last && narrow ? { x: endPos.x, y: rising ? endPos.y - endFs * 1.05 : endPos.y + fs * 1.5, anchor: 'end' } : { x: pts[mi][0], y: pts[mi][1] - fs * 1.1, anchor: mi === last ? 'start' : 'middle' }
      const markT = U.svg('text', { x: markPos.x, y: markPos.y, 'text-anchor': markPos.anchor, style: `fill:var(--fg);font-family:${ctx.font('display')};font-weight:800;font-size:${Math.round(fs * (mi === last && narrow ? 1.1 : 1.35))}px` }, markG)
      markT.textContent = p.markText || fmt(data[mi].value, o) + (p.unit || '')
      if (mi === last) markT.textContent = p.markText || ''
      return {
        enterDur: 1.8,
        enter(tl, at) {
          const d = Math.max(1.1, Math.min(2.4, ctx.shot.dur * 0.45))
          tl.fromTo(labs, { opacity: 0 }, { opacity: 1, duration: 0.4, stagger: 0.05 }, at)
          const L = path.getTotalLength()
          path.style.strokeDasharray = `${L} ${L}`
          const P = { p: 0 }
          tl.fromTo(P, { p: 0 }, {
            p: 1, duration: d, ease: 'power2.inOut', onUpdate: () => {
              path.style.strokeDashoffset = String(L * (1 - P.p))
              const q = path.getPointAtLength(L * P.p)
              head.setAttribute('cx', q.x.toFixed(1))
              head.setAttribute('cy', q.y.toFixed(1))
            }
          }, at + 0.1)
          path.style.strokeDashoffset = String(L)
          tl.fromTo(head, { opacity: 0 }, { opacity: 1, duration: 0.2 }, at + 0.1)
          if (area) tl.fromTo(area, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: 'power1.out' }, at + 0.1 + d * 0.6)
          const reach = at + 0.1 + d * (mi / (data.length - 1))
          tl.fromTo(markG, { opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(2.2)', transformOrigin: '50% 50%' }, reach)
          ctx.sfx('pop', reach)
          tl.fromTo(endT, { opacity: 0, x: -fs }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, at + 0.1 + d)
          ctx.sfx('draw', at + 0.1)
          return at + 0.1 + d + 0.4
        }
      }
    }
  })

  // ───────────── pie 环形图 ─────────────
  S.component('pie', {
    title: '环形图 / 占比',
    role: 'data',
    prefer: 'split',
    aliases: ['饼图', '环形图', '占比', '比例', 'donut', 'pie-chart', 'share', '构成'],
    desc: '2–6 项的占比环，一段段扫出来；中间写总数或结论，旁边是图例（第一项或 highlight 的用强调色）',
    props: {
      data: { type: 'array', required: true, desc: '[{label:"农业", value:60}, …]' },
      center: { type: 'text', max: 8, desc: '环中间的大字（默认最大一项的百分比）' },
      centerLabel: { type: 'text', max: 10, desc: '中间大字下面的小字' },
      unit: { type: 'string', default: '%', desc: '图例里数值的单位' }
    },
    example: { type: 'pie', data: [{ label: '农业人口', value: 90, highlight: true }, { label: '其他', value: 10 }], center: '90%', centerLabel: '古代农业人口' },
    build(ctx, p) {
      let data = parseData(p.data, ctx).filter((d) => d.value > 0)
      if (!data.length) return {}
      if (data.length > 6) data = data.slice(0, 6)
      const total = data.reduce((a, d) => a + d.value, 0)
      if (!data.some((d) => d.highlight)) data[0].highlight = true
      const palette = ['var(--accent)', 'var(--accent2)', 'var(--accent3)', 'color-mix(in srgb, var(--fg) 45%, transparent)', 'color-mix(in srgb, var(--fg) 25%, transparent)', 'color-mix(in srgb, var(--accent) 45%, transparent)']
      let ci = 1
      data.forEach((d) => (d.fill = d.color || (d.highlight ? 'var(--accent)' : palette[Math.min(palette.length - 1, ci++)])))
      // 图例放旁边还是下面看格子的形状（竖屏里的画面格往往是横的，也放旁边）；放下面时环的大小要扣掉图例的高度，别顶出格子
      const b = ctx.box()
      const legendBeside = b.w >= b.h * 1.2
      const gapPx = ctx.u * 4
      const R = rootOf(ctx, 'mgs-pie', { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: gapPx, flexDirection: legendBeside ? 'row' : 'column' })
      // 先排图例、量出实际大小，再用剩下的地方定环的直径（估算总会差一点，量的才准）
      const leg = mk('div', 'mgs-pie-legend', R.el, { display: 'flex', flexDirection: 'column', gap: ctx.u * 1.4, flex: 'none' })
      const rows = data.map((d) => {
        const row = mk('div', '', leg, { display: 'flex', alignItems: 'center', gap: ctx.u * 1.2, fontFamily: ctx.font('title'), fontSize: ctx.size('body'), color: d.highlight ? 'var(--fg)' : 'var(--muted)', fontWeight: d.highlight ? 800 : 500 })
        mk('span', '', row, { width: ctx.u * 2, height: ctx.u * 2, borderRadius: '30%', background: d.fill, flex: 'none' })
        mk('span', '', row).textContent = d.label
        mk('span', '', row, Object.assign({ marginLeft: 'auto', paddingLeft: ctx.u * 2, fontWeight: 800, color: d.highlight ? 'var(--accent)' : 'var(--fg)' }, tabular)).textContent = p.unit === '%' ? Math.round((d.value / total) * 100) + '%' : d.value + (p.unit || '')
        return row
      })
      // offsetWidth / offsetHeight 是排版尺寸，不受镜头缩放等 transform 影响
      const lb = { width: leg.offsetWidth, height: leg.offsetHeight }
      const D = Math.max(ctx.u * 16, legendBeside ? Math.min(b.w - lb.width - gapPx, b.w * 0.55, b.h * 0.9) : Math.min(b.w * 0.8, (b.h - lb.height - gapPx) * 0.96))
      const sw = D * 0.18
      const r = (D - sw) / 2
      const L = 2 * Math.PI * r
      const svg = U.svg('svg', { width: D, height: D, viewBox: `0 0 ${D} ${D}` }, R.el)
      U.css(svg, { flex: 'none', overflow: 'visible' })
      R.el.insertBefore(svg, leg)
      const segs = []
      let acc = 0
      const gap = data.length > 1 ? Math.min(L * 0.012, 6) : 0
      for (const d of data) {
        const len = (d.value / total) * L
        const c = U.svg('circle', { cx: D / 2, cy: D / 2, r, transform: `rotate(${-90 + (acc / L) * 360} ${D / 2} ${D / 2})`, style: `fill:none;stroke:${d.fill};stroke-width:${sw}` }, svg)
        c.style.strokeDasharray = `${Math.max(0.01, len - gap)} ${L}`
        segs.push({ c, len: Math.max(0.01, len - gap), d })
        acc += len
      }
      const big = data.find((d) => d.highlight) || data[0]
      const cfs = Math.round(D * 0.2)
      const cT = U.svg('text', { x: D / 2, y: D / 2 + (p.centerLabel ? 0 : cfs * 0.35), 'text-anchor': 'middle', style: `fill:var(--fg);font-family:${ctx.font('display')};font-weight:900;font-size:${cfs}px` }, svg)
      cT.textContent = p.center || Math.round((big.value / total) * 100) + '%'
      let cL = null
      if (p.centerLabel) {
        cL = U.svg('text', { x: D / 2, y: D / 2 + cfs * 0.75, 'text-anchor': 'middle', style: `fill:var(--muted);font-family:${ctx.font('body')};font-size:${Math.round(cfs * 0.34)}px` }, svg)
        cL.textContent = p.centerLabel
      }
      return {
        enterDur: 1.6,
        enter(tl, at) {
          let t = at
          const each = Math.min(0.55, (ctx.shot.dur * 0.45) / segs.length)
          segs.forEach((s) => {
            // 从 0 长度开始（0.01 在粗描边下会留一道细线）
            tl.fromTo(s.c, { strokeDasharray: `0 ${L}` }, { strokeDasharray: `${s.len} ${L}`, duration: each * 1.2, ease: 'power2.out' }, t)
            t += each
          })
          tl.fromTo(cT, { opacity: 0, scale: 0.6, transformOrigin: `${D / 2}px ${D / 2}px` }, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(2)' }, at + 0.2)
          if (cL) tl.fromTo(cL, { opacity: 0 }, { opacity: 1, duration: 0.4 }, at + 0.4)
          tl.fromTo(rows, { opacity: 0, x: ctx.u * 2 }, { opacity: 1, x: 0, duration: 0.45, ease: 'power3.out', stagger: each }, at + 0.1)
          ctx.sfx('draw', at)
          return t + 0.3
        }
      }
    }
  })

  // ───────────── progress 进度 ─────────────
  S.component('progress', {
    title: '进度 / 百分比',
    role: 'data',
    prefer: 'title',
    aliases: ['进度', '百分比', '进度条', '完成度', 'percent', 'percentage', 'ring', 'gauge', '仪表'],
    desc: '一个百分比：环形（默认）或横条，数字从 0 滚到目标',
    props: {
      value: { type: 'number', required: true, min: 0, max: 100, desc: '0–100' },
      label: { type: 'text', max: 18 },
      style: { type: 'enum', options: ['ring', 'bar', 'semi'], default: 'ring' }
    },
    example: { type: 'progress', value: 72, label: '城镇化率' },
    build(ctx, p) {
      const R = rootOf(ctx, 'mgs-progress', { display: 'flex', flexDirection: 'column', alignItems: p.style === 'bar' ? alignItems(ctx) : 'center', justifyContent: 'center', gap: ctx.u * 2 })
      const frac = U.clamp(p.value / 100, 0, 1)
      let valEl
      let anim
      if (p.style === 'bar') {
        const w = Math.min(R.w * 0.92, ctx.u * 110)
        const top = mk('div', '', R.el, { display: 'flex', alignItems: 'baseline', gap: ctx.u, width: w })
        valEl = mk('div', '', top, Object.assign({ fontFamily: ctx.font('display'), fontWeight: 900, fontSize: ctx.size('h1'), color: 'var(--accent)', lineHeight: 1 }, tabular))
        if (p.label) mk('div', '', top, { marginLeft: 'auto', fontFamily: ctx.font('title'), fontWeight: 700, fontSize: ctx.size('h3'), color: 'var(--fg)' }).textContent = p.label
        const track = mk('div', '', R.el, { width: w, height: ctx.u * 2.4, borderRadius: ctx.u * 1.2, background: MUTED_FILL, overflow: 'hidden' })
        const fill = mk('div', '', track, { width: frac * 100 + '%', height: '100%', borderRadius: ctx.u * 1.2, background: 'var(--accent)' })
        anim = (tl, at, d) => tl.fromTo(fill, { scaleX: 0 }, { scaleX: 1, duration: d, ease: 'power3.out', transformOrigin: '0% 50%' }, at)
      } else {
        const semi = p.style === 'semi'
        const D = Math.min(R.w * 0.8, (R.inFlow ? ctx.H * 0.42 : R.h) * (semi ? 1.2 : 0.78))
        const sw = D * 0.09
        const r = (D - sw) / 2
        const svg = U.svg('svg', { width: D, height: semi ? D / 2 + sw : D, viewBox: `0 0 ${D} ${semi ? D / 2 + sw : D}` }, R.el)
        U.css(svg, { overflow: 'visible' })
        const L = (semi ? Math.PI : 2 * Math.PI) * r
        const rot = semi ? 180 : -90
        U.svg('circle', { cx: D / 2, cy: D / 2, r, transform: `rotate(${rot} ${D / 2} ${D / 2})`, style: `fill:none;stroke:${MUTED_FILL};stroke-width:${sw};stroke-dasharray:${L} ${2 * Math.PI * r}` }, svg)
        const arc = U.svg('circle', { cx: D / 2, cy: D / 2, r, transform: `rotate(${rot} ${D / 2} ${D / 2})`, style: `fill:none;stroke:var(--accent);stroke-width:${sw};stroke-linecap:round` }, svg)
        arc.style.strokeDasharray = `${L} ${2 * Math.PI * r + L}`
        valEl = mk('div', '', R.el, Object.assign({ position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: ctx.font('display'), fontWeight: 900, fontSize: Math.round(D * 0.22), color: 'var(--fg)', lineHeight: 1 }, tabular))
        const place = () => {
          const sb = svg.getBoundingClientRect()
          const rb = R.el.getBoundingClientRect()
          // 外层有镜头缩放（transform）时屏幕尺寸和排版尺寸不一样：按比例换回排版像素
          const k = R.el.offsetHeight > 0 && rb.height > 0 ? rb.height / R.el.offsetHeight : 1
          valEl.style.top = (sb.top - rb.top) / k + (semi ? D / 2 - D * 0.2 : D / 2 - D * 0.12) + 'px'
        }
        place()
        if (p.label) mk('div', '', R.el, { fontFamily: ctx.font('title'), fontWeight: 700, fontSize: ctx.size('h3'), color: 'var(--fg)', textAlign: 'center' }).textContent = p.label
        place()
        anim = (tl, at, d) => tl.fromTo(arc, { strokeDashoffset: L }, { strokeDashoffset: L * (1 - frac), duration: d, ease: 'power3.out' }, at)
      }
      valEl.textContent = Math.round(p.value) + '%'
      return {
        enterDur: 1.4,
        enter(tl, at, op) {
          const d = Math.max(0.9, Math.min(1.6, ctx.shot.dur * 0.35))
          tl.fromTo(R.el, { opacity: 0, y: ctx.u * 2 }, { opacity: 1, y: 0, duration: op.dur, ease: op.ease }, at)
          anim(tl, at + 0.1, d)
          const P = { v: 0 }
          tl.fromTo(P, { v: 0 }, { v: p.value, duration: d, ease: 'power3.out', onUpdate: () => (valEl.textContent = Math.round(P.v) + '%'), onComplete: () => (valEl.textContent = Math.round(p.value) + '%') }, at + 0.1)
          ctx.sfx('count', at + 0.1)
          return at + 0.1 + d + 0.2
        }
      }
    }
  })

  // ───────────── compare 对比 ─────────────
  S.component('compare', {
    title: '左右对比',
    role: 'full',
    aliases: ['对比', '比较', 'vs', 'versus', '前后对比', 'before-after', 'pk'],
    desc: '两栏对比：标题 + 大数字 + 要点，中间 VS；winner 那边用强调色（竖屏自动上下排）',
    props: {
      left: { type: 'object', required: true, desc: '{ title, value?, unit?, points?: [..], note? }' },
      right: { type: 'object', required: true, desc: '同 left' },
      vs: { type: 'string', default: 'VS' },
      winner: { type: 'enum', options: ['left', 'right', 'none'], default: 'right' }
    },
    example: { type: 'compare', left: { title: '分封制', points: ['诸侯世袭', '各自为政'] }, right: { title: '郡县制', points: ['官员任免', '中央集权'] }, winner: 'right' },
    build(ctx, p) {
      const P = ctx.orient === 'portrait'
      const R = rootOf(ctx, 'mgs-compare', { display: 'flex', flexDirection: P ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', gap: ctx.u * 3 })
      const bx = ctx.box()
      const colW = P ? bx.w * 0.92 : (bx.w - ctx.u * 3) / 2
      const colH = P ? (bx.h - ctx.u * 3) / 2 : bx.h
      const tfs = Math.round(Math.min(ctx.size('h1'), colW * 0.12, colH * 0.2))
      const pfs = Math.round(U.clamp(Math.min(colW * 0.062, colH * 0.1), ctx.size('small'), ctx.size('h3')))
      const cols = []
      const mkCol = (side, spec) => {
        const s = spec && typeof spec === 'object' ? spec : { title: String(spec || '') }
        const win = p.winner === side
        const col = mk('div', 'mgs-compare-col', R.el, { flex: '1 1 0', alignSelf: 'stretch', minHeight: Math.round(colH * 0.62), maxHeight: Math.round(colH * 0.92), margin: 'auto 0', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: Math.round(pfs * 0.7), padding: `${Math.round(pfs * 1.2)}px ${Math.round(pfs * 1.4)}px`, borderRadius: 'calc(var(--radius) * 1.6)', background: win ? 'color-mix(in srgb, var(--accent) 12%, var(--surface))' : 'var(--surface)', border: `${win ? 3 : 2}px solid ${win ? 'var(--accent)' : 'var(--border)'}`, boxShadow: 'var(--shadow-hard, none)' })
        const t = mk('div', '', col, { fontFamily: ctx.font('title'), fontWeight: 900, fontSize: tfs, color: win ? 'var(--accent)' : 'var(--fg)', lineHeight: 1.1 })
        ctx.setRich(t, s.title || s.name || '')
        let v = null
        if (s.value != null) {
          v = mk('div', '', col, Object.assign({ fontFamily: ctx.font('display'), fontWeight: 900, fontSize: Math.round(tfs * 1.25), color: win ? 'var(--accent)' : 'var(--fg)', lineHeight: 1 }, tabular))
          v.textContent = String(s.value) + (s.unit || '')
        }
        const pts = (Array.isArray(s.points) ? s.points : s.points ? String(s.points).split(/[;；\n]/) : []).slice(0, 5).map((x) => {
          const row = mk('div', '', col, { display: 'flex', gap: Math.round(pfs * 0.4), alignItems: 'baseline', fontFamily: ctx.font('body'), fontSize: pfs, color: win ? 'var(--fg)' : 'var(--muted)', lineHeight: 1.35 })
          mk('span', '', row, { color: win ? 'var(--accent)' : 'var(--muted)', fontWeight: 900, flex: 'none' }).textContent = win ? '✓' : '·'
          ctx.setRich(mk('span', '', row), String(x).trim())
          return row
        })
        let note = null
        if (s.note) {
          note = mk('div', '', col, { fontSize: ctx.size('small'), color: 'var(--muted)' })
          ctx.setRich(note, s.note)
        }
        cols.push({ col, t, v, pts, note, win, side, spec: s })
      }
      mkCol('left', p.left)
      const vsBox = mk('div', 'mgs-compare-vs', R.el, { flex: 'none', alignSelf: 'center', width: ctx.u * 11, height: ctx.u * 11, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--fg)', color: 'var(--bg)', fontFamily: ctx.font('display'), fontWeight: 900, fontSize: ctx.size('h3'), letterSpacing: '0.04em', margin: P ? `${-ctx.u * 5}px 0` : `0 ${-ctx.u * 5}px`, zIndex: 2 })
      vsBox.textContent = p.vs || 'VS'
      mkCol('right', p.right)
      return {
        enterDur: 1.6,
        enter(tl, at, op) {
          const [a, b] = cols
          tl.fromTo(a.col, { opacity: 0, x: P ? 0 : -ctx.u * 8, y: P ? -ctx.u * 6 : 0 }, { opacity: 1, x: 0, y: 0, duration: op.dur, ease: 'power3.out' }, at)
          tl.fromTo(b.col, { opacity: 0, x: P ? 0 : ctx.u * 8, y: P ? ctx.u * 6 : 0 }, { opacity: 1, x: 0, y: 0, duration: op.dur, ease: 'power3.out' }, at + 0.12)
          tl.fromTo(vsBox, { scale: 0, rotation: -30 }, { scale: 1, rotation: 0, duration: 0.5, ease: 'back.out(2.4)' }, at + 0.35)
          ctx.sfx('impact', at + 0.45, { gain: -8 })
          let t = at + 0.55
          for (const c of cols) {
            if (c.v) {
              const n = num(c.spec.value)
              if (Number.isFinite(n)) {
                const unit = c.spec.unit || ''
                const dec = decimalsOf(c.spec.value)
                const P2 = { v: 0 }
                tl.fromTo(P2, { v: 0 }, { v: n, duration: 0.9, ease: 'power3.out', onUpdate: () => (c.v.textContent = fmt(P2.v, { decimals: dec }) + unit), onComplete: () => (c.v.textContent = String(c.spec.value) + unit) }, t)
              }
            }
            c.pts.forEach((row, i) => tl.fromTo(row, { opacity: 0, x: ctx.u * 1.5 }, { opacity: 1, x: 0, duration: 0.4, ease: 'power3.out' }, t + 0.15 + i * 0.14))
            if (c.note) tl.fromTo(c.note, { opacity: 0 }, { opacity: 1, duration: 0.4 }, t + 0.3 + c.pts.length * 0.14)
            t += 0.25 + c.pts.length * 0.1
          }
          const w = cols.find((c) => c.win)
          if (w) {
            tl.fromTo(w.col, { scale: 1 }, { keyframes: [{ scale: 1.03, duration: 0.18, ease: 'power2.out' }, { scale: 1, duration: 0.35, ease: 'back.out(2)' }], transformOrigin: '50% 50%' }, t + 0.2)
            ctx.sfx('success', t + 0.2)
          }
          return t + 0.6
        }
      }
    }
  })

  // ───────────── timeline 时间轴 ─────────────
  S.component('timeline', {
    title: '时间轴',
    role: 'full',
    aliases: ['时间轴', '时间线', '年表', '大事记', '历程', 'history', 'chronology', 'milestones'],
    desc: '3–8 个事件的时间轴：线条画出、节点依次亮起、年份 + 事件；active 那个节点高亮（横屏横排，竖屏竖排）',
    props: {
      events: { type: 'array', required: true, desc: '[{time:"前221", title:"秦统一", text?:"…"}, …] 或 ["前221 秦统一", …]' },
      active: { type: 'number', desc: '高亮第几个（从 0 数，默认最后一个）' }
    },
    example: { type: 'timeline', events: [{ time: '前221', title: '秦统一' }, { time: '前202', title: '汉建立' }, { time: '618', title: '唐建立' }, { time: '1368', title: '明建立' }], active: 0 },
    build(ctx, p) {
      let ev = (Array.isArray(p.events) ? p.events : String(p.events || '').split(/[\n;；]/)).map((e) => {
        if (e && typeof e === 'object') return { time: String(e.time != null ? e.time : e.year != null ? e.year : e.date != null ? e.date : ''), title: String(e.title != null ? e.title : e.label != null ? e.label : e.event != null ? e.event : ''), text: e.text || e.desc || '' }
        const m = /^\s*(\S+)\s+(.+)$/.exec(String(e))
        return m ? { time: m[1], title: m[2], text: '' } : { time: '', title: String(e), text: '' }
      })
      ev = ev.filter((e) => e.time || e.title)
      if (ev.length > 8) {
        ctx.warn(`时间轴 ${ev.length} 个事件，只放前 8 个`, '事件多就拆成两个镜头')
        ev = ev.slice(0, 8)
      }
      if (!ev.length) return {}
      const act = p.active != null ? U.clamp(Math.round(p.active), 0, ev.length - 1) : ev.length - 1
      const R = rootOf(ctx, 'mgs-timeline')
      const vert = ctx.orient === 'portrait'
      const W = R.w
      const H = R.inFlow ? Math.min(R.h, ctx.H * 0.5) : R.h
      if (R.inFlow) R.el.style.height = H + 'px'
      const n = ev.length
      const nodes = []
      const lineW = Math.max(3, ctx.u * 0.35)
      const tfs = Math.round(U.clamp((vert ? H / n : W / n) * 0.2, ctx.size('small'), ctx.size('h3')))
      const line = mk('div', 'mgs-timeline-line', R.el, vert ? { position: 'absolute', left: W * 0.14, top: H * 0.04, width: lineW, height: H * 0.92, background: 'color-mix(in srgb, var(--fg) 40%, transparent)' } : { position: 'absolute', left: 0, top: H * 0.5, width: W, height: lineW, background: 'color-mix(in srgb, var(--fg) 40%, transparent)' })
      ev.forEach((e, i) => {
        const on = i === act
        const f = n === 1 ? 0.5 : (i + 0.5) / n
        const cx = vert ? W * 0.14 + lineW / 2 : W * f
        const cy = vert ? H * 0.04 + H * 0.92 * f : H * 0.5 + lineW / 2
        const dot = mk('div', 'mgs-timeline-dot', R.el, { position: 'absolute', left: cx - ctx.u * (on ? 1.6 : 1.05), top: cy - ctx.u * (on ? 1.6 : 1.05), width: ctx.u * (on ? 3.2 : 2.1), height: ctx.u * (on ? 3.2 : 2.1), borderRadius: '50%', background: on ? 'var(--accent)' : 'var(--bg)', border: `${Math.max(3, ctx.u * 0.4)}px solid ${on ? 'var(--accent)' : 'var(--fg)'}` })
        const up = !vert && i % 2 === 0
        const box = mk('div', 'mgs-timeline-label', R.el, vert
          ? { position: 'absolute', left: W * 0.14 + ctx.u * 4, top: cy - tfs * 0.9, width: W * 0.8 }
          : { position: 'absolute', left: cx - W / n / 2, width: W / n, textAlign: 'center', [up ? 'bottom' : 'top']: up ? H * 0.5 + ctx.u * 3 : H * 0.5 + ctx.u * 3.2 })
        const tm = mk('div', '', box, Object.assign({ fontFamily: ctx.font('display'), fontWeight: 900, fontSize: Math.round(tfs * 1.15), color: on ? 'var(--accent)' : 'var(--fg)', lineHeight: 1.05 }, tabular))
        tm.textContent = e.time
        const tt = mk('div', '', box, { fontFamily: ctx.font('title'), fontWeight: 700, fontSize: tfs, color: on ? 'var(--fg)' : 'var(--muted)', lineHeight: 1.25, marginTop: tfs * 0.2 })
        ctx.setRich(tt, e.title)
        if (e.text) ctx.setRich(mk('div', '', box, { fontSize: Math.round(tfs * 0.72), color: 'var(--muted)', marginTop: tfs * 0.15, lineHeight: 1.3 }), e.text)
        let halo = null
        if (on) halo = mk('div', '', R.el, { position: 'absolute', left: cx - ctx.u * 3, top: cy - ctx.u * 3, width: ctx.u * 6, height: ctx.u * 6, borderRadius: '50%', border: '3px solid var(--accent)', opacity: 0 })
        nodes.push({ dot, box, halo, f })
      })
      return {
        enterDur: 1.8,
        enter(tl, at) {
          // 线画得快一点：第一秒内至少一半节点已经出来，不然中间那张图还是空的
          const d = U.clamp(ctx.shot.dur * 0.32, 0.9, 1.6)
          tl.fromTo(line, vert ? { scaleY: 0 } : { scaleX: 0 }, Object.assign(vert ? { scaleY: 1 } : { scaleX: 1 }, { duration: d, ease: 'power2.inOut', transformOrigin: vert ? '50% 0%' : '0% 50%' }), at)
          ctx.sfx('draw', at)
          nodes.forEach((nd, i) => {
            const t = at + d * nd.f
            tl.fromTo(nd.dot, { scale: 0 }, { scale: 1, duration: 0.4, ease: 'back.out(2.6)', transformOrigin: '50% 50%' }, t - 0.05)
            tl.fromTo(nd.box, { opacity: 0, y: vert ? 0 : i % 2 === 0 ? ctx.u * 1.5 : -ctx.u * 1.5, x: vert ? ctx.u * 2 : 0 }, { opacity: 1, y: 0, x: 0, duration: 0.45, ease: 'power3.out' }, t)
            ctx.sfx('tick', t)
          })
          return at + d + 0.4
        },
        hold(tl, from, to) {
          const h = nodes.find((nd) => nd.halo)
          if (!h) return
          const reps = Math.max(1, Math.floor((to - from) / 1.4))
          // immediateRender: false —— 不然建时间线时光圈就以 0.8 透明度先画出来，节点还没亮就有个圈
          tl.fromTo(h.halo, { scale: 0.6, opacity: 0.8 }, { scale: 1.6, opacity: 0, duration: 1.3, ease: 'power1.out', repeat: reps - 1, transformOrigin: '50% 50%', immediateRender: false }, from)
        }
      }
    }
  })

  // ───────────── steps 步骤 / 流程 ─────────────
  S.component('steps', {
    title: '步骤 / 流程',
    role: 'full',
    aliases: ['步骤', '流程', '过程', '环节', 'process', 'flow', 'workflow', 'stages', '阶段'],
    desc: '3–6 步流程：编号卡片依次弹出，中间箭头画过去（横屏一排，竖屏一列）',
    props: {
      steps: { type: 'array', required: true, desc: '["播种", "灌溉", "收割"] 或 [{title, text}]' },
      active: { type: 'number', desc: '强调第几步（从 0 数）' }
    },
    example: { type: 'steps', steps: [{ title: '察举', text: '地方推荐' }, { title: '九品中正', text: '门第定品' }, { title: '科举', text: '考试取士' }], active: 2 },
    build(ctx, p) {
      let st = (Array.isArray(p.steps) ? p.steps : String(p.steps || '').split(/[\n;；→>]/)).map((s) => (s && typeof s === 'object' ? { title: String(s.title || s.label || ''), text: String(s.text || s.desc || '') } : { title: String(s).trim(), text: '' })).filter((s) => s.title)
      if (st.length > 6) {
        ctx.warn(`步骤 ${st.length} 个，只放前 6 个`)
        st = st.slice(0, 6)
      }
      if (!st.length) return {}
      const vert = ctx.orient === 'portrait'
      const R = rootOf(ctx, 'mgs-steps', { display: 'flex', flexDirection: vert ? 'column' : 'row', alignItems: 'center', justifyContent: 'center', gap: ctx.u * 1.2 })
      const cards = []
      const arrows = []
      const n = st.length
      const cardW = vert ? Math.min(R.w * 0.92, ctx.u * 90) : (R.w - (n - 1) * ctx.u * 7) / n
      // 竖屏一列：卡片按可用高度撑开、字放大，别缩成中间一小条
      const cardH = vert ? Math.min(((R.h - (n - 1) * ctx.u * 7) / n) * 0.78, ctx.u * 30) : Math.min(R.h * 0.5, cardW * 0.62)
      const numFs = vert ? ctx.size('h1') * 0.8 : ctx.size('h2') * 0.85
      const titleFs = Math.round(vert ? ctx.size('h2') * 0.9 : Math.min(ctx.size('h3'), cardW * 0.14))
      const textFs = Math.round(vert ? ctx.size('body') : Math.min(ctx.size('small'), cardW * 0.1))
      st.forEach((s, i) => {
        const on = p.active === i
        const card = mk('div', 'mgs-steps-card', R.el, { width: cardW, minHeight: cardH, display: 'flex', flexDirection: vert ? 'row' : 'column', alignItems: vert ? 'center' : 'flex-start', gap: ctx.u * (vert ? 2.4 : 1.4), padding: ctx.u * (vert ? 3.2 : 2.6), borderRadius: 'calc(var(--radius) * 1.6)', background: on ? 'var(--accent)' : 'var(--surface)', color: on ? 'var(--bg)' : 'var(--fg)', border: `2px solid ${on ? 'var(--accent)' : 'var(--border)'}`, boxShadow: 'var(--shadow-hard, 0 16px 40px rgba(0,0,0,0.10))' })
        mk('div', '', card, Object.assign({ fontFamily: ctx.font('display'), fontWeight: 900, fontSize: numFs, lineHeight: 1, color: on ? 'var(--bg)' : 'var(--accent)' }, tabular)).textContent = String(i + 1).padStart(2, '0')
        const body = mk('div', '', card, { display: 'flex', flexDirection: 'column', gap: ctx.u * 0.6 })
        ctx.setRich(mk('div', '', body, { fontFamily: ctx.font('title'), fontWeight: 800, fontSize: titleFs, lineHeight: 1.2 }), s.title)
        if (s.text) ctx.setRich(mk('div', '', body, { fontFamily: ctx.font('body'), fontSize: textFs, opacity: 0.8, lineHeight: 1.35 }), s.text)
        cards.push(card)
        if (i < n - 1) {
          const a = U.svg('svg', { width: ctx.u * 5, height: ctx.u * 5, viewBox: '0 0 24 24' }, R.el)
          U.css(a, { flex: 'none', overflow: 'visible', transform: vert ? 'rotate(90deg)' : '' })
          U.svg('path', { d: 'M3 12h16M13 6l6 6-6 6', style: 'fill:none;stroke:var(--fg);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round' }, a)
          arrows.push(a)
        }
      })
      return {
        enterDur: 1.4,
        enter(tl, at, op) {
          const each = Math.min(0.42, (ctx.shot.dur * 0.5) / n)
          cards.forEach((c, i) => {
            const t = at + i * each
            tl.fromTo(c, { opacity: 0, y: ctx.u * 3, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: op.dur, ease: ctx.ease('pop'), transformOrigin: '50% 60%' }, t)
            ctx.sfx('tick', t + 0.05)
            if (arrows[i]) ctx.draw(tl, arrows[i], t + each * 0.6, { dur: 0.35, sound: false })
          })
          return at + (n - 1) * each + op.dur
        }
      }
    }
  })

  S.fx = S.fx || {}
  S.fx.formatNumber = fmt
  S.fx.parseData = parseData
})()
