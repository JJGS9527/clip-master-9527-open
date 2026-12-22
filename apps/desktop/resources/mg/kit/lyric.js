/**
 * MGKit.lyric —— 歌词动效引擎（文字 MV / 文字快闪 / 口播大字），自研，中文审美。
 *
 *   <script src="kb-mg://lib/mg/kit/lyric.js"></script>
 *   <script>MGLyric.mount(MG.params.lyric)</script>
 *
 * 和别的 kit 一样画在一张铺满画面的 canvas 上，登记 MG.onRender —— 画面只由时间决定，逐帧渲染和预览抽帧一致。
 *
 * 参数 MG.params.lyric：
 *   lines: [{ t: 起点秒, d: 这句多长, text: '歌词', cuts?: 切几镜, emph?: true 强调, hit?: true 重拍,
 *             layout?/enter?/exit?/hold?/decor?: 指定模板, part?: 段落号 }]
 *   theme: 主题名（见 THEMES）  beats: [秒…] 拍点  energy: [0..1 每 1/50 秒]  seed: 随机种子
 *   background: 'normal' | 'transparent' | 'green' | 'black'   avoidCenter / centerDir: 中间留给人物
 *   pool: { layout: […], enter: […], exit: […] } 只用这些模板   koma: 12 一拍二 / 8 一拍三 / 0 每帧
 *   title / artist: 片头卡
 *
 * 时间口径：每句的 t / d 就是最终时间，引擎不再估、不平移（句内分镜的切点会吸到最近的拍点上，±0.1 秒，首镜起点不动）。
 *
 * 设计取自 JIZURA 字面（MIT，852wa）的思路：一句拆几镜、每镜 = 版式 + 入场 + 停留 + 退场 + 装饰、按段落统一、
 * 副歌回来时沿用第一次的样子。模板、排版、配色、动作都是这里自己写的，按中文方块字和国内短视频审美做。
 */
; (function () {
  if (window.MGLyric) return
  const K = (window.MGKit = window.MGKit || {})

  // ── 工具 ────────────────────────────────────────────────────────
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
  const clamp01 = (x) => clamp(x, 0, 1)
  const lerp = (a, b, t) => a + (b - a) * t
  const TAU = Math.PI * 2
  const E = {
    out: (p) => 1 - Math.pow(1 - clamp01(p), 3),
    outQ: (p) => 1 - Math.pow(1 - clamp01(p), 4),
    in: (p) => Math.pow(clamp01(p), 3),
    inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    expo: (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(p))),
    back: (p, s = 1.7) => {
      const x = clamp01(p) - 1
      return 1 + (s + 1) * x * x * x + s * x * x
    },
    sine: (p) => -(Math.cos(Math.PI * clamp01(p)) - 1) / 2
  }
  /** 确定性随机：同样的 key 永远同一个数 */
  function hash(a, b, c, d) {
    let h = 0x9e3779b9 ^ (a | 0)
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
    h = (h + Math.imul((b | 0) + 0x632be5ab, 0xc2b2ae35)) | 0
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    h = (h + Math.imul((c | 0) + 0x5bd1e995, 0x27d4eb2f)) | 0
    h = Math.imul(h ^ (h >>> 15), 0x165667b1)
    h = (h + Math.imul((d | 0) + 0x1b873593, 0x85ebca6b)) | 0
    h ^= h >>> 15
    h = Math.imul(h, 0x2c1b3c6d)
    h ^= h >>> 12
    return h >>> 0
  }
  const rnd = (a, b, c, d) => hash(a, b, c, d) / 4294967296
  const rsym = (a, b, c, d) => rnd(a, b, c, d) * 2 - 1
  const rng = (seed) => {
    let s = seed >>> 0
    const f = () => {
      s = (s + 0x6d2b79f5) >>> 0
      let t = s
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    f.pick = (arr) => arr[Math.floor(f() * arr.length) % arr.length]
    f.range = (a, b) => a + (b - a) * f()
    f.chance = (p) => f() < p
    return f
  }
  const sid = (s) => {
    let h = 2166136261 >>> 0
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    return h >>> 0
  }

  // 颜色
  const hex2rgb = (hex) => {
    const s = String(hex || '#000').replace('#', '')
    const v = s.length === 3 ? s.split('').map((c) => c + c).join('') : s
    const n = parseInt(v.slice(0, 6), 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const lum = (hex) => {
    const [r, g, b] = hex2rgb(hex).map((v) => {
      const s = v / 255
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const rgba = (hex, a) => {
    const [r, g, b] = hex2rgb(hex)
    return `rgba(${r},${g},${b},${clamp01(a).toFixed(3)})`
  }
  /** 两色对比度（WCAG） */
  const contrast = (a, b) => {
    const x = lum(a)
    const y = lum(b)
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
  }
  /** 压在 fill 上的字该用哪个颜色：候选里对比度最高的 */
  const pickOn = (fill, cands) => {
    let best = cands[0]
    let bv = -1
    for (const c of cands) {
      if (!c) continue
      const k = contrast(c, fill)
      if (k > bv) {
        bv = k
        best = c
      }
    }
    return best
  }
  const mix = (a, b, t) => {
    const x = hex2rgb(a)
    const y = hex2rgb(b)
    const h = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')
    return `#${h(lerp(x[0], y[0], t))}${h(lerp(x[1], y[1], t))}${h(lerp(x[2], y[2], t))}`
  }

  // 字类
  const HAN = /[\u3400-\u9fff\uf900-\ufaff]/
  const LATIN = /[A-Za-z0-9]/
  const PUNCT = /[、。，．,.!！?？…‥·・「」『』（）()【】〈〉《》〔〕［］\[\]'"“”‘’：:；;—―－~～]/
  /** 竖排时要转 90° 的字 */
  const VROT = '—―－~～…‥（）()「」『』【】〈〉《》〔〕[]：:；;'
  /** 不能出现在行首的字（标点和虚词） */
  const NO_HEAD = /[、。，．,.!！?？…·・」』）)】〉》〕］\]:：;；的了着过吗呢吧啊呀哦嘛么啦]/
  /** 文字整列时缩小的虚词（单独成词时） */
  const PARTICLE = new Set([...'的了着过吗呢吧啊呀哦嘛么啦哟呗咯嘞喔哇地得之'])

  // ── 分词（中文按词切，英文按空格）────────────────────────────────
  let segmenter = null
  let segLocale = ''
  const segCache = new Map()
  function words(text) {
    const zh = HAN.test(text)
    const loc = zh ? 'zh-Hans' : 'en'
    if (loc !== segLocale) {
      segLocale = loc
      try {
        segmenter = new Intl.Segmenter(loc, { granularity: 'word' })
      } catch (e) {
        segmenter = null
      }
    }
    const key = loc + '|' + text
    let r = segCache.get(key)
    if (r) return r
    if (segmenter) r = [...segmenter.segment(text)].map((s) => s.segment)
    else r = zh ? [...text] : text.split(/(\s+)/)
    if (segCache.size > 3000) segCache.clear()
    segCache.set(key, r)
    return r
  }
  const vlen = (s) => [...String(s).replace(/\s+/g, '')].length

  /**
   * 一句歌词切成语块：按词切，虚词 / 标点不起头（不切成「黎明 | 的颜色」），
   * 一块 3–5 字最舒服、最多 7 字，空格和逗号处优先断。动态规划找总代价最小的切法。
   */
  function chunks(text) {
    const toks = []
    for (const w of words(String(text))) {
      if (!w || /^\s+$/.test(w)) {
        if (toks.length) toks[toks.length - 1].space = true
        continue
      }
      const punct = [...w].every((c) => PUNCT.test(c))
      const tail = vlen(w) === 1 && PARTICLE.has(w)
      if (toks.length && (punct || (tail && HAN.test(toks[toks.length - 1].w.slice(-1))))) {
        toks[toks.length - 1].w += w
        if (punct) toks[toks.length - 1].pause = true
        continue
      }
      toks.push({ w, space: false, pause: false })
    }
    const n = toks.length
    if (n <= 1) return [toks.length ? toks[0].w : String(text)]
    // 块的大小按「方块字」折算：西文一个词再长也只占两三个字的分量，不然英文歌一个词一镜
    const unit = (w) => {
      const k = vlen(w)
      return LATIN.test(w) ? Math.max(1.2, k * 0.45) : k
    }
    const L = toks.map((t) => unit(t.w))
    const cost = (l) => (l > 7 ? 40 + (l - 7) * 12 : 0.5 * (l - 4) * (l - 4))
    const cut = (i) => {
      const a = toks[i]
      let c = 0
      // 标点处、中文里手写的空格处优先断；西文每个词后面都有空格，那不算断句意图
      if (a.pause || (a.space && !LATIN.test(a.w))) c -= 5
      if (/[的地得]$/.test(a.w) && L[i] <= 3) c += 3
      if (L[i] === 1 && L[i + 1] === 1) c += 2
      return c
    }
    const best = new Array(n + 1).fill(Infinity)
    const from = new Array(n + 1).fill(0)
    best[0] = 0
    for (let j = 1; j <= n; j += 1) {
      let l = 0
      for (let i = j - 1; i >= 0; i -= 1) {
        l += L[i]
        if (l > 12) break
        const c = best[i] + cost(l) + (j < n ? cut(j - 1) : 0)
        if (c < best[j]) {
          best[j] = c
          from[j] = i
        }
      }
    }
    const out = []
    for (let j = n; j > 0; j = from[j]) {
      const seg = toks.slice(from[j], j)
      out.unshift(seg.map((t, k) => t.w + (t.space && k < seg.length - 1 ? ' ' : '')).join(''))
    }
    return out
  }

  /** 几个语块合并成 n 份（镜头数少于语块数时） */
  function group(list, n) {
    if (n >= list.length) return list.map((x) => [x])
    const total = list.reduce((a, s) => a + vlen(s) + 1.5, 0)
    const out = []
    let cur = []
    let acc = 0
    let want = total / n
    for (const s of list) {
      cur.push(s)
      acc += vlen(s) + 1.5
      if (out.length < n - 1 && acc >= want * 0.86) {
        out.push(cur)
        cur = []
        acc = 0
      }
    }
    if (cur.length) out.push(cur)
    else if (out.length) out[out.length - 1].push('')
    while (out.length > n) {
      const last = out.pop()
      out[out.length - 1].push(...last)
    }
    return out
  }
  const join = (list) => list.filter(Boolean).join(/[A-Za-z]/.test(list.join('')) ? ' ' : '')

  // ── 排版：量字、横排 / 竖排成格 ─────────────────────────────────
  const mctx = document.createElement('canvas').getContext('2d')
  const advCache = new Map()
  /** 一个字占多宽（em） */
  function adv(font, ch) {
    const key = font + '\u0000' + ch
    let v = advCache.get(key)
    if (v === undefined) {
      mctx.font = `100px ${font}`
      v = mctx.measureText(ch).width / 100
      if (!(v > 0)) v = ch === ' ' ? 0.3 : 1
      if (advCache.size > 6000) advCache.clear()
      advCache.set(key, v)
    }
    return v
  }
  /* ── 字形拆件：把一个字拆成笔画 / 偏旁 ──────────────────────────
   * Canvas 拿不到字形轮廓，所以把字画到一张小画布上，对 alpha 通道做连通域标记
   * （4 邻域），每个连通块就是一个偏旁或一笔。太小的碎块（面积不到 2%）并进最近的大块。
   * 返回每块的包围盒，单位是 em（相对字心），画的时候用 clip 矩形 + 原字号 fillText，
   * 所以是矢量清晰的，不是贴图放大。按「字体 + 字」缓存，一个字只算一次。
   */
  const pieceCache = new Map()
  function pieces(font, ch) {
    if (!ch || /\s/.test(ch) || PUNCT.test(ch)) return null
    const key = font + '\u0000' + ch
    let got = pieceCache.get(key)
    if (got !== undefined) return got
    const S = 96
    const em = S * 0.78
    let data = null
    try {
      const c = document.createElement('canvas')
      c.width = S
      c.height = S
      const x = c.getContext('2d')
      x.font = `${em}px ${font}`
      x.textAlign = 'center'
      x.textBaseline = 'middle'
      x.fillStyle = '#fff'
      x.fillText(ch, S / 2, S / 2)
      data = x.getImageData(0, 0, S, S).data
    } catch (e) {
      pieceCache.set(key, null)
      return null
    }
    const lab = new Int16Array(S * S)
    const boxes = []
    const stack = []
    let n = 0
    for (let i = 0; i < S * S; i += 1) {
      if (data[i * 4 + 3] < 40 || lab[i]) continue
      n += 1
      let x0 = S
      let y0 = S
      let x1 = 0
      let y1 = 0
      let area = 0
      stack.length = 0
      stack.push(i)
      lab[i] = n
      while (stack.length) {
        const p = stack.pop()
        const px = p % S
        const py = (p - px) / S
        area += 1
        if (px < x0) x0 = px
        if (px > x1) x1 = px
        if (py < y0) y0 = py
        if (py > y1) y1 = py
        if (px > 0 && !lab[p - 1] && data[(p - 1) * 4 + 3] >= 40) {
          lab[p - 1] = n
          stack.push(p - 1)
        }
        if (px < S - 1 && !lab[p + 1] && data[(p + 1) * 4 + 3] >= 40) {
          lab[p + 1] = n
          stack.push(p + 1)
        }
        if (py > 0 && !lab[p - S] && data[(p - S) * 4 + 3] >= 40) {
          lab[p - S] = n
          stack.push(p - S)
        }
        if (py < S - 1 && !lab[p + S] && data[(p + S) * 4 + 3] >= 40) {
          lab[p + S] = n
          stack.push(p + S)
        }
      }
      boxes.push({ x0, y0, x1, y1, area })
    }
    if (boxes.length < 2) {
      pieceCache.set(key, null)
      return null
    }
    const total = boxes.reduce((a, b) => a + b.area, 0)
    const big = boxes.filter((b) => b.area >= total * 0.02).sort((a, b) => b.area - a.area).slice(0, 8)
    if (big.length < 2) {
      pieceCache.set(key, null)
      return null
    }
    // 小碎块并进中心最近的大块（不然「点」会单独飞出去，看着像脏点）
    for (const b of boxes) {
      if (big.includes(b)) continue
      let best = big[0]
      let bd = Infinity
      const bx = (b.x0 + b.x1) / 2
      const by = (b.y0 + b.y1) / 2
      for (const g of big) {
        const d = Math.hypot((g.x0 + g.x1) / 2 - bx, (g.y0 + g.y1) / 2 - by)
        if (d < bd) {
          bd = d
          best = g
        }
      }
      best.x0 = Math.min(best.x0, b.x0)
      best.y0 = Math.min(best.y0, b.y0)
      best.x1 = Math.max(best.x1, b.x1)
      best.y1 = Math.max(best.y1, b.y1)
    }
    const out = big.map((b) => ({
      x0: (b.x0 - 0.5 - S / 2) / em,
      y0: (b.y0 - 0.5 - S / 2) / em,
      x1: (b.x1 + 1.5 - S / 2) / em,
      y1: (b.y1 + 1.5 - S / 2) / em,
      w: b.area / total
    }))
    if (pieceCache.size > 900) pieceCache.clear()
    pieceCache.set(key, out)
    return out
  }

  /**
   * 文字整列：每个字的大小系数 / 额外间距。
   * 虚词缩小、句首字放大、英文略大并和中文之间留空 —— 中文歌词的字组习惯。
   */
  function typeset(arr, on) {
    const out = arr.map(() => ({ f: 1, gap: 0 }))
    if (!on) return out
    const content = arr.filter((c) => !/\s/.test(c)).length
    const alone = new Set()
    let pos = 0
    for (const w of words(arr.join(''))) {
      const n = [...w].length
      if (n === 1) alone.add(pos)
      pos += n
    }
    let first = true
    arr.forEach((ch, i) => {
      if (/\s/.test(ch)) return
      const o = out[i]
      const lat = LATIN.test(ch)
      if (lat) o.f = 1.05
      if (content >= 3 && !first && PARTICLE.has(ch) && alone.has(i) && HAN.test(arr[i - 1] || '')) o.f = 0.8
      if (first && content >= 4 && HAN.test(ch)) o.f = 1.14
      first = false
      const p = arr[i - 1]
      if (i > 0 && p && !/\s/.test(p) && lat !== LATIN.test(p) && !PUNCT.test(p) && !PUNCT.test(ch)) o.gap = 0.16
    })
    return out
  }

  /** 按每行最多几个字分行：在词边界上断，虚词 / 标点不起头 */
  function wrap(text, per) {
    const arr = [...text]
    if (arr.length <= per) return [text]
    const bounds = new Set()
    let pos = 0
    for (const w of words(text)) {
      pos += [...w].length
      bounds.add(pos)
    }
    const rows = Math.ceil(arr.length / per)
    const step = arr.length / rows
    // 西文一个词不能拦腰断开（remember 断成 reme / mber 就是出事了）：
    // 找断点的窗口放宽到半行，并且只在词边界上断；中文每个字都能断，窗口小一点更均匀。
    const latin = LATIN.test(text)
    const inner = [...bounds].filter((b) => b > 0 && b < arr.length).sort((a, b) => a - b)
    // 西文而且整段就是一个长词：不分行，让 fit 把字号压下来
    if (latin && !inner.length) return [text]
    const span = latin ? Math.max(3, Math.round(per * 0.6)) : 3
    const out = []
    let start = 0
    for (let r = 1; r < rows; r += 1) {
      const target = Math.round(step * r)
      let best = -1
      let score = -Infinity
      for (let k = Math.max(start + 1, target - span); k <= Math.min(arr.length - 1, target + span); k += 1) {
        const atBound = bounds.has(k)
        if (latin && !atBound) continue
        let s = span - Math.abs(k - target)
        s += atBound ? 4 : -5
        if (PUNCT.test(arr[k - 1])) s += 4
        if (NO_HEAD.test(arr[k])) s -= 8
        if (s > score) {
          score = s
          best = k
        }
      }
      // 窗口里没有词边界：挑最近的一个词边界（宁可行长不齐，也不拦腰断词）
      if (best < 0) {
        const cand = inner.filter((b) => b > start)
        if (!cand.length) break
        best = cand.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a), cand[0])
      }
      out.push(arr.slice(start, best).join('').trim())
      start = best
    }
    out.push(arr.slice(start).join('').trim())
    return out.filter(Boolean)
  }

  /**
   * 一段文字 → 字格（每个字的中心、字号、是否转 90°）。
   * mode: 'h' 横排（可多行）/ 'v' 竖排（右起，多列）
   * 返回 { chars: [{ch,x,y,size,rot,i,row}], w, h, rows }，坐标以 (0,0) 为整块中心。
   */
  function grid(text, opt) {
    const mode = opt.mode || 'h'
    const size = opt.size
    const track = opt.track || 0
    const lead = opt.lead || 1.32
    const font = opt.font
    const ts = opt.typeset !== false
    const rows = mode === 'h' ? wrap(text, opt.per || 999) : wrap(text, opt.per || 999)
    const chars = []
    let gi = 0
    if (mode === 'h') {
      const widths = []
      const laid = rows.map((row) => {
        const arr = [...row]
        const t = typeset(arr, ts)
        let w = 0
        const xs = []
        arr.forEach((ch, i) => {
          w += t[i].gap * size
          xs.push(w + (adv(font, ch) * t[i].f * size) / 2)
          w += adv(font, ch) * t[i].f * size + track * size
        })
        w -= track * size
        widths.push(w)
        return { arr, t, xs, w }
      })
      const maxW = Math.max(1, ...widths)
      const totalH = rows.length * lead * size - (lead - 1) * size
      laid.forEach((row, r) => {
        const y = -totalH / 2 + size / 2 + r * lead * size
        const align = opt.align || 'center'
        const x0 = align === 'left' ? -maxW / 2 : align === 'right' ? maxW / 2 - row.w : -row.w / 2
        row.arr.forEach((ch, i) => {
          chars.push({ ch, x: x0 + row.xs[i], y, size: size * row.t[i].f, rot: 0, i: gi, row: r, col: i })
          gi += 1
        })
      })
      return { chars, w: maxW, h: totalH, rows: rows.length }
    }
    // 竖排：每列从上往下，列从右往左
    const cols = rows
    const heights = []
    const laid = cols.map((col) => {
      const arr = [...col]
      const t = typeset(arr, ts)
      let h = 0
      const ys = []
      arr.forEach((ch, i) => {
        h += t[i].gap * size
        ys.push(h + (size * t[i].f) / 2)
        h += size * t[i].f + track * size
      })
      h -= track * size
      heights.push(h)
      return { arr, t, ys, h }
    })
    const maxH = Math.max(1, ...heights)
    const totalW = cols.length * lead * size - (lead - 1) * size
    laid.forEach((col, c) => {
      const x = totalW / 2 - size / 2 - c * lead * size
      col.arr.forEach((ch, i) => {
        chars.push({ ch, x, y: -maxH / 2 + col.ys[i], size: size * col.t[i].f, rot: VROT.includes(ch) ? 90 : 0, i: gi, row: c, col: i })
        gi += 1
      })
    })
    return { chars, w: totalW, h: maxH, rows: cols.length }
  }

  /** 这段字按 mode 排进 (maxW × maxH) 的最大字号 */
  function fit(text, opt) {
    const { maxW, maxH, per } = opt
    let lo = 8
    let hi = Math.max(10, Math.min(maxH, maxW))
    for (let k = 0; k < 18; k += 1) {
      const m = (lo + hi) / 2
      const g = grid(text, Object.assign({}, opt, { size: m, per: per || autoPer(text, maxW, maxH, m, opt.mode) }))
      if (g.w <= maxW && g.h <= maxH) lo = m
      else hi = m
    }
    return Math.floor(lo)
  }
  /** 每行几个字：让整块尽量接近目标框的长宽比 */
  function autoPer(text, maxW, maxH, size, mode) {
    const n = vlen(text)
    if (n <= 1) return 1
    const along = mode === 'v' ? maxH / size : maxW / size
    return Math.max(1, Math.min(n, Math.floor(along)))
  }

  window.MGLyric = { chunks, group, grid, fit, words, typeset, _pieces: pieces, _util: { clamp, clamp01, lerp, E, rnd, rsym, rng, sid, hash, lum, rgba, mix, hex2rgb, adv, HAN, LATIN, PUNCT, VROT, NO_HEAD, PARTICLE, vlen, join, wrap, contrast, pickOn } }
  K.lyric = window.MGLyric
})()

  /* ===========================================================================
   * 主题：配色 + 字体档位 + 质感。中文审美为主，深底浅字的放前面（叠加 / 合成模式只用深底）。
   * 字体用我们自己的字体包（设置 → 字体可下载）+ 系统字体兜底，不联网。
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util

    const SANS = '"Noto Sans SC","Source Han Sans SC","PingFang SC","Microsoft YaHei",sans-serif'
    const SERIF = '"Noto Serif SC","Source Han Serif SC","Songti SC","SimSun",serif'
    const KAI = '"LXGW WenKai","ZCOOL XiaoWei","KaiTi","STKaiti",serif'
    const BRUSH = '"Ma Shan Zheng","STXingkai","LXGW WenKai","KaiTi",serif'
    const ROUND = '"ZCOOL KuaiLe","ZCOOL QingKe HuangYou","Microsoft YaHei",sans-serif'
    const HEAVY = '"ZCOOL QingKe HuangYou","Noto Sans SC","Microsoft YaHei",sans-serif'
    const MONO = '"JetBrains Mono",Consolas,"Microsoft YaHei",monospace'

    /**
     * 主题字段：
     *   bg 底色 / fg 主字 / sub 次字 / accent 强调 / line 细线 / 可选 alt 第二套底色
     *   fonts：display 大字、title 标题、body 正文、note 小注
     *   feel：动作性格（soft 柔 / sharp 利 / bouncy 弹 / heavy 重）
     *   grain 颗粒、paper 纸纹、glow 光晕、rule 线宽系数
     *   layouts / enters / exits：这个主题偏爱的模板（不写 = 全部）
     */
    const THEMES = {
      inkWhite: {
        name: '墨白',
        desc: '近黑底 + 白字 + 一点朱红，细线和留白，最通用的文字 MV 底子',
        dark: true,
        bg: '#0d0d10', alt: '#141419', fg: '#f5f3ef', sub: '#9a978f', accent: '#d8402f', line: '#3a3a42',
        fonts: { display: HEAVY, title: SANS, body: SANS, note: MONO },
        feel: 'sharp', grain: 0.05, glow: 0.1, rule: 1
      },
      paperInk: {
        name: '宣纸墨',
        desc: '米黄宣纸 + 墨黑毛笔字 + 朱砂印，国风、古诗词、抒情',
        dark: false,
        bg: '#efe6d2', alt: '#e6dcc4', fg: '#1b1713', sub: '#6b6050', accent: '#b3342a', line: '#b8ab92',
        fonts: { display: BRUSH, title: SERIF, body: SERIF, note: KAI },
        feel: 'soft', paper: 0.5, grain: 0.07, rule: 0.9,
        layouts: ['vcols', 'center', 'couplet', 'soloChar', 'quote', 'inkMark', 'split', 'ruleBeat'],
        enters: ['inkIn', 'riseFade', 'brushWipe', 'focus', 'type'],
        exits: ['inkOut', 'riseOut', 'blurOut', 'sink']
      },
      guochao: {
        name: '国潮红',
        desc: '朱红 + 墨黑 + 米白，厚重标题字、方框和印章，热血 / 燃 / 复古国潮',
        dark: true,
        bg: '#17110f', alt: '#2a1512', fg: '#f7efe4', sub: '#c0a894', accent: '#e5402a', line: '#5a3b33',
        fonts: { display: HEAVY, title: SERIF, body: SANS, note: MONO },
        feel: 'heavy', grain: 0.08, glow: 0.14, rule: 1.3,
        layouts: ['center', 'band', 'soloChar', 'grid', 'stagger', 'echoStack', 'vcols', 'quote'],
        enters: ['beatPop', 'slamIn', 'shear', 'wipeStroke', 'flip'],
        exits: ['zoomOut', 'shatter', 'wipeOut', 'cut']
      },
      celadon: {
        name: '青瓷',
        desc: '青灰釉色 + 墨字 + 细金线，清冷、文艺、慢歌',
        dark: false,
        bg: '#dde5e1', alt: '#cfdad6', fg: '#1d2724', sub: '#5f6f6a', accent: '#2f6f63', line: '#9db3ac',
        fonts: { display: SERIF, title: SERIF, body: SANS, note: KAI },
        feel: 'soft', grain: 0.04, rule: 0.8,
        layouts: ['center', 'vcols', 'split', 'quote', 'leftBlock', 'pinyinNote', 'ruleBeat'],
        enters: ['riseFade', 'focus', 'type', 'strokeGrow', 'inkIn'],
        exits: ['riseOut', 'blurOut', 'sink', 'wipeOut']
      },
      neonNight: {
        name: '霓虹夜',
        desc: '深蓝紫夜色 + 荧光粉青 + 发光大字，夜景、城市、电子',
        dark: true,
        bg: '#0a0a18', alt: '#120d24', fg: '#f2f6ff', sub: '#8390b8', accent: '#ff3d87', accent2: '#39e0ff', line: '#2b3160',
        fonts: { display: HEAVY, title: SANS, body: SANS, note: MONO },
        feel: 'sharp', glow: 0.5, grain: 0.06, rule: 1,
        layouts: ['center', 'band', 'echoStack', 'stagger', 'marquee', 'grid', 'soloChar', 'lower'],
        enters: ['beatPop', 'glowIn', 'shear', 'slideIn', 'flip', 'type'],
        exits: ['zoomOut', 'blurOut', 'wipeOut', 'cut']
      },
      cream: {
        name: '奶油',
        desc: '奶油底 + 暖棕字 + 圆头标题，可爱、生活、vlog 口播大字',
        dark: false,
        bg: '#f7efe3', alt: '#f2e4d2', fg: '#3b2b20', sub: '#8a7a6a', accent: '#e8743b', line: '#d8c3a8',
        fonts: { display: ROUND, title: ROUND, body: SANS, note: SANS },
        feel: 'bouncy', grain: 0.03, rule: 1.1,
        layouts: ['center', 'stagger', 'band', 'quote', 'split', 'soloChar', 'lower'],
        enters: ['bounceIn', 'beatPop', 'riseFade', 'type', 'flip'],
        exits: ['bounceOut', 'riseOut', 'zoomOut', 'cut']
      },
      darkGold: {
        name: '暗金',
        desc: '墨黑 + 烫金 + 宋体，高级感、商业、年度总结',
        dark: true,
        bg: '#0c0b09', alt: '#17140f', fg: '#f3ead6', sub: '#9c8f74', accent: '#c9a227', line: '#4a412e',
        fonts: { display: SERIF, title: SERIF, body: SANS, note: MONO },
        feel: 'soft', glow: 0.22, grain: 0.05, rule: 0.9,
        layouts: ['center', 'leftBlock', 'quote', 'vcols', 'split', 'soloChar', 'pinyinNote'],
        enters: ['riseFade', 'focus', 'strokeGrow', 'glowIn', 'type'],
        exits: ['riseOut', 'blurOut', 'sink']
      },
      film: {
        name: '胶片',
        desc: '灰褐底 + 米白字 + 颗粒和角标，纪录、回忆、旧时光',
        dark: true,
        bg: '#1a1714', alt: '#241f1a', fg: '#ece4d6', sub: '#9a8f80', accent: '#d9a05b', line: '#4a423a',
        fonts: { display: SANS, title: SERIF, body: SANS, note: MONO },
        feel: 'soft', grain: 0.16, rule: 0.9,
        layouts: ['leftBlock', 'center', 'lower', 'split', 'quote', 'pinyinNote', 'stagger'],
        enters: ['focus', 'riseFade', 'type', 'wipeStroke'],
        exits: ['blurOut', 'riseOut', 'wipeOut', 'sink']
      },
      fluo: {
        name: '荧光',
        desc: '纯黑 + 荧光绿黄 + 极粗黑体，快节奏、卡点、说唱',
        dark: true,
        bg: '#08090a', alt: '#0f1112', fg: '#f2ffe8', sub: '#7d8a79', accent: '#c6ff3d', accent2: '#ff2e63', line: '#2b3326',
        fonts: { display: HEAVY, title: SANS, body: SANS, note: MONO },
        feel: 'bouncy', glow: 0.3, grain: 0.07, rule: 1.4,
        layouts: ['soloChar', 'grid', 'band', 'stagger', 'echoStack', 'center', 'marquee'],
        enters: ['slamIn', 'beatPop', 'shear', 'flip', 'glowIn'],
        exits: ['shatter', 'zoomOut', 'cut', 'wipeOut']
      },
      mist: {
        name: '雾蓝',
        desc: '灰蓝 + 白字 + 大留白，清冷、治愈、民谣',
        dark: true,
        bg: '#12171c', alt: '#1a2127', fg: '#eef3f7', sub: '#8d9aa5', accent: '#6fb3d2', line: '#2d3942',
        fonts: { display: SANS, title: SANS, body: SANS, note: MONO },
        feel: 'soft', glow: 0.12, grain: 0.05, rule: 0.85,
        layouts: ['center', 'split', 'leftBlock', 'vcols', 'quote', 'ruleBeat', 'pinyinNote'],
        enters: ['riseFade', 'focus', 'strokeGrow', 'type', 'slideIn'],
        exits: ['riseOut', 'blurOut', 'sink']
      },
      /**
       * 病毒式竖屏图文片的那套配色（见 shared/reelStyle.ts 的 inkDoc 基调）。
       *
       * 和其它十套不一样的地方：**只有一种彩色**。灰白纸墙 + 近黑粗体，朱红只出现在
       * 马克笔高亮和强调块上 —— 这套风格的全部力量来自这个克制，accent2 刻意不给。
       * 模板池也只挑「平面设计动作」那一路（逐词落定、高亮擦出、刻字、剪贴、邮票排），
       * 墨入 / 笔锋 / 霓虹那些不收。
       */
      reelInk: {
        name: '图文片黑白',
        desc: '灰白纸墙 + 近黑粗体 + 一点朱红，逐词大字和马克笔高亮，病毒式图文片',
        dark: false,
        bg: '#eceae5', alt: '#dedbd3', fg: '#141414', sub: '#6e6a63', accent: '#d62828', line: '#b9b5ac',
        fonts: { display: HEAVY, title: HEAVY, body: SANS, note: MONO },
        feel: 'sharp', paper: 0.35, grain: 0.09, rule: 1.2,
        layouts: ['markerLine', 'engraveWall', 'cutoutCollage', 'stampRow', 'center', 'stagger', 'leftBlock', 'knockout', 'cropGiant'],
        enters: ['blurRise', 'markerWipe', 'riseFade', 'type', 'focus'],
        exits: ['slabOut', 'blurOut', 'riseOut', 'cut'],
        holds: ['still', 'breathe', 'drift'],
        // whip 甩镜进画：参考片里大的衔接靠镜头运动（开场那一记竖向甩镜），不靠转场效果
        cams: ['pushParallax', 'panThrough', 'push', 'whip', 'still'],
        decors: ['underline', 'sideRule', 'label', 'corner'],
        bgs: ['rippleCut', 'radialBurst', 'paper', 'vign', 'grid'],
        // 镜头之间多数是硬切（transRate 压到 0.3）；真要接，就是两帧黑 / 黑场爆点 / 推一下
        transes: ['blink', 'crashBlack', 'punch'],
        transRate: 0.3
      }
    }
    /**
     * 补齐构图用的色位（手调的主色不动，这些是推出来的）：
     *   dim    垫底巨字的颜色 —— 和底色只差 13~16% 对比。整支片子「不空」靠它：
     *          一个字形画两遍，一遍巨大垫底、一遍小而清楚，画面立刻有层级。
     *   ghostA / ghostB  色差残影两道 pass 的颜色（主文字错开几像素、滞后一两帧画两遍）。
     *   plate  色块 / 底板用的中间调。
     */
    for (const t of Object.values(THEMES)) {
      const k = t.dark === false ? 0.17 : 0.14
      if (!t.dim) t.dim = U.mix(t.bg, t.fg, k)
      if (!t.plate) t.plate = U.mix(t.bg, t.fg, t.dark === false ? 0.1 : 0.08)
      if (!t.ghostA) t.ghostA = t.accent
      if (!t.ghostB) t.ghostB = t.accent2 || U.mix(t.accent, t.fg, 0.55)
      if (!t.fonts.meta) t.fonts.meta = t.fonts.note
    }

    L.THEMES = THEMES
    L.themeNames = Object.keys(THEMES)
    L.resolveTheme = (want) => {
      const v = String(want || '').trim().toLowerCase()
      if (!v) return null
      for (const [k, t] of Object.entries(THEMES)) if (k.toLowerCase() === v || t.name === want) return k
      for (const [k, t] of Object.entries(THEMES)) if (t.name.includes(want) || String(want).includes(t.name)) return k
      return null
    }
  })()

  /* ===========================================================================
   * 模板库。
   *
   * 版式 layout：决定一个镜头里字怎么摆（返回若干「字块」+ 自己的装饰画法）。
   *   plan(rng, cut, th) → params（纯数据，确定性）
   *   build(env) → { blocks: [{ chars, role, align, baseAlpha }], paint(ctx, phase) }
   *     role: 'main' 主歌词（吃入场 / 停留 / 退场）| 'sub' 次要文字 | 'note' 小注
   *     paint 在 'under'（字下面）和 'over'（字上面）各调一次
   * 入场 enter / 退场 exit / 停留 hold：apply(env, ch, p) 改每个字的 dx/dy/scale/alpha/rot/blur…
   * 装饰 decor：draw(env, box, P, phase)
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util
    const { clamp, clamp01, lerp, E, rnd, rsym, vlen, join } = U

    const LAYOUTS = {}
    const ENTERS = {}
    const EXITS = {}
    const HOLDS = {}
    const DECORS = {}
    const layout = (k, d) => (LAYOUTS[k] = Object.assign({ key: k, w: 1 }, d))
    const enter = (k, d) => (ENTERS[k] = Object.assign({ key: k, w: 1 }, d))
    const exit = (k, d) => (EXITS[k] = Object.assign({ key: k, w: 1 }, d))
    const hold = (k, d) => (HOLDS[k] = Object.assign({ key: k, w: 1 }, d))
    const decor = (k, d) => (DECORS[k] = Object.assign({ key: k, w: 1 }, d))

    /** 字块：排好的字 + 整块的位置 / 角色 */
    const blk = (g, x, y, role, extra) => Object.assign({ chars: g.chars, w: g.w, h: g.h, rows: g.rows, x, y, role: role || 'main' }, extra || {})

    // ── 版式 ────────────────────────────────────────────────────────

    layout('center', {
      name: '居中大字',
      desc: '一行或两行居中，最稳的主力版式',
      w: 1.8,
      plan(rng, cut) {
        return { per: 0, shift: rng.chance(0.35) ? rng.range(-0.06, 0.06) : 0, rule: rng.chance(0.4), deck: rng.range(0, 1) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const n = vlen(text)
        /**
         * 字号是「两头跑」的：底下垫了巨字就压到 H*0.12~0.16（靠十倍字号差分层级），
         * 没垫就放到 H*0.34~0.5 自己当主角。中间那档最不好看 —— 既不大气也不精致。
         */
        const maxW = W * (env.under ? 0.56 : n <= 6 ? 0.8 : 0.86)
        const maxH = env.under ? H * (n <= 6 ? 0.14 : 0.17) : H * (n <= 4 ? 0.34 : n <= 10 ? 0.4 : 0.5)
        const size = L.fit(text, { maxW, maxH, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.22 })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.22, per: L._autoPer(text, maxW, size) })
        // 垫了巨字就让到一侧（固定边距、左对齐轴），别和巨字抢正中
        const y = env.under ? H * (P.deck > 0.5 ? 0.76 : 0.26) : H / 2 + H * (P.shift || 0)
        const b = blk(g, env.under ? W * 0.07 + g.w / 2 : W / 2, y, 'main')
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !P.rule || !box) return
            const a = E.out(clamp01(env.lt / 0.5)) * (1 - E.in(env.pOut))
            env.rule(ctx, box.cx - box.w / 2 - size * 0.3, box.y1 + size * 0.42, box.w + size * 0.6, a * 0.5)
          }
        }
      }
    })

    layout('vcols', {
      name: '竖排',
      desc: '右起竖排，中文天然的读法，国风 / 抒情',
      w: 1.4,
      plan(rng) {
        return { right: rng.chance(0.62), rule: rng.chance(0.5) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const maxH = H * 0.78
        const maxW = W * 0.5
        const size = L.fit(text, { maxW, maxH, font: th.fonts.display, mode: 'v', track: 0.04, lead: 1.3 })
        const per = Math.max(1, Math.floor(maxH / size))
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'v', track: 0.04, lead: 1.3, per })
        // 竖排靠边放，但要给边上的竖线和装饰留出位置（不然字贴着画面边缘）
        const pad = W * 0.06 + (P.rule ? size * 0.7 : 0)
        const x = clamp(P.right ? W * 0.72 : W * 0.3, g.w / 2 + pad, W - g.w / 2 - pad)
        const b = blk(g, x, H / 2, 'main')
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !P.rule || !box) return
            const a = E.out(clamp01(env.lt / 0.6)) * (1 - E.in(env.pOut))
            const lx = P.right ? box.cx + box.w / 2 + size * 0.5 : box.cx - box.w / 2 - size * 0.5
            env.vrule(ctx, lx, box.cy, box.h * 1.04, a * 0.55)
          }
        }
      }
    })

    layout('soloChar', {
      name: '单字特写',
      desc: '挑一个关键字撑满画面，剩下的字小字排在旁边 —— 重拍 / 副歌第一句',
      w: 0.9,
      emph: 2.4,
      fits: (n) => n >= 2 && n <= 10,
      plan(rng, cut) {
        const arr = [...String(cut.text).replace(/\s+/g, '')]
        // 挑一个「实词」当主角：优先汉字、不挑虚词和标点
        let at = 0
        for (let i = 0; i < arr.length; i += 1) {
          if (U.HAN.test(arr[i]) && !L._util.PUNCT.test(arr[i])) {
            at = i
            break
          }
        }
        if (rng.chance(0.4)) {
          for (let i = arr.length - 1; i >= 0; i -= 1) {
            if (U.HAN.test(arr[i])) {
              at = i
              break
            }
          }
        }
        return { at, corner: rng.pick(['tl', 'br', 'tr']), big: rng.range(0.56, 0.72) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const arr = [...text.replace(/\s+/g, '')]
        const at = clamp(P.at | 0, 0, arr.length - 1)
        const hero = arr[at]
        const rest = arr.filter((c, i) => i !== at).join('')
        const hs = Math.min(H * P.big, W * 0.72)
        const hg = L.grid(hero, { size: hs, font: th.fonts.display, mode: 'h', track: 0, typeset: false })
        const blocks = [blk(hg, W / 2, H / 2, 'main')]
        if (rest) {
          const ss = Math.min(H * 0.075, L.fit(rest, { maxW: W * 0.44, maxH: H * 0.3, font: th.fonts.body, mode: 'v', track: 0.08, lead: 1.5 }))
          const sg = L.grid(rest, { size: ss, font: th.fonts.body, mode: 'v', track: 0.08, lead: 1.5, per: Math.max(1, Math.floor((H * 0.3) / ss)) })
          const pos = P.corner === 'tl' ? [W * 0.16, H * 0.26] : P.corner === 'tr' ? [W * 0.84, H * 0.26] : [W * 0.84, H * 0.74]
          blocks.push(blk(sg, pos[0], pos[1], 'sub'))
        }
        return { blocks }
      }
    })

    layout('stagger', {
      name: '错落阶梯',
      desc: '一句话按词分行、左右错开，像阶梯 —— 叙事感、节奏感',
      w: 1.6,
      fits: (n) => n >= 3,
      plan(rng, cut) {
        return { dir: rng.chance(0.5) ? 1 : -1, amp: rng.range(0.1, 0.2), lead: rng.range(1.26, 1.5) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const parts = L.chunks(text).slice(0, 5)
        const rows = parts.length || 1
        const size = Math.min(
          H * (rows >= 4 ? 0.13 : rows === 3 ? 0.16 : 0.2),
          L.fit(parts.reduce((a, b) => (vlen(a) > vlen(b) ? a : b), ''), { maxW: W * 0.62, maxH: H * 0.3, font: th.fonts.display, mode: 'h', track: 0.02 })
        )
        const lead = size * P.lead
        const totalH = rows * lead
        const blocks = []
        parts.forEach((p, r) => {
          const g = L.grid(p, { size, font: th.fonts.display, mode: 'h', track: 0.02, typeset: true })
          const off = (r - (rows - 1) / 2) * P.amp * W * P.dir
          blocks.push(blk(g, W / 2 + off, H / 2 - totalH / 2 + lead * (r + 0.5), 'main', { stagRow: r }))
        })
        return { blocks }
      }
    })

    layout('grid', {
      name: '满版字格',
      desc: '方块字铺满画面，当前的字亮、其余压暗 —— 中文特有的字阵',
      w: 0.8,
      // 铺满整个画幅：叠到口播 / 实拍上会把人盖住
      overlayOff: true,
      fits: (n) => n >= 2 && n <= 12,
      plan(rng, cut) {
        return { cols: 0, dim: rng.range(0.1, 0.2), accent: rng.chance(0.5) }
      },
      build(env) {
        const { W, H, th, text } = env
        const arr = [...text.replace(/\s+/g, '')]
        const n = Math.max(1, arr.length)
        // 铺满：按画幅算行列
        const ratio = W / H
        let cols = Math.max(1, Math.round(Math.sqrt(n * ratio)))
        let rows = Math.ceil(n / cols)
        while (cols * rows < n) cols += 1
        const cell = Math.min((W * 0.94) / cols, (H * 0.84) / rows)
        const size = cell * 0.92
        const chars = []
        arr.forEach((ch, i) => {
          const r = Math.floor(i / cols)
          const c = i % cols
          const rowN = r === rows - 1 ? n - cols * r : cols
          chars.push({ ch, x: (c - (rowN - 1) / 2) * cell, y: (r - (rows - 1) / 2) * cell, size, rot: 0, i, row: r, col: c })
        })
        return { blocks: [blk({ chars, w: cols * cell, h: rows * cell, rows }, W / 2, H / 2, 'main')] }
      }
    })

    layout('leftBlock', {
      name: '左版心',
      desc: '左对齐 + 细线 + 小注，杂志 / 纪录片的排版感',
      w: 1.3,
      plan(rng) {
        return { line: rng.chance(0.75), num: rng.chance(0.5), top: rng.range(0.36, 0.56) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const maxW = W * 0.62
        const size = L.fit(text, { maxW, maxH: H * 0.34, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.26 })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.26, align: 'left', per: L._autoPer(text, maxW, size) })
        const x = W * 0.12 + g.w / 2
        const b = blk(g, x, H * P.top, 'main', { align: 'left' })
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box) return
            const a = E.out(clamp01(env.lt / 0.5)) * (1 - E.in(env.pOut))
            if (P.line) env.vrule(ctx, W * 0.08, box.cy, box.h * 1.3, a * 0.6)
            if (P.num) env.label(ctx, `${String((env.cut.line | 0) + 1).padStart(2, '0')}`, W * 0.08, box.y0 - size * 0.5, a * 0.8, 'left')
          }
        }
      }
    })

    layout('band', {
      name: '色块横条',
      desc: '强调色横条压住字，综艺花字 / 重点句',
      w: 1.1,
      // 不透明色块 + 深色字：叠在实拍上照样看得清，所以叠加层偏向它
      overlay: 1.6,
      fits: (n) => n <= 14,
      plan(rng) {
        return { full: rng.chance(0.45), y: rng.range(0.42, 0.62), skew: rng.chance(0.4) ? rng.range(-2.5, 2.5) : 0 }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const maxW = W * (P.full ? 0.84 : 0.72)
        const size = L.fit(text, { maxW, maxH: H * 0.2, font: th.fonts.display, mode: 'h', track: 0.03, lead: 1.2 })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.03, lead: 1.2, per: L._autoPer(text, maxW, size) })
        const y = H * P.y
        /**
         * 色块 + 压在上面的字。
         * 强调色多半是中等明度（朱红、橙），白字和黑字压上去对比度都只有 3–4，看着发糊。
         * 所以先把色块调到够亮（或够暗），再用反差的那头上字：亮块 + 近黑字是国内花字最常见也最清楚的做法。
         */
        const acc = th.accent
        // 原色只提一点亮（朱红还是朱红，不要洗成粉），上面用近黑字：对比够、也最像国内花字
        const bandCol = U.lum(acc) < 0.5 ? U.mix(acc, '#ffffff', 0.14) : acc
        const dark = U.mix(th.bg, '#000000', 0.35)
        const txtCol = U.contrast(dark, bandCol) >= 4 ? dark : U.pickOn(bandCol, [dark, '#0a0a0a', th.fg, '#ffffff'])
        const b = blk(g, W / 2, y, 'main', { color: txtCol, skew: P.skew })
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box) return
            const p = E.outQ(clamp01(env.lt / 0.3)) * (1 - E.in(env.pOut))
            const padY = size * 0.26
            const w = (P.full ? W * 1.1 : box.w + size * 0.7) * p
            ctx.save()
            ctx.translate(box.cx, box.cy)
            if (P.skew) ctx.transform(1, 0, Math.tan((-P.skew * Math.PI) / 180), 1, 0, 0)
            ctx.fillStyle = bandCol
            ctx.fillRect(-w / 2, -box.h / 2 - padY, w, box.h + padY * 2)
            ctx.restore()
          }
        }
      }
    })

    layout('quote', {
      name: '引号金句',
      desc: '大引号包住一句话，金句 / 口播观点',
      w: 1,
      fits: (n) => n >= 3 && n <= 18,
      plan(rng) {
        return { style: rng.pick(['corner', 'big']), serif: rng.chance(0.6) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const font = P.serif ? th.fonts.title : th.fonts.display
        const maxW = W * 0.68
        const size = L.fit(text, { maxW, maxH: H * 0.3, font, mode: 'h', track: 0.02, lead: 1.34 })
        const g = L.grid(text, { size, font, mode: 'h', track: 0.02, lead: 1.34, per: L._autoPer(text, maxW, size) })
        const b = blk(g, W / 2, H / 2, 'main')
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'over' || !box) return
            const a = E.out(clamp01((env.lt - 0.1) / 0.5)) * (1 - E.in(env.pOut))
            const qs = size * (P.style === 'big' ? 1.9 : 1.2)
            ctx.save()
            ctx.font = `${qs}px ${th.fonts.title}`
            ctx.fillStyle = U.rgba(th.accent, a * 0.85)
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillText('\u201c', box.x0 - qs * 0.42, box.y0 + qs * 0.1)
            ctx.fillText('\u201d', box.x1 + qs * 0.42, box.y1 - qs * 0.1)
            ctx.restore()
          }
        }
      }
    })

    layout('split', {
      name: '上下分栏',
      desc: '一句切两半，上下各一行，中间一条细线',
      w: 1.2,
      fits: (n) => n >= 4,
      plan(rng) {
        return { gapK: rng.range(0.1, 0.18), rule: rng.chance(0.8) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const parts = L.group(L.chunks(text), 2).map(join)
        const a = parts[0] || text
        const b = parts[1] || ''
        const maxW = W * 0.78
        const size = Math.min(
          L.fit(a, { maxW, maxH: H * 0.2, font: th.fonts.display, mode: 'h', track: 0.02 }),
          b ? L.fit(b, { maxW, maxH: H * 0.2, font: th.fonts.display, mode: 'h', track: 0.02 }) : Infinity
        )
        const gap = H * P.gapK
        const ga = L.grid(a, { size, font: th.fonts.display, mode: 'h', track: 0.02 })
        const blocks = [blk(ga, W / 2, H / 2 - gap / 2 - ga.h / 2, 'main', { stagRow: 0 })]
        if (b) {
          const gb = L.grid(b, { size, font: th.fonts.display, mode: 'h', track: 0.02 })
          blocks.push(blk(gb, W / 2, H / 2 + gap / 2 + gb.h / 2, 'main', { stagRow: 1 }))
        }
        return {
          blocks,
          paint(ctx, phase) {
            if (phase !== 'under' || !P.rule || !b) return
            const p = E.outQ(clamp01(env.lt / 0.42)) * (1 - E.in(env.pOut))
            env.rule(ctx, W / 2 - W * 0.3 * p, H / 2, W * 0.6 * p, 0.6)
          }
        }
      }
    })

    layout('echoStack', {
      name: '叠影',
      desc: '同一句话重复几层错开叠着，只有最上层是实的 —— 回声感、强节奏',
      w: 0.7,
      fits: (n) => n <= 10,
      plan(rng) {
        return { n: rng.int ? rng.int(3, 5) : 4, dx: rng.range(0.012, 0.03) * (rng.chance(0.5) ? 1 : -1), dy: rng.range(0.012, 0.032) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const maxW = W * 0.78
        const size = L.fit(text, { maxW, maxH: H * 0.26, font: th.fonts.display, mode: 'h', track: 0.02 })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.02, per: L._autoPer(text, maxW, size) })
        const layers = Math.max(2, Math.min(6, P.n | 0 || 4))
        const blocks = []
        for (let k = layers - 1; k >= 1; k -= 1) {
          blocks.push(
            blk(g, W / 2 + W * P.dx * k, H / 2 + H * P.dy * k, 'ghost', {
              color: k % 2 ? th.accent : th.sub,
              alphaK: 0.16 + 0.1 * (1 - k / layers),
              outline: true
            })
          )
        }
        blocks.push(blk(g, W / 2, H / 2, 'main'))
        return { blocks }
      }
    })

    layout('ruleBeat', {
      name: '竖线节奏',
      desc: '词与词之间插竖线，像节拍器 —— 咬字清楚的句子',
      w: 0.8,
      fits: (n) => n >= 3 && n <= 14,
      plan(rng) {
        return { thick: rng.chance(0.4) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const parts = L.chunks(text)
        const maxW = W * 0.86
        const sep = '  '
        const joined = parts.join(sep)
        const size = L.fit(joined, { maxW, maxH: H * 0.22, font: th.fonts.display, mode: 'h', track: 0.02 })
        const g = L.grid(joined, { size, font: th.fonts.display, mode: 'h', track: 0.02, per: 999 })
        const b = blk(g, W / 2, H / 2, 'main')
        // 每个分隔位置（空格的那两格）记下来画竖线
        const marks = []
        let idx = 0
        parts.forEach((p, k) => {
          idx += [...p].length
          if (k < parts.length - 1) {
            const c = g.chars[idx]
            if (c) marks.push(c.x + size * 0.1)
            idx += sep.length
          }
        })
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'over' || !box) return
            const a = E.out(clamp01((env.lt - 0.12) / 0.4)) * (1 - E.in(env.pOut))
            for (const mx of marks) env.vrule(ctx, box.cx + mx, box.cy, size * (P.thick ? 1.1 : 0.9), a * 0.5)
          }
        }
      }
    })

    layout('pinyinNote', {
      name: '注记小字',
      desc: '大字上方压一行小注（拼音 / 英文 / 注释），文艺、辞典感',
      w: 0.7,
      fits: (n) => n <= 12,
      plan(rng) {
        return { below: rng.chance(0.4) }
      },
      build(env) {
        const { W, H, th, P, text, cut } = env
        const maxW = W * 0.76
        const size = L.fit(text, { maxW, maxH: H * 0.26, font: th.fonts.display, mode: 'h', track: 0.03 })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.03, per: L._autoPer(text, maxW, size) })
        const b = blk(g, W / 2, H / 2, 'main')
        const note = String(cut.note || '').trim()
        const blocks = [b]
        if (note) {
          const ns = size * 0.2
          const ng = L.grid(note, { size: ns, font: th.fonts.note, mode: 'h', track: 0.16, typeset: false, per: 999 })
          blocks.push(blk(ng, W / 2, H / 2 + (P.below ? g.h / 2 + ns * 2 : -g.h / 2 - ns * 2), 'note'))
        }
        return { blocks }
      }
    })

    layout('couplet', {
      name: '对联',
      desc: '左右两列竖排对称，中间留白 —— 对句、问答、国风',
      w: 0.6,
      fits: (n) => n >= 6,
      plan(rng) {
        return { rule: rng.chance(0.5) }
      },
      build(env) {
        const { W, H, th, text } = env
        const parts = L.group(L.chunks(text), 2).map(join)
        const a = parts[0] || text
        const b = parts[1] || ''
        const maxH = H * 0.74
        const size = Math.min(H * 0.1, L.fit(a, { maxW: W * 0.2, maxH, font: th.fonts.display, mode: 'v', track: 0.05 }))
        const per = Math.max(1, Math.floor(maxH / size))
        const ga = L.grid(a, { size, font: th.fonts.display, mode: 'v', track: 0.05, per })
        const blocks = [blk(ga, W * 0.76, H / 2, 'main', { stagRow: 0 })]
        if (b) {
          const gb = L.grid(b, { size, font: th.fonts.display, mode: 'v', track: 0.05, per })
          blocks.push(blk(gb, W * 0.24, H / 2, 'main', { stagRow: 1 }))
        }
        return { blocks }
      }
    })

    layout('inkMark', {
      name: '墨点圈注',
      desc: '字旁边一笔墨点 / 圈注，手写批注感',
      w: 0.7,
      fits: (n) => n <= 12,
      plan(rng) {
        return { kind: rng.pick(['dot', 'ring', 'under']), side: rng.chance(0.5) ? 1 : -1 }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const maxW = W * 0.72
        const size = L.fit(text, { maxW, maxH: H * 0.26, font: th.fonts.display, mode: 'h', track: 0.02 })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.02, per: L._autoPer(text, maxW, size) })
        const b = blk(g, W / 2, H / 2, 'main')
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'over' || !box) return
            const p = E.out(clamp01((env.lt - 0.18) / 0.38))
            const a = p * (1 - E.in(env.pOut))
            ctx.save()
            ctx.strokeStyle = U.rgba(th.accent, a * 0.9)
            ctx.fillStyle = U.rgba(th.accent, a * 0.85)
            ctx.lineWidth = size * 0.055 * (th.rule || 1)
            ctx.lineCap = 'round'
            if (P.kind === 'dot') {
              const r = size * 0.1
              ctx.beginPath()
              ctx.arc(box.x1 + r * 1.6, box.y0 - r * 0.4, r * p, 0, Math.PI * 2)
              ctx.fill()
            } else if (P.kind === 'ring') {
              ctx.beginPath()
              ctx.ellipse(box.cx, box.cy, (box.w / 2 + size * 0.34) * 1.0, (box.h / 2 + size * 0.3) * 1.0, 0.05 * P.side, 0, Math.PI * 2 * p)
              ctx.stroke()
            } else {
              ctx.beginPath()
              ctx.moveTo(box.x0, box.y1 + size * 0.22)
              ctx.quadraticCurveTo(box.cx, box.y1 + size * 0.34, box.x0 + box.w * p, box.y1 + size * 0.2)
              ctx.stroke()
            }
            ctx.restore()
          }
        }
      }
    })

    layout('lower', {
      name: '下方字幕条',
      desc: '压在画面下三分之一，叠在口播 / 实拍上最稳',
      w: 0.9,
      overlay: 2.6,
      plan(rng) {
        return { plate: rng.chance(0.4), y: rng.range(0.72, 0.8) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const maxW = W * 0.82
        const size = L.fit(text, { maxW, maxH: H * 0.14, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.24 })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.24, per: L._autoPer(text, maxW, size) })
        const b = blk(g, W / 2, H * P.y, 'main', { shadow: true })
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !P.plate || !box) return
            const p = E.outQ(clamp01(env.lt / 0.3)) * (1 - E.in(env.pOut))
            ctx.save()
            ctx.fillStyle = U.rgba(th.bg, 0.55 * p)
            ctx.fillRect(box.cx - (box.w / 2 + size * 0.5), box.cy - box.h / 2 - size * 0.24, box.w + size, box.h + size * 0.48)
            ctx.restore()
          }
        }
      }
    })

    layout('marquee', {
      name: '流动横幅',
      desc: '一句话横向滚过画面，背景层还重复几遍 —— 快节奏过渡句',
      w: 0.5,
      // 横扫过画面中间 + 三层重影：叠加层上太挡人
      overlayOff: true,
      fits: (n) => n <= 12,
      plan(rng) {
        return { dir: rng.chance(0.5) ? 1 : -1, speed: rng.range(0.1, 0.22), rows: rng.chance(0.5) ? 3 : 1 }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const size = Math.min(H * 0.2, L.fit(text, { maxW: W * 0.9, maxH: H * 0.22, font: th.fonts.display, mode: 'h', track: 0.04 }))
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.04, per: 999 })
        const drift = env.ltb * P.speed * W * P.dir
        const blocks = []
        if (P.rows === 3) {
          for (const k of [-1, 1]) {
            blocks.push(blk(g, W / 2 - drift * 0.6 * k, H / 2 + k * size * 1.5, 'ghost', { color: th.sub, alphaK: 0.2, outline: true }))
          }
        }
        blocks.push(blk(g, W / 2 + drift, H / 2, 'main'))
        return { blocks }
      }
    })

    /** 片头 / 间奏专用（不参与随机） */
    layout('title', {
      name: '标题卡',
      special: true,
      build(env) {
        const { W, H, th, cut } = env
        const t = String(cut.text || '')
        const sub = String(cut.note || '')
        const size = L.fit(t, { maxW: W * 0.7, maxH: H * 0.22, font: th.fonts.display, mode: 'h', track: 0.06 })
        const g = L.grid(t, { size, font: th.fonts.display, mode: 'h', track: 0.06, per: 999 })
        const blocks = [blk(g, W / 2, H * 0.47, 'main')]
        if (sub) {
          const ss = size * 0.22
          const sg = L.grid(sub, { size: ss, font: th.fonts.note, mode: 'h', track: 0.3, typeset: false, per: 999 })
          blocks.push(blk(sg, W / 2, H * 0.47 + g.h / 2 + ss * 2.4, 'note'))
        }
        return {
          blocks,
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box) return
            const a = E.out(clamp01(env.lt / 0.7)) * (1 - E.in(env.pOut))
            env.rule(ctx, box.cx - box.w * 0.6, box.y0 - size * 0.5, box.w * 1.2, a * 0.5)
            env.rule(ctx, box.cx - box.w * 0.6, box.y1 + size * 0.5, box.w * 1.2, a * 0.5)
          }
        }
      }
    })

    layout('interlude', {
      name: '间奏',
      special: true,
      /**
       * 间奏 / 前奏 / 尾奏：没有歌词的那几秒。
       * 只画一条细线的话，渲染出来基本是张死图 —— 这里放歌名（有的话）、一条走进度的线、
       * 三颗随拍一跳的点，再加主题自己的底纹，长间奏也站得住。
       */
      build(env) {
        const { W, H, th, cut } = env
        const blocks = []
        const txt = String(cut.text || '')
        const mid = H * (txt ? 0.46 : 0.5)
        if (txt) {
          const size = L.fit(txt, { maxW: W * 0.6, maxH: H * 0.16, font: th.fonts.title, mode: 'h', track: 0.22 })
          const g = L.grid(txt, { size, font: th.fonts.title, mode: 'h', track: 0.22, typeset: false, per: 999 })
          blocks.push(blk(g, W / 2, mid, 'note'))
          const sub = String(cut.note || '')
          if (sub) {
            const ss = Math.max(12, size * 0.26)
            const sg = L.grid(sub, { size: ss, font: th.fonts.note, mode: 'h', track: 0.3, typeset: false, per: 999 })
            blocks.push(blk(sg, W / 2, mid + g.h / 2 + ss * 1.8, 'note'))
          }
        }
        return {
          blocks,
          paint(ctx, phase, box) {
            if (phase !== 'under') return
            const p = clamp01(env.lt / Math.max(0.6, env.cut.d))
            const a = E.sine(clamp01(env.lt / 0.8)) * (1 - E.in(env.pOut))
            const y = box ? box.y1 + H * 0.055 : mid
            // 走进度的细线
            const bw = W * 0.46
            const x = W / 2 - bw / 2
            env.rule(ctx, x, y, bw, a * 0.28)
            ctx.save()
            ctx.fillStyle = U.rgba(th.accent, a * 0.85)
            ctx.fillRect(x, y - Math.max(1, H * 0.0022), bw * E.inOut(p), Math.max(2, H * 0.0044))
            // 三颗随拍一跳的点
            const bp = env.beatPulse || 0
            const r0 = Math.max(2.5, H * 0.0075)
            for (let k = -1; k <= 1; k += 1) {
              const kick = 1 + bp * (k === 0 ? 0.85 : 0.4)
              ctx.globalAlpha = a * (k === 0 ? 0.95 : 0.5)
              ctx.beginPath()
              ctx.arc(W / 2 + k * H * 0.055, y + H * 0.055, r0 * kick, 0, Math.PI * 2)
              ctx.fill()
            }
            ctx.restore()
          }
        }
      }
    })

    L.LAYOUTS = LAYOUTS
    L.ENTERS = ENTERS
    L.EXITS = EXITS
    L.HOLDS = HOLDS
    L.DECORS = DECORS
    L._reg = { layout, enter, exit, hold, decor }
    L._blk = blk
    /** 一行放几个字：按目标宽度和字号估，再让分行算法在词边界上断 */
    L._autoPer = (text, maxW, size) => Math.max(1, Math.min(vlen(text), Math.floor(maxW / size)))
  })()

  /* ===========================================================================
   * 动作：入场 / 停留 / 退场 / 装饰。
   * apply(env, c, p)：c 是一个字的绘制状态 { dx, dy, sx, sy, rot, alpha, blur, outline, clipY, color, skew }，
   * p = 0→1 的进度（入场 0 = 还没出现、1 = 正好到位；退场 0 = 静止、1 = 完全消失）。
   * c.k = 这个字在块里的归一化位置 0..1（错峰用），c.n = 共几个字。
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util
    const { clamp, clamp01, lerp, E, rnd, rsym } = U
    const { enter, exit, hold, decor } = L._reg
    /** 逐字错峰：第 k 个字的进度（span = 错开占总时长的比例） */
    const stag = (p, k, span) => clamp01((p - k * span) / Math.max(0.0001, 1 - span))

    // ── 入场 ────────────────────────────────────────────────────────

    enter('riseFade', {
      name: '逐字浮现',
      desc: '从下方淡入，一个字一个字来 —— 最通用',
      w: 2.4,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.55)
        c.dy += (1 - E.out(q)) * c.size * 0.55
        c.alpha *= q <= 0 ? 0 : E.out(q)
        c.sy *= lerp(0.94, 1, E.out(q))
      }
    })

    enter('type', {
      name: '打字',
      desc: '一个一个蹦出来，最后一个字带一下光标',
      w: 1.6,
      apply(env, c, p) {
        const at = c.k * 0.92
        if (p < at) {
          c.alpha = 0
          return
        }
        const q = clamp01((p - at) / 0.08)
        c.alpha *= q
        c.sx *= lerp(1.14, 1, E.out(q))
        c.sy *= lerp(0.88, 1, E.out(q))
      }
    })

    enter('beatPop', {
      name: '卡点弹出',
      desc: '整句一起放大落定，带一点回弹 —— 踩拍',
      w: 1.8,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.3)
        const s = E.back(q, 2.1)
        c.sx *= lerp(0.62, 1, s)
        c.sy *= lerp(0.62, 1, s)
        c.alpha *= clamp01(q * 3)
      }
    })

    enter('slamIn', {
      name: '砸下',
      desc: '从大砸到正常，砸到时有一下过冲 —— 重拍 / 说唱',
      w: 1.2,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.22)
        const s = E.expo(q)
        c.sx *= lerp(1.9, 1, s)
        c.sy *= lerp(1.9, 1, s)
        c.alpha *= clamp01(q * 4)
        c.blur += (1 - s) * c.size * 0.06
      }
    })

    enter('bounceIn', {
      name: '弹跳',
      desc: '从上面掉下来弹一下 —— 可爱 / 综艺',
      w: 1,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.5)
        const s = E.back(q, 2.6)
        c.dy += (1 - s) * -c.size * 0.9
        c.sy *= lerp(1.18, 1, E.out(q))
        c.alpha *= clamp01(q * 3)
      }
    })

    enter('inkIn', {
      name: '墨入',
      desc: '像墨水在纸上洇开，从模糊到清楚',
      w: 1.3,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.45)
        const s = E.out(q)
        c.alpha *= s
        c.blur += (1 - s) * c.size * 0.3
        c.sx *= lerp(1.12, 1, s)
        c.sy *= lerp(1.12, 1, s)
      }
    })

    enter('focus', {
      name: '对焦',
      desc: '整句从虚到实，像镜头合焦 —— 抒情',
      w: 1.4,
      whole: true,
      apply(env, c, p) {
        const s = E.out(p)
        c.alpha *= clamp01(p * 2.2)
        c.blur += (1 - s) * c.size * 0.42
        c.sx *= lerp(1.06, 1, s)
        c.sy *= lerp(1.06, 1, s)
      }
    })

    enter('wipeStroke', {
      name: '竖刷擦出',
      desc: '一道竖向的边缘从左到右把字刷出来',
      w: 1.2,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.72)
        c.clipY = [-0.5, -0.5 + E.outQ(q)]
        c.alpha *= clamp01(q * 6)
      }
    })

    enter('brushWipe', {
      name: '笔锋扫出',
      desc: '从下往上刷出来，带一点斜切 —— 毛笔感',
      w: 1,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.6)
        const s = E.outQ(q)
        c.clipY = [0.5 - s, 0.5]
        c.alpha *= clamp01(q * 5)
        c.skew += (1 - s) * 0.12
        c.dy += (1 - s) * c.size * 0.1
      }
    })

    enter('strokeGrow', {
      name: '描边生长',
      desc: '先是空心轮廓，再填实 —— 高级感',
      w: 0.9,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.4)
        if (q < 0.55) {
          c.outline = clamp01(q / 0.5)
          c.alpha *= clamp01(q * 4)
        } else {
          c.outline = 0
          c.alpha *= 1
        }
        c.sy *= lerp(0.96, 1, E.out(q))
      }
    })

    enter('glowIn', {
      name: '点亮',
      desc: '像霓虹灯管通电，闪两下亮起来',
      w: 0.9,
      whole: true,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.35)
        const flick = q < 0.6 ? (rnd(env.cut.seed, c.i, Math.floor(q * 40)) > 0.42 ? 1 : 0.25) : 1
        c.alpha *= clamp01(q * 2.6) * flick
        c.glow = (c.glow || 0) + (1 - E.out(q)) * 1.4 + 0.5
      }
    })

    enter('shear', {
      name: '斜切滑入',
      desc: '带斜度从侧面滑进来，利落',
      w: 1.1,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.5)
        const s = E.expo(q)
        const dir = c.i % 2 ? 1 : -1
        c.dx += (1 - s) * c.size * 1.1 * dir
        c.skew += (1 - s) * 0.26 * dir
        c.alpha *= clamp01(q * 3)
      }
    })

    enter('slideIn', {
      name: '整句滑入',
      desc: '整块一起从一侧滑进来，字不逐个动 —— 安静的句子',
      w: 1.1,
      whole: true,
      block: true,
      apply(env, c, p) {
        const s = E.expo(p)
        c.dx += (1 - s) * env.W * 0.07 * (env.cut.index % 2 ? -1 : 1)
        c.alpha *= clamp01(p * 2.4)
      }
    })

    enter('flip', {
      name: '翻入',
      desc: '每个字沿竖轴翻过来',
      w: 0.9,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.6)
        const s = E.out(q)
        c.sx *= Math.max(0.02, Math.abs(Math.cos((1 - s) * Math.PI * 0.5)))
        c.alpha *= clamp01(q * 3)
      }
    })

    enter('cut', { name: '直切', desc: '直接出现，不做入场', w: 0.6, whole: true, apply() { } })

    // ── 退场 ────────────────────────────────────────────────────────

    exit('riseOut', {
      name: '上移淡出',
      w: 2.2,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.4)
        c.dy -= E.in(q) * c.size * 0.5
        c.alpha *= 1 - E.out(q)
      }
    })

    exit('sink', {
      name: '下沉',
      w: 1.2,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.4)
        c.dy += E.in(q) * c.size * 0.45
        c.alpha *= 1 - E.out(q)
        c.blur += E.in(q) * c.size * 0.1
      }
    })

    exit('blurOut', {
      name: '虚化',
      w: 1.6,
      apply(env, c, p) {
        c.blur += E.in(p) * c.size * 0.4
        c.alpha *= 1 - E.in(p)
        c.sx *= lerp(1, 1.05, p)
        c.sy *= lerp(1, 1.05, p)
      }
    })

    exit('zoomOut', {
      name: '推远',
      w: 1.3,
      apply(env, c, p) {
        const s = E.in(p)
        c.sx *= lerp(1, 0.6, s)
        c.sy *= lerp(1, 0.6, s)
        c.alpha *= 1 - s
      }
    })

    exit('wipeOut', {
      name: '擦除',
      w: 1.2,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.6)
        c.clipY = [-0.5 + E.inOut(q), 0.5]
        c.alpha *= 1 - clamp01((q - 0.9) * 10)
      }
    })

    exit('inkOut', {
      name: '墨散',
      w: 1,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.35)
        c.blur += E.in(q) * c.size * 0.5
        c.sx *= lerp(1, 1.2, E.in(q))
        c.sy *= lerp(1, 1.2, E.in(q))
        c.alpha *= 1 - E.out(q)
      }
    })

    exit('shatter', {
      name: '碎散',
      desc: '每个字朝不同方向飞散',
      w: 0.9,
      apply(env, c, p) {
        const s = E.in(p)
        const a = rsym(env.cut.seed, c.i, 3) * Math.PI
        c.dx += Math.cos(a) * s * c.size * 2.2
        c.dy += Math.sin(a) * s * c.size * 1.6 + s * s * c.size * 0.8
        c.rot += rsym(env.cut.seed, c.i, 5) * s * 40
        c.alpha *= 1 - s
      }
    })

    exit('bounceOut', {
      name: '弹走',
      w: 0.8,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.3)
        const s = E.in(q)
        c.dy += s * c.size * 1.4
        c.sy *= lerp(1, 0.7, s)
        c.alpha *= 1 - clamp01(q * 1.4)
      }
    })

    exit('cut', { name: '直切', w: 0.8, apply(env, c, p) { if (p > 0.001) c.alpha = 0 } })

    // ── 停留 ────────────────────────────────────────────────────────

    hold('still', { name: '静止', w: 2, apply() { } })

    hold('breathe', {
      name: '呼吸',
      w: 1.6,
      apply(env, c, amt) {
        const s = 1 + Math.sin(env.ltb * 1.5 + c.k * 0.6) * 0.012 * amt
        c.sx *= s
        c.sy *= s
      }
    })

    hold('drift', {
      name: '微漂',
      w: 1.4,
      apply(env, c, amt) {
        c.dx += Math.sin(env.ltb * 0.9 + c.i * 0.7) * c.size * 0.012 * amt
        c.dy += Math.cos(env.ltb * 1.1 + c.i * 0.5) * c.size * 0.014 * amt
      }
    })

    hold('beatPulse', {
      name: '随拍脉动',
      desc: '每个拍点上轻轻一涨',
      w: 1.5,
      apply(env, c, amt) {
        const k = env.beatPulse || 0
        const s = 1 + k * 0.03 * amt
        c.sx *= s
        c.sy *= s
      }
    })

    hold('jitter', {
      name: '轻抖',
      w: 0.8,
      apply(env, c, amt) {
        c.dx += rsym(env.cut.seed, c.i, env.step) * c.size * 0.012 * amt
        c.dy += rsym(env.cut.seed, c.i, env.step, 7) * c.size * 0.012 * amt
      }
    })

    hold('weight', {
      name: '字重呼吸',
      desc: '描边粗细随呼吸变（细描边的字看得出来）',
      w: 0.7,
      apply(env, c, amt) {
        c.edge = (c.edge || 0) + (0.5 + 0.5 * Math.sin(env.ltb * 1.3)) * 0.4 * amt
      }
    })

    // ── 装饰（画在字的周围）──────────────────────────────────────────

    decor('corner', {
      name: '四角标记',
      w: 1.4,
      draw(env, box, P, phase) {
        if (phase !== 'over') return
        const { ctx, th } = env
        const a = E.out(clamp01((env.lt - 0.08) / 0.4)) * (1 - E.in(env.pOut))
        const s = Math.min(env.W, env.H) * 0.028
        const pad = s * 1.1
        ctx.save()
        ctx.strokeStyle = U.rgba(th.accent, a * 0.9)
        ctx.lineWidth = Math.max(1.2, s * 0.1 * (th.rule || 1))
        const pts = [
          [box.x0 - pad, box.y0 - pad, 1, 1],
          [box.x1 + pad, box.y0 - pad, -1, 1],
          [box.x0 - pad, box.y1 + pad, 1, -1],
          [box.x1 + pad, box.y1 + pad, -1, -1]
        ]
        for (const [x, y, sx, sy] of pts) {
          ctx.beginPath()
          ctx.moveTo(x + sx * s, y)
          ctx.lineTo(x, y)
          ctx.lineTo(x, y + sy * s)
          ctx.stroke()
        }
        ctx.restore()
      }
    })

    decor('sideRule', {
      name: '侧边细线',
      w: 1.6,
      draw(env, box, P, phase) {
        if (phase !== 'under') return
        const a = E.out(clamp01(env.lt / 0.45)) * (1 - E.in(env.pOut))
        const h = box.h * 1.2 * E.outQ(clamp01(env.lt / 0.5))
        if (P.v & 1) env.vrule(env.ctx, box.x0 - box.h * 0.22, box.cy, h, a * 0.55)
        else env.vrule(env.ctx, box.x1 + box.h * 0.22, box.cy, h, a * 0.55)
      }
    })

    decor('underline', {
      name: '下划线',
      w: 1.5,
      draw(env, box, P, phase) {
        if (phase !== 'under') return
        const p = E.outQ(clamp01((env.lt - 0.1) / 0.4)) * (1 - E.in(env.pOut))
        const w = box.w * 1.06 * p
        env.rule(env.ctx, box.cx - w / 2, box.y1 + box.h * 0.2, w, 1, P.v & 1 ? env.th.accent : null)
      }
    })

    decor('inkDots', {
      name: '墨点',
      w: 1,
      draw(env, box, P, phase) {
        if (phase !== 'under') return
        const { ctx, th } = env
        const a = E.out(clamp01(env.lt / 0.6)) * (1 - E.in(env.pOut))
        const n = 3 + (P.v % 3)
        ctx.save()
        for (let k = 0; k < n; k += 1) {
          const r = Math.min(env.W, env.H) * (0.012 + 0.03 * rnd(P.seed, k, 1))
          const x = box.cx + rsym(P.seed, k, 2) * box.w * 0.72
          const y = box.cy + rsym(P.seed, k, 3) * box.h * 0.95
          ctx.fillStyle = U.rgba(k % 2 ? th.accent : th.sub, a * 0.2)
          ctx.beginPath()
          ctx.arc(x, y, r * E.out(clamp01(env.lt / (0.4 + k * 0.1))), 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
      }
    })

    decor('grid', {
      name: '网格',
      w: 0.9,
      draw(env, box, P, phase) {
        if (phase !== 'under') return
        const { ctx, th, W, H } = env
        const a = E.out(clamp01(env.lt / 0.7)) * (1 - E.in(env.pOut))
        const step = Math.min(W, H) * (0.07 + 0.03 * rnd(P.seed, 9))
        ctx.save()
        ctx.strokeStyle = U.rgba(th.line, a * 0.5)
        ctx.lineWidth = 1
        ctx.beginPath()
        for (let x = (W / 2) % step; x < W; x += step) {
          ctx.moveTo(x, 0)
          ctx.lineTo(x, H)
        }
        for (let y = (H / 2) % step; y < H; y += step) {
          ctx.moveTo(0, y)
          ctx.lineTo(W, y)
        }
        ctx.stroke()
        ctx.restore()
      }
    })

    decor('label', {
      name: '角标小字',
      desc: '角落一行等宽小字（行号 / 时间码），纪录感',
      w: 1.1,
      draw(env, box, P, phase) {
        if (phase !== 'over') return
        const a = E.out(clamp01(env.lt / 0.5)) * (1 - E.in(env.pOut))
        const t = env.cut.lineAt || 0
        const txt = `${String((env.cut.line | 0) + 1).padStart(2, '0')} / ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
        const left = P.v & 1
        env.label(env.ctx, txt, left ? env.W * 0.06 : env.W * 0.94, env.H * (P.v & 2 ? 0.1 : 0.92), a * 0.75, left ? 'left' : 'right')
      }
    })

    decor('seal', {
      name: '印章',
      desc: '一方朱红印，国风收尾',
      w: 0.7,
      draw(env, box, P, phase) {
        if (phase !== 'over') return
        const { ctx, th, W, H } = env
        const p = E.back(clamp01((env.lt - 0.25) / 0.35), 2.4)
        const a = clamp01(p) * (1 - E.in(env.pOut))
        if (a <= 0.01) return
        const s = Math.min(W, H) * 0.062
        const x = P.v & 1 ? W * 0.86 : W * 0.14
        const y = P.v & 2 ? H * 0.18 : H * 0.82
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(rsym(P.seed, 3) * 0.08)
        ctx.scale(clamp(p, 0.01, 1.08), clamp(p, 0.01, 1.08))
        ctx.fillStyle = U.rgba(th.accent, a * 0.85)
        ctx.fillRect(-s / 2, -s / 2, s, s)
        ctx.fillStyle = U.rgba(th.bg, a * 0.9)
        ctx.font = `${s * 0.38}px ${th.fonts.title}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText('\u8bcd', 0, -s * 0.2)
        ctx.fillText('\u5b57', 0, s * 0.22)
        ctx.restore()
      }
    })

    decor('none', { name: '无', w: 2.2, special: true, draw() { } })

    /* ── 运镜：整个镜头（字 + 装饰一起）缓慢移动，长镜头才不是死图 ──
     * get(env) → { s 缩放, x / y 平移（画面比例）, rot 度 }；幅度都很小，字不会飘出安全区。 */
    const CAMS = {}
    const cam = (k, d) => (CAMS[k] = Object.assign({ key: k, w: 1 }, d))
    const camP = (env) => clamp01(env.lt / Math.max(0.6, env.cut.d))

    cam('push', {
      name: '慢推',
      w: 2.4,
      get(env) {
        return { s: 1 + 0.035 * camP(env) }
      }
    })
    cam('pull', {
      name: '慢拉',
      w: 1.4,
      get(env) {
        return { s: 1.04 - 0.035 * camP(env) }
      }
    })
    cam('drift', {
      name: '平移',
      w: 1.8,
      get(env) {
        const p = camP(env)
        const dir = env.cut.index % 2 ? 1 : -1
        return { s: 1.02, x: (-0.012 + 0.024 * p) * dir, y: 0.004 * dir }
      }
    })
    cam('rise', {
      name: '上移',
      w: 1.2,
      get(env) {
        return { s: 1.02, y: 0.014 - 0.028 * E.sine(camP(env)) }
      }
    })
    cam('sway', {
      name: '轻摆',
      w: 1,
      get(env) {
        return { s: 1.015, x: Math.sin(env.ltb * 0.55) * 0.006, rot: Math.sin(env.ltb * 0.4) * 0.22 }
      }
    })
    cam('beatZoom', {
      name: '随拍缩放',
      w: 1.2,
      get(env) {
        return { s: 1 + 0.02 * camP(env) + (env.beatPulse || 0) * 0.018 }
      }
    })
    cam('still', { name: '不动', w: 0.5, get: () => ({}) })
    L.CAMS = CAMS
    L._reg.cam = cam
  })()

  /* ===========================================================================
   * 规划器：一句歌词 → 若干镜头，每镜挑版式 / 入场 / 停留 / 退场 / 装饰。
   *
   * 口径（时间不动）：
   * - 每句的 t / d 就是最终时间，首镜起点 = t，末镜终点 = t + d；
   * - 句内的切点吸到最近的拍点（±0.1 秒）；
   * - 同一段落（part）用同一小套模板，副歌回来时沿用第一次的样子；
   * - 相邻镜头不重复同一个版式 / 入场。
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util
    const { clamp, clamp01, rng, sid, hash, vlen, join, E } = U

    /** 按权重挑一个，避开最近用过的 */
    function pick(r, keys, table, recent, bias) {
      const pool = keys.filter((k) => table[k] && !table[k].special)
      if (!pool.length) return keys[0]
      let best = null
      let bestScore = -Infinity
      for (const k of pool) {
        const d = table[k]
        let w = (d.w || 1) * (bias && bias[k] ? bias[k] : 1)
        const at = recent.lastIndexOf(k)
        if (at >= 0) w *= at >= recent.length - 2 ? 0.08 : 0.4
        const score = w * (0.35 + r())
        if (score > bestScore) {
          bestScore = score
          best = k
        }
      }
      return best
    }

    /** 这一段用哪一小套模板（统一感：同段落里反复用这几个） */
    function partPalette(seed, part, th, pool) {
      const r = rng(hash(seed, part + 1, 77))
      const take = (table, want, n, bias) => {
        const keys = (want && want.length ? want : Object.keys(table)).filter((k) => table[k] && !table[k].special)
        const out = []
        const recent = []
        for (let i = 0; i < n; i += 1) {
          const k = pick(r, keys, table, recent, bias)
          if (k && !out.includes(k)) out.push(k)
          recent.push(k)
        }
        return out.length ? out : keys.slice(0, n)
      }
      return {
        /** 一段里备 5 个版式 4 个入场：同段落认得出是一套，但不至于三句话用同一个样子 */
        bg: take(L.BGS || {}, pool.bg || th.bgs, 1)[0],
        trans: take(L.TRANS || {}, pool.trans || th.transes, 3),
        under: take(L.UNDERS || {}, pool.under || th.unders, 2),
        meta: take(L.METAS || {}, pool.meta || th.metas, 2),
        layout: take(L.LAYOUTS, pool.layout || th.layouts, 5),
        enter: take(L.ENTERS, pool.enter || th.enters, 4),
        exit: take(L.EXITS, pool.exit || th.exits, 2),
        hold: take(L.HOLDS, pool.hold || th.holds, 2),
        decor: take(L.DECORS, pool.decor || th.decors, 2),
        cam: take(L.CAMS, pool.cam || th.cams, 3)
      }
    }

    /**
     * lines → cuts。每个 cut：{ text, t, d, inDur, outDur, layout, enter, hold, exit, decor, params, seed, line, index, emph, hit }
     */
    L.plan = function plan(spec) {
      const th = L.THEMES[spec.theme] || L.THEMES.inkWhite
      const seed = spec.seed >>> 0
      const beats = Array.isArray(spec.beats) ? spec.beats : []
      const pool = spec.pool || {}
      const overlay = spec.background === 'transparent' || spec.background === 'green' || spec.background === 'black'
      const cuts = []
      const palettes = new Map()
      const palOf = (part) => {
        if (!palettes.has(part)) palettes.set(part, partPalette(seed, part, th, pool))
        return palettes.get(part)
      }
      const seen = new Map()
      const recent = { layout: [], enter: [], exit: [], hold: [], decor: [], cam: [], trans: [], under: [], meta: [] }
      /**
       * 提前量：字比歌声早 lead 秒出现。
       * 眼睛读一行字要一拍时间，字和声音同一帧出现，看起来就是「字慢了半拍」——
       * 所以每句整体往前挪 lead 秒、尾巴不动（显示时间变长 lead）；上一句的尾巴相应收住，退场动作不被切掉。
       * 这是整条链上唯一一处动时间的地方，改了要同步 I 段自检。
       */
      const lead = Math.max(0, Math.min(0.6, spec.lead === undefined ? 0.2 : Number(spec.lead) || 0))
      const lines = (spec.lines || [])
        .filter((l) => l && typeof l.t === 'number')
        .map((l) => Object.assign({}, l))
        .sort((a, b) => a.t - b.t)
      if (lead > 0) {
        lines.forEach((l, i) => {
          const prev = lines[i - 1]
          if (!l.interlude) {
            const floor = prev ? prev.t + 0.3 : 0
            const nt = Math.max(floor, l.t - lead)
            l.d += l.t - nt
            l.t = nt
          }
          if (prev) prev.d = Math.min(prev.d, Math.max(0.3, l.t - prev.t))
        })
      }
      const snap = (t, lo, hi) => {
        if (!beats.length) return t
        let best = t
        let bd = 0.1
        for (const b of beats) {
          const d = Math.abs(b - t)
          if (d < bd && b > lo && b < hi) {
            bd = d
            best = b
          }
        }
        return best
      }
      // 标题卡
      if (spec.title && lines.length && lines[0].t >= 1.6) {
        cuts.push({
          text: String(spec.title),
          note: String(spec.artist || ''),
          t: 0.25,
          d: Math.min(lines[0].t - 0.3, 3.6),
          inDur: 0.6,
          outDur: 0.5,
          layout: 'title',
          enter: 'focus',
          hold: 'breathe',
          exit: 'blurOut',
          decor: [],
          params: {},
          bg: palOf(lines[0] ? lines[0].part | 0 : 0).bg,
          seed: hash(seed, 999),
          line: -1,
          index: 0
        })
      }
      lines.forEach((ln, li) => {
        const text = String(ln.text || '')
        const part = ln.part | 0
        const pal = palOf(part)
        const r = rng(hash(seed, li + 1, 13))
        const lineSeed = hash(seed, li + 1, 29)
        // 间奏
        if (ln.interlude) {
          cuts.push({
            text: String(spec.title || ''),
            t: ln.t,
            d: ln.d,
            inDur: 0.5,
            outDur: 0.5,
            layout: 'interlude',
            enter: 'focus',
            hold: 'still',
            exit: 'blurOut',
            decor: [],
            params: {},
            bg: pal.bg,
            seed: lineSeed,
            line: li,
            index: cuts.length,
            part,
            interlude: true
          })
          return
        }
        if (!text) return
        // 这句切几镜：按时长和字数，一镜大约 1–2 秒
        const parts = L.chunks(text)
        const want = ln.cuts > 0 ? Math.min(6, ln.cuts | 0) : ln.hit ? 1 : clamp(Math.round(ln.d / (spec.dense ? 1.1 : 1.5)), 1, Math.min(4, parts.length))
        const groups = L.group(parts, Math.max(1, want)).map(join).filter(Boolean)
        const n = groups.length || 1
        // 时间：按字数分，切点吸拍
        const weights = groups.map((g) => vlen(g) + 1.6)
        const total = weights.reduce((a, b) => a + b, 0)
        const bounds = [ln.t]
        let acc = ln.t
        groups.forEach((g, k) => {
          acc += (ln.d * weights[k]) / total
          bounds.push(k === n - 1 ? ln.t + ln.d : acc)
        })
        for (let k = 1; k < bounds.length - 1; k += 1) bounds[k] = clamp(snap(bounds[k], bounds[k - 1] + 0.22, bounds[k + 1] - 0.22), bounds[k - 1] + 0.22, bounds[k + 1] - 0.22)
        // 副歌复用：同一句歌词第二次出现时，沿用第一次的模板
        const key = text.replace(/\s+/g, '')
        const before = seen.get(key)
        groups.forEach((g, k) => {
          const dur = bounds[k + 1] - bounds[k]
          const prevSpec = before && before[k] && before[k].text === g ? before[k] : null
          const nn = vlen(g)
          const fits = (key2) => {
            const d = L.LAYOUTS[key2]
            if (!d || d.special) return false
            if (d.fits && !d.fits(nn)) return false
            if (overlay && d.overlayOff) return false
            return true
          }
          const bias = {}
          // 强调 / 重拍的句子偏向有冲击力的版式；叠加层偏向字幕条和干净版式
          for (const k2 of Object.keys(L.LAYOUTS)) {
            const d = L.LAYOUTS[k2]
            if (ln.emph || ln.hit) bias[k2] = d.emph || 1
            if (overlay) bias[k2] = (bias[k2] || 1) * (d.overlay || 1)
          }
          let layoutKey = ln.layout && L.LAYOUTS[ln.layout] ? ln.layout : prevSpec ? prevSpec.layout : null
          if (!layoutKey || !fits(layoutKey)) {
            const keys = pal.layout.filter(fits)
            const all = Object.keys(L.LAYOUTS).filter(fits)
            layoutKey = pick(r, keys.length >= 2 ? keys : all, L.LAYOUTS, recent.layout, bias) || 'center'
          }
          const enterKey = ln.enter && L.ENTERS[ln.enter] ? ln.enter : prevSpec ? prevSpec.enter : pick(r, pal.enter, L.ENTERS, recent.enter, L.LAYOUTS[layoutKey].enterBias)
          const exitKey = ln.exit && L.EXITS[ln.exit] ? ln.exit : prevSpec ? prevSpec.exit : k === n - 1 ? pick(r, pal.exit, L.EXITS, recent.exit) : 'cut'
          const holdKey = ln.hold && L.HOLDS[ln.hold] ? ln.hold : prevSpec ? prevSpec.hold : pick(r, pal.hold, L.HOLDS, recent.hold)
          // 运镜：镜头越长越要动（1.6 秒以上一定给一个推 / 移），踩拍的句子给随拍缩放
          const camKey = ln.cam && L.CAMS[ln.cam] ? ln.cam : prevSpec ? prevSpec.cam : dur < 0.9 ? 'still' : ln.hit || ln.emph ? (r.chance(0.5) ? 'beatZoom' : 'push') : pick(r, pal.cam, L.CAMS, recent.cam)
          let decorKeys = Array.isArray(ln.decor) ? ln.decor.filter((d) => L.DECORS[d]) : prevSpec ? prevSpec.decor : null
          if (!decorKeys) {
            const want2 = r.chance(ln.emph ? 0.75 : 0.5) ? 1 : 0
            decorKeys = want2 ? [pick(r, pal.decor, L.DECORS, recent.decor)].filter(Boolean) : []
          }
          recent.layout.push(layoutKey)
          recent.enter.push(enterKey)
          recent.exit.push(exitKey)
          recent.hold.push(holdKey)
          recent.cam.push(camKey)
          if (decorKeys[0]) recent.decor.push(decorKeys[0])
          const LD = L.LAYOUTS[layoutKey]
          const cutSeed = hash(lineSeed, k, 17)
          /**
           * 垫底层 / 元数据层（构图的两根支柱，见扩展包四的说明）：
           * - 垫底：版式自己已经铺满画幅（满版字格、反白镂空、回声…）的不垫，会打架；叠加 / 合成模式不垫；
           *   垫上了就把主文字压小到 H*0.1~0.2，靠十倍字号差撑出层级 —— 这一点由版式读 env.under 自己处理。
           * - 元数据：便宜又几乎总是加分，所以给得很勤（叠加模式也给，只是不画画框层）。
           */
          const ur = rng(hash(cutSeed, 71))
          const underKey0 = ln.under !== undefined
            ? (L.UNDERS[ln.under] ? ln.under : null)
            : prevSpec ? prevSpec.under
              : LD.under === false || overlay ? null
                : ur.chance(LD.under === true ? 0.9 : 0.55) ? pick(ur, pal.under, L.UNDERS || {}, recent.under) : null
          // 「不垫」= 底下真的什么都没有。留着字符串会让版式以为垫了东西，把主文字压到 H*0.14 去让位。
          const underKey = underKey0 === 'none' ? null : underKey0
          const underP = underKey
            ? {
              x: ur.range(0.3, 0.7),
              y: ur.range(0.38, 0.62),
              outline: ur.chance(0.3),
              accent: ur.chance(0.22),
              left: ur.chance(0.5),
              top: ur.chance(0.4),
              right: ur.chance(0.5),
              bottom: ur.chance(0.5),
              vert: ur.chance(0.4),
              dir: ur.chance(0.5) ? 1 : -1,
              rows: ur.chance(0.5) ? 3 : 2,
              q: ur.range(1.38, 1.6),
              h: ur.range(0.24, 0.38)
            }
            : null
          const metaKey0 = ln.meta !== undefined
            ? (L.METAS[ln.meta] ? ln.meta : null)
            : prevSpec ? prevSpec.meta
              : LD.meta === false ? null
                : ur.chance(0.78) ? pick(ur, pal.meta, L.METAS || {}, recent.meta) : null
          const metaKey = metaKey0 === 'none' ? null : metaKey0
          if (underKey) recent.under.push(underKey)
          if (metaKey) recent.meta.push(metaKey)
          const params = LD.plan ? LD.plan(rng(cutSeed), { text: g, line: li, index: k, d: dur, emph: !!ln.emph, under: Boolean(underKey) }, th) : {}
          /**
           * 跟唱填色（卡拉OK）：整句先摆好、唱到哪个字填哪个字 —— 歌词 MV 最认得出来的一种处理。
           * 只给「整句一起出现」的镜头：一个字一个字蹦出来的入场再叠填色就看不清了，所以填色的镜头把入场换成整句出现。
           */
          const wholeEnter = Boolean(L.ENTERS[enterKey] && L.ENTERS[enterKey].whole)
          let fill = ln.fill === true ? 'accent' : null
          // 模型点名了入场就听它的：这种情况只在入场本来就是「整句一起出现」时才自动填色
          const mayAuto = ln.fill !== false && spec.fill !== false && !prevSpec && (!ln.enter || wholeEnter)
          if (!fill && mayAuto) {
            const fillable = LD.fill !== false && dur >= 0.85 && nn >= 3 && nn <= 16 && k === n - 1
            if (fillable && r.chance(LD.fill === true ? 0.9 : 0.34)) fill = r.chance(0.6) ? 'accent' : 'fg'
          }
          if (!fill && prevSpec && prevSpec.fill) fill = prevSpec.fill
          const enterKey2 = fill && !wholeEnter && !ln.enter ? (r.chance(0.5) ? 'focus' : 'cut') : enterKey
          const inDur = clamp(dur * (enterKey2 === 'type' ? 0.7 : 0.42), 0.12, enterKey2 === 'cut' ? 0.01 : 0.7)
          const outDur = exitKey === 'cut' ? 0.001 : clamp(dur * 0.3, 0.1, 0.55)
          cuts.push({
            text: g,
            note: ln.note || '',
            t: bounds[k],
            d: dur,
            lineAt: ln.t,
            inDur,
            outDur,
            layout: layoutKey,
            enter: enterKey2,
            hold: holdKey,
            exit: exitKey,
            cam: camKey,
            // 逐句点名的转场 / 字符衔接（这里不接，下面那轮随机就把它盖掉了）
            ...(ln.trans !== undefined && (ln.trans === null || L.TRANS[ln.trans]) ? { trans: ln.trans } : {}),
            ...(ln.morph === true ? { morph: true } : ln.morph === false ? { morph: null } : {}),
            decor: decorKeys,
            decorSeed: hash(cutSeed, 5),
            params,
            bg: pal.bg,
            ...(underKey ? { under: underKey, underP } : {}),
            ...(metaKey ? { meta: metaKey } : {}),
            ...(fill ? { fill } : {}),
            seed: cutSeed,
            line: li,
            index: cuts.length,
            part,
            emph: !!ln.emph,
            hit: !!ln.hit
          })
        })
        if (!before) seen.set(key, groups.map((g, k) => {
          const c = cuts[cuts.length - groups.length + k]
          return { text: g, layout: c.layout, enter: c.enter, exit: c.exit, hold: c.hold, cam: c.cam, decor: c.decor, fill: c.fill }
        }))
      })
      cuts.sort((a, b) => a.t - b.t)
      cuts.forEach((c, i) => (c.index = i))
      /**
       * 转场：换句 / 换段 / 重拍的那一下给个短动作（闪一下、色块扫过、整屏抖、墨点炸开）。
       * 每一镜都来就廉价了，所以句内的切镜只有一成几率给。
       */
      const tr = rng(hash(seed, 4242))
      cuts.forEach((c, i) => {
        if (i === 0 || c.interlude) return
        const prev = cuts[i - 1]
        const newLine = c.line !== prev.line
        const newPart = c.part !== prev.part || prev.interlude || prev.line === -1
        /**
         * 字符 morph：和上一镜共字、而且是紧接着切过来的，就让那些字滑过去而不是重新出现。
         * 句内分镜（「我还记得」→「黎明的颜色」这种）本来就常共字，这是最自然的衔接。
         * morph 和转场二选一 —— 两个一起上，画面会乱。
         */
        if (c.morph === undefined && !prev.interlude && prev.line >= 0 && c.line >= 0 && Math.abs(c.t - (prev.t + prev.d)) < 0.14) {
          const a = new Set([...String(prev.text || '').replace(/\s/g, '')])
          let share = 0
          for (const ch of [...String(c.text || '').replace(/\s/g, '')]) if (a.has(ch)) share += 1
          if (!newLine) {
            // 同一句的下一镜：按位置对（第 i 个字滑到第 i 个字的新位置），整句像在原地重排
            if (tr.chance(0.7)) c.morph = 'pos'
          } else if (share >= 1 && tr.chance(newPart ? 0.35 : 0.6)) {
            // 换句但有重复的字（副歌、重复的词）：只把那几个字滑过去
            c.morph = true
          }
          if (c.morph) {
            c.morphD = clamp(Math.min(0.45, c.d * 0.4), 0.18, 0.45)
            c.trans = null
          }
        }
        if (c.trans === undefined) {
          /**
         * transRate：主题自己说「我多数时候硬切」。图文黑白那套参考的片子，真切点全是硬切，
         * 转场一套上去就不像了 —— 那套主题给 0.3，其余主题不写 = 1（原来的节奏）。
         */
          const chance = (newPart ? 0.95 : c.hit ? 0.8 : c.emph ? 0.5 : newLine ? 0.34 : 0.12) * (th.transRate === undefined ? 1 : th.transRate)
          if (!tr.chance(chance)) return
          const pal = palOf(c.part | 0)
          c.trans = pick(tr, pal.trans && pal.trans.length ? pal.trans : Object.keys(L.TRANS || {}), L.TRANS || {}, recent.trans) || null
          if (c.trans) recent.trans.push(c.trans)
        }
        if (c.trans) c.transD = clamp(Math.min(0.3, c.d * 0.35), 0.1, 0.3)
      })
      const duration = spec.duration || (cuts.length ? cuts[cuts.length - 1].t + cuts[cuts.length - 1].d : 1)
      return { theme: spec.theme, themeName: th.name, cuts, duration, beats, overlay, lead }
    }

    /* =========================================================================
     * 渲染：一帧画一次。只认时间。
     * ======================================================================= */
    const cutAt = (plan, t) => {
      for (let i = plan.cuts.length - 1; i >= 0; i -= 1) {
        const c = plan.cuts[i]
        if (t >= c.t - 1e-6 && t < c.t + c.d) return c
      }
      return null
    }

    L.mount = function mount(params) {
      const P = params || {}
      const cfg = (window.MG && MG.config) || { width: 1920, height: 1080, fps: 30, duration: 5 }
      const W = Math.max(2, Math.round(cfg.width))
      const H = Math.max(2, Math.round(cfg.height))
      const themeKey = L.resolveTheme(P.theme) || (P.theme && L.THEMES[P.theme] ? P.theme : null) || 'inkWhite'
      const th = L.THEMES[themeKey]
      const transparent = P.background === 'transparent'
      const keyBg = P.background === 'green' ? '#00FF00' : P.background === 'black' ? '#000000' : null
      const seed = (Number(P.seed) || 20260927) >>> 0
      const koma = P.koma === 0 ? 0 : P.koma === 8 ? 8 : 12
      const spec = Object.assign({}, P, { theme: themeKey, seed, duration: cfg.duration })
      const plan = L.plan(spec)
      const energy = Array.isArray(P.energy) ? P.energy : null
      const energyRate = P.energyRate || 50
      /** 画框层：hud:false 关掉（叠加 / 合成模式本来就不画） */
      const hud =
        P.hud === false
          ? null
          : { title: String(P.title || P.artist || ''), lines: (P.lines || []).filter((l) => l && l.text).length }

      const cv = document.createElement('canvas')
      cv.width = W
      cv.height = H
      cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block'
      document.body.appendChild(cv)
      /**
       * ctx / curCv 是「当前画到哪里」—— 平时就是上屏的画布，
       * 做 A/B 两帧合成转场时会临时指到离屏画布上（见 into()）。
       * 所以下面所有绘制都用 ctx / curCv，不要直写 cv。
       */
      const ctxMain = cv.getContext('2d')
      let ctx = ctxMain
      let curCv = cv
      /** 把一段绘制重定向到离屏画布 */
      function into(buf, fn) {
        const a = ctx
        const b = curCv
        ctx = buf.ctx
        curCv = buf.cv
        try {
          fn()
        } finally {
          ctx = a
          curCv = b
        }
      }
      const mkBuf = () => {
        const c = document.createElement('canvas')
        c.width = W
        c.height = H
        return { cv: c, ctx: c.getContext('2d') }
      }
      let bufA = null
      let bufB = null
      let bufAIdx = -1
      // 颗粒 / 纸纹只做一次（时间无关的质感，逐帧一样）
      let tex = null
      const texture = () => {
        if (tex || !(th.grain || th.paper)) return tex
        const s = 256
        const c = document.createElement('canvas')
        c.width = s
        c.height = s
        const x = c.getContext('2d')
        const img = x.createImageData(s, s)
        for (let i = 0; i < img.data.length; i += 4) {
          const v = 128 + (U.rnd(seed, i, 1) - 0.5) * 255
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v
          img.data[i + 3] = 255
        }
        x.putImageData(img, 0, 0)
        if (th.paper) {
          x.strokeStyle = 'rgba(120,110,95,0.10)'
          x.lineWidth = 0.7
          for (let i = 0; i < 260; i += 1) {
            const X = U.rnd(seed, i, 7) * s
            const Y = U.rnd(seed, i, 8) * s
            const a = U.rnd(seed, i, 9) * Math.PI * 2
            const len = 4 + U.rnd(seed, i, 10) * 12
            x.beginPath()
            x.moveTo(X, Y)
            x.lineTo(X + Math.cos(a) * len, Y + Math.sin(a) * len)
            x.stroke()
          }
        }
        tex = c
        return tex
      }

      /**
       * 画一个字。
       * c 里除了位置 / 变形，还认这几样：
       *   clipY / clipX [0,1] 区间遮罩（擦出、笔画感）
       *   fillP + fillCol 从左往右填色（卡拉OK 跟唱）
       *   rgb 红青色差（故障感）、trail 沿运动方向的残影（甩动 / 飞入）
       *   outline 空心→实心、edge 描边加粗、glow 发光、shadow 投影
       */
      function glyph(c, col0, th2) {
        let col = col0
        const a = U.clamp01(c.alpha)
        if (a <= 0.004 || !c.ch || /\s/.test(c.ch)) return
        // 残影：沿着运动方向拖几个淡影（只在字真的在动的时候）
        if (c.trail > 0.02 && (Math.abs(c.dx) > 0.6 || Math.abs(c.dy) > 0.6)) {
          for (let k = 3; k >= 1; k -= 1) {
            const q = k / 4
            glyph(
              Object.assign({}, c, {
                trail: 0,
                rgb: 0,
                dx: c.dx * (1 + q * 1.5),
                dy: c.dy * (1 + q * 1.5),
                alpha: a * c.trail * (1 - q) * 0.55,
                blur: (c.blur || 0) + 1.5
              }),
              col,
              th2
            )
          }
        }
        // 色差：红青各错开一点（闪一下就收，别一直开着）
        if (c.rgb > 0.02) {
          const o = c.size * 0.05 * c.rgb
          const alt = Object.assign({}, c, { rgb: 0, trail: 0, alpha: a * 0.5 })
          glyph(Object.assign({}, alt, { dx: c.dx - o, color: '#ff2f4d' }), col, th2)
          glyph(Object.assign({}, alt, { dx: c.dx + o, color: '#2fe6ff' }), col, th2)
        }
        // 这个字自己点了颜色就用它的（拼贴字、强调字）
        if (c.color) col = c.color
        ctx.save()
        ctx.translate(c.x + c.dx, c.y + c.dy)
        if (c.rot) ctx.rotate((c.rot * Math.PI) / 180)
        if (c.skew) ctx.transform(1, 0, c.skew, 1, 0, 0)
        ctx.scale(c.sx, c.sy)
        if (c.clipY) {
          const h = c.size * 1.3
          ctx.beginPath()
          ctx.rect(-c.size * 0.9, c.clipY[0] * h, c.size * 1.8, (c.clipY[1] - c.clipY[0]) * h)
          ctx.clip()
        }
        if (c.clipX) {
          const w = c.size * 1.8
          ctx.beginPath()
          ctx.rect(-c.size * 0.9 + c.clipX[0] * w, -c.size, (c.clipX[1] - c.clipX[0]) * w, c.size * 2)
          ctx.clip()
        }
        ctx.font = `${c.size.toFixed(2)}px ${c.font}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        if (c.blur > 0.3) ctx.filter = `blur(${Math.min(40, c.blur).toFixed(1)}px)`
        /**
         * 按件画：把这个字的每个偏旁 / 笔画单独变换。
         * 做法是「clip 到那一件的矩形 + 用原字号把整字画一遍」—— 矢量清晰，不是贴图。
         * 分解集合 / 爆散 / 散落这几种动作走这条路。
         */
        if (c.parts && c.pieceFn) {
          const pad = c.size * 0.012
          for (let pi = 0; pi < c.parts.length; pi += 1) {
            const pr = c.parts[pi]
            let tr = null
            try {
              tr = c.pieceFn(pi, c.parts.length, pr) || null
            } catch (e) {
              tr = null
            }
            if (!tr || tr.hide) continue
            const pcx = ((pr.x0 + pr.x1) / 2) * c.size
            const pcy = ((pr.y0 + pr.y1) / 2) * c.size
            ctx.save()
            ctx.translate(pcx + (tr.dx || 0), pcy + (tr.dy || 0))
            if (tr.rot) ctx.rotate((tr.rot * Math.PI) / 180)
            const ps = tr.s === undefined ? 1 : tr.s
            ctx.scale(ps * (tr.sx || 1), ps * (tr.sy || 1))
            ctx.translate(-pcx, -pcy)
            ctx.beginPath()
            ctx.rect(pr.x0 * c.size - pad, pr.y0 * c.size - pad, (pr.x1 - pr.x0) * c.size + pad * 2, (pr.y1 - pr.y0) * c.size + pad * 2)
            ctx.clip()
            ctx.globalAlpha = a * (tr.a === undefined ? 1 : U.clamp01(tr.a))
            if (c.outline > 0.5) {
              ctx.strokeStyle = U.rgba(col, 1)
              ctx.lineWidth = Math.max(1, c.size * 0.028)
              ctx.strokeText(c.ch, 0, 0)
            } else {
              ctx.fillStyle = U.rgba(col, 1)
              ctx.fillText(c.ch, 0, 0)
            }
            ctx.restore()
          }
          ctx.restore()
          return
        }
        const glow = (c.glow || 0) + (th2.glow || 0) * (c.role === 'main' ? 1 : 0.4)
        if (glow > 0.05) {
          ctx.shadowColor = U.rgba(col, Math.min(1, 0.5 * glow) * a)
          ctx.shadowBlur = c.size * 0.22 * Math.min(2.5, glow)
        }
        if (c.shadow) {
          ctx.shadowColor = `rgba(0,0,0,${0.45 * a})`
          ctx.shadowBlur = c.size * 0.1
          ctx.shadowOffsetY = c.size * 0.02
        }
        if (c.outline > 0.02) {
          ctx.strokeStyle = U.rgba(col, a)
          ctx.lineWidth = Math.max(1, c.size * 0.028 * (1 + (c.edge || 0)))
          ctx.strokeText(c.ch, 0, 0)
          if (c.outline < 0.99) {
            ctx.save()
            ctx.beginPath()
            ctx.rect(-c.size, c.size * 0.65 - c.size * 1.3 * c.outline, c.size * 2, c.size * 1.3 * c.outline)
            ctx.clip()
            ctx.fillStyle = U.rgba(col, a)
            ctx.fillText(c.ch, 0, 0)
            ctx.restore()
          }
        } else {
          ctx.fillStyle = U.rgba(col, a)
          ctx.fillText(c.ch, 0, 0)
          if (c.edge > 0.02) {
            ctx.strokeStyle = U.rgba(col, a * 0.8)
            ctx.lineWidth = c.size * 0.012 * c.edge
            ctx.strokeText(c.ch, 0, 0)
          }
        }
        // 跟唱填色：这个字唱到哪，颜色就填到哪（卡拉OK）
        if (c.fillP > 0.002 && c.fillCol) {
          const w = U.adv(c.font, c.ch) * c.size
          ctx.save()
          ctx.beginPath()
          ctx.rect(-w * 0.56, -c.size, w * 1.12 * U.clamp01(c.fillP), c.size * 2)
          ctx.clip()
          ctx.fillStyle = U.rgba(c.fillCol, a)
          ctx.fillText(c.ch, 0, 0)
          ctx.restore()
        }
        ctx.restore()
      }

      // 版式自己画线 / 小字时用的几个帮手
      const helpers = {
        rule(c2, x, y, w, a, col) {
          c2.save()
          c2.strokeStyle = U.rgba(col || th.line, a)
          c2.lineWidth = Math.max(1, Math.min(W, H) * 0.0016 * (th.rule || 1))
          c2.beginPath()
          c2.moveTo(x, y)
          c2.lineTo(x + w, y)
          c2.stroke()
          c2.restore()
        },
        vrule(c2, x, cy, h, a, col) {
          c2.save()
          c2.strokeStyle = U.rgba(col || th.line, a)
          c2.lineWidth = Math.max(1, Math.min(W, H) * 0.0016 * (th.rule || 1))
          c2.beginPath()
          c2.moveTo(x, cy - h / 2)
          c2.lineTo(x, cy + h / 2)
          c2.stroke()
          c2.restore()
        },
        label(c2, text, x, y, a, align) {
          const s = Math.min(W, H) * 0.019
          c2.save()
          c2.font = `${s}px ${th.fonts.note}`
          c2.fillStyle = U.rgba(th.sub, a)
          c2.textAlign = align || 'left'
          c2.textBaseline = 'middle'
          c2.letterSpacing = `${s * 0.16}px`
          c2.fillText(text, x, y)
          c2.restore()
        }
      }

      /**
       * 中间要留给人物（avoidCenter）：把这一镜整体挪到上下（竖屏，默认）或左右（横屏）的安全带里。
       * 挪的是整个镜头（字、装饰、版式自己的线一起），所以画面不会散；
       * 块太大装不进安全带时就尽量贴边，不硬缩字。往哪边挪先看版式自己的意图（本来偏上就往上），
       * 正好压在中线上的按种子定，同一个种子每次一样。
       */
      function zoneShift(box, cut) {
        if (!P.avoidCenter || !box) return null
        const lr = P.centerDir === 'lr' || (P.centerDir !== 'tb' && W > H)
        const r = U.rng(U.hash(cut.seed >>> 0, 61))
        if (lr) {
          const keep = W * 0.33
          const left = box.cx < W / 2 - 1 ? true : box.cx > W / 2 + 1 ? false : r.chance(0.5)
          return {
            x: left ? Math.max(keep - box.x1, W * 0.03 - box.x0) : Math.min(W - keep - box.x0, W * 0.97 - box.x1),
            y: 0
          }
        }
        const keep = H * 0.34
        const up = box.cy < H / 2 - 1 ? true : box.cy > H / 2 + 1 ? false : r.chance(0.5)
        return {
          x: 0,
          y: up ? Math.max(keep - box.y1, H * 0.035 - box.y0) : Math.min(H - keep - box.y0, H * 0.965 - box.y1)
        }
      }

      /**
       * 某一镜的字落在哪（按镜头号缓存）。
       * 字符 morph 要知道「同一个字上一镜在什么位置、多大」，才能从那儿滑过来。
       * 这里重新跑一遍那一镜的版式（取它停留期的状态），所以随便跳到任何时间点都算得出来 ——
       * 不能靠「上一帧记下来」，预览是乱序抽帧的。
       */
      const geomCache = new Map()
      function geomOf(idx) {
        if (geomCache.has(idx)) return geomCache.get(idx)
        let out = null
        const c0 = plan.cuts[idx]
        if (c0 && !c0.interlude && c0.line >= 0) {
          const LD0 = L.LAYOUTS[c0.layout] || L.LAYOUTS.center
          const noop = () => { }
          const env0 = {
            ctx,
            W,
            H,
            th,
            cut: c0,
            text: c0.text,
            P: c0.params || {},
            under: Boolean(c0.under),
            lt: Math.min(c0.d * 0.5, (c0.inDur || 0.3) + 0.15),
            ltb: c0.t + Math.min(c0.d * 0.5, 0.5),
            t: c0.t,
            pIn: 1,
            pOut: 0,
            beatPulse: 0,
            energy: 0,
            step: 0,
            rule: noop,
            vrule: noop,
            label: noop
          }
          try {
            const built0 = LD0.build(env0)
            const list = []
            for (const b of built0.blocks || []) {
              if (b.role !== 'main') continue
              for (const g0 of b.chars) list.push({ ch: g0.ch, x: b.x + g0.x, y: b.y + g0.y, size: g0.size, rot: g0.rot || 0 })
            }
            out = list.length ? list : null
          } catch (e) {
            out = null
          }
        }
        if (geomCache.size > 10) geomCache.clear()
        geomCache.set(idx, out)
        return out
      }

      /** 离最近的拍点多近（0..1，刚踩上是 1，0.3 秒后归零） */
      function beatPulseAt(t) {
        let v = 0
        for (const b of plan.beats) {
          if (b > t + 0.05) break
          const d = t - b
          if (d >= 0 && d < 0.3) v = Math.max(v, 1 - d / 0.3)
        }
        return v
      }
      /** 这一刻歌有多响（0..1；没分析过歌就按拍点脉冲当响度，背景层照样会跳） */
      function energyAt(t) {
        if (!energy) return 0
        return energy[clamp(Math.floor(t * energyRate), 0, energy.length - 1)] || 0
      }

      /**
       * 一帧完整画面（底 → 背景 → 垫底 → 字 → 装饰 → 标注 → 画框 → 后处理）。
       * 画到当前目标 ctx 上，所以既能直接上屏，也能被 into() 重定向到离屏画布 ——
       * A/B 两帧合成转场就是靠这个把「上一镜的最后一帧」和「这一镜的当前帧」都渲出来再合。
       */
      function paintFrame(t) {
        const dur = Math.max(0.001, plan.duration)
        const stepDur = koma > 0 ? 1 / koma : 1 / Math.max(1, cfg.fps)
        const tq = Math.floor(clamp(t, 0, dur) / stepDur + 1e-6) * stepDur
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1
        ctx.filter = 'none'
        ctx.globalCompositeOperation = 'source-over'
        ctx.clearRect(0, 0, W, H)
        const cut = cutAt(plan, tq)
        // 底色：同一句里按段落轻微换一档底色（alt）
        if (!transparent) {
          ctx.fillStyle = keyBg || (cut && cut.part % 2 && th.alt ? th.alt : th.bg)
          ctx.fillRect(0, 0, W, H)
        }
        /**
         * 背景层：整支片子最怕的就是「字在动、画面是一张死底」。
         * 这一层按段落换一套（渐变流光 / 巨字残影 / 声波 / 光束…），一直在走，和歌词无关。
         * 叠加层和绿幕 / 黑底是要抠出来的，背景层不画（会被抠掉或糊在主体上）。
         */
        if (!transparent && !keyBg && cut) {
          const BD = L.BGS && L.BGS[cut.bg]
          if (BD && BD.draw) {
            try {
              ctx.save()
              BD.draw({ ctx, W, H, th, t: tq, seed, cut, beatPulse: beatPulseAt(tq), energy: energyAt(tq), U, L })
              ctx.restore()
            } catch (e) {
              ctx.restore()
            }
          }
        }
        if (!cut) {
          paintTexture()
          return
        }
        const lt = tq - cut.t
        const pIn = clamp01(lt / Math.max(0.001, cut.inDur))
        const pOut = clamp01((lt - (cut.d - cut.outDur)) / Math.max(0.001, cut.outDur))
        const en = L.ENTERS[cut.enter] || L.ENTERS.cut
        const ex = L.EXITS[cut.exit] || L.EXITS.cut
        const ho = L.HOLDS[cut.hold] || L.HOLDS.still
        const beatPulse = beatPulseAt(tq)
        const eng = energyAt(tq)
        const env = {
          ctx,
          W,
          H,
          th,
          cut,
          text: cut.text,
          P: cut.params || {},
          /** 这一镜下面垫了巨字：版式要把主文字压小、让到一侧，靠字号差撑层级 */
          under: Boolean(cut.under),
          lt,
          ltb: tq,
          t: tq,
          pIn,
          pOut,
          beatPulse,
          energy: eng,
          step: Math.floor(tq * 24),
          rule: helpers.rule,
          vrule: helpers.vrule,
          label: helpers.label
        }
        /**
         * 运镜：字和装饰一起缓慢移动 —— 一个镜头停两秒不动就是死图。
         * 重拍（hit）再叠一下冲击：那一瞬放大一点再回去。
         */
        const CD = L.CAMS[cut.cam] || L.CAMS.still
        let camv = {}
        try {
          camv = (CD.get && CD.get(env)) || {}
        } catch (e) {
          camv = {}
        }
        let cs = camv.s || 1
        if (cut.hit) cs *= 1 + 0.05 * (1 - E.out(clamp01(lt / 0.32)))
        /**
         * 转场：切镜头那一下给一个短动作（0.12–0.3 秒）。
         * pre 改整屏的推 / 移 / 抖 / 转，draw 画压在最上面的闪白、色块、墨点。
         * 只在换句 / 换段 / 重拍的镜头上给 —— 每一镜都闪就廉价了。
         */
        // 两帧合成型的转场（mix）在外层 draw() 里做，这里不再叠一遍
        const TD0 = cut.trans && L.TRANS ? L.TRANS[cut.trans] : null
        const TD = TD0 && TD0.mix ? null : TD0
        const tp = TD ? clamp01(lt / Math.max(0.04, cut.transD || 0.2)) : 1
        let pre = null
        if (TD && tp < 1 && TD.pre) {
          try {
            pre = TD.pre({ W, H, p: tp, cut, th, U, E }) || null
          } catch (e) {
            pre = null
          }
        }
        if (pre) {
          cs *= pre.s || 1
          camv = Object.assign({}, camv, { x: (camv.x || 0) + (pre.x || 0), y: (camv.y || 0) + (pre.y || 0), rot: (camv.rot || 0) + (pre.rot || 0) })
        }
        ctx.save()
        ctx.translate(W / 2 + (camv.x || 0) * W, H / 2 + (camv.y || 0) * H)
        if (camv.rot) ctx.rotate((camv.rot * Math.PI) / 180)
        ctx.scale(cs, cs)
        ctx.translate(-W / 2, -H / 2)
        /**
         * 垫底层：和底色只差一成几对比度的超大字（或巨大数字、重复行墙），出血裁切。
         * 这是画面「不空」最管用的一招 —— 同一句歌词画两遍，一遍巨大垫底、一遍小而清楚，
         * 最大最小字号差十倍以上，层级一下就出来了。铺满画幅的版式不垫（会打架）。
         */
        if (cut.under && !transparent && !keyBg && L.UNDERS && L.UNDERS[cut.under]) {
          try {
            ctx.save()
            L.UNDERS[cut.under].draw({ ctx, W, H, th, cut, t: tq, lt, pIn, pOut, beatPulse, U, E, L, P: cut.underP || {} })
            ctx.restore()
          } catch (e) {
            ctx.restore()
          }
        }
        const LD = L.LAYOUTS[cut.layout] || L.LAYOUTS.center
        let built
        try {
          built = LD.build(env)
        } catch (e) {
          if (window.MG && MG.warn) MG.warn(`歌词版式「${cut.layout}」画不出来：${e && e.message}`)
          built = L.LAYOUTS.center.build(Object.assign({}, env, { P: {} }))
        }
        const blocks = built.blocks || []
        // 主块的包围盒（装饰和版式自己的线都按它定位）
        let box = null
        for (const b of blocks) {
          if (b.role !== 'main') continue
          const x0 = b.x - b.w / 2
          const x1 = b.x + b.w / 2
          const y0 = b.y - b.h / 2
          const y1 = b.y + b.h / 2
          box = box
            ? { x0: Math.min(box.x0, x0), x1: Math.max(box.x1, x1), y0: Math.min(box.y0, y0), y1: Math.max(box.y1, y1) }
            : { x0, x1, y0, y1 }
        }
        if (box) {
          box.cx = (box.x0 + box.x1) / 2
          box.cy = (box.y0 + box.y1) / 2
          box.w = box.x1 - box.x0
          box.h = box.y1 - box.y0
        }
        /**
         * 整镜平移：① 中间留给人物（avoidCenter）② 兜底把字块挪回画幅内（留一点边）。
         * 挪的是画布，所以字、装饰、版式自己的线一起走，不会散。
         * 铺满画幅的版式（满版字格 / 流动横幅）本来就该出血，不挪。
         */
        if (box && !LD.overlayOff) {
          const zs = zoneShift(box, cut) || { x: 0, y: 0 }
          const m = Math.min(W, H) * 0.035
          const x0 = box.x0 + zs.x
          const x1 = box.x1 + zs.x
          const y0 = box.y0 + zs.y
          const y1 = box.y1 + zs.y
          if (box.w < W - m * 2) zs.x += x0 < m ? m - x0 : x1 > W - m ? W - m - x1 : 0
          if (box.h < H - m * 2) zs.y += y0 < m ? m - y0 : y1 > H - m ? H - m - y1 : 0
          if (zs.x || zs.y) ctx.translate(zs.x, zs.y)
        }
        if (built.paint) {
          try {
            built.paint(ctx, 'under', box)
          } catch (e) {
            /* 装饰画不出来不影响字 */
          }
        }
        for (const key of cut.decor || []) {
          const D = L.DECORS[key]
          if (!D || !D.draw || !box) continue
          try {
            D.draw(env, box, { v: cut.decorSeed % 4, seed: cut.decorSeed }, 'under')
          } catch (e) {
            /* 同上 */
          }
        }
        // 字
        const holdAmt = clamp01(Math.min(pIn, 1 - pOut) * 1.4)
        /**
         * 字符 morph：上一镜里出现过的同一个字，从它原来的位置 / 字号滑到新位置，
         * 不走入场动画 —— 换镜头时字是「挪过去」的，不是「消失再出现」。
         * 上一镜剩下的字（这一镜没有的）原地下沉、纵向拉长、模糊掉，像融掉。
         */
        const morphD = cut.morph ? cut.morphD || 0.4 : 0
        const morphP = morphD ? E.outQ(clamp01(lt / morphD)) : 1
        const morphBy = new Map()
        let morphLeft = null
        if (morphD && lt < morphD) {
          const old = geomOf(cut.index - 1)
          if (old && old.length) {
            const used = new Array(old.length).fill(false)
            const waiting = []
            // 先按「同一个字」配对（副歌、重复的词）
            for (const b of blocks) {
              if (b.role !== 'main') continue
              for (const g of b.chars) {
                let hit = -1
                for (let i = 0; i < old.length; i += 1) {
                  if (!used[i] && old[i].ch === g.ch) {
                    hit = i
                    break
                  }
                }
                if (hit >= 0) {
                  used[hit] = true
                  morphBy.set(g, old[hit])
                } else waiting.push(g)
              }
            }
            // 同一句的下一镜（morph='pos'）：剩下的字按顺序配，整句像在原地重排
            if (cut.morph === 'pos') {
              let j = 0
              for (const g of waiting) {
                while (j < old.length && used[j]) j += 1
                if (j >= old.length) break
                used[j] = true
                morphBy.set(g, old[j])
                j += 1
              }
            }
            morphLeft = old.filter((_, i) => !used[i])
          }
        }
        /**
         * 画一遍所有字块。
         * 同一组字会画三遍：先两道「色差残影」（整体错开几像素、换成 ghostB / ghostA 色、压低透明度），
         * 最后一遍才是正主。这是文字 PV 看起来「做过设计」最便宜的一招 —— 一个字形干三份活。
         * pass = { col, dx, dy, a }，不给就是正主那一遍。
         */
        const paintBlocks = (pass) => {
          for (const b of blocks) {
            const n = b.chars.length
            let col = b.color || (b.role === 'note' ? th.sub : b.role === 'sub' ? th.sub : th.fg)
            // 跟唱：还没唱到的字先压淡（底色方向混 60%），唱到了再填实
            if (cut.fill && b.role === 'main' && !b.color) col = U.mix(th.fg, th.bg, 0.6)
            if (pass) {
              if (b.role === 'note' || b.role === 'sub' || b.ghost === false) continue
              col = pass.col
            }
            const font = b.role === 'main' ? (b.font || null) : null
            for (const g of b.chars) {
              const c = {
                ch: g.ch,
                x: b.x + g.x,
                y: b.y + g.y,
                /** 相对块心的偏移：从中心展开 / 向中心收拢这类动作要用 */
                ox: g.x,
                oy: g.y,
                size: g.size,
                font: font || (b.role === 'note' ? th.fonts.note : b.role === 'sub' ? th.fonts.body : L.LAYOUTS[cut.layout] && b.role === 'ghost' ? th.fonts.display : th.fonts.display),
                dx: 0,
                dy: 0,
                sx: 1,
                sy: b.flipY ? -1 : 1,
                rot: g.rot || 0,
                /** 版式可以给单个字点颜色（拼贴字、句中强调） */
                color: g.color || undefined,
                skew: b.skew ? Math.tan((-b.skew * Math.PI) / 180) : 0,
                alpha: (b.alphaK !== undefined ? b.alphaK : 1) * (b.role === 'note' ? 0.9 : 1),
                blur: 0,
                outline: b.outline ? 1 : 0,
                glow: 0,
                edge: 0,
                rgb: 0,
                trail: 0,
                shadow: b.shadow,
                role: b.role,
                i: g.i,
                n,
                k: n > 1 ? g.i / (n - 1) : 0
              }
              // 分行 / 分块的错峰：第二行晚一点
              if (b.stagRow) c.k = clamp01(c.k * 0.5 + b.stagRow * 0.35)
              // 同一个字上一镜就在画面上：从那儿滑过来，不再走入场
              const mf = b.role === 'main' ? morphBy.get(g) : null
              if (mf) {
                c.x = U.lerp(mf.x, c.x, morphP)
                c.y = U.lerp(mf.y, c.y, morphP)
                c.size = U.lerp(mf.size, c.size, morphP)
                c.rot = U.lerp(mf.rot, c.rot, morphP)
              }
              const isMain = b.role === 'main' || b.role === 'ghost'
              if (isMain) {
                if (pIn < 1 && !mf) en.apply(env, c, pIn)
                if (holdAmt > 0.01 && ho.apply) ho.apply(env, c, holdAmt)
                if (pOut > 0) ex.apply(env, c, pOut)
                /**
                 * 跟唱填色（卡拉OK）：整句先用次要色摆好，唱到哪个字就把那个字填成主色。
                 * 一个字分到 cut.d / 字数 的时间，和「打字」不一样 —— 字一直都在，只是颜色跟着唱。
                 */
                if (cut.fill && b.role === 'main') {
                  const span = cut.d / Math.max(1, n)
                  c.fillP = clamp01((lt - cut.inDur * 0.45) / Math.max(0.08, span) - g.i)
                  c.fillCol = cut.fill === 'accent' ? th.accent : th.fg
                }
              } else if (b.cloudAt !== undefined) {
                // 词云的词块：按离中心的远近依次弹出来
                const q = E.back(clamp01((lt - b.cloudAt) / 0.5), 1.7)
                c.alpha *= clamp01((lt - b.cloudAt) / 0.22) * (1 - E.in(pOut))
                c.sx *= q
                c.sy *= q
              } else {
                // 次要文字：统一淡入淡出，不跟着主歌词做花活
                c.alpha *= E.out(clamp01(lt / 0.45)) * (1 - E.in(pOut))
              }
              if (pass) {
                c.dx += pass.dx
                c.dy += pass.dy
                c.alpha *= pass.a
                c.color = undefined
                c.fillP = 0
                c.glow = 0
                c.rgb = 0
                c.trail = 0
              }
              glyph(c, col, th)
            }
          }
        }
        /**
         * 色差残影：幅度跟着主题的发光感 × 踩拍 × 重拍走 —— 安静的句子几乎看不出来，
         * 爆点上很明显。暗底主题用加亮合成，浅底主题用正片叠底（不然残影把纸面洗白）。
         */
        const chroma = clamp((th.glow === undefined ? 0.25 : th.glow) * (0.35 + beatPulse * 0.5 + (cut.hit ? 0.5 : 0) + (cut.emph ? 0.2 : 0)), 0, 0.5)
        if (chroma > 0.06 && !transparent && !keyBg) {
          const u = (H / 1080) * 8 * chroma
          const prevOp = ctx.globalCompositeOperation
          ctx.globalCompositeOperation = th.dark === false ? 'multiply' : 'lighter'
          paintBlocks({ col: th.ghostB, dx: -1.1 * u, dy: -0.42 * u, a: 0.45 })
          paintBlocks({ col: th.ghostA, dx: 1.05 * u, dy: 0.62 * u, a: 0.45 })
          ctx.globalCompositeOperation = prevOp
        }
        // 上一镜剩下的字：原地下沉 + 纵向拉长 + 模糊，融掉（画在新字下面）
        if (morphLeft && morphLeft.length) {
          const mp = E.inOut(clamp01(lt / morphD))
          const col = U.mix(th.fg, th.bg, 0.3)
          for (const o of morphLeft) {
            glyph(
              {
                ch: o.ch,
                x: o.x,
                y: o.y,
                ox: 0,
                oy: 0,
                size: o.size,
                font: th.fonts.display,
                dx: 0,
                dy: mp * o.size * 0.45,
                sx: 1,
                sy: 1 + mp * 0.6,
                rot: o.rot,
                alpha: (1 - mp) * 0.8,
                blur: mp * o.size * 0.14,
                outline: 0,
                glow: 0,
                edge: 0,
                rgb: 0,
                trail: 0,
                role: 'main',
                i: 0,
                n: 1,
                k: 0
              },
              col,
              th
            )
          }
        }
        paintBlocks(null)
        /**
         * 元数据层：等宽小字（行号 / 时间码 / 字数 / BPM / 注释）+ 一条从 0 长到满的细线。
         * 人家几乎每个版式都带这一层 —— 它把主文字锁在一条轴线上，一帧立刻像「排过版」而不是「打了行字」。
         */
        if (cut.meta && box && L.METAS && L.METAS[cut.meta]) {
          try {
            ctx.save()
            L.METAS[cut.meta].draw({ ctx, W, H, th, cut, box, t: tq, lt, pIn, pOut, beatPulse, U, E, L, plan, P: cut.metaP || {} })
            ctx.restore()
          } catch (e) {
            ctx.restore()
          }
        }
        for (const key of cut.decor || []) {
          const D = L.DECORS[key]
          if (!D || !D.draw || !box) continue
          try {
            D.draw(env, box, { v: cut.decorSeed % 4, seed: cut.decorSeed }, 'over')
          } catch (e) {
            /* 同上 */
          }
        }
        if (built.paint) {
          try {
            built.paint(ctx, 'over', box)
          } catch (e2) {
            /* 同上 */
          }
        }
        ctx.restore()
        // 转场的叠加层画在最上面（闪白 / 色块 / 墨点），不受运镜影响
        if (TD && tp < 1 && TD.draw) {
          try {
            ctx.save()
            TD.draw({ ctx, W, H, th, p: tp, cut, seed, U, E, L })
            ctx.restore()
          } catch (e) {
            ctx.restore()
          }
        }
        /**
         * 画框层（HUD）：四角 L 形标记、片名、闪烁的 REC 点、时间码、第几句 / 共几句、底部进度条。
         * 这一层和歌词无关、整支片子一直在，是「文字 PV」最认得出来的框架感。叠加 / 合成模式不画。
         */
        // 版式自带画框（海报、字幕带）的镜头不再叠一层 HUD，不然两套框架打架
        if (hud && !transparent && !keyBg && LD.hud !== false) paintHud(tq, cut)
        paintTexture()
        // 后处理：泛光 → 扫描线 → 暗角（颗粒 / 纸纹在 paintTexture 里）
        paintPost(tq, cut, beatPulse)
      }

      /**
       * 对外的每帧入口。
       * 普通情况直接画一帧；这一镜带「两帧合成」型转场时，先把上一镜的最后一帧（A，整镜只渲一次、缓存）
       * 和这一镜的当前帧（B）渲到两张离屏画布上，再按转场的 mix 规则合成 —— 擦除、推移、圆形揭开
       * 这类转场必须看得见「上一镜的画面」，叠一层色块是糊不出来的。
       */
      function draw(t) {
        const dur = Math.max(0.001, plan.duration)
        const stepDur = koma > 0 ? 1 / koma : 1 / Math.max(1, cfg.fps)
        const tq = Math.floor(clamp(t, 0, dur) / stepDur + 1e-6) * stepDur
        const cut = cutAt(plan, tq)
        const TD = cut && cut.trans && L.TRANS ? L.TRANS[cut.trans] : null
        const td = cut ? cut.transD || 0.2 : 0
        const p = cut ? clamp01((tq - cut.t) / Math.max(0.04, td)) : 1
        if (!cut || !TD || !TD.mix || p >= 1 || transparent || keyBg) {
          paintFrame(tq)
          return
        }
        if (!bufA) bufA = mkBuf()
        if (!bufB) bufB = mkBuf()
        if (bufAIdx !== cut.index) {
          bufA.ctx.setTransform(1, 0, 0, 1, 0, 0)
          bufA.ctx.clearRect(0, 0, W, H)
          into(bufA, () => paintFrame(Math.max(0, cut.t - 0.004)))
          bufAIdx = cut.index
        }
        bufB.ctx.setTransform(1, 0, 0, 1, 0, 0)
        bufB.ctx.clearRect(0, 0, W, H)
        into(bufB, () => paintFrame(tq))
        ctxMain.setTransform(1, 0, 0, 1, 0, 0)
        ctxMain.globalAlpha = 1
        ctxMain.filter = 'none'
        ctxMain.globalCompositeOperation = 'source-over'
        ctxMain.clearRect(0, 0, W, H)
        try {
          TD.mix({ ctx: ctxMain, A: bufA.cv, B: bufB.cv, p, W, H, th, cut, seed, U, E, L })
        } catch (e) {
          ctxMain.drawImage(bufB.cv, 0, 0)
        }
      }

      /** 四角 L 形标记 + 片名 + REC + 时码 + 句号 + 进度条 */
      function paintHud(t, cut) {
        const u = Math.min(W, H)
        const m = H * 0.045
        const arm = H * 0.035
        const ls = clamp(u * 0.016, 10, 18)
        const a = 0.55
        ctx.save()
        ctx.strokeStyle = U.rgba(th.sub, a * 0.8)
        ctx.lineWidth = Math.max(1, u * 0.0016)
        for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          const x = sx > 0 ? m : W - m
          const y = sy > 0 ? m : H - m
          ctx.beginPath()
          ctx.moveTo(x + sx * arm, y)
          ctx.lineTo(x, y)
          ctx.lineTo(x, y + sy * arm)
          ctx.stroke()
        }
        ctx.font = `${ls.toFixed(1)}px ${th.fonts.meta}`
        ctx.fillStyle = U.rgba(th.sub, a)
        ctx.textBaseline = 'middle'
        ctx.letterSpacing = `${ls * 0.18}px`
        ctx.textAlign = 'left'
        if (hud.title) ctx.fillText(hud.title.slice(0, 18), m + arm * 1.4, m)
        // 闪烁的 REC 点（每 0.5 秒一下）
        if (Math.floor(t * 2) % 2 === 0) {
          ctx.fillStyle = U.rgba(th.accent, 0.85)
          ctx.beginPath()
          ctx.arc(W - m - arm * 1.4 - ls * 2.6, m, ls * 0.3, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = U.rgba(th.sub, a)
        }
        ctx.textAlign = 'right'
        ctx.fillText(`REC  ${tc(t)}`, W - m - arm * 1.4, m)
        const idx = cut && cut.line >= 0 ? cut.line + 1 : 0
        ctx.textAlign = 'left'
        ctx.fillText(`LYRIC ${String(idx).padStart(2, '0')} / ${String(hud.lines).padStart(2, '0')}`, m + arm * 1.4, H - m)
        // 进度条
        const bw = W * 0.26
        const bx = W - m - arm * 1.4 - bw
        const by = H - m
        ctx.strokeStyle = U.rgba(th.line, a * 0.9)
        ctx.beginPath()
        ctx.moveTo(bx, by)
        ctx.lineTo(bx + bw, by)
        ctx.stroke()
        ctx.fillStyle = U.rgba(th.accent, 0.9)
        const p = clamp01(t / Math.max(0.5, plan.duration))
        ctx.fillRect(bx, by - Math.max(1, u * 0.0022), bw * p, Math.max(2, u * 0.0044))
        ctx.restore()
      }
      const tc = (t) => {
        const s = Math.max(0, t)
        const mm = Math.floor(s / 60)
        const ss = Math.floor(s % 60)
        const ff = Math.floor((s % 1) * 24)
        return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}:${String(ff).padStart(2, '0')}`
      }

      /**
       * 后处理：泛光（缩到 1/4 模糊后加亮回去）、扫描线、暗角，再加事件级的整屏闪切。
       * 这几样都很便宜，但缺了画面就是「网页截图」而不是「片子」。
       */
      let bloomCv = null
      function paintPost(t, cut, beatPulse) {
        if (transparent || keyBg) return
        const glow = th.glow || 0
        if (glow > 0.08) {
          const bw = Math.max(2, Math.round(W / 4))
          const bh = Math.max(2, Math.round(H / 4))
          if (!bloomCv) {
            bloomCv = document.createElement('canvas')
            bloomCv.width = bw
            bloomCv.height = bh
          }
          const bx = bloomCv.getContext('2d')
          bx.clearRect(0, 0, bw, bh)
          bx.filter = `blur(${Math.max(1, bw * 0.012).toFixed(1)}px)`
          bx.drawImage(curCv, 0, 0, bw, bh)
          bx.filter = 'none'
          ctx.save()
          ctx.globalCompositeOperation = th.dark === false ? 'multiply' : 'screen'
          ctx.globalAlpha = clamp(glow * 0.45, 0, 0.5)
          ctx.drawImage(bloomCv, 0, 0, W, H)
          ctx.restore()
        }
        if (th.scan || th.grain) {
          const step = Math.max(2, Math.round(H / 320))
          ctx.save()
          ctx.globalCompositeOperation = 'multiply'
          ctx.fillStyle = `rgba(0,0,0,${(th.scan || 0.06).toFixed(3)})`
          for (let y = 0; y < H; y += step * 2) ctx.fillRect(0, y, W, step)
          ctx.restore()
        }
        // 暗角
        const vg = ctx.createRadialGradient(W / 2, H * 0.48, Math.max(W, H) * 0.3, W / 2, H * 0.48, Math.max(W, H) * 0.72)
        vg.addColorStop(0, 'rgba(0,0,0,0)')
        vg.addColorStop(1, `rgba(0,0,0,${th.dark === false ? 0.14 : 0.3})`)
        ctx.save()
        ctx.fillStyle = vg
        ctx.fillRect(0, 0, W, H)
        ctx.restore()
        // 事件级闪切：重拍那一下整屏来一下（闪白 / 横切错位 / 反色）
        if (cut && cut.hit) {
          const q = clamp01(lt0(t, cut) / 0.18)
          if (q < 1) {
            const kind = (cut.seed >>> 3) % 3
            ctx.save()
            if (kind === 0) {
              ctx.fillStyle = U.rgba(th.fg, (1 - q) * 0.5)
              ctx.fillRect(0, 0, W, H)
            } else if (kind === 1) {
              for (let i = 0; i < 7; i += 1) {
                const y = U.rnd(cut.seed, i, 141) * H
                const h = H * (0.01 + U.rnd(cut.seed, i, 142) * 0.05)
                const dx = (U.rnd(cut.seed, i, 143) - 0.5) * W * 0.14 * (1 - q)
                ctx.drawImage(curCv, 0, y, W, h, dx, y, W, h)
              }
            } else {
              ctx.globalCompositeOperation = 'difference'
              ctx.fillStyle = U.rgba(th.fg, (1 - q) * 0.75)
              ctx.fillRect(0, 0, W, H)
            }
            ctx.restore()
          }
        }
        void beatPulse
      }
      const lt0 = (t, cut) => t - cut.t

      function paintTexture() {
        const tx = texture()
        if (!tx || transparent) return
        ctx.save()
        ctx.globalAlpha = (th.grain || 0) + (th.paper || 0) * 0.5
        ctx.globalCompositeOperation = th.paper ? 'multiply' : 'overlay'
        for (let y = 0; y < H; y += 256) for (let x = 0; x < W; x += 256) ctx.drawImage(tx, x, y)
        ctx.restore()
      }

      const report = () => {
        // 这套主题点名的字体（CSS 字体栏的第一个），工具层拿它和已装字体对一下，缺哪个提示去下载
        const fonts = []
        for (const stack of Object.values(th.fonts || {})) {
          const first = String(stack).split(',')[0].replace(/['"]/g, '').trim()
          if (first && !fonts.includes(first)) fonts.push(first)
        }
        window.__mgExtra = {
          kind: 'lyric-motion',
          engine: 'MGLyric',
          theme: themeKey,
          themeName: th.name,
          seed,
          koma,
          size: [W, H],
          duration: Math.round(plan.duration * 100) / 100,
          transparent,
          background: P.background || 'normal',
          beats: plan.beats.length,
          fonts,
          /** 提前量：字比歌声早出现多少秒 */
          lead: plan.lead,
          parts: 1 + plan.cuts.reduce((m, c) => Math.max(m, c.part | 0), 0),
          lines: (P.lines || []).map((l, i) => ({ i, start: Math.round((Number(l.t) || 0) * 100) / 100, interlude: l.interlude || undefined })),
          cuts: plan.cuts.map((c) => ({
            line: c.line,
            text: c.text,
            start: Math.round(c.t * 100) / 100,
            end: Math.round((c.t + c.d) * 100) / 100,
            layout: c.layout,
            enter: c.enter,
            hold: c.hold,
            exit: c.exit,
            cam: c.cam,
            decor: c.decor,
            bg: c.bg,
            trans: c.trans || undefined,
            under: c.under || undefined,
            meta: c.meta || undefined,
            morph: c.morph || undefined,
            fill: c.fill || undefined,
            emph: c.emph || undefined,
            hit: c.hit || undefined,
            interlude: c.interlude || undefined,
            names: [
              (L.LAYOUTS[c.layout] || {}).name || c.layout,
              (L.ENTERS[c.enter] || {}).name || c.enter,
              (L.EXITS[c.exit] || {}).name || c.exit
            ]
          }))
        }
      }
      report()
      if (window.MG && typeof MG.onRender === 'function') MG.onRender((t) => draw(t))
      else draw(0)
      return { plan, draw }
    }
  })()

  /* =============================================================================
   * 扩展包一：背景层 + 转场。
   *
   * 背景层 BGS：整支片子最容易「单调」的地方 —— 字在动，底下是一张死色。
   *   按段落换一套，和歌词无关、一直在走，踩拍和响度会让它跳。
   *   draw(e)：e = { ctx, W, H, th, t, seed, cut, beatPulse, energy, U, L }，画满整幅，不用管字。
   *   叠加 / 绿幕 / 黑底不画（要抠出来的东西背后不能有花样）。
   *
   * 转场 TRANS：切镜那一下的 0.1–0.3 秒。
   *   pre(e) → { s, x, y, rot } 改整屏（推、移、抖、转）；draw(e) 画压在最上面的闪白 / 色块 / 墨点。
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util
    const { clamp, clamp01, lerp, E, rnd } = U
    const BGS = {}
    const TRANS = {}
    const bg = (k, d) => (BGS[k] = Object.assign({ key: k, w: 1 }, d))
    const trans = (k, d) => (TRANS[k] = Object.assign({ key: k, w: 1 }, d))
    const TAU = Math.PI * 2

    // ── 背景层 ──────────────────────────────────────────────────────

    bg('none', { name: '纯底', w: 1.4, draw() { } })

    bg('gradient', {
      name: '流光',
      desc: '两团大色光慢慢走，画面始终有呼吸',
      w: 2.2,
      draw(e) {
        const { ctx, W, H, th, t } = e
        const blobs = [
          { c: th.accent, x: 0.3 + 0.12 * Math.sin(t * 0.21), y: 0.32 + 0.1 * Math.cos(t * 0.17), r: 0.75, a: th.dark === false ? 0.14 : 0.2 },
          { c: th.accent2 || th.sub, x: 0.74 + 0.1 * Math.cos(t * 0.15 + 1), y: 0.7 + 0.09 * Math.sin(t * 0.19 + 2), r: 0.62, a: th.dark === false ? 0.1 : 0.16 }
        ]
        for (const b of blobs) {
          const g = ctx.createRadialGradient(b.x * W, b.y * H, 0, b.x * W, b.y * H, b.r * Math.max(W, H) * 0.6)
          g.addColorStop(0, U.rgba(b.c, b.a * (0.8 + e.energy * 0.5)))
          g.addColorStop(1, U.rgba(b.c, 0))
          ctx.fillStyle = g
          ctx.fillRect(0, 0, W, H)
        }
      }
    })

    bg('ghost', {
      name: '巨字残影',
      desc: '这一镜的头一个字放到满屏，极淡，慢慢转 —— 国风 / 抒情最好用',
      w: 1.8,
      draw(e) {
        const { ctx, W, H, th, t, cut } = e
        const ch = String((cut && cut.text) || '').replace(/\s/g, '')[0]
        if (!ch) return
        const s = Math.max(W, H) * 1.05
        ctx.save()
        ctx.translate(W * (0.52 + 0.02 * Math.sin(t * 0.12)), H * (0.5 + 0.02 * Math.cos(t * 0.1)))
        ctx.rotate(Math.sin(t * 0.07) * 0.05)
        ctx.font = `${s.toFixed(0)}px ${th.fonts.display}`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillStyle = U.rgba(th.fg, th.dark === false ? 0.07 : 0.055 + e.energy * 0.02)
        ctx.fillText(ch, 0, 0)
        ctx.restore()
      }
    })

    bg('grid', {
      name: '网格',
      desc: '细网格缓慢推移，纪录 / 科技感',
      w: 1.2,
      draw(e) {
        const { ctx, W, H, th, t } = e
        const step = Math.max(W, H) / 16
        const off = (t * 9) % step
        ctx.strokeStyle = U.rgba(th.line, 0.5)
        ctx.lineWidth = 1
        ctx.beginPath()
        for (let x = -step + off; x < W + step; x += step) {
          ctx.moveTo(x, 0)
          ctx.lineTo(x, H)
        }
        for (let y = -step + off * 0.6; y < H + step; y += step) {
          ctx.moveTo(0, y)
          ctx.lineTo(W, y)
        }
        ctx.stroke()
      }
    })

    bg('rings', {
      name: '圆环',
      desc: '每个拍点炸开一圈，卡点感最直接',
      w: 1.4,
      draw(e) {
        const { ctx, W, H, th, beatPulse } = e
        const cx = W * 0.5
        const cy = H * 0.5
        const base = Math.max(W, H) * 0.5
        for (let k = 0; k < 3; k += 1) {
          const p = clamp01(1 - beatPulse + k * 0.22)
          const r = base * (0.2 + p * 0.95)
          ctx.strokeStyle = U.rgba(k === 0 ? th.accent : th.line, (1 - p) * (k === 0 ? 0.5 : 0.28))
          ctx.lineWidth = Math.max(1.5, base * 0.006 * (1 - p) * 3)
          ctx.beginPath()
          ctx.arc(cx, cy, r, 0, TAU)
          ctx.stroke()
        }
      }
    })

    bg('stripes', {
      name: '斜纹',
      desc: '粗斜纹横着走，说唱 / 国潮',
      w: 1.1,
      draw(e) {
        const { ctx, W, H, th, t } = e
        const w = Math.max(W, H) * 0.075
        const off = (t * 26) % (w * 2)
        ctx.save()
        ctx.translate(-H * 0.4, 0)
        ctx.rotate(-0.33)
        ctx.fillStyle = U.rgba(th.alt || th.accent, th.dark === false ? 0.1 : 0.14)
        for (let x = -w * 2 + off; x < W + H; x += w * 2) ctx.fillRect(x, -H, w, H * 3)
        ctx.restore()
      }
    })

    bg('dust', {
      name: '浮尘',
      desc: '细小颗粒缓慢上浮，抒情 / 回忆',
      w: 1.6,
      draw(e) {
        const { ctx, W, H, th, t, seed } = e
        const n = 70
        for (let i = 0; i < n; i += 1) {
          const sx = rnd(seed, i, 11)
          const sy = rnd(seed, i, 12)
          const sp = 0.012 + rnd(seed, i, 13) * 0.03
          const y = ((sy - t * sp) % 1 + 1) % 1
          const r = (0.6 + rnd(seed, i, 14) * 2.2) * (Math.min(W, H) / 1080) * 1.6
          const a = 0.12 + rnd(seed, i, 15) * 0.3
          ctx.fillStyle = U.rgba(th.fg, a * (0.6 + 0.4 * Math.sin(t * 1.3 + i)))
          ctx.beginPath()
          ctx.arc((sx + Math.sin(t * 0.2 + i) * 0.01) * W, y * H, r, 0, TAU)
          ctx.fill()
        }
      }
    })

    bg('ink', {
      name: '水墨',
      desc: '几团墨色慢慢洇开收拢，国风 / 慢歌',
      w: 1.5,
      draw(e) {
        const { ctx, W, H, th, t, seed } = e
        ctx.globalCompositeOperation = th.paper ? 'multiply' : 'source-over'
        for (let i = 0; i < 5; i += 1) {
          const x = (0.18 + rnd(seed, i, 21) * 0.64) * W
          const y = (0.2 + rnd(seed, i, 22) * 0.6) * H
          const base = Math.max(W, H) * (0.12 + rnd(seed, i, 23) * 0.16)
          const r = base * (0.85 + 0.15 * Math.sin(t * (0.2 + i * 0.05) + i))
          const g = ctx.createRadialGradient(x, y, 0, x, y, r)
          const col = i % 2 ? th.sub : th.fg
          g.addColorStop(0, U.rgba(col, th.paper ? 0.1 : 0.07))
          g.addColorStop(0.6, U.rgba(col, th.paper ? 0.04 : 0.03))
          g.addColorStop(1, U.rgba(col, 0))
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(x, y, r, 0, TAU)
          ctx.fill()
        }
      }
    })

    bg('wave', {
      name: '声波',
      desc: '底部一排条子跟着歌的响度跳（有分析过的歌才准）',
      w: 1.3,
      draw(e) {
        const { ctx, W, H, th, t, seed, energy, beatPulse } = e
        const n = 44
        const bw = W / n
        const amp = H * 0.16
        for (let i = 0; i < n; i += 1) {
          const ph = rnd(seed, i, 31) * 6
          const v = Math.abs(Math.sin(t * (1.1 + rnd(seed, i, 32) * 1.6) + ph))
          const h = amp * (0.12 + (energy * 0.75 + beatPulse * 0.25) * v)
          ctx.fillStyle = U.rgba(i % 7 === 0 ? th.accent : th.line, 0.45)
          ctx.fillRect(i * bw + bw * 0.22, H - h, bw * 0.56, h)
        }
      }
    })

    bg('beam', {
      name: '光束',
      desc: '几道光从中心慢慢扫，舞台 / 电子',
      w: 1.2,
      draw(e) {
        const { ctx, W, H, th, t, energy } = e
        const cx = W * 0.5
        const cy = H * 0.42
        const len = Math.max(W, H) * 1.2
        ctx.save()
        ctx.translate(cx, cy)
        for (let i = 0; i < 6; i += 1) {
          const a = t * 0.12 + (i * TAU) / 6
          const spread = 0.055 + 0.02 * Math.sin(t * 0.5 + i)
          const g = ctx.createLinearGradient(0, 0, Math.cos(a) * len, Math.sin(a) * len)
          const col = i % 3 === 0 ? th.accent : th.accent2 || th.sub
          g.addColorStop(0, U.rgba(col, 0.16 + energy * 0.12))
          g.addColorStop(1, U.rgba(col, 0))
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.moveTo(0, 0)
          ctx.lineTo(Math.cos(a - spread) * len, Math.sin(a - spread) * len)
          ctx.lineTo(Math.cos(a + spread) * len, Math.sin(a + spread) * len)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
      }
    })

    bg('scan', {
      name: '扫描线',
      desc: '一条亮带从上往下走 + 细扫描线，胶片 / 故障',
      w: 1.1,
      draw(e) {
        const { ctx, W, H, th, t } = e
        const step = Math.max(2, Math.round(H / 260))
        ctx.fillStyle = U.rgba(th.fg, 0.035)
        for (let y = 0; y < H; y += step * 2) ctx.fillRect(0, y, W, step)
        const y0 = ((t * 0.16) % 1.3 - 0.15) * H
        const g = ctx.createLinearGradient(0, y0 - H * 0.12, 0, y0 + H * 0.12)
        g.addColorStop(0, U.rgba(th.fg, 0))
        g.addColorStop(0.5, U.rgba(th.fg, 0.07))
        g.addColorStop(1, U.rgba(th.fg, 0))
        ctx.fillStyle = g
        ctx.fillRect(0, y0 - H * 0.12, W, H * 0.24)
      }
    })

    bg('paper', {
      name: '纸片',
      desc: '几张歪着的纸 / 色块叠在底下，拼贴感',
      w: 1.1,
      draw(e) {
        const { ctx, W, H, th, t, seed } = e
        for (let i = 0; i < 4; i += 1) {
          const w = W * (0.3 + rnd(seed, i, 41) * 0.4)
          const h = H * (0.2 + rnd(seed, i, 42) * 0.34)
          const x = (0.1 + rnd(seed, i, 43) * 0.8) * W
          const y = (0.14 + rnd(seed, i, 44) * 0.72) * H
          ctx.save()
          ctx.translate(x + Math.sin(t * 0.18 + i) * W * 0.004, y + Math.cos(t * 0.15 + i) * H * 0.004)
          ctx.rotate((rnd(seed, i, 45) - 0.5) * 0.5 + Math.sin(t * 0.1 + i) * 0.01)
          ctx.fillStyle = U.rgba(i % 2 ? th.alt || th.sub : th.sub, th.dark === false ? 0.12 : 0.1)
          ctx.fillRect(-w / 2, -h / 2, w, h)
          ctx.restore()
        }
      }
    })

    bg('bokeh', {
      name: '光斑',
      desc: '虚焦光点慢慢飘，甜 / vlog',
      w: 1.2,
      draw(e) {
        const { ctx, W, H, th, t, seed } = e
        for (let i = 0; i < 14; i += 1) {
          const sp = 0.01 + rnd(seed, i, 51) * 0.025
          const x = (rnd(seed, i, 52) + Math.sin(t * 0.2 + i) * 0.02) * W
          const y = (((rnd(seed, i, 53) - t * sp) % 1 + 1) % 1) * H
          const r = Math.max(W, H) * (0.02 + rnd(seed, i, 54) * 0.055)
          const g = ctx.createRadialGradient(x, y, 0, x, y, r)
          const col = i % 3 === 0 ? th.accent : th.fg
          g.addColorStop(0, U.rgba(col, 0.16))
          g.addColorStop(0.7, U.rgba(col, 0.05))
          g.addColorStop(1, U.rgba(col, 0))
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(x, y, r, 0, TAU)
          ctx.fill()
        }
      }
    })

    bg('vign', {
      name: '暗角',
      desc: '四周压暗，中间亮，跟着歌呼吸',
      w: 1.3,
      draw(e) {
        const { ctx, W, H, th, energy, beatPulse } = e
        const r = Math.max(W, H) * (0.62 - 0.04 * (energy + beatPulse * 0.5))
        const g = ctx.createRadialGradient(W * 0.5, H * 0.48, r * 0.3, W * 0.5, H * 0.48, r)
        g.addColorStop(0, U.rgba(th.fg, 0.02))
        g.addColorStop(1, U.rgba(th.dark === false ? th.sub : '#000000', th.dark === false ? 0.16 : 0.42))
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
      }
    })

    // ── 转场 ────────────────────────────────────────────────────────

    trans('flash', {
      name: '闪一下',
      w: 1.8,
      draw(e) {
        const { ctx, W, H, th, p } = e
        const a = (1 - E.out(p)) * 0.5
        if (a < 0.004) return
        ctx.fillStyle = U.rgba(e.cut.hit ? th.accent : th.fg, a)
        ctx.fillRect(0, 0, W, H)
      }
    })

    trans('bars', {
      name: '色块扫过',
      w: 1.5,
      draw(e) {
        const { ctx, W, H, th, p, seed, cut } = e
        const n = 4
        for (let i = 0; i < n; i += 1) {
          const q = clamp01((p - i * 0.07) / 0.72)
          if (q <= 0 || q >= 1) continue
          const h = H / n
          const dir = (cut.index + i) % 2 ? 1 : -1
          const x = dir > 0 ? -W + E.outQ(q) * W * 2 : W - E.outQ(q) * W * 2
          ctx.fillStyle = U.rgba(i % 2 ? th.accent : th.fg, 0.9)
          ctx.fillRect(x, i * h, W, h + 1)
        }
        void seed
      }
    })

    /* ── 下面五个是「两帧合成」型（mix）：真的拿上一镜的画面和这一镜的画面去合 ──
     * 擦除、推走、圆形揭开这类转场必须看得见上一镜，叠一层色块是糊不出来的。
     * 引擎会把上一镜的最后一帧渲到离屏画布 A（整镜只渲一次）、当前帧渲到 B，再调这里的 mix。 */
    trans('wipe', {
      name: '直线擦过',
      desc: '一条竖线把上一镜擦掉、露出这一镜',
      w: 1.4,
      mix(e) {
        const { ctx, A, B, W, H, th, p, cut } = e
        const q = E.outQ(p)
        const dir = cut.index % 2 ? -1 : 1
        ctx.drawImage(A, 0, 0)
        const w = W * q
        ctx.save()
        ctx.beginPath()
        ctx.rect(dir > 0 ? 0 : W - w, 0, w, H)
        ctx.clip()
        ctx.drawImage(B, 0, 0)
        ctx.restore()
        const ex = dir > 0 ? w : W - w
        ctx.strokeStyle = U.rgba(th.accent, 0.9 * (1 - p * 0.4))
        ctx.lineWidth = Math.max(2, W * 0.0035)
        ctx.beginPath()
        ctx.moveTo(ex, 0)
        ctx.lineTo(ex, H)
        ctx.stroke()
      }
    })

    trans('push', {
      name: '整屏推走',
      desc: '这一镜把上一镜顶出画面',
      w: 1.3,
      mix(e) {
        const { ctx, A, B, W, p, cut } = e
        const q = E.expo(p)
        const dir = cut.index % 2 ? -1 : 1
        ctx.drawImage(A, dir * q * W, 0)
        ctx.drawImage(B, dir * (q - 1) * W, 0)
      }
    })

    trans('irisIn', {
      name: '圆形揭开',
      desc: '一个圆从中间长开，把这一镜揭出来',
      w: 1.2,
      mix(e) {
        const { ctx, A, B, W, H, th, p } = e
        ctx.drawImage(A, 0, 0)
        const r = Math.max(0.1, Math.hypot(W, H) * 0.52 * E.outQ(p))
        ctx.save()
        ctx.beginPath()
        ctx.arc(W / 2, H / 2, r, 0, TAU)
        ctx.clip()
        ctx.drawImage(B, 0, 0)
        ctx.restore()
        ctx.strokeStyle = U.rgba(th.accent, 0.8 * (1 - p))
        ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.004)
        ctx.beginPath()
        ctx.arc(W / 2, H / 2, r, 0, TAU)
        ctx.stroke()
      }
    })

    trans('blinds', {
      name: '百叶',
      desc: '横向几条同时拉开换画面',
      w: 1.1,
      mix(e) {
        const { ctx, A, B, W, H, p } = e
        ctx.drawImage(A, 0, 0)
        const n = 8
        const hh = H / n
        const q = E.outQ(p)
        ctx.save()
        ctx.beginPath()
        for (let i = 0; i < n; i += 1) {
          const h = hh * q
          ctx.rect(0, i * hh + (i % 2 ? hh - h : 0), W, h)
        }
        ctx.clip()
        ctx.drawImage(B, 0, 0)
        ctx.restore()
      }
    })

    trans('crossfade', {
      name: '叠化',
      desc: '上一镜和这一镜交叠淡出淡入',
      w: 1,
      mix(e) {
        const { ctx, A, B, p } = e
        ctx.drawImage(A, 0, 0)
        ctx.globalAlpha = E.sine(p)
        ctx.drawImage(B, 0, 0)
        ctx.globalAlpha = 1
      }
    })

    trans('ink', {
      name: '墨点炸开',
      w: 1.2,
      draw(e) {
        const { ctx, W, H, th, p, seed } = e
        const a = 1 - E.out(p)
        for (let i = 0; i < 7; i += 1) {
          const x = (0.2 + rnd(seed, i, 61) * 0.6) * W
          const y = (0.2 + rnd(seed, i, 62) * 0.6) * H
          const r = Math.max(W, H) * (0.03 + rnd(seed, i, 63) * 0.1) * E.outQ(p) * 1.6
          ctx.fillStyle = U.rgba(i % 3 === 0 ? th.accent : th.fg, a * 0.5)
          ctx.beginPath()
          ctx.arc(x, y, r, 0, TAU)
          ctx.fill()
        }
      }
    })

    trans('shake', {
      name: '整屏抖',
      w: 1.3,
      pre(e) {
        const a = (1 - e.p) * (1 - e.p)
        const s = e.cut.seed || 1
        return { x: (rnd(s, Math.floor(e.p * 60), 71) - 0.5) * 0.035 * a, y: (rnd(s, Math.floor(e.p * 60), 72) - 0.5) * 0.035 * a, rot: (rnd(s, Math.floor(e.p * 60), 73) - 0.5) * 1.2 * a }
      }
    })

    trans('punch', {
      name: '推一下',
      w: 1.6,
      pre(e) {
        return { s: 1 + 0.1 * (1 - E.outQ(e.p)) }
      }
    })

    trans('slide', {
      name: '整屏推移',
      w: 1.4,
      pre(e) {
        const dir = e.cut.index % 2 ? 1 : -1
        return { x: dir * 0.1 * (1 - E.outQ(e.p)) }
      }
    })

    trans('spin', {
      name: '旋入',
      w: 0.9,
      pre(e) {
        const q = 1 - E.outQ(e.p)
        return { rot: q * 5 * (e.cut.index % 2 ? 1 : -1), s: 1 + q * 0.06 }
      }
    })

    trans('curtain', {
      name: '幕布',
      w: 1,
      draw(e) {
        const { ctx, W, H, th, p } = e
        const h = (H / 2) * (1 - E.outQ(p))
        ctx.fillStyle = U.rgba(th.dark === false ? th.fg : th.bg, 0.96)
        ctx.fillRect(0, 0, W, h)
        ctx.fillRect(0, H - h, W, h)
      }
    })

    trans('glitch', {
      name: '故障条',
      w: 1.1,
      draw(e) {
        const { ctx, W, H, th, p, seed } = e
        if (p > 0.75) return
        for (let i = 0; i < 9; i += 1) {
          const k = Math.floor(p * 9) * 13 + i
          const y = rnd(seed, k, 81) * H
          const h = H * (0.006 + rnd(seed, k, 82) * 0.03)
          const x = (rnd(seed, k, 83) - 0.5) * W * 0.3
          ctx.fillStyle = U.rgba(i % 3 === 0 ? '#2fe6ff' : i % 3 === 1 ? '#ff2f4d' : th.fg, 0.5)
          ctx.fillRect(x, y, W, h)
        }
      }
    })

    trans('dotOut', {
      name: '圆收',
      w: 1.1,
      draw(e) {
        const { ctx, W, H, th, p } = e
        const r = Math.max(W, H) * 0.8 * (1 - E.outQ(p))
        if (r < 1) return
        ctx.fillStyle = U.rgba(th.accent, 0.75)
        ctx.beginPath()
        ctx.arc(W * 0.5, H * 0.5, r, 0, TAU)
        ctx.fill()
      }
    })

    L.BGS = BGS
    L.TRANS = TRANS
    L._reg.bg = bg
    L._reg.trans = trans
  })()

  /* =============================================================================
   * 扩展包二：新版式。
   * 字格可以自己摆 —— remap 把排好的一行字重新安到弧线 / 斜线 / 波浪上，再把包围盒算回来。
   * 每个版式可以声明：fits(n) 几个字才合适、emph 强调句的偏向、overlay 叠加层的偏向、
   * overlayOff 叠加层不许用、fill true/false 要不要跟唱填色、enterBias 偏向哪几个入场。
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util
    const { clamp, clamp01, lerp, E, vlen } = U
    const { layout } = L._reg
    const blk = L._blk
    const TAU = Math.PI * 2

    /** 重排字格：fn(c, i, n) 改 c.x / c.y / c.rot / c.size / c.color，之后重新居中并算包围盒 */
    function remap(g, fn) {
      const n = g.chars.length
      const chars = g.chars.map((c, i) => {
        const o = Object.assign({}, c)
        fn(o, i, n)
        return o
      })
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const c of chars) {
        x0 = Math.min(x0, c.x - c.size * 0.55)
        x1 = Math.max(x1, c.x + c.size * 0.55)
        y0 = Math.min(y0, c.y - c.size * 0.6)
        y1 = Math.max(y1, c.y + c.size * 0.6)
      }
      const mx = (x0 + x1) / 2
      const my = (y0 + y1) / 2
      for (const c of chars) {
        c.x -= mx
        c.y -= my
      }
      return { chars, w: x1 - x0, h: y1 - y0, rows: g.rows }
    }
    /** 一行横排的字格（大多数新版式都从这个开始改） */
    const row = (text, th, maxW, maxH, font) => {
      const f = font || th.fonts.display
      const size = L.fit(text, { maxW, maxH, font: f, mode: 'h', track: 0.02, lead: 1.2, per: 999 })
      return { g: L.grid(text, { size, font: f, mode: 'h', track: 0.02, lead: 1.2, per: 999 }), size }
    }

    layout('knockout', {
      name: '反白镂空',
      desc: '实色块压住整行，字是挖空的 —— 最抓眼的强调句',
      w: 1,
      emph: 2.2,
      fits: (n) => n >= 2 && n <= 12,
      overlayOff: true,
      fill: false,
      plan(rng) {
        return { pad: rng.range(0.12, 0.3), tilt: rng.chance(0.35) ? rng.range(-2.5, 2.5) : 0, accent: rng.chance(0.55) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g, size } = row(text, th, W * 0.82, H * 0.3)
        const b = blk(g, W / 2, H * 0.5, 'main', { color: th.bg, skew: 0 })
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box) return
            const a = E.outQ(clamp01(env.lt / 0.3)) * (1 - E.in(env.pOut))
            const px = size * P.pad
            ctx.save()
            ctx.translate(box.cx, box.cy)
            if (P.tilt) ctx.rotate((P.tilt * Math.PI) / 180)
            ctx.fillStyle = U.rgba(P.accent ? th.accent : th.fg, a)
            const w = (box.w + px * 2) * lerp(0.2, 1, E.outQ(clamp01(env.lt / 0.26)))
            ctx.fillRect(-w / 2, -(box.h / 2 + px * 0.5), w, box.h + px)
            ctx.restore()
          }
        }
      }
    })

    layout('arc', {
      name: '弧形',
      desc: '一句话排成一道弧，字跟着转 —— 抒情 / 国风',
      w: 1,
      fits: (n) => n >= 3 && n <= 14,
      plan(rng) {
        return { up: rng.chance(0.62), curve: rng.range(0.5, 1) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g } = row(text, th, W * 0.7, H * 0.19)
        /**
         * 按弧长摆字：字还在原来的 x 上，只是把这条直线弯成半径 R 的弧
         * （角度 = x / R），所以字距和直排时一模一样，不会挤成一团。
         */
        const R = Math.max(W, H) * (0.78 - 0.42 * P.curve)
        const dir = P.up ? 1 : -1
        const gg = remap(g, (c) => {
          const a = c.x / R
          c.x = Math.sin(a) * R
          c.y += -dir * (Math.cos(a) - 1) * R
          c.rot = ((a * 180) / Math.PI) * dir
        })
        return { blocks: [blk(gg, W / 2, H * (P.up ? 0.54 : 0.46), 'main')] }
      }
    })

    layout('diag', {
      name: '斜排',
      desc: '基线斜着走，字一个比一个高 —— 冲劲、不稳感',
      w: 1,
      emph: 1.5,
      fits: (n) => n >= 2 && n <= 12,
      plan(rng) {
        return { deg: (rng.chance(0.5) ? 1 : -1) * rng.range(9, 18), grow: rng.chance(0.5) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g } = row(text, th, W * 0.78, H * 0.22)
        const rad = (P.deg * Math.PI) / 180
        const gg = remap(g, (c, i, n) => {
          const k = n > 1 ? i / (n - 1) : 0
          c.y += Math.tan(rad) * c.x
          // 字数少的时候不做大小渐变：4 个字里最后一个大一圈，看着像出错而不像设计
          if (P.grow && n >= 5) c.size *= lerp(0.9, 1.12, k)
        })
        return { blocks: [blk(gg, W / 2, H / 2, 'main', { skew: 0 })] }
      }
    })

    layout('waveLine', {
      name: '波浪行',
      desc: '字排在一条波浪上，还会慢慢起伏 —— 俏皮 / 民谣',
      w: 1,
      fits: (n) => n >= 3 && n <= 14,
      plan(rng) {
        return { amp: rng.range(0.1, 0.22), freq: rng.range(1.2, 2.4) }
      },
      build(env) {
        const { W, H, th, P, text, ltb } = env
        const { g, size } = row(text, th, W * 0.8, H * 0.2)
        const gg = remap(g, (c, i, n) => {
          const k = n > 1 ? i / (n - 1) : 0
          c.y += Math.sin(k * TAU * P.freq + ltb * 1.6) * size * P.amp
          c.rot = Math.cos(k * TAU * P.freq + ltb * 1.6) * 7
        })
        return { blocks: [blk(gg, W / 2, H / 2, 'main')] }
      }
    })

    layout('mirror', {
      name: '倒影',
      desc: '下面一层倒着的虚影，像水面 —— 夜景 / 抒情',
      w: 0.9,
      fits: (n) => n >= 2 && n <= 12,
      plan(rng) {
        return { gap: rng.range(0.4, 0.7) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g, size } = row(text, th, W * 0.76, H * 0.24)
        const y = H * 0.42
        const main = blk(g, W / 2, y, 'main')
        // 倒影要离开本体一点，不然压在字的下半截上，看着像重影而不是水面
        const ref = blk(g, W / 2, y + g.h + size * P.gap, 'ghost', { flipY: true, alphaK: 0.2, color: th.accent })
        return { blocks: [main, ref] }
      }
    })

    layout('ransom', {
      name: '拼贴字',
      desc: '每个字大小、角度、颜色都不一样，像剪报拼出来的 —— 综艺 / 说唱',
      w: 0.8,
      emph: 1.6,
      fits: (n) => n >= 2 && n <= 10,
      fill: false,
      plan(rng) {
        return { amp: rng.range(0.1, 0.2), seed: rng.range(0, 1000) | 0 }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g, size } = row(text, th, W * 0.76, H * 0.26)
        const cols = [th.fg, th.accent, th.accent2 || th.sub, th.fg]
        const gg = remap(g, (c, i) => {
          const r1 = U.rnd(P.seed, i, 3)
          const r2 = U.rnd(P.seed, i, 4)
          const r3 = U.rnd(P.seed, i, 5)
          c.size *= lerp(0.78, 1.3, r1)
          c.rot = (r2 - 0.5) * 22
          c.y += (r3 - 0.5) * size * P.amp * 2
          c.color = cols[(i + (r1 * 4) | 0) % cols.length]
        })
        return {
          blocks: [blk(gg, W / 2, H / 2, 'main')],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box) return
            const a = E.outQ(clamp01(env.lt / 0.3)) * (1 - E.in(env.pOut))
            for (const c of gg.chars) {
              if (U.rnd(P.seed, c.i, 9) > 0.45) continue
              ctx.save()
              ctx.translate(box.cx + c.x, box.cy + c.y)
              ctx.rotate((c.rot * Math.PI) / 180)
              ctx.fillStyle = U.rgba(U.rnd(P.seed, c.i, 10) > 0.5 ? th.sub : th.line, a * 0.5)
              ctx.fillRect(-c.size * 0.62, -c.size * 0.6, c.size * 1.24, c.size * 1.2)
              ctx.restore()
            }
          }
        }
      }
    })

    layout('burst', {
      name: '放射单字',
      desc: '一个关键字钉在中间，其它字朝四周散开 —— 重拍、副歌第一句',
      w: 0.7,
      emph: 2.4,
      fits: (n) => n >= 3 && n <= 9,
      fill: false,
      plan(rng) {
        return { turn: rng.range(0, 1), pickFirst: rng.chance(0.6) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const arr = [...String(text).replace(/\s/g, '')]
        if (!arr.length) return { blocks: [] }
        const hero = P.pickFirst ? 0 : Math.min(arr.length - 1, Math.floor(arr.length / 2))
        const big = Math.min(H * 0.46, W * 0.4)
        const small = big * 0.2
        const R = Math.min(W, H) * 0.33
        const chars = []
        let k = 0
        arr.forEach((ch, i) => {
          if (i === hero) {
            chars.push({ ch, x: 0, y: 0, size: big, rot: 0, i, row: 0, col: 0 })
            return
          }
          const a = ((k + P.turn) / Math.max(1, arr.length - 1)) * TAU
          chars.push({ ch, x: Math.cos(a) * R * 1.15, y: Math.sin(a) * R, size: small, rot: 0, i, row: 1, col: k, color: k % 3 === 0 ? th.accent : th.sub })
          k += 1
        })
        const g = { chars, w: R * 2.3, h: R * 2, rows: 2 }
        return { blocks: [blk(g, W / 2, H / 2, 'main')] }
      }
    })

    layout('karaoke', {
      name: '跟唱行',
      desc: '整句摆好，唱到哪个字就把那个字填成亮色 —— 歌词 MV 最标志性的处理',
      w: 1.2,
      fill: true,
      fits: (n) => n >= 3 && n <= 18,
      plan(rng) {
        return { y: rng.range(0.44, 0.56), rule: rng.chance(0.6), two: rng.chance(0.3) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const n = vlen(text)
        const maxW = W * 0.86
        const maxH = H * (P.two && n > 8 ? 0.34 : 0.22)
        const f = th.fonts.display
        const size = L.fit(text, { maxW, maxH, font: f, mode: 'h', track: 0.02, lead: 1.24, per: P.two && n > 8 ? Math.ceil(n / 2) : 999 })
        const g = L.grid(text, { size, font: f, mode: 'h', track: 0.02, lead: 1.24, per: P.two && n > 8 ? Math.ceil(n / 2) : 999 })
        return {
          blocks: [blk(g, W / 2, H * P.y, 'main')],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !P.rule || !box) return
            const a = E.out(clamp01(env.lt / 0.4)) * (1 - E.in(env.pOut))
            env.rule(ctx, box.cx - box.w / 2, box.y1 + size * 0.36, box.w, a * 0.4)
            ctx.fillStyle = U.rgba(th.accent, a * 0.9)
            const p = clamp01((env.lt - env.cut.inDur * 0.45) / Math.max(0.2, env.cut.d * 0.92))
            ctx.fillRect(box.cx - box.w / 2, box.y1 + size * 0.36 - Math.max(1, size * 0.02), box.w * p, Math.max(2, size * 0.04))
          }
        }
      }
    })

    layout('ticket', {
      name: '票根',
      desc: '一张带齿孔的小票 / 标签，字在里面 —— 复古、纪念感',
      w: 0.6,
      fits: (n) => n >= 2 && n <= 12,
      plan(rng) {
        return { tilt: rng.chance(0.6) ? rng.range(-3, 3) : 0, dots: rng.chance(0.7) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g, size } = row(text, th, W * 0.6, H * 0.16)
        /**
         * 浅底主题（宣纸、奶油）上票根不能用底色画 —— 和页面一个色就等于没画。
         * 浅底时做成「纸上贴的一张深一点的标签」，深底时做成「亮票根 + 深字」。
         */
        const light = th.dark === false
        const card = light ? U.mix(th.bg, th.fg, 0.14) : th.fg
        const ink = light ? th.fg : th.bg
        const b = blk(g, W / 2, H / 2, 'main', { color: ink })
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (!box) return
            const a = E.outQ(clamp01(env.lt / 0.32)) * (1 - E.in(env.pOut))
            if (phase === 'under') {
              const pad = size * 0.55
              ctx.save()
              ctx.translate(box.cx, box.cy)
              if (P.tilt) ctx.rotate((P.tilt * Math.PI) / 180)
              const w = box.w + pad * 2
              const h = box.h + pad * 1.2
              ctx.fillStyle = U.rgba(card, a)
              ctx.fillRect(-w / 2, -h / 2, w, h)
              if (light) {
                ctx.strokeStyle = U.rgba(th.line, a)
                ctx.lineWidth = Math.max(1, size * 0.02)
                ctx.strokeRect(-w / 2, -h / 2, w, h)
              }
              if (P.dots) {
                ctx.fillStyle = U.rgba(light ? th.bg : th.bg, a)
                const r = Math.max(2, size * 0.055)
                for (let x = -w / 2 + r * 2; x < w / 2; x += r * 3.4) {
                  ctx.beginPath()
                  ctx.arc(x, -h / 2, r, 0, TAU)
                  ctx.fill()
                  ctx.beginPath()
                  ctx.arc(x, h / 2, r, 0, TAU)
                  ctx.fill()
                }
              }
              ctx.restore()
            }
          }
        }
      }
    })

    layout('spotlight', {
      name: '聚光',
      desc: '一束光打在字上，四周压暗 —— 舞台、独白',
      w: 0.9,
      fits: (n) => n <= 14,
      plan(rng) {
        return { x: rng.range(0.42, 0.58), tight: rng.range(0.5, 0.8) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g, size } = row(text, th, W * 0.7, H * 0.24)
        return {
          blocks: [blk(g, W * P.x, H * 0.5, 'main')],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box) return
            const a = E.out(clamp01(env.lt / 0.5)) * (1 - E.in(env.pOut))
            const r = Math.max(box.w, box.h) * (1.1 + P.tight)
            const gr = ctx.createRadialGradient(box.cx, box.cy, 0, box.cx, box.cy, r)
            gr.addColorStop(0, U.rgba(th.accent, 0.16 * a))
            gr.addColorStop(0.45, U.rgba(th.accent, 0.05 * a))
            gr.addColorStop(1, U.rgba(th.accent, 0))
            ctx.fillStyle = gr
            ctx.fillRect(box.cx - r, box.cy - r, r * 2, r * 2)
            void size
          }
        }
      }
    })

    layout('cornerBig', {
      name: '角落大字',
      desc: '顶到角上的超大字，故意出一点框 —— 杂志封面感',
      w: 0.7,
      emph: 1.6,
      fits: (n) => n >= 2 && n <= 8,
      overlay: 0.5,
      plan(rng) {
        return { corner: (rng.range(0, 4) | 0) % 4, bleed: rng.range(0.02, 0.07) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g } = row(text, th, W * 0.95, H * 0.42)
        const left = P.corner % 2 === 0
        const top = P.corner < 2
        const x = left ? g.w / 2 - W * P.bleed : W - g.w / 2 + W * P.bleed
        const y = top ? g.h / 2 + H * 0.06 : H - g.h / 2 - H * 0.06
        return {
          blocks: [blk(g, x, y, 'main')],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box) return
            const a = E.out(clamp01(env.lt / 0.45)) * (1 - E.in(env.pOut))
            env.rule(ctx, left ? box.x0 : box.x0, top ? box.y1 + H * 0.03 : box.y0 - H * 0.03, box.w, a * 0.5, th.accent)
          }
        }
      }
    })

    layout('bookPage', {
      name: '信纸',
      desc: '横格纸上写字，左边一条红线 —— 日记、回忆',
      w: 0.7,
      fits: (n) => n >= 3,
      plan(rng) {
        return { per: 0, red: rng.chance(0.6) }
      },
      build(env) {
        const { W, H, th, text } = env
        const maxW = W * 0.72
        const f = th.fonts.body
        const size = L.fit(text, { maxW, maxH: H * 0.34, font: f, mode: 'h', track: 0.03, lead: 1.5, per: Math.max(3, Math.round(vlen(text) / 2)) })
        const per = Math.max(3, Math.min(vlen(text), Math.round(maxW / size)))
        const g = L.grid(text, { size, font: f, mode: 'h', track: 0.03, lead: 1.5, per, align: 'left' })
        return {
          blocks: [blk(g, W * 0.52, H * 0.5, 'main', { font: f })],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box) return
            const a = E.out(clamp01(env.lt / 0.5)) * (1 - E.in(env.pOut))
            const rows = Math.max(1, g.rows) + 1
            for (let r = 0; r < rows; r += 1) {
              const y = box.y0 + size * 1.5 * r + size * 1.05
              env.rule(ctx, W * 0.14, y, W * 0.74, a * 0.85)
            }
            if (env.P.red) env.vrule(ctx, W * 0.19, box.cy, box.h + size * 2.4, a * 0.9, th.accent)
          }
        }
      }
    })

    layout('columns', {
      name: '三栏',
      desc: '几列竖排高低错开，像书页 —— 国风、长句',
      w: 0.8,
      fits: (n) => n >= 5,
      plan(rng) {
        return { right: rng.chance(0.6), stepAmt: rng.range(0.04, 0.12) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const arr = [...String(text).replace(/\s/g, '')]
        const cols = Math.min(4, Math.max(2, Math.round(arr.length / 3)))
        const per = Math.ceil(arr.length / cols)
        const size = Math.min(H * 0.78 / per, W * 0.9 / cols) * 0.86
        const chars = []
        arr.forEach((ch, i) => {
          const c = Math.floor(i / per)
          const r = i % per
          const cc = P.right ? cols - 1 - c : c
          chars.push({
            ch,
            x: (cc - (cols - 1) / 2) * size * 1.36,
            y: (r - (per - 1) / 2) * size * 1.14 + (c % 2 ? size * P.stepAmt * 4 : 0),
            size,
            rot: U.VROT && U.VROT.includes(ch) ? 90 : 0,
            i,
            row: c,
            col: r
          })
        })
        const g = { chars, w: cols * size * 1.36, h: per * size * 1.14, rows: cols }
        return { blocks: [blk(g, W / 2, H / 2, 'main')] }
      }
    })

    layout('bigNum', {
      name: '数字特写',
      desc: '句子里的数字放大成主角，其余字缩小跟在旁边',
      w: 0.6,
      fits: (n) => n >= 2 && n <= 14,
      fill: false,
      plan(rng) {
        return { up: rng.chance(0.5) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const s = String(text)
        const m = /([0-9０-９零一二三四五六七八九十百千万亿两]+)/.exec(s)
        if (!m) return L.LAYOUTS.center.build(Object.assign({}, env, { P: {} }))
        const num = m[1]
        const before = s.slice(0, m.index).trim()
        const after = s.slice(m.index + num.length).trim()
        const big = Math.min(H * 0.5, (W * 0.8) / Math.max(1, vlen(num)))
        const ng = L.grid(num, { size: big, font: th.fonts.display, mode: 'h', track: 0.01, per: 999, typeset: false })
        const blocks = [blk(ng, W / 2, H * (P.up ? 0.44 : 0.52), 'main')]
        const side = (before + (before && after ? ' ' : '') + after).trim()
        if (side) {
          const ss = Math.max(12, big * 0.17)
          const sg = L.grid(side, { size: ss, font: th.fonts.body, mode: 'h', track: 0.06, per: 999, typeset: false })
          blocks.push(blk(sg, W / 2, H * (P.up ? 0.44 : 0.52) + ng.h / 2 + ss * 1.6, 'sub'))
        }
        return { blocks }
      }
    })

    /** 老主题只挑它自己列的那几个模板，新东西要挂上去才用得到（保持各主题的性格） */
    const grow = (themeKey, field, table, list) => {
      const th = L.THEMES[themeKey]
      if (!th) return
      const have = th[field]
      const ok = list.filter((k) => table[k])
      if (!have) {
        if (field === 'bgs' || field === 'transes') th[field] = ok
        return
      }
      th[field] = [...new Set([...have, ...ok])]
    }
    const T = (k, map) => {
      for (const [field, list] of Object.entries(map)) {
        const table =
          field === 'layouts' ? L.LAYOUTS : field === 'enters' ? L.ENTERS : field === 'exits' ? L.EXITS : field === 'holds' ? L.HOLDS : field === 'cams' ? L.CAMS : field === 'decors' ? L.DECORS : field === 'bgs' ? L.BGS : L.TRANS
        grow(k, field, table, list)
      }
    }
    L._growThemes = () => {
      T('inkWhite', { bgs: ['gradient', 'ghost', 'grid', 'dust', 'vign', 'rings', 'scan'], transes: ['flash', 'wipe', 'punch', 'bars', 'dotOut', 'shake'] })
      T('paperInk', {
        layouts: ['arc', 'waveLine', 'mirror', 'bookPage', 'spotlight', 'karaoke', 'columns'],
        enters: ['maskUp', 'expand', 'rotIn', 'unfold'],
        exits: ['collapse', 'maskDown'],
        holds: ['float', 'wave', 'shine'],
        cams: ['rotDrift', 'handheld'],
        decors: ['ring', 'scribble', 'ticks'],
        bgs: ['ink', 'paper', 'gradient', 'dust'],
        transes: ['ink', 'dotOut', 'flash', 'wipe']
      })
      T('guochao', {
        layouts: ['knockout', 'burst', 'diag', 'ransom', 'cornerBig', 'karaoke'],
        enters: ['blowIn', 'squash', 'dropIn', 'splitIn', 'swipeIn'],
        exits: ['fallOut', 'stretchOut', 'flashOut'],
        holds: ['tremble', 'swell'],
        cams: ['zoomIn', 'dollyBeat', 'whip'],
        decors: ['brackets', 'tape', 'ticks'],
        bgs: ['rings', 'beam', 'stripes', 'ghost'],
        transes: ['bars', 'punch', 'shake', 'flash']
      })
      T('celadon', {
        layouts: ['arc', 'mirror', 'bookPage', 'columns', 'karaoke', 'spotlight'],
        enters: ['maskUp', 'expand', 'unfold'],
        exits: ['collapse', 'maskDown'],
        holds: ['float', 'shine', 'tilt'],
        cams: ['rotDrift', 'handheld'],
        decors: ['ring', 'ticks', 'brackets'],
        bgs: ['gradient', 'dust', 'vign', 'ink'],
        transes: ['dotOut', 'wipe', 'flash']
      })
      T('neonNight', {
        layouts: ['knockout', 'burst', 'diag', 'mirror', 'karaoke', 'spotlight', 'cornerBig'],
        enters: ['glitchIn', 'blowIn', 'swipeIn', 'splitIn'],
        exits: ['glitchOut', 'stretchOut', 'spinOut'],
        holds: ['tremble', 'shine', 'swell'],
        cams: ['zoomIn', 'whip', 'dollyBeat'],
        decors: ['cross', 'brackets', 'ticks'],
        bgs: ['beam', 'scan', 'rings', 'wave', 'gradient'],
        transes: ['glitch', 'bars', 'punch', 'flash']
      })
      T('cream', {
        layouts: ['waveLine', 'arc', 'ransom', 'ticket', 'karaoke', 'columns'],
        enters: ['squash', 'dropIn', 'rotIn', 'expand'],
        exits: ['fallOut', 'collapse'],
        holds: ['wave', 'float', 'swell'],
        cams: ['handheld', 'rotDrift'],
        decors: ['tape', 'ring', 'scribble'],
        bgs: ['bokeh', 'dust', 'gradient', 'paper'],
        transes: ['dotOut', 'punch', 'flash', 'curtain']
      })
      T('darkGold', {
        layouts: ['arc', 'mirror', 'spotlight', 'bookPage', 'karaoke', 'cornerBig'],
        enters: ['maskUp', 'unfold', 'expand'],
        exits: ['maskDown', 'collapse'],
        holds: ['shine', 'float', 'tilt'],
        cams: ['rotDrift', 'zoomIn'],
        decors: ['brackets', 'ticks', 'ring'],
        bgs: ['gradient', 'beam', 'vign', 'ghost'],
        transes: ['wipe', 'dotOut', 'flash', 'curtain']
      })
      T('film', {
        layouts: ['diag', 'bookPage', 'ticket', 'mirror', 'karaoke', 'columns'],
        enters: ['maskUp', 'swipeIn', 'dropIn'],
        exits: ['maskDown', 'fallOut'],
        holds: ['float', 'tilt', 'tremble'],
        cams: ['handheld', 'rotDrift'],
        decors: ['ticks', 'cross', 'tape'],
        bgs: ['scan', 'dust', 'vign', 'paper'],
        transes: ['wipe', 'flash', 'glitch', 'curtain']
      })
      T('fluo', {
        layouts: ['knockout', 'burst', 'diag', 'ransom', 'karaoke', 'cornerBig'],
        enters: ['glitchIn', 'blowIn', 'squash', 'splitIn'],
        exits: ['glitchOut', 'stretchOut', 'flashOut'],
        holds: ['tremble', 'swell', 'shine'],
        cams: ['zoomIn', 'whip', 'dollyBeat'],
        decors: ['cross', 'brackets', 'ticks'],
        bgs: ['stripes', 'rings', 'wave', 'scan'],
        transes: ['glitch', 'bars', 'punch', 'shake']
      })
      T('mist', {
        layouts: ['arc', 'waveLine', 'mirror', 'spotlight', 'columns', 'karaoke'],
        enters: ['maskUp', 'expand', 'unfold'],
        exits: ['collapse', 'maskDown'],
        holds: ['float', 'wave', 'shine'],
        cams: ['rotDrift', 'handheld'],
        decors: ['ring', 'ticks'],
        bgs: ['gradient', 'dust', 'vign', 'bokeh'],
        transes: ['dotOut', 'wipe', 'flash']
      })
    }
    void clamp
    void lerp
  })()

  /* =============================================================================
   * 扩展包三：新的入场 / 退场 / 停留 / 运镜 / 装饰。
   * apply(env, c, p)：c 还认 ox / oy（这个字相对块心的位置，收拢和发散要用）、
   * rgb（红青色差）、trail（残影）、clipX / clipY（遮罩）、color（单字颜色）。
   * 入场标 whole: true = 整句一起出现（跟唱填色只配这种）。
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util
    const { clamp, clamp01, lerp, E, rnd, rsym } = U
    const { enter, exit, hold, decor, cam } = L._reg
    const stag = (p, k, span) => clamp01((p - k * span) / Math.max(0.0001, 1 - span))
    const TAU = Math.PI * 2

    // ── 入场 ────────────────────────────────────────────────────────

    enter('scramble', {
      name: '乱序落位',
      desc: '每个字从随机方向、随机先后落到位置上 —— 乱中见序',
      w: 1.2,
      apply(env, c, p) {
        const s = env.cut.seed || 7
        const at = rnd(s, c.i, 91) * 0.5
        const q = clamp01((p - at) / Math.max(0.1, 1 - at))
        const e = E.out(q)
        c.dx += (rnd(s, c.i, 92) - 0.5) * c.size * 3.2 * (1 - e)
        c.dy += (rnd(s, c.i, 93) - 0.5) * c.size * 2.4 * (1 - e)
        c.rot += (rnd(s, c.i, 94) - 0.5) * 60 * (1 - e)
        c.alpha *= q <= 0 ? 0 : clamp01(q * 2.2)
        c.trail = 0.5 * (1 - e)
      }
    })

    enter('dropIn', {
      name: '逐字坠落',
      desc: '一个一个从上面掉下来、砸到位置上弹一下',
      w: 1.4,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.5)
        if (q <= 0) {
          c.alpha = 0
          return
        }
        const e = E.back(q, 2.1)
        c.dy -= (1 - e) * c.size * 2.6
        c.alpha *= clamp01(q * 3)
        c.sy *= lerp(1.16, 1, E.out(q))
        c.sx *= lerp(0.9, 1, E.out(q))
        c.trail = 0.45 * (1 - E.out(q))
      }
    })

    enter('splitIn', {
      name: '左右收拢',
      desc: '奇偶字从两边飞进来合成一句',
      w: 1.1,
      apply(env, c, p) {
        const q = stag(p, c.k * 0.5, 0.35)
        const dir = c.i % 2 ? 1 : -1
        const e = E.outQ(q)
        c.dx += dir * (1 - e) * env.W * 0.4
        c.alpha *= clamp01(q * 2)
        c.trail = 0.6 * (1 - e)
      }
    })

    enter('squash', {
      name: '挤压弹入',
      desc: '压扁再弹回来，很有弹性 —— 可爱 / 综艺',
      w: 1.2,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.45)
        const e = E.back(q, 2.6)
        c.alpha *= clamp01(q * 4)
        c.sx *= lerp(1.5, 1, e)
        c.sy *= lerp(0.45, 1, e)
        c.dy += (1 - e) * c.size * 0.3
      }
    })

    enter('glitchIn', {
      name: '故障闪入',
      desc: '红青错位 + 抖动 + 闪几下才稳住 —— 电子 / 说唱',
      w: 1,
      apply(env, c, p) {
        const q = stag(p, c.k * 0.3, 0.3)
        const s = env.cut.seed || 3
        const f = Math.floor(p * 14)
        c.alpha *= q <= 0 ? 0 : rnd(s, f + c.i, 95) > 0.22 ? 1 : 0.25
        c.dx += (rnd(s, f + c.i, 96) - 0.5) * c.size * 0.7 * (1 - E.out(q))
        c.rgb = (1 - E.out(q)) * 1.4
        c.sx *= lerp(1.1, 1, E.out(q))
      }
    })

    enter('maskUp', {
      name: '遮罩上推',
      desc: '像被一层布从下往上揭开，字一个个露出来',
      w: 1.3,
      whole: true,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.5)
        c.clipY = [0.65 - 1.3 * E.outQ(q), 0.65]
        c.dy += (1 - E.outQ(q)) * c.size * 0.22
        c.alpha *= clamp01(q * 6)
      }
    })

    enter('rotIn', {
      name: '旋入',
      desc: '每个字转着进来，像翻过来摆好',
      w: 1,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.5)
        const e = E.out(q)
        c.rot += (1 - e) * (c.i % 2 ? 1 : -1) * 38
        c.sx *= lerp(0.7, 1, e)
        c.sy *= lerp(0.7, 1, e)
        c.alpha *= clamp01(q * 2)
      }
    })

    enter('blowIn', {
      name: '爆入',
      desc: '从很大猛缩到正常，带一点虚 —— 重拍第一下',
      w: 1,
      whole: true,
      apply(env, c, p) {
        const e = E.expo(p)
        c.sx *= lerp(3.2, 1, e)
        c.sy *= lerp(3.2, 1, e)
        c.blur += (1 - e) * 14
        c.alpha *= clamp01(p * 3)
      }
    })

    enter('expand', {
      name: '中心展开',
      desc: '所有字先叠在中间，再各自散到自己的位置',
      w: 1.1,
      whole: true,
      apply(env, c, p) {
        const e = E.out(p)
        c.dx -= c.ox * (1 - e)
        c.dy -= c.oy * (1 - e)
        c.sx *= lerp(0.6, 1, e)
        c.sy *= lerp(0.6, 1, e)
        c.alpha *= clamp01(p * 2.4)
      }
    })

    enter('swipeIn', {
      name: '横扫入',
      desc: '整句带着残影从一侧扫进来，一下定住',
      w: 1.2,
      whole: true,
      apply(env, c, p) {
        const e = E.expo(p)
        const dir = env.cut.index % 2 ? 1 : -1
        c.dx += dir * (1 - e) * env.W * 0.55
        c.alpha *= clamp01(p * 4)
        c.trail = 0.8 * (1 - e)
        c.blur += (1 - e) * 3
      }
    })

    enter('unfold', {
      name: '展开',
      desc: '横向从一条线拉开 —— 高级感、标题',
      w: 1,
      whole: true,
      apply(env, c, p) {
        const q = stag(p, c.k * 0.6, 0.4)
        const e = E.outQ(q)
        c.sx *= lerp(0.04, 1, e)
        c.alpha *= clamp01(q * 3)
      }
    })

    // ── 退场 ────────────────────────────────────────────────────────

    exit('fallOut', {
      name: '坠落',
      desc: '一个个带加速掉下去，还会转',
      w: 1.1,
      apply(env, c, p) {
        const s = env.cut.seed || 5
        const q = stag(p, c.k * 0.6, 0.4)
        c.dy += q * q * c.size * 7
        c.rot += q * (rnd(s, c.i, 97) - 0.5) * 90
        c.alpha *= 1 - E.in(q)
      }
    })

    exit('spinOut', {
      name: '旋出',
      w: 0.9,
      apply(env, c, p) {
        c.rot += E.in(p) * 70 * (c.i % 2 ? 1 : -1)
        c.sx *= 1 - E.in(p)
        c.sy *= 1 - E.in(p)
        c.alpha *= 1 - E.in(p)
      }
    })

    exit('stretchOut', {
      name: '拉长',
      desc: '横向拉成一条线消失',
      w: 1,
      apply(env, c, p) {
        c.sx *= lerp(1, 3.4, E.in(p))
        c.sy *= lerp(1, 0.18, E.in(p))
        c.alpha *= 1 - E.in(p)
        c.blur += E.in(p) * 6
      }
    })

    exit('maskDown', {
      name: '遮罩下收',
      w: 1.1,
      apply(env, c, p) {
        const q = stag(p, c.k * 0.5, 0.4)
        c.clipY = [-0.65, 0.65 - 1.3 * E.inOut(q)]
        c.dy += E.in(q) * c.size * 0.2
      }
    })

    exit('glitchOut', {
      name: '故障散',
      w: 0.9,
      apply(env, c, p) {
        const s = env.cut.seed || 11
        const f = Math.floor(p * 12)
        c.rgb = E.in(p) * 2
        c.dx += (rnd(s, f + c.i, 98) - 0.5) * c.size * 1.6 * E.in(p)
        c.alpha *= rnd(s, f + c.i, 99) > p * 0.9 ? 1 - E.in(p) * 0.6 : 0
      }
    })

    exit('collapse', {
      name: '向中心收拢',
      w: 1,
      apply(env, c, p) {
        const e = E.inOut(p)
        c.dx -= c.ox * e
        c.dy -= c.oy * e
        c.sx *= 1 - e * 0.7
        c.sy *= 1 - e * 0.7
        c.alpha *= 1 - E.in(p)
      }
    })

    exit('flashOut', {
      name: '闪白消失',
      desc: '猛亮一下然后没了 —— 卡点收尾',
      w: 0.8,
      apply(env, c, p) {
        const e = E.in(p)
        c.glow += (1 - e) * 2.4
        c.sx *= 1 + e * 0.25
        c.sy *= 1 + e * 0.25
        c.alpha *= clamp01(1 - e * 1.6)
      }
    })

    // ── 停留 ────────────────────────────────────────────────────────

    hold('wave', {
      name: '波浪',
      desc: '一串字像波浪一样起伏（错开相位）',
      w: 1.3,
      apply(env, c, a) {
        c.dy += Math.sin(env.ltb * 2.2 - c.k * 3.4) * c.size * 0.055 * a
        c.rot += Math.cos(env.ltb * 2.2 - c.k * 3.4) * 2.2 * a
      }
    })

    hold('float', {
      name: '浮动',
      desc: '每个字各自慢慢飘，幅度很小但画面活',
      w: 1.5,
      apply(env, c, a) {
        const s = env.cut.seed || 2
        c.dx += Math.sin(env.ltb * (0.5 + rnd(s, c.i, 101) * 0.5) + c.i) * c.size * 0.03 * a
        c.dy += Math.cos(env.ltb * (0.4 + rnd(s, c.i, 102) * 0.5) + c.i * 1.7) * c.size * 0.04 * a
      }
    })

    hold('tremble', {
      name: '颤抖',
      desc: '一直在抖，情绪很满的句子用',
      w: 0.8,
      apply(env, c, a) {
        const s = env.cut.seed || 4
        const f = env.step
        c.dx += (rnd(s, f + c.i, 103) - 0.5) * c.size * 0.055 * a
        c.dy += (rnd(s, f + c.i, 104) - 0.5) * c.size * 0.055 * a
      }
    })

    hold('shine', {
      name: '流光',
      desc: '一道高光顺着字扫过去，扫到的字亮一下',
      w: 1.2,
      apply(env, c, a) {
        const p = (env.ltb * 0.42) % 1.6
        const d = Math.abs(c.k - p)
        const hit = clamp01(1 - d / 0.22)
        c.glow += hit * 1.6 * a
        c.sx *= 1 + hit * 0.04 * a
        c.sy *= 1 + hit * 0.04 * a
      }
    })

    hold('swell', {
      name: '逐字涨落',
      desc: '一个字一个字涨起来又落下，跟着拍子',
      w: 1.1,
      apply(env, c, a) {
        const ph = env.ltb * 2.6 - c.k * 2.2
        const v = Math.max(0, Math.sin(ph)) * (0.6 + (env.beatPulse || 0) * 0.6)
        c.sx *= 1 + v * 0.07 * a
        c.sy *= 1 + v * 0.07 * a
        c.dy -= v * c.size * 0.03 * a
      }
    })

    hold('tilt', {
      name: '摇摆',
      desc: '整句轻轻左右摇，字也跟着转一点',
      w: 1,
      apply(env, c, a) {
        const v = Math.sin(env.ltb * 0.8)
        c.rot += v * 1.6 * a
        c.dx += v * c.size * 0.02 * a
      }
    })

    // ── 运镜 ────────────────────────────────────────────────────────

    const camP = (env) => clamp01(env.lt / Math.max(0.6, env.cut.d))

    cam('zoomIn', {
      name: '快推',
      desc: '一上来就推进去，到后面慢下来 —— 冲击句',
      w: 1.2,
      get(env) {
        return { s: 1 + 0.1 * E.expo(camP(env)) }
      }
    })

    cam('rotDrift', {
      name: '旋转漂移',
      desc: '一边极慢地转一边移，长镜头不死图',
      w: 1.3,
      get(env) {
        const p = camP(env)
        const dir = env.cut.index % 2 ? 1 : -1
        return { s: 1.04, rot: dir * (-0.7 + 1.4 * p), x: dir * (-0.008 + 0.016 * p), y: 0.006 * dir }
      }
    })

    cam('whip', {
      name: '甩镜',
      desc: '开头猛甩一下进画，立刻定住',
      w: 1,
      get(env) {
        const q = E.expo(clamp01(env.lt / 0.42))
        const dir = env.cut.index % 2 ? 1 : -1
        return { s: 1 + 0.03 * (1 - q), x: dir * 0.16 * (1 - q), rot: dir * 1.6 * (1 - q) }
      }
    })

    cam('handheld', {
      name: '手持',
      desc: '像手端着拍，一直有细微的晃',
      w: 1.4,
      get(env) {
        const s = env.cut.seed || 9
        const f = env.step
        return {
          s: 1.03,
          x: (rsym(s, f, 105) + rsym(s, f + 1, 106)) * 0.0022,
          y: (rsym(s, f, 107) + rsym(s, f + 1, 108)) * 0.0022,
          rot: rsym(s, f, 109) * 0.12
        }
      }
    })

    cam('dollyBeat', {
      name: '随拍推进',
      desc: '每个拍点往前顶一下，顶完回落 —— 卡点',
      w: 1.1,
      get(env) {
        return { s: 1 + 0.012 * camP(env) + Math.pow(env.beatPulse || 0, 1.6) * 0.035 }
      }
    })

    // ── 装饰 ────────────────────────────────────────────────────────

    decor('brackets', {
      name: '方括号',
      desc: '左右两个厚括号把句子夹住',
      w: 1.3,
      draw(env, box, P, phase) {
        if (phase !== 'under') return
        const { ctx, th } = env
        const a = E.outQ(clamp01(env.lt / 0.3)) * (1 - E.in(env.pOut))
        const h = box.h * 0.9
        const w = Math.max(3, box.h * 0.055)
        const arm = h * 0.3
        const pad = box.h * 0.26
        ctx.save()
        ctx.strokeStyle = U.rgba(P.v % 2 ? th.accent : th.fg, a * 0.9)
        ctx.lineWidth = w
        ctx.lineCap = 'square'
        for (const dir of [-1, 1]) {
          const x = box.cx + dir * (box.w / 2 + pad)
          ctx.beginPath()
          ctx.moveTo(x - dir * arm, box.cy - h / 2)
          ctx.lineTo(x, box.cy - h / 2)
          ctx.lineTo(x, box.cy + h / 2)
          ctx.lineTo(x - dir * arm, box.cy + h / 2)
          ctx.stroke()
        }
        ctx.restore()
      }
    })

    decor('cross', {
      name: '准星',
      desc: '四个方向的十字刻线，科技 / 瞄准感',
      w: 1,
      draw(env, box, P, phase) {
        if (phase !== 'over') return
        const { ctx, th, W, H } = env
        const a = E.out(clamp01(env.lt / 0.35)) * (1 - E.in(env.pOut))
        const len = Math.min(W, H) * 0.035
        const pad = box.h * 0.4
        ctx.save()
        ctx.strokeStyle = U.rgba(th.accent, a * 0.85)
        ctx.lineWidth = Math.max(1.5, Math.min(W, H) * 0.0022)
        const pts = [
          [box.cx, box.y0 - pad],
          [box.cx, box.y1 + pad],
          [box.x0 - pad, box.cy],
          [box.x1 + pad, box.cy]
        ]
        pts.forEach(([x, y], i) => {
          ctx.beginPath()
          if (i < 2) {
            ctx.moveTo(x - len, y)
            ctx.lineTo(x + len, y)
            ctx.moveTo(x, y - len * 0.5)
            ctx.lineTo(x, y + len * 0.5)
          } else {
            ctx.moveTo(x, y - len)
            ctx.lineTo(x, y + len)
            ctx.moveTo(x - len * 0.5, y)
            ctx.lineTo(x + len * 0.5, y)
          }
          ctx.stroke()
        })
        ctx.restore()
      }
    })

    decor('arrowMark', {
      name: '箭头',
      desc: '一支箭指向句子，划进来',
      w: 1,
      draw(env, box, P, phase) {
        if (phase !== 'under') return
        const { ctx, th } = env
        const q = E.outQ(clamp01(env.lt / 0.4))
        const a = q * (1 - E.in(env.pOut))
        const left = P.v % 2 === 0
        const len = box.w * 0.3 * q
        const y = box.cy + box.h * (P.v > 1 ? 0.38 : -0.42)
        const x0 = left ? box.x0 - box.h * 0.5 - len : box.x1 + box.h * 0.5 + len
        const x1 = left ? box.x0 - box.h * 0.22 : box.x1 + box.h * 0.22
        ctx.save()
        ctx.strokeStyle = U.rgba(th.accent, a)
        ctx.lineWidth = Math.max(2, box.h * 0.035)
        ctx.beginPath()
        ctx.moveTo(x0, y)
        ctx.lineTo(x1, y)
        const d = (left ? 1 : -1) * box.h * 0.14
        ctx.lineTo(x1 - d, y - d * 0.8)
        ctx.moveTo(x1, y)
        ctx.lineTo(x1 - d, y + d * 0.8)
        ctx.stroke()
        ctx.restore()
      }
    })

    decor('tape', {
      name: '胶带',
      desc: '两段半透明胶带斜贴在字块的角上，拼贴 / 手作感',
      w: 1,
      draw(env, box, P, phase) {
        if (phase !== 'over') return
        const { ctx, th } = env
        const a = E.outQ(clamp01(env.lt / 0.3)) * (1 - E.in(env.pOut))
        // 胶带要压在字块的角上（一半盖住字、一半露在外面），不然就是一块没来由的灰方块
        const w = Math.max(box.w * 0.24, box.h * 0.55)
        const h = Math.max(12, box.h * 0.18)
        const corners = P.v % 2 ? [[-1, -1], [1, 1]] : [[1, -1], [-1, 1]]
        for (const [sx, sy] of corners) {
          ctx.save()
          ctx.translate(box.cx + sx * box.w * 0.5, box.cy + sy * box.h * 0.5)
          ctx.rotate(sx * sy * -0.72)
          const col = th.dark === false ? th.sub : th.fg
          const grd = ctx.createLinearGradient(-w / 2, 0, w / 2, 0)
          grd.addColorStop(0, U.rgba(col, a * 0.1))
          grd.addColorStop(0.5, U.rgba(col, a * 0.28))
          grd.addColorStop(1, U.rgba(col, a * 0.1))
          ctx.fillStyle = grd
          ctx.fillRect(-w / 2, -h / 2, w, h)
          ctx.strokeStyle = U.rgba(col, a * 0.2)
          ctx.lineWidth = 1
          ctx.strokeRect(-w / 2, -h / 2, w, h)
          ctx.restore()
        }
      }
    })

    decor('scribble', {
      name: '涂画',
      desc: '手写的波浪线 / 乱画，批注感',
      w: 1,
      draw(env, box, P, phase) {
        if (phase !== 'over') return
        const { ctx, th } = env
        const q = clamp01(env.lt / 0.5)
        const a = (1 - E.in(env.pOut)) * 0.9
        const y = box.y1 + box.h * 0.22
        const w = box.w * 0.9 * E.outQ(q)
        const amp = box.h * 0.06
        ctx.save()
        ctx.strokeStyle = U.rgba(th.accent, a)
        ctx.lineWidth = Math.max(2, box.h * 0.022)
        ctx.lineCap = 'round'
        ctx.beginPath()
        for (let i = 0; i <= 40; i += 1) {
          const k = i / 40
          const x = box.cx - (box.w * 0.9) / 2 + w * k
          const yy = y + Math.sin(k * 11 + P.v) * amp * (1 - k * 0.3)
          if (i === 0) ctx.moveTo(x, yy)
          else ctx.lineTo(x, yy)
        }
        ctx.stroke()
        ctx.restore()
      }
    })

    decor('ticks', {
      name: '刻度',
      desc: '一排细刻度 + 一个滑块，像仪表',
      w: 1.1,
      draw(env, box, P, phase) {
        if (phase !== 'under') return
        const { ctx, th, W, H } = env
        const a = E.out(clamp01(env.lt / 0.4)) * (1 - E.in(env.pOut))
        const y = P.v % 2 ? box.y0 - box.h * 0.3 : box.y1 + box.h * 0.3
        const n = 18
        const w = box.w * 1.02
        const x0 = box.cx - w / 2
        ctx.save()
        ctx.strokeStyle = U.rgba(th.line, a * 0.8)
        ctx.lineWidth = Math.max(1, Math.min(W, H) * 0.0014)
        for (let i = 0; i <= n; i += 1) {
          const x = x0 + (w * i) / n
          const big = i % 5 === 0
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x, y + (big ? box.h * 0.1 : box.h * 0.05))
          ctx.stroke()
        }
        const p = clamp01(env.lt / Math.max(0.4, env.cut.d))
        ctx.fillStyle = U.rgba(th.accent, a)
        ctx.fillRect(x0 + w * p - Math.max(1.5, w * 0.004), y - box.h * 0.04, Math.max(3, w * 0.008), box.h * 0.16)
        ctx.restore()
      }
    })

    decor('ring', {
      name: '圆圈',
      desc: '一笔画的圆圈把字圈起来（手写感）',
      w: 1.1,
      draw(env, box, P, phase) {
        if (phase !== 'over') return
        const { ctx, th } = env
        const q = E.outQ(clamp01(env.lt / 0.55))
        const a = (1 - E.in(env.pOut)) * 0.95
        const rx = box.w * 0.62
        const ry = box.h * 0.78
        ctx.save()
        ctx.translate(box.cx, box.cy)
        ctx.rotate(((P.v % 3) - 1) * 0.06)
        ctx.strokeStyle = U.rgba(th.accent, a)
        ctx.lineWidth = Math.max(2, box.h * 0.025)
        ctx.lineCap = 'round'
        ctx.beginPath()
        const from = -1.9
        const to = from + TAU * 1.06 * q
        for (let i = 0; i <= 60; i += 1) {
          const k = i / 60
          const ang = lerp(from, to, k)
          const wob = 1 + Math.sin(ang * 3 + P.v) * 0.02
          const x = Math.cos(ang) * rx * wob
          const y = Math.sin(ang) * ry * wob
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.stroke()
        ctx.restore()
      }
    })

    // 新模板挂到各个主题的偏好里（没有这一步，老主题永远用不到上面这些）
    if (L._growThemes) L._growThemes()
    void clamp
  })()

  /* =============================================================================
   * 扩展包四：垫底层 + 元数据层。
   *
   * 这两层是「一帧看起来有没有设计过」的分水岭，参考 JIZURA 字面的三条构图铁律：
   *   ① 巨字低对比垫底（和底色只差 13~17% 对比、0.6~1.05 倍画幅、出血裁切）
   *      + 真正要读的歌词只占 H*0.06~0.2 压在它让出的那一侧 —— 最大最小字号差 10 倍以上。
   *   ② 每一帧都带等宽小字（行号 / 时间码 / 字数 / BPM / 注释）+ 一条从 0 长到满的细线，
   *      把主文字锁在一条轴线上。
   *   ③ 固定边距、强对齐轴，留白是算出来的不是随手留的。
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util
    const { clamp, clamp01, lerp, E } = U
    const UNDERS = {}
    const METAS = {}
    const under = (k, d) => (UNDERS[k] = Object.assign({ key: k, w: 1 }, d))
    const meta = (k, d) => (METAS[k] = Object.assign({ key: k, w: 1 }, d))

    /** 直接画一段大字（不参与逐字动画）：返回这块的宽度 */
    function slab(ctx, text, o) {
      const arr = [...String(text)]
      if (!arr.length) return 0
      const size = o.size
      const track = o.track === undefined ? 0.02 : o.track
      let w = 0
      for (const ch of arr) w += U.adv(o.font, ch) * size + track * size
      w -= track * size
      ctx.save()
      ctx.translate(o.x, o.y)
      if (o.rot) ctx.rotate((o.rot * Math.PI) / 180)
      if (o.sx || o.sy) ctx.scale(o.sx || 1, o.sy || 1)
      ctx.font = `${size.toFixed(1)}px ${o.font}`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      let x = o.align === 'center' ? -w / 2 : o.align === 'right' ? -w : 0
      for (const ch of arr) {
        const aw = U.adv(o.font, ch) * size
        if (o.outline) {
          ctx.strokeStyle = U.rgba(o.color, o.alpha)
          ctx.lineWidth = Math.max(1, size * (o.outline === true ? 0.006 : o.outline))
          ctx.strokeText(ch, x + aw / 2, 0)
        } else {
          ctx.fillStyle = U.rgba(o.color, o.alpha)
          ctx.fillText(ch, x + aw / 2, 0)
        }
        x += aw + track * size
      }
      ctx.restore()
      return w
    }
    /** 句子里最有「分量」的一个字（优先汉字，跳过虚词和标点） */
    function heroChar(text) {
      const arr = [...String(text).replace(/\s/g, '')]
      const good = arr.filter((c) => U.HAN.test(c) && !U.PARTICLE.has(c) && !U.PUNCT.test(c))
      if (good.length) return good[Math.min(good.length - 1, Math.floor(good.length / 2))]
      return arr.find((c) => !U.PUNCT.test(c)) || arr[0] || ''
    }

    // ── 垫底层 ──────────────────────────────────────────────────────

    under('none', { name: '不垫', w: 0.5, draw() { } })

    under('giantChar', {
      name: '巨字',
      desc: '句中一个关键字放到比画面还大，低对比垫在底下，慢慢收一点',
      w: 2.4,
      draw(e) {
        const { ctx, W, H, th, cut, lt, pOut } = e
        const ch = heroChar(cut.text)
        if (!ch) return
        const size = Math.max(W, H) * (W > H ? 1.02 : 1.05)
        const k = E.out(clamp01(lt / 1.2))
        const s = lerp(1.08, 1, k) * (1 + 0.012 * (e.beatPulse || 0))
        const a = (1 - E.in(pOut) * 0.6) * (e.P.outline ? 0.7 : 1)
        slab(ctx, ch, {
          size: size * s,
          font: th.fonts.display,
          x: W * (e.P.x === undefined ? 0.5 : e.P.x),
          y: H * (e.P.y === undefined ? 0.5 : e.P.y),
          align: 'center',
          color: e.P.accent ? U.mix(th.bg, th.accent, 0.22) : th.dim,
          alpha: a,
          outline: e.P.outline ? 0.004 : false
        })
      }
    })

    under('cropLine', {
      name: '见切整句',
      desc: '整句放到 H*0.66 顶在画面边上、只露大半截，主歌词压在另一侧',
      w: 1.8,
      draw(e) {
        const { ctx, W, H, th, cut, lt, pOut } = e
        const text = String(cut.text || '').replace(/\s/g, '')
        if (!text) return
        const vert = H > W && e.P.vert
        const n = [...text].length
        /**
         * 整句垫底要按「最多比画幅宽一成」反推字号 —— 不然 7 个字按 H*0.66 排出去有两倍半画面宽，
         * 只看得见中间两个字的腰，像乱码。出血是故意的，但得露出一半以上。
         */
        const size = vert ? Math.min((H * 0.66) / Math.max(1, n), W * 0.42) : Math.min(H * 0.66, (W * 1.1) / Math.max(1, n))
        const k = E.outQ(clamp01(lt / 0.8))
        const a = (1 - E.in(pOut) * 0.7) * 0.95
        const drift = (e.P.dir || 1) * W * 0.14 * (0.5 - 0.5 * Math.cos(lt * 0.5))
        if (vert) {
          // 竖排贴右边
          const x = W * 0.72
            ;[...text].forEach((ch, i) => {
              slab(ctx, ch, { size, font: th.fonts.display, x, y: H * 0.1 + i * size * 1.02 + drift * 0.1, align: 'center', color: th.dim, alpha: a })
            })
          return
        }
        slab(ctx, text, {
          size,
          font: th.fonts.display,
          x: W * (e.P.left ? 0.02 : 0.98) + drift * 0.2,
          y: H * (e.P.top ? 0.12 : 0.9) * lerp(1.04, 1, k),
          align: e.P.left ? 'left' : 'right',
          color: e.P.outline ? th.sub : th.dim,
          alpha: e.P.outline ? a * 0.55 : a,
          outline: e.P.outline ? 0.005 : false,
          track: -0.02
        })
      }
    })

    under('bigNumber', {
      name: '巨大数字',
      desc: '半个画面高的数字（第几句 / 句里的数字），纪录片 / 杂志感',
      w: 1.2,
      draw(e) {
        const { ctx, W, H, th, cut, lt, pOut } = e
        const m = /([0-9０-９]+|[零一二三四五六七八九十百千万亿两]+)/.exec(String(cut.text || ''))
        const num = m ? m[1] : String((cut.line | 0) + 1).padStart(2, '0')
        const size = H * 0.5
        slab(ctx, num, {
          size,
          font: th.fonts.display,
          x: W * (e.P.right ? 0.94 : 0.06),
          y: H * (e.P.bottom ? 0.72 : 0.32),
          align: e.P.right ? 'right' : 'left',
          color: th.dim,
          alpha: (1 - E.in(pOut) * 0.6) * E.out(clamp01(lt / 0.5)),
          track: -0.04
        })
      }
    })

    under('repeatRows', {
      name: '重复行墙',
      desc: '整句横向重复几遍铺成三排，极淡，慢慢横飘',
      w: 1.4,
      draw(e) {
        const { ctx, W, H, th, cut, lt, pOut } = e
        const text = String(cut.text || '').replace(/\s/g, '')
        if (!text) return
        const rows = e.P.rows || 3
        const size = H * (0.3 / Math.max(1, rows * 0.7))
        const unit = `${text}　`
        const reps = Math.ceil(W / Math.max(1, [...unit].length * size * 0.72)) + 2
        const line = unit.repeat(reps)
        const a = (1 - E.in(pOut) * 0.6) * E.out(clamp01(lt / 0.6))
        for (let r = 0; r < rows; r += 1) {
          const dir = r % 2 ? -1 : 1
          const y = H * (0.5 + (r - (rows - 1) / 2) * 0.26)
          const off = ((lt * 20 * dir) % (size * 2)) - size
          slab(ctx, line, { size, font: th.fonts.display, x: -size + off, y, align: 'left', color: th.dim, alpha: a })
        }
      }
    })

    under('zoomEcho', {
      name: '同心回声',
      desc: '同一句话等比放大叠成好几层，从密集里跳出主文字',
      w: 1.1,
      draw(e) {
        const { ctx, W, H, th, cut, lt, pOut } = e
        const text = String(cut.text || '').replace(/\s/g, '')
        if (!text) return
        const base = Math.min((W * 0.62) / Math.max(1, [...text].length), H * 0.16)
        const q = e.P.q || 1.46
        const a0 = (1 - E.in(pOut) * 0.6) * E.out(clamp01(lt / 0.7))
        const phase = (lt * 0.42) % 1
        for (let k = 6; k >= 1; k -= 1) {
          const s = base * Math.pow(q, k + phase)
          if (s > Math.max(W, H) * 1.6) continue
          const a = a0 * 0.5 * (1 - k / 7)
          slab(ctx, text, {
            size: s,
            font: th.fonts.display,
            x: W / 2,
            y: H / 2,
            align: 'center',
            color: k % 2 ? th.dim : th.sub,
            alpha: k % 2 ? a : a * 0.5,
            outline: k % 2 ? false : 0.008
          })
        }
      }
    })

    under('bandPlate', {
      name: '色块底板',
      desc: '一条占画面三成高的强调色块压在后面，主文字骑在边界上',
      w: 1.3,
      draw(e) {
        const { ctx, W, H, th, lt, pOut } = e
        const hh = H * (e.P.h || 0.32)
        const y = H * (e.P.y === undefined ? 0.5 : e.P.y) - hh / 2
        const k = E.outQ(clamp01(lt / 0.42))
        const a = (1 - E.in(pOut) * 0.8) * 0.95
        ctx.fillStyle = U.rgba(e.P.accent ? th.accent : th.plate, a)
        const w = W * lerp(0.1, 1.04, k)
        ctx.fillRect(e.P.right ? W - w : 0, y, w, hh)
      }
    })

    L.UNDERS = UNDERS
    L._reg.under = under

    // ── 元数据层 ────────────────────────────────────────────────────

    const tcode = (t) => {
      const s = Math.max(0, t)
      return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}`
    }
    /** 等宽小字：字号恒定（不跟主文字缩放），所以主文字越大、对比越拉开 */
    const metaSize = (W, H) => clamp(Math.min(W, H) * 0.021, 11, 30)

    meta('none', { name: '不标', w: 0.4, draw() { } })

    meta('lineNo', {
      name: '行号',
      desc: '主文字上方 No.03 + 一条从 0 长到文字宽的细线',
      w: 2.2,
      draw(e) {
        const { ctx, W, H, th, cut, box, lt, pOut } = e
        const ls = metaSize(W, H)
        const a = E.out(clamp01(lt / 0.4)) * (1 - E.in(pOut))
        const x = box.x0
        const y = box.y0 - ls * 1.8
        ctx.save()
        ctx.font = `${ls.toFixed(1)}px ${th.fonts.meta}`
        ctx.fillStyle = U.rgba(th.accent, a)
        ctx.textAlign = 'left'
        ctx.textBaseline = 'middle'
        ctx.letterSpacing = `${ls * 0.28}px`
        ctx.fillText(`No.${String((cut.line | 0) + 1).padStart(2, '0')}`, x, y)
        ctx.fillStyle = U.rgba(th.sub, a * 0.8)
        ctx.textAlign = 'right'
        ctx.fillText(`${[...String(cut.text || '').replace(/\s/g, '')].length} 字`, box.x1, y)
        ctx.restore()
        ctx.strokeStyle = U.rgba(th.line, a * 0.7)
        ctx.lineWidth = Math.max(1, Math.min(W, H) * 0.0014)
        ctx.beginPath()
        ctx.moveTo(x, y + ls * 0.9)
        ctx.lineTo(x + (box.x1 - box.x0) * E.outQ(clamp01(lt / 0.6)), y + ls * 0.9)
        ctx.stroke()
      }
    })

    meta('timecode', {
      name: '时间码',
      desc: '文字下方时间码 + 一条贯通的细线，纪录 / 胶片感',
      w: 1.8,
      draw(e) {
        const { ctx, W, H, th, cut, box, t, lt, pOut } = e
        const ls = metaSize(W, H)
        const a = E.out(clamp01(lt / 0.4)) * (1 - E.in(pOut))
        const y = box.y1 + ls * 1.7
        ctx.strokeStyle = U.rgba(th.line, a * 0.6)
        ctx.lineWidth = Math.max(1, Math.min(W, H) * 0.0014)
        ctx.beginPath()
        ctx.moveTo(box.x0, y - ls)
        ctx.lineTo(box.x0 + (box.x1 - box.x0) * E.outQ(clamp01(lt / 0.55)), y - ls)
        ctx.stroke()
        ctx.save()
        ctx.font = `${ls.toFixed(1)}px ${th.fonts.meta}`
        ctx.textBaseline = 'middle'
        ctx.letterSpacing = `${ls * 0.22}px`
        ctx.fillStyle = U.rgba(th.sub, a * 0.9)
        ctx.textAlign = 'left'
        ctx.fillText(tcode(t), box.x0, y)
        ctx.fillStyle = U.rgba(th.accent, a)
        ctx.textAlign = 'right'
        ctx.fillText(`CUT ${String((cut.index | 0) + 1).padStart(2, '0')}`, box.x1, y)
        ctx.restore()
      }
    })

    meta('noteSide', {
      name: '侧注',
      desc: '文字左侧竖排小字（注释 / 翻译 / 段落名）+ 一条竖线',
      w: 1.4,
      draw(e) {
        const { ctx, W, H, th, cut, box, lt, pOut } = e
        const ls = metaSize(W, H)
        const a = E.out(clamp01(lt / 0.45)) * (1 - E.in(pOut))
        const txt = String(cut.note || `PART ${String.fromCharCode(65 + (cut.part | 0))}`)
        const x = box.x0 - ls * 1.6
        ctx.strokeStyle = U.rgba(th.accent, a * 0.8)
        ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.0022)
        ctx.beginPath()
        ctx.moveTo(x + ls * 0.5, box.cy - (box.h / 2) * E.outQ(clamp01(lt / 0.5)))
        ctx.lineTo(x + ls * 0.5, box.cy + (box.h / 2) * E.outQ(clamp01(lt / 0.5)))
        ctx.stroke()
        ctx.save()
        ctx.translate(x, box.cy)
        ctx.rotate(-Math.PI / 2)
        ctx.font = `${ls.toFixed(1)}px ${th.fonts.meta}`
        ctx.fillStyle = U.rgba(th.sub, a * 0.95)
        ctx.textAlign = 'center'
        ctx.textBaseline = 'bottom'
        ctx.letterSpacing = `${ls * 0.3}px`
        ctx.fillText(txt.slice(0, 24), 0, 0)
        ctx.restore()
      }
    })

    meta('leader', {
      name: '引出线',
      desc: '从文字角上引一条折线出去，线尾标一行小字，技术图纸感',
      w: 1.3,
      draw(e) {
        const { ctx, W, H, th, cut, box, lt, pOut } = e
        const ls = metaSize(W, H)
        const a = E.out(clamp01(lt / 0.4)) * (1 - E.in(pOut))
        const k = E.outQ(clamp01(lt / 0.6))
        const right = (cut.seed >>> 5) % 2 === 0
        const sx = right ? box.x1 : box.x0
        const sy = box.y0 + box.h * 0.2
        const ex = sx + (right ? 1 : -1) * W * 0.1 * k
        const ey = sy - H * 0.07 * k
        ctx.strokeStyle = U.rgba(th.sub, a * 0.9)
        ctx.lineWidth = Math.max(1, Math.min(W, H) * 0.0014)
        ctx.beginPath()
        ctx.moveTo(sx, sy)
        ctx.lineTo(ex, ey)
        ctx.lineTo(ex + (right ? 1 : -1) * W * 0.05 * k, ey)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(sx, sy, Math.max(2, ls * 0.14), 0, Math.PI * 2)
        ctx.fillStyle = U.rgba(th.accent, a)
        ctx.fill()
        if (k > 0.7) {
          ctx.save()
          ctx.font = `${ls.toFixed(1)}px ${th.fonts.meta}`
          ctx.fillStyle = U.rgba(th.sub, a)
          ctx.textAlign = right ? 'left' : 'right'
          ctx.textBaseline = 'bottom'
          ctx.letterSpacing = `${ls * 0.2}px`
          ctx.fillText(String(cut.note || heroChar(cut.text) || '').slice(0, 16), ex + (right ? 1 : -1) * W * 0.055, ey - ls * 0.3)
          ctx.restore()
        }
      }
    })

    meta('corner', {
      name: '角标组',
      desc: '文字四角的坐标式小字（X/Y 数值 + 段落 + BPM），HUD 感',
      w: 1.2,
      draw(e) {
        const { ctx, W, H, th, cut, box, lt, pOut, plan } = e
        const ls = metaSize(W, H) * 0.92
        const a = E.out(clamp01(lt / 0.35)) * (1 - E.in(pOut)) * 0.9
        const pad = ls * 0.9
        ctx.save()
        ctx.font = `${ls.toFixed(1)}px ${th.fonts.meta}`
        ctx.fillStyle = U.rgba(th.sub, a)
        ctx.textBaseline = 'middle'
        ctx.letterSpacing = `${ls * 0.2}px`
        ctx.textAlign = 'left'
        ctx.fillText(`X${String(Math.round(box.x0)).padStart(4, '0')}`, box.x0, box.y0 - pad)
        ctx.fillText(`Y${String(Math.round(box.y1)).padStart(4, '0')}`, box.x0, box.y1 + pad)
        ctx.textAlign = 'right'
        ctx.fillText(`PART ${String.fromCharCode(65 + (cut.part | 0))}`, box.x1, box.y0 - pad)
        ctx.fillStyle = U.rgba(th.accent, a)
        ctx.fillText(plan && plan.beats && plan.beats.length > 2 ? `BPM ${Math.round(60 / Math.max(0.1, plan.beats[2] - plan.beats[1]))}` : `${(cut.d || 0).toFixed(1)}s`, box.x1, box.y1 + pad)
        ctx.restore()
      }
    })

    L.METAS = METAS
    L._reg.meta = meta
  })()

  /* =============================================================================
   * 扩展包五：按人家的构图配方做的版式。
   * 这几个和前面的不一样 —— 它们自己把一帧摆满（主文字 + 垫底 + 小字 + 线 + 色块），
   * 所以都标 under:false（不要外面再垫一层）。数字直接照抄 JIZURA 量过的比例。
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util
    const { clamp, clamp01, lerp, E, vlen } = U
    const { layout } = L._reg
    const blk = L._blk
    const TAU = Math.PI * 2

    /** 等宽小字：字号恒定，所以主文字越大对比越拉开 */
    const ms = (W, H) => clamp(Math.min(W, H) * 0.021, 11, 30)
    /** 直接画一行等宽小字 */
    function tag(ctx, text, x, y, size, col, a, align, font) {
      ctx.save()
      ctx.font = `${size.toFixed(1)}px ${font}`
      ctx.fillStyle = U.rgba(col, a)
      ctx.textAlign = align || 'left'
      ctx.textBaseline = 'middle'
      ctx.letterSpacing = `${size * 0.26}px`
      ctx.fillText(String(text), x, y)
      ctx.restore()
    }
    /** 一条从 0 长到满的细线 */
    function hair(ctx, x, y, w, a, col, lw) {
      ctx.save()
      ctx.strokeStyle = U.rgba(col, a)
      ctx.lineWidth = Math.max(1, lw)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + w, y)
      ctx.stroke()
      ctx.restore()
    }
    const heroWord = (text) => {
      const arr = [...String(text).replace(/\s/g, '')]
      const han = arr.filter((c) => U.HAN.test(c) && !U.PARTICLE.has(c))
      return han.length ? han[Math.floor(han.length / 2)] : arr[0] || ''
    }

    layout('cropGiant', {
      name: '见切大字',
      desc: '一个超大字贴边出血只露大半截（低对比），歌词小而清楚压在它让出的那一侧 —— 最通用的「有设计感」构图',
      // 垫底巨字的颜色是从底色推出来的，叠加层没有底色可依，画出来就是一块脏东西
      overlayOff: true,
      w: 1.6,
      under: false,
      fits: (n) => n >= 2 && n <= 16,
      plan(rng) {
        return { side: rng.chance(0.5) ? 1 : -1, low: rng.chance(0.55), outline: rng.chance(0.3), whole: rng.chance(0.35) }
      },
      build(env) {
        const { W, H, th, P, text, lt, pOut } = env
        // 巨字：整句或一个关键字，H*0.66，贴底 / 贴边，只有 16% 对比
        const gi = P.whole ? String(text).replace(/\s/g, '') : heroWord(text)
        // 整句垫底按宽度反推（最多比画幅宽一成），单字才敢用 H*0.92
        const gs = P.whole ? Math.min(H * 0.52, (W * 1.1) / Math.max(1, vlen(text))) : H * 0.92
        // 主歌词：H*0.19 上限、左对齐、固定边距 W*0.08
        const maxW = W * 0.62
        const size = L.fit(text, { maxW, maxH: H * 0.19, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.24 })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.24, per: L._autoPer(text, maxW, size) })
        const y = H * (P.low ? 0.66 : 0.34)
        const b = blk(g, W * 0.08 + g.w / 2, y, 'main')
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (!box) return
            const a = E.out(clamp01(lt / 0.6)) * (1 - E.in(pOut))
            if (phase === 'under') {
              // 巨字垫底（出血裁切、慢慢横漂）
              const drift = P.side * W * 0.05 * (0.5 - 0.5 * Math.cos(lt * 0.4))
              ctx.save()
              ctx.font = `${gs.toFixed(0)}px ${th.fonts.display}`
              ctx.textAlign = P.side > 0 ? 'right' : 'left'
              ctx.textBaseline = 'alphabetic'
              const gx = (P.side > 0 ? W * 1.04 : -W * 0.04) + drift
              const gy = P.low ? H * 0.42 : H * 1.08
              if (P.outline) {
                ctx.strokeStyle = U.rgba(th.sub, a * 0.5)
                ctx.lineWidth = Math.max(1, gs * 0.005)
                ctx.strokeText(gi, gx, gy)
              } else {
                ctx.fillStyle = U.rgba(th.dim, a)
                ctx.fillText(gi, gx, gy)
              }
              ctx.restore()
              return
            }
            // 小字 + 细线（锁住左对齐轴）
            const ls = ms(W, H)
            const k = E.outQ(clamp01(lt / 0.7))
            tag(ctx, `No.${String((env.cut.line | 0) + 1).padStart(2, '0')}`, box.x0, box.y0 - ls * 2.2, ls, th.accent, a, 'left', th.fonts.meta)
            tag(ctx, `${vlen(text)} 字`, box.x0 + ls * 5.4, box.y0 - ls * 2.2, ls * 0.92, th.sub, a * 0.8, 'left', th.fonts.meta)
            hair(ctx, box.x0, box.y0 - ls * 1.1, Math.min(box.w + ls * 2, W * 0.4) * k, a * 0.7, th.line, Math.min(W, H) * 0.0014)
          }
        }
      }
    })

    layout('kanjiFocus', {
      name: '一字压底',
      desc: '一个汉字放到比画面还大、低对比居中垫底，整句小字横跨它的腰 —— 字号差 13 倍',
      overlayOff: true,
      w: 1.2,
      under: false,
      emph: 1.8,
      fits: (n) => n >= 3 && n <= 18,
      plan(rng) {
        return { low: rng.chance(0.3), accent: rng.chance(0.3), dot: rng.chance(0.6) }
      },
      build(env) {
        const { W, H, th, P, text, lt, pOut } = env
        const ch = heroWord(text)
        const maxW = W * 0.7
        const size = L.fit(text, { maxW, maxH: H * 0.12, font: th.fonts.display, mode: 'h', track: 0.14, lead: 1.5 })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.14, lead: 1.5, per: L._autoPer(text, maxW, size) })
        const b = blk(g, W / 2, H * (P.low ? 0.74 : 0.5), 'main')
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (!box) return
            const a = E.out(clamp01(lt / 0.7)) * (1 - E.in(pOut))
            if (phase === 'under') {
              const gs = Math.min(W * 1.05, H * 1.02) * lerp(1.08, 1, E.out(clamp01(lt / 1.4)))
              ctx.save()
              ctx.font = `${gs.toFixed(0)}px ${th.fonts.display}`
              ctx.textAlign = 'center'
              ctx.textBaseline = 'middle'
              ctx.fillStyle = U.rgba(P.accent ? U.mix(th.bg, th.accent, 0.22) : th.dim, a)
              ctx.fillText(ch, W / 2, H * 0.5)
              ctx.restore()
              return
            }
            if (P.dot) {
              ctx.fillStyle = U.rgba(th.accent, a)
              ctx.beginPath()
              ctx.arc(box.cx, box.y0 - box.h * 0.55, Math.max(2, box.h * 0.1), 0, TAU)
              ctx.fill()
            }
            const k = E.outQ(clamp01(lt / 0.8))
            hair(ctx, box.x0, box.y1 + box.h * 0.5, box.w * k, a * 0.6, th.line, Math.min(W, H) * 0.0014)
          }
        }
      }
    })

    layout('poster', {
      name: '海报',
      desc: '固定边距 + 顶部标注行 + 撑满宽度的多行大字 + 对角 accent 圆 + 底部三栏信息，整帧十来个元素',
      // 底板和三栏信息要铺满整幅，叠加层上会把下面的画面糊掉
      overlayOff: true,
      w: 1,
      under: false,
      meta: false,
      hud: false,
      fits: (n) => n >= 2 && n <= 20,
      plan(rng) {
        return { circle: rng.chance(0.75), rTop: rng.chance(0.6), plate: rng.chance(0.25) }
      },
      build(env) {
        const { W, H, th, P, text, lt, pOut } = env
        const mx = W * 0.07
        const my = H * 0.07
        const ls = ms(W, H)
        const aw = W - mx * 2
        // 可用高度是算出来的：顶部标注 2.6 行、底部三栏 4.2 行
        const top = my + ls * 2.6
        const bot = H - my - ls * 4.2
        const avH = bot - top
        const rows = Math.max(1, Math.min(4, Math.round(vlen(text) / 4.6)))
        const size = L.fit(text, { maxW: aw, maxH: avH * 0.92, font: th.fonts.display, mode: 'h', track: -0.02, lead: 0.98, per: Math.ceil(vlen(text) / rows) })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: -0.02, lead: 0.98, per: Math.ceil(vlen(text) / rows), align: 'left' })
        const b = blk(g, mx + g.w / 2, top + avH * 0.52, 'main')
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            const a = E.out(clamp01(lt / 0.5)) * (1 - E.in(pOut))
            const k = E.outQ(clamp01(lt / 0.65))
            if (phase === 'under') {
              if (P.plate) {
                ctx.fillStyle = U.rgba(th.plate, a)
                ctx.fillRect(mx, top, aw, avH * k)
              }
              // accent 圆要放进文字让出来的那块空白，别压在字上
              if (P.circle && box) {
                const r = Math.min(aw, avH) * 0.24 * E.back(clamp01(lt / 0.6), 1.6)
                const free = W - mx - box.x1
                const cx = free > r * 1.7 ? box.x1 + free / 2 : mx + aw - r * 1.05
                const cy = free > r * 1.7 ? top + avH * (P.rTop ? 0.24 : 0.78) : P.rTop ? top + r * 1.05 : bot - r * 1.05
                ctx.fillStyle = U.rgba(th.accent, a * 0.9)
                ctx.beginPath()
                ctx.arc(cx, cy, Math.max(1, r), 0, TAU)
                ctx.fill()
              }
              return
            }
            // 顶部：LYRIC nn + 时间码 + 一条横线
            tag(ctx, `LYRIC ${String((env.cut.line | 0) + 1).padStart(2, '0')}`, mx, my + ls * 0.6, ls, th.sub, a, 'left', th.fonts.meta)
            tag(ctx, `${(env.cut.t || 0).toFixed(1)}s`, W - mx, my + ls * 0.6, ls, th.sub, a * 0.85, 'right', th.fonts.meta)
            hair(ctx, mx, my + ls * 1.7, aw * k, a * 0.6, th.line, Math.min(W, H) * 0.0014)
            // 底部：粗横条 + 三栏
            const by = H - my - ls * 3.2
            ctx.fillStyle = U.rgba(th.fg, a * 0.9)
            ctx.fillRect(mx, by, aw * k, Math.max(3, Math.min(W, H) * 0.008))
            const cw = aw / 3
            const cols = [['PART', String.fromCharCode(65 + (env.cut.part | 0))], ['No.', String((env.cut.line | 0) + 1).padStart(2, '0')], ['字数', String(vlen(text))]]
            cols.forEach(([kk, vv], i) => {
              const x = mx + cw * i + ls * 0.4
              tag(ctx, kk, x, by + ls * 1.5, ls * 0.85, th.sub, a * 0.95, 'left', th.fonts.meta)
              tag(ctx, vv, x, by + ls * 2.8, ls * 1.15, th.fg, a, 'left', th.fonts.meta)
              if (i > 0) {
                ctx.save()
                ctx.strokeStyle = U.rgba(th.line, a * 0.5)
                ctx.lineWidth = 1
                ctx.beginPath()
                ctx.moveTo(mx + cw * i, by + ls * 0.9)
                ctx.lineTo(mx + cw * i, by + ls * 3.3)
                ctx.stroke()
                ctx.restore()
              }
            })
            void box
          }
        }
      }
    })

    layout('bandHide', {
      name: '帯遮挡',
      desc: '每行歌词配一条满幅色块压住下半截，带内还滚着小字 —— 层级不靠字号靠遮挡',
      w: 1,
      under: false,
      overlay: 1.2,
      fits: (n) => n >= 2 && n <= 14,
      plan(rng) {
        // 歌词要能读，所以遮挡比人家轻一点（人家 0.30~0.38）
        return { cover: rng.range(0.2, 0.3), up: rng.chance(0.35), scroll: rng.range(40, 90) }
      },
      build(env) {
        const { W, H, th, P, text, lt, pOut, ltb } = env
        const maxW = W * 0.8
        const size = L.fit(text, { maxW, maxH: H * 0.3, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.32 })
        const per = L._autoPer(text, maxW, size)
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.32, per })
        const b = blk(g, W / 2, H / 2, 'main')
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'over' || !box) return
            const a = (1 - E.in(pOut)) * 0.97
            const rows = Math.max(1, g.rows)
            for (let r = 0; r < rows; r += 1) {
              const k = E.outQ(clamp01((lt - r * 0.08) / 0.4))
              if (k <= 0) continue
              const rowY = box.y0 + (box.h / rows) * (r + 0.5)
              const bh = size * (P.cover + 0.08)
              const y = P.up ? rowY - size * 0.58 : rowY + size * (0.5 - P.cover)
              const w = (W + 20) * k
              const x = r % 2 ? W + 10 - w : -10
              ctx.fillStyle = U.rgba(r % 2 ? th.accent : th.fg, a)
              ctx.fillRect(x, y, w, bh)
              // 带内滚动的小字
              const fs = bh * 0.44
              const unit = `${String(text).replace(/\s/g, '')} ／ `
              const reps = Math.ceil(W / Math.max(1, [...unit].length * fs * 0.7)) + 2
              const off = ((ltb * P.scroll * (r % 2 ? -1 : 1)) % (fs * 4)) - fs * 2
              ctx.save()
              ctx.beginPath()
              ctx.rect(x, y, w, bh)
              ctx.clip()
              tag(ctx, unit.repeat(reps), x + off, y + bh / 2, fs, r % 2 ? th.bg : th.bg, a * 0.75, 'left', th.fonts.meta)
              ctx.restore()
            }
          }
        }
      }
    })

    layout('subtitleBar', {
      name: '字幕带',
      desc: '上下黑边把画面压成宽银幕，背后巨字垫底，真正的歌词坐在底条里 —— 字号差 10 倍',
      overlayOff: true,
      w: 1,
      under: false,
      meta: false,
      hud: false,
      fits: (n) => n >= 2 && n <= 18,
      plan(rng) {
        return { barH: rng.range(0.1, 0.13), outline: rng.chance(0.4) }
      },
      build(env) {
        const { W, H, th, P, text, lt, pOut } = env
        const bh = H * P.barH * (H > W ? 0.62 : 1)
        const size = L.fit(text, { maxW: W * 0.84, maxH: bh * 0.62, font: th.fonts.display, mode: 'h', track: 0.04, lead: 1.1, per: 999 })
        const g = L.grid(text, { size: Math.min(size, Math.min(W, H) * 0.058), font: th.fonts.display, mode: 'h', track: 0.04, lead: 1.1, per: 999 })
        const b = blk(g, W / 2, H - bh * 0.5, 'main')
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            const a = E.out(clamp01(lt / 0.4)) * (1 - E.in(pOut))
            const ls = ms(W, H)
            if (phase === 'under') {
              // 背后巨字：只取前几个字，并按宽度反推字号（不然糊出画面只剩笔画）
              const head = String(text).replace(/\s/g, '').slice(0, 5)
              const hn = Math.max(1, [...head].length)
              const gs = Math.min(H * 0.6, (W * 1.02) / hn)
              ctx.save()
              ctx.font = `${gs.toFixed(0)}px ${th.fonts.display}`
              ctx.textAlign = 'center'
              ctx.textBaseline = 'middle'
              const gx = W / 2 + W * 0.03 * Math.sin(lt * 0.4)
              if (P.outline) {
                ctx.strokeStyle = U.rgba(th.sub, a * 0.4)
                ctx.lineWidth = Math.max(1, gs * 0.006)
                ctx.strokeText(head, gx, H * 0.45)
              } else {
                ctx.fillStyle = U.rgba(th.dim, a)
                ctx.fillText(head, gx, H * 0.45)
              }
              ctx.restore()
              // 上下黑条
              const k = E.expo(clamp01(lt / 0.5))
              ctx.fillStyle = U.rgba(th.dark === false ? th.fg : '#000000', 0.96)
              ctx.fillRect(0, 0, W, bh * k)
              ctx.fillRect(0, H - bh * k, W, bh * k)
              hair(ctx, 0, bh * k, W, a * 0.35, th.line, 1)
              hair(ctx, 0, H - bh * k, W, a * 0.35, th.line, 1)
              return
            }
            // 顶条里的 REC / 场号 / 时码
            if (Math.floor(env.ltb * 2) % 2 === 0) {
              ctx.fillStyle = U.rgba(th.accent, a * 0.9)
              ctx.beginPath()
              ctx.arc(W * 0.05, bh * 0.5, ls * 0.3, 0, TAU)
              ctx.fill()
            }
            tag(ctx, `REC  SCENE ${String((env.cut.part | 0) + 1).padStart(2, '0')} / CUT ${String((env.cut.index | 0) + 1).padStart(2, '0')}`, W * 0.07, bh * 0.5, Math.min(ls, bh * 0.3), th.dark === false ? th.bg : th.sub, a, 'left', th.fonts.meta)
            tag(ctx, `${(env.cut.t || 0).toFixed(2)}`, W * 0.95, bh * 0.5, Math.min(ls, bh * 0.3), th.dark === false ? th.bg : th.sub, a * 0.85, 'right', th.fonts.meta)
            void box
          }
        }
      }
    })

    layout('scaleSteps', {
      name: '级数递增',
      desc: '一句话切成几段，字号从头到尾等比放大 2~2.8 倍，共享一条基线，视线被推着走',
      w: 0.9,
      under: false,
      fits: (n) => n >= 4 && n <= 14,
      plan(rng) {
        return { ratio: rng.range(2, 2.8), vert: rng.chance(0.3), pt: rng.chance(0.5) }
      },
      build(env) {
        const { W, H, th, P, text, lt, pOut } = env
        const parts = L.group(L.chunks(text), clamp(Math.round(vlen(text) / 3), 2, 5)).map((x) => x.join(''))
        const kN = parts.length
        const f = parts.map((_, i) => Math.pow(P.ratio, kN > 1 ? i / (kN - 1) : 0))
        // 整组撑满 W*0.86，最大一段不超过 H*0.52
        let base = 1
        const widths = parts.map((s, i) => vlen(s) * f[i])
        const totalU = widths.reduce((a2, b2) => a2 + b2, 0) + (kN - 1) * 0.16
        base = Math.min((W * 0.86) / Math.max(0.001, totalU), (H * 0.52) / Math.max(0.001, f[kN - 1]))
        const chars = []
        let x = 0
        let gi = 0
        parts.forEach((s, i) => {
          const size = base * f[i]
          for (const ch of [...s]) {
            const aw = U.adv(th.fonts.display, ch) * size
            chars.push({ ch, x: x + aw / 2, y: -size * 0.5 + base * f[kN - 1] * 0.5, size, rot: 0, i: gi, row: i, col: 0 })
            x += aw
            gi += 1
          }
          x += size * 0.16
        })
        const w = x
        for (const c of chars) c.x -= w / 2
        const g = { chars, w, h: base * f[kN - 1] * 1.1, rows: 1 }
        return {
          blocks: [blk(g, W / 2, H * 0.52, 'main')],
          paint(ctx, phase, box) {
            if (phase !== 'over' || !box) return
            const a = E.out(clamp01(lt / 0.5)) * (1 - E.in(pOut))
            const k = E.outQ(clamp01(lt / 0.7))
            hair(ctx, box.x0, box.y1 + base * 0.14, box.w * k, a * 0.6, th.line, Math.min(W, H) * 0.0016)
            if (P.pt) {
              const ls = ms(W, H)
              parts.forEach((s, i) => {
                tag(ctx, `${Math.round(base * f[i])}pt`, box.x0 + box.w * ((i + 0.5) / kN), box.y1 + base * 0.14 + ls * 1.2, ls * 0.85, th.sub, a * 0.7, 'center', th.fonts.meta)
                void s
              })
            }
          }
        }
      }
    })

    // 新版式也要挂进各主题的偏好池
    const add = (themeKey, list) => {
      const th = L.THEMES[themeKey]
      if (!th || !th.layouts) return
      th.layouts = [...new Set([...th.layouts, ...list.filter((k) => L.LAYOUTS[k])])]
    }
    add('paperInk', ['cropGiant', 'kanjiFocus', 'poster', 'scaleSteps'])
    add('guochao', ['cropGiant', 'kanjiFocus', 'bandHide', 'poster', 'scaleSteps'])
    add('celadon', ['cropGiant', 'kanjiFocus', 'poster', 'subtitleBar'])
    add('neonNight', ['cropGiant', 'bandHide', 'subtitleBar', 'scaleSteps', 'poster'])
    add('cream', ['cropGiant', 'poster', 'bandHide', 'scaleSteps'])
    add('darkGold', ['cropGiant', 'kanjiFocus', 'poster', 'subtitleBar'])
    add('film', ['subtitleBar', 'poster', 'cropGiant', 'scaleSteps'])
    add('fluo', ['bandHide', 'cropGiant', 'scaleSteps', 'subtitleBar'])
    add('mist', ['cropGiant', 'kanjiFocus', 'poster', 'subtitleBar'])
    // 各主题的垫底 / 元数据偏好（没写 = 全都能用）
    const pref = (themeKey, unders, metas) => {
      const th = L.THEMES[themeKey]
      if (!th) return
      th.unders = unders.filter((k) => L.UNDERS[k])
      th.metas = metas.filter((k) => L.METAS[k])
    }
    pref('inkWhite', ['giantChar', 'cropLine', 'repeatRows', 'bigNumber', 'zoomEcho'], ['lineNo', 'timecode', 'corner', 'leader'])
    pref('paperInk', ['giantChar', 'cropLine', 'repeatRows'], ['noteSide', 'lineNo', 'leader'])
    pref('guochao', ['giantChar', 'cropLine', 'bandPlate', 'zoomEcho'], ['lineNo', 'corner', 'timecode'])
    pref('celadon', ['giantChar', 'cropLine', 'repeatRows'], ['noteSide', 'lineNo', 'timecode'])
    pref('neonNight', ['giantChar', 'zoomEcho', 'bigNumber', 'bandPlate'], ['corner', 'leader', 'timecode'])
    pref('cream', ['giantChar', 'repeatRows', 'bandPlate'], ['lineNo', 'noteSide'])
    pref('darkGold', ['giantChar', 'cropLine', 'repeatRows'], ['lineNo', 'noteSide', 'timecode'])
    pref('film', ['bigNumber', 'cropLine', 'repeatRows', 'giantChar'], ['timecode', 'corner', 'lineNo'])
    pref('fluo', ['zoomEcho', 'giantChar', 'bandPlate', 'bigNumber'], ['corner', 'lineNo', 'leader'])
    pref('mist', ['giantChar', 'cropLine', 'repeatRows'], ['noteSide', 'timecode', 'lineNo'])
    void lerp
  })()

  /* =============================================================================
   * 扩展包六：碎片级动画（拆笔画 / 偏旁）+ 满版词云。
   *
   * 碎片级是 JIZURA 四级动画里最里面那一级：整块 → 条带 → 每字 → **每笔画**。
   * 一个汉字被拆成偏旁和笔画（连通域），每件独立飞、转、缩 —— 「分解集合」「爆散」
   * 「笔画坠落」这三种只有拆件才做得出来，整字平移是做不出的。
   * 拆不开的字（独体字、标点、西文）自动退回整字动作，不会出事。
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util
    const { clamp, clamp01, lerp, E, rnd, rsym } = U
    const { enter, exit, layout } = L._reg
    const blk = L._blk
    const stag = (p, k, span) => clamp01((p - k * span) / Math.max(0.0001, 1 - span))
    const TAU = Math.PI * 2

    /** 取这个字的件；拆不开就返回 null（调用方退回整字） */
    const partsOf = (c) => (L._pieces ? L._pieces(c.font, c.ch) : null)

    enter('assemble', {
      name: '分解集合',
      desc: '一个字的偏旁笔画先散在四周、转着飞回来拼成字 —— 拆件级动作，中文字才有的效果',
      w: 1.1,
      apply(env, c, p) {
        const parts = partsOf(c)
        const q = stag(p, c.k, 0.45)
        if (!parts) {
          // 独体字 / 标点：退回「缩放旋入」，节奏和拆件版对得上
          const e = E.out(q)
          c.sx *= lerp(0.5, 1, e)
          c.sy *= lerp(0.5, 1, e)
          c.rot += (1 - e) * 24 * (c.i % 2 ? 1 : -1)
          c.alpha *= clamp01(q * 2)
          return
        }
        const s = env.cut.seed || 5
        c.parts = parts
        c.alpha *= clamp01(q * 3)
        c.pieceFn = (pi) => {
          const r0 = rnd(s, c.i * 11 + pi, 151)
          const r1 = rsym(s, c.i * 11 + pi, 152)
          const r2 = rsym(s, c.i * 11 + pi, 153)
          const e = E.out(clamp01((q - r0 * 0.3) / 0.7))
          const d = (1 - e) * c.size
          return {
            dx: r1 * d * 2.2,
            dy: r2 * d * 1.8,
            rot: r1 * 110 * (1 - e),
            s: lerp(0.72, 1, e),
            a: clamp01(e * 2.2)
          }
        }
      }
    })

    enter('strokeIn', {
      name: '笔画依次',
      desc: '一笔一笔按顺序出现，像在写字',
      w: 1,
      apply(env, c, p) {
        const parts = partsOf(c)
        const q = stag(p, c.k, 0.4)
        if (!parts) {
          c.clipY = [0.65 - 1.3 * E.outQ(q), 0.65]
          c.alpha *= clamp01(q * 6)
          return
        }
        c.parts = parts
        c.alpha *= clamp01(q * 8)
        c.pieceFn = (pi, pn) => {
          const at = (pi / Math.max(1, pn)) * 0.8
          const e = E.outQ(clamp01((q - at) / 0.26))
          if (e <= 0) return { hide: true }
          return { dx: 0, dy: (1 - e) * c.size * 0.12, s: lerp(0.94, 1, e), a: e }
        }
      }
    })

    exit('explode', {
      name: '爆散',
      desc: '偏旁笔画朝四周炸开、边转边飞走 —— 拆件级',
      w: 1,
      apply(env, c, p) {
        const parts = partsOf(c)
        if (!parts) {
          const e = E.in(p)
          c.sx *= 1 + e * 0.6
          c.sy *= 1 + e * 0.6
          c.rot += e * 40 * (c.i % 2 ? 1 : -1)
          c.alpha *= 1 - e
          return
        }
        const s = env.cut.seed || 7
        c.parts = parts
        c.pieceFn = (pi, pn, pr) => {
          const ang = Math.atan2((pr.y0 + pr.y1) / 2, (pr.x0 + pr.x1) / 2 + 1e-6) + rsym(s, c.i * 7 + pi, 161) * 0.5
          const e = E.in(p)
          const d = e * c.size * 2.6
          return {
            dx: Math.cos(ang) * d,
            dy: Math.sin(ang) * d - e * c.size * 0.2,
            rot: rsym(s, c.i * 7 + pi, 162) * 180 * e,
            s: lerp(1, 0.7, e),
            a: 1 - E.in(clamp01(p * 1.15))
          }
        }
        c.alpha *= 1
      }
    })

    exit('strokeFall', {
      name: '笔画坠落',
      desc: '笔画一件件带加速掉下去、落地前还翻一下',
      w: 0.9,
      apply(env, c, p) {
        const parts = partsOf(c)
        if (!parts) {
          const e = E.in(p)
          c.dy += e * e * c.size * 6
          c.rot += e * 50
          c.alpha *= 1 - E.in(clamp01(p * 1.2))
          return
        }
        const s = env.cut.seed || 9
        c.parts = parts
        c.pieceFn = (pi) => {
          const at = rnd(s, c.i * 5 + pi, 171) * 0.35
          const q = clamp01((p - at) / Math.max(0.2, 1 - at))
          return {
            dy: q * q * c.size * 7,
            dx: rsym(s, c.i * 5 + pi, 172) * c.size * 0.5 * q,
            rot: rsym(s, c.i * 5 + pi, 173) * 120 * q,
            a: 1 - E.in(clamp01(q * 1.1))
          }
        }
      }
    })

    // ── 满版词云 ────────────────────────────────────────────────────

    layout('wordCloud', {
      name: '满版词云',
      desc: '中间一句主歌词压住全场，上下八九行词墙从画幅外铺到画幅外、行字号差三四倍 —— 一帧三四十个元素',
      w: 1.2,
      under: false,
      meta: false,
      overlayOff: true,
      fits: (n) => n >= 3,
      plan(rng) {
        return { rows: 7 + ((rng.range(0, 3.99) | 0)), seed: rng.range(0, 1e4) | 0 }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const u = Math.min(W, H)
        // 中心主歌词：撑到七成画幅宽，得压得住周围的词墙
        const size = L.fit(text, { maxW: W * 0.72, maxH: H * 0.26, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.15 })
        const g = L.grid(text, { size, font: th.fonts.display, mode: 'h', track: 0.02, lead: 1.15, per: L._autoPer(text, W * 0.72, size) })
        const main = blk(g, W / 2, H / 2, 'main')
        /**
         * 周围的词只用短词和单字（2~5 字）—— 整句太宽，放哪都会被中心框或画幅挡掉，
         * 结果只剩两三块超大的，那就不是词云了（第一版就踩了这个）。
         */
        const pool = []
        for (const w of L.chunks(text)) {
          const s = w.trim()
          if (s && U.vlen(s) <= 5) pool.push(s)
        }
        for (const ch of [...String(text).replace(/\s/g, '')]) pool.push(ch)
        if (env.cut.note) pool.push(String(env.cut.note).slice(0, 6))
        if (!pool.length) pool.push(String(text).replace(/\s/g, '').slice(0, 4))
        const cx = W / 2
        const cy = H / 2
        const box = { x0: cx - g.w / 2 - size * 0.3, x1: cx + g.w / 2 + size * 0.3, y0: cy - g.h / 2 - size * 0.22, y1: cy + g.h / 2 + size * 0.22 }
        /**
         * 按「行」铺满，不按螺旋：一行一行从画幅左外排到右外，行高固定、行内顺着往右推。
         * 这样 ① 一定铺满 ② 词块之间不会压 ③ 行与行的字号差自然拉出层级。
         * 螺旋版（第一版）外圈全落在画幅外被扔掉，只剩中间几块小字，看着像撒了把灰。
         */
        const rows = Math.max(5, P.rows | 0)
        const rowH = H / rows
        const blocks = []
        /**
         * 行字号走一条固定的「阶梯」再加点抖动，不是纯随机 ——
         * 纯随机抽七八次常常全挤在中间档，最大最小只差一点七倍，层级就塌了。
         */
        const LADDER = [0.88, 0.36, 0.62, 0.3, 0.76, 0.42, 0.54, 0.32]
        let k = 0
        let pi = P.seed % pool.length
        for (let r = 0; r < rows; r += 1) {
          const y = rowH * (r + 0.5)
          const f = LADDER[(r + P.seed) % LADDER.length] * (0.92 + rnd(P.seed, r, 191) * 0.16)
          const rs = clamp(rowH * f, u * 0.026, u * 0.13)
          let x = -rnd(P.seed, r, 192) * W * 0.3
          let guard = 0
          while (x < W && guard < 40) {
            guard += 1
            const word = pool[pi % pool.length]
            pi += 1
            const wg = L.grid(word, { size: rs, font: (r + k) % 4 === 0 ? th.fonts.title : th.fonts.body, mode: 'h', track: 0.04, per: 999, typeset: false })
            const bx = x + wg.w / 2
            x += wg.w + rs * (0.3 + rnd(P.seed, r * 31 + guard, 193) * 0.5)
            // 边上被裁掉一半的词块留着 —— 那正是「铺满」的样子
            if (bx + wg.w / 2 < 0 || bx - wg.w / 2 > W) continue
            // 让开中间的主歌词
            if (bx + wg.w / 2 > box.x0 && bx - wg.w / 2 < box.x1 && y + wg.h / 2 > box.y0 && y - wg.h / 2 < box.y1) continue
            const dr = Math.hypot((bx - cx) / W, (y - cy) / H) * 2
            blocks.push(
              blk(wg, bx, y, 'sub', {
                color: k % 7 === 5 ? th.accent : k % 3 ? th.sub : th.fg,
                alphaK: (k % 3 ? 0.42 + rnd(P.seed, k, 182) * 0.26 : 0.8) * 0.95,
                outline: rnd(P.seed, k, 183) > 0.78,
                ghost: false,
                // 由中心往外一圈圈弹出来
                cloudAt: 0.05 + clamp01(dr) * 0.85
              })
            )
            k += 1
          }
        }
        return { blocks: [...blocks, main] }
      }
    })

    /**
     * 挂进各主题的偏好池。
     * pick() 是「加权随机取最大」，权重低的几乎抢不到 —— 只注册不挂池等于白做
     * （第一版就是这么漏的：四样新东西 336 个镜头里一次都没排上）。
     */
    const grow = (themeKey, field, table, list) => {
      const th = L.THEMES[themeKey]
      if (!th) return
      const ok = list.filter((k2) => table[k2])
      th[field] = th[field] ? [...new Set([...th[field], ...ok])] : ok
    }
    const picks = [
      ['inkWhite', ['assemble', 'strokeIn'], ['explode', 'strokeFall'], ['wipe', 'push', 'crossfade', 'irisIn'], []],
      ['paperInk', ['strokeIn', 'assemble'], ['strokeFall'], ['crossfade', 'irisIn', 'wipe'], []],
      ['guochao', ['assemble'], ['explode', 'strokeFall'], ['push', 'wipe', 'blinds'], ['wordCloud']],
      ['celadon', ['strokeIn'], ['strokeFall'], ['crossfade', 'irisIn'], []],
      ['neonNight', ['assemble'], ['explode'], ['push', 'blinds', 'wipe'], ['wordCloud']],
      ['cream', ['assemble'], ['strokeFall'], ['irisIn', 'crossfade', 'push'], ['wordCloud']],
      ['darkGold', ['strokeIn', 'assemble'], ['strokeFall'], ['crossfade', 'wipe', 'irisIn'], []],
      ['film', ['strokeIn'], ['strokeFall'], ['crossfade', 'wipe', 'blinds'], ['wordCloud']],
      ['fluo', ['assemble'], ['explode', 'strokeFall'], ['push', 'blinds'], ['wordCloud']],
      ['mist', ['strokeIn', 'assemble'], ['strokeFall'], ['crossfade', 'irisIn'], []]
    ]
    for (const [k, ens, exs, trs, lays] of picks) {
      grow(k, 'enters', L.ENTERS, ens)
      grow(k, 'exits', L.EXITS, exs)
      grow(k, 'transes', L.TRANS, trs)
      if (lays.length) grow(k, 'layouts', L.LAYOUTS, lays)
    }
    void clamp
    void TAU
  })()

  /* =============================================================================
   * 扩展包七：病毒式竖屏图文片（viral reels）。
   *
   * 和时间线那边的 fxReel.ts 是同一套风格的两个落点：那边给实拍 / 抠像素材用，
   * 这边给歌词 MV 用。风格来源与逐帧实测见 apps/desktop/src/shared/reelStyle.ts
   * 的文件头（四条参考片：Michelin / NVIDIA ×2 / 巴菲特）。
   *
   * 这一包只收「平面设计动作」那一路，不碰墨入、笔锋、霓虹：
   *   版式 markerLine 马克笔高亮行 / engraveWall 墙面刻字 / cutoutCollage 剪贴拼贴 / stampRow 邮票排
   *   入场 blurRise 模糊升起 / markerWipe 高亮刷出      退场 slabOut 整句虚移出
   *   运镜 pushParallax 缓推视差 / panThrough 横移穿字
   *   背景 rippleCut 剪纸波纹 / radialBurst 放射条纹     垫底 ghostRepeat 幽灵词墙
   *   转场 crashBlack 黑场爆点
   *
   * 时间参数都是逐帧量出来的，不是估的（@30fps）：
   *   逐词落定 5 帧 ≈ 0.17 秒 · 马克笔擦满 10 帧 ≈ 0.33 秒 · 主体升起 14 帧 ≈ 0.47 秒。
   * 这些值比凭感觉给的短得多 —— 给到 0.5–1 秒就成了 PPT 动画，这是这套风格最容易做坏的一处。
   * =========================================================================== */
  ; (function () {
    const L = window.MGLyric
    const U = L._util
    const { clamp, clamp01, lerp, E } = U
    const { layout, enter, exit, cam, bg, trans, under } = L._reg
    const blk = L._blk
    const TAU = Math.PI * 2
    /** 逐字错峰：第 k 个字的进度 */
    const stag = (p, k, span) => clamp01((p - k * span) / Math.max(0.0001, 1 - span))

    /** 一行横排的字格（这一包的版式都从它开始改） */
    const row = (text, th, maxW, maxH, font) => {
      const f = font || th.fonts.display
      const opt = { maxW, maxH, font: f, mode: 'h', track: 0.02, lead: 1.2, per: 999 }
      const size = L.fit(text, opt)
      return { g: L.grid(text, Object.assign({}, opt, { size })), size }
    }

    /** 重排字格：改完 x/y 重新居中、重算包围盒（和扩展包五的 remap 同一套，那个是局部的） */
    function recenter(chars, rows) {
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const c of chars) {
        x0 = Math.min(x0, c.x - c.size * 0.55)
        x1 = Math.max(x1, c.x + c.size * 0.55)
        y0 = Math.min(y0, c.y - c.size * 0.6)
        y1 = Math.max(y1, c.y + c.size * 0.6)
      }
      if (!Number.isFinite(x0)) return { chars, w: 1, h: 1, rows: rows || 1 }
      const mx = (x0 + x1) / 2
      const my = (y0 + y1) / 2
      for (const c of chars) {
        c.x -= mx
        c.y -= my
      }
      return { chars, w: x1 - x0, h: y1 - y0, rows: rows || 1 }
    }

    const blank = (ch) => !ch || /\s/.test(ch) || U.PUNCT.test(ch)

    /**
     * 「该被高亮的那一段」：从句尾往前取 2–4 个实词字，跳过标点和空白，撞到虚词就停。
     *
     * 为什么取句尾：中文歌词和口播的分量几乎都压在后半截（和 visualEditPlan 的 hookWord
     * 同一个理由）。取句首会高亮出「你买的口」这种半截词。
     */
    function emphRange(chars) {
      let to = chars.length
      while (to > 0 && blank(chars[to - 1].ch)) to -= 1
      if (to <= 0) return [0, chars.length]
      let from = to
      while (from > 0 && to - from < 4) {
        const ch = chars[from - 1].ch
        if (blank(ch)) break
        if (to - from >= 2 && U.PARTICLE && U.PARTICLE.has && U.PARTICLE.has(ch)) break
        from -= 1
      }
      return [Math.max(0, from), to]
    }

    /** 直接画一段字（不参与逐字动画）：返回这段的宽度 */
    function slab(ctx, text, o) {
      const arr = [...String(text || '')]
      if (!arr.length) return 0
      const size = Math.max(1, o.size)
      const track = o.track === undefined ? 0.02 : o.track
      let w = 0
      for (const ch of arr) w += U.adv(o.font, ch) * size + track * size
      w -= track * size
      ctx.save()
      ctx.font = `${size.toFixed(1)}px ${o.font}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = U.rgba(o.color, o.alpha === undefined ? 1 : o.alpha)
      let x = (o.align === 'center' ? -w / 2 : o.align === 'right' ? -w : 0) + o.x
      for (const ch of arr) {
        const aw = U.adv(o.font, ch) * size
        // 逐字画（不是整串 fillText）：字距要自己加，measureText 不含 letter-spacing
        ctx.fillText(ch, x + aw / 2, o.y)
        x += aw + track * size
      }
      ctx.restore()
      return w
    }

    // ── 版式 ──────────────────────────────────────────────────────

    layout('markerLine', {
      name: '马克笔高亮行',
      desc: '一行字，句尾那两三个字被强调色块从词尾向词首擦过去盖住、盖住的立刻反白 —— 全片最重要的那一句',
      w: 1.2,
      emph: 2.3,
      // 不透明色块 + 反白字，压在实拍上照样看得清
      overlay: 1.5,
      fits: (n) => n >= 2 && n <= 16,
      plan(rng) {
        return { y: rng.range(0.44, 0.58), skew: rng.chance(0.35) ? rng.range(-3, 3) : 0, delay: rng.range(0.14, 0.28) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g, size } = row(text, th, W * (env.under ? 0.62 : 0.86), H * (env.under ? 0.15 : 0.2))
        const [from, to] = emphRange(g.chars)
        // 高亮段在字块内的左右边界
        let x0 = Infinity
        let x1 = -Infinity
        for (let i = from; i < to; i += 1) {
          const c = g.chars[i]
          if (!c) continue
          x0 = Math.min(x0, c.x - c.size * 0.56)
          x1 = Math.max(x1, c.x + c.size * 0.56)
        }
        const has = Number.isFinite(x0) && x1 > x0
        // 实测 0.33 秒擦满（10 帧 @30fps）；延迟一点，让字先落定再刷
        const grow = E.outQ(clamp01((env.lt - (P.delay || 0.2)) / 0.33)) * (1 - E.in(env.pOut))
        const coverLeft = has ? x1 - (x1 - x0) * grow : 0
        const markCol = U.lum(th.accent) < 0.5 ? U.mix(th.accent, '#ffffff', 0.1) : th.accent
        const knock = U.contrast('#ffffff', markCol) >= 3.2 ? '#ffffff' : U.mix(th.bg, '#000000', 0.4)
        const chars = g.chars.map((c, i) => {
          const o = Object.assign({}, c)
          // 反白是硬切不是渐变：块扫到哪个字，那个字立刻换色（参考片里没有过渡帧）
          if (has && i >= from && i < to && grow > 0.01 && o.x >= coverLeft) o.color = knock
          return o
        })
        const b = blk({ chars, w: g.w, h: g.h, rows: g.rows }, W / 2, H * (P.y || 0.5), 'main', { skew: P.skew })
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box || !has || grow <= 0.01) return
            const pad = size * 0.17
            ctx.save()
            ctx.translate(box.cx, box.cy)
            if (P.skew) ctx.transform(1, 0, Math.tan((-P.skew * Math.PI) / 180), 1, 0, 0)
            ctx.fillStyle = U.rgba(markCol, 1)
            ctx.fillRect(coverLeft, -box.h / 2 - pad * 0.5, x1 - coverLeft, box.h + pad)
            ctx.restore()
          }
        }
      }
    })

    layout('engraveWall', {
      name: '墙面刻字',
      desc: '字像刻在水泥墙上，一侧一道硬投影，字色只比底色暗两成 —— 金句 / 设问',
      w: 1,
      // 整个效果靠「字色和底色只差一点」推出来，叠在实拍上就没有墙了
      overlayOff: true,
      fits: (n) => n >= 2 && n <= 14,
      plan(rng) {
        return { y: rng.range(0.4, 0.56), dir: rng.chance(0.65) ? 1 : -1, deep: rng.range(0.018, 0.032) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g, size } = row(text, th, W * (env.under ? 0.6 : 0.82), H * (env.under ? 0.16 : 0.24))
        // 刻字的字色是「比底色暗两成」而不是主文字色：纯黑就不是刻的，是印的
        const ink = th.dark === false ? U.mix(th.bg, '#000000', 0.42) : U.mix(th.bg, th.fg, 0.46)
        const chars = g.chars.map((c) => Object.assign({}, c, { color: ink }))
        const b = blk({ chars, w: g.w, h: g.h, rows: g.rows }, W / 2, H * (P.y || 0.46), 'main')
        const dx = size * (P.deep || 0.024) * (P.dir || 1)
        const dy = size * (P.deep || 0.024) * 1.15
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            // 投影要画在字「下面」：所以在 under 阶段把同一批字偏移画一遍
            if (phase !== 'under' || !box) return
            const a = clamp01(env.lt / 0.17) * (1 - E.in(env.pOut)) * 0.5
            if (a <= 0.004) return
            ctx.save()
            ctx.translate(box.cx + dx, box.cy + dy)
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.fillStyle = U.rgba(th.dark === false ? '#1d1b18' : '#000000', a)
            for (const c of chars) {
              ctx.font = `${c.size.toFixed(1)}px ${c.font || th.fonts.display}`
              ctx.fillText(c.ch, c.x, c.y)
            }
            ctx.restore()
          }
        }
      }
    })

    layout('cutoutCollage', {
      name: '剪贴拼贴',
      desc: '歌词坐在几张歪着的剪贴纸片上，纸片带白边和偏移硬投影，像从杂志上剪下来贴的',
      w: 1,
      fits: (n) => n >= 2 && n <= 14,
      // 自己已经铺了纸片，不再叠垫底巨字
      under: false,
      plan(rng) {
        return {
          y: rng.range(0.42, 0.58),
          tilt: rng.range(-5, 5),
          plates: [rng.range(-7, -3), rng.range(2, 6)],
          accent: rng.chance(0.45)
        }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g, size } = row(text, th, W * 0.68, H * 0.17)
        // 纸片是浅色的，所以字一律压成近黑（深色主题也一样）：白字压在白纸上看不见
        const chars = g.chars.map((c) => Object.assign({}, c, { color: U.mix('#ffffff', '#000000', 0.86) }))
        const b = blk({ chars, w: g.w, h: g.h, rows: g.rows }, W / 2, H * (P.y || 0.5), 'main', { skew: 0 })
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box) return
            const a = E.outQ(clamp01(env.lt / 0.3)) * (1 - E.in(env.pOut))
            if (a <= 0.004) return
            const pad = size * 0.5
            const w = box.w + pad * 2
            const h = box.h + pad * 1.1
            const border = size * 0.14
            ctx.save()
            ctx.translate(box.cx, box.cy)
            // 背后两张歪纸片（只露边角）：拼贴感靠层数，不靠花纹
            for (let i = 0; i < 2; i += 1) {
              const deg = (P.plates && P.plates[i]) || (i ? 4 : -5)
              ctx.save()
              ctx.rotate((deg * Math.PI) / 180)
              ctx.fillStyle = U.rgba('#000000', 0.26 * a)
              ctx.fillRect(-w / 2 + border * 1.4, -h / 2 + border * 1.6, w, h)
              ctx.fillStyle = U.rgba(i ? (P.accent ? th.accent : th.plate) : th.alt || th.plate, a)
              ctx.fillRect(-w / 2, -h / 2, w, h)
              ctx.restore()
            }
            // 主纸片：白边 + 硬投影
            ctx.rotate(((P.tilt || 0) * Math.PI) / 180)
            ctx.fillStyle = U.rgba('#000000', 0.34 * a)
            ctx.fillRect(-w / 2 + border * 1.2, -h / 2 + border * 1.4, w, h)
            ctx.fillStyle = U.rgba('#ffffff', a)
            ctx.fillRect(-w / 2 - border, -h / 2 - border, w + border * 2, h + border * 2)
            ctx.fillStyle = U.rgba(th.dark === false ? U.mix(th.bg, '#ffffff', 0.5) : th.plate, a)
            ctx.fillRect(-w / 2, -h / 2, w, h)
            ctx.restore()
          }
        }
      }
    })

    layout('stampRow', {
      name: '邮票排',
      desc: '每个字装进一张带齿孔的小邮票，一张一张弹出来 —— 列举 / 数数 / 短句重音',
      w: 0.9,
      fits: (n) => n >= 2 && n <= 6,
      under: false,
      plan(rng) {
        return { y: rng.range(0.44, 0.56), tilt: rng.range(1.5, 4), gap: rng.range(1.12, 1.26) }
      },
      build(env) {
        const { W, H, th, P, text } = env
        const { g } = row(text, th, W * 0.8, H * 0.16)
        const chars = g.chars.filter((c) => !blank(c.ch)).map((c) => Object.assign({}, c))
        const n = chars.length
        if (!n) return L.LAYOUTS.center.build(Object.assign({}, env, { P: {} }))
        const cell = Math.min((W * 0.84) / n, H * 0.17)
        const size = cell * 0.52
        const gap = cell * (P.gap || 1.18)
        chars.forEach((c, i) => {
          c.size = size
          c.x = (i - (n - 1) / 2) * gap
          c.y = 0
          // 票面是米白的，字一律近黑（和 cutoutCollage 同一个理由）
          c.color = U.mix('#ffffff', '#000000', 0.86)
        })
        const gg = recenter(chars, 1)
        const b = blk(gg, W / 2, H * (P.y || 0.5), 'main')
        const t = env.lt
        return {
          blocks: [b],
          paint(ctx, phase, box) {
            if (phase !== 'under' || !box) return
            const out = 1 - E.in(env.pOut)
            ctx.save()
            ctx.translate(box.cx, box.cy)
            for (let i = 0; i < n; i += 1) {
              // 每片间隔 0.2 秒弹出（实测），用 back 缓动带一点过冲
              const pop = E.back(clamp01((t - i * 0.2) / 0.26), 1.9) * out
              if (pop <= 0.004) continue
              const c = chars[i]
              const w = cell * 0.92
              const h = cell * 1.14
              // 固定的伪随机倾斜：按序号算，不用随机数（随机数每帧都变，贴片会一直抖）
              const deg = (P.tilt || 3) * (((i * 37) % 11) / 5 - 1)
              ctx.save()
              ctx.translate(c.x, c.y)
              ctx.rotate((deg * Math.PI) / 180)
              ctx.scale(pop, pop)
              ctx.fillStyle = U.rgba('#000000', 0.3)
              ctx.fillRect(-w / 2 + w * 0.05, -h / 2 + h * 0.05, w, h)
              ctx.fillStyle = U.rgba('#fbfaf6', 1)
              ctx.fillRect(-w / 2, -h / 2, w, h)
              // 齿孔：沿四边点一圈同色小圆，看着就是撕下来的
              const step = Math.max(4, w / 7)
              const rr = step * 0.3
              ctx.fillStyle = U.rgba('#fbfaf6', 1)
              for (let x = -w / 2; x <= w / 2 + 0.01; x += step) {
                ctx.beginPath()
                ctx.arc(x, -h / 2, rr, 0, TAU)
                ctx.arc(x, h / 2, rr, 0, TAU)
                ctx.fill()
              }
              for (let y = -h / 2; y <= h / 2 + 0.01; y += step) {
                ctx.beginPath()
                ctx.arc(-w / 2, y, rr, 0, TAU)
                ctx.arc(w / 2, y, rr, 0, TAU)
                ctx.fill()
              }
              // 票面内框
              ctx.strokeStyle = U.rgba(th.accent, 0.5)
              ctx.lineWidth = Math.max(1, w * 0.016)
              ctx.strokeRect(-w * 0.38, -h * 0.38, w * 0.76, h * 0.76)
              ctx.restore()
            }
            ctx.restore()
          }
        }
      }
    })

    // ── 入场 / 退场 ────────────────────────────────────────────────

    enter('blurRise', {
      name: '模糊升起',
      desc: '从下方一边升一边放大一边由虚变实，强 ease-out —— 实测 0.47 秒到位，这套风格的主力入场',
      w: 2,
      apply(env, c, p) {
        const q = stag(p, c.k, 0.4)
        const k = E.expo(q)
        c.dy += (1 - k) * c.size * 1.1
        c.sx *= lerp(0.86, 1, k)
        c.sy *= lerp(0.86, 1, k)
        c.blur += (1 - k) * c.size * 0.34
        c.alpha *= clamp01(q * 2.4)
      }
    })

    enter('markerWipe', {
      name: '高亮刷出',
      desc: '一笔刷过去，字一个一个硬切出现（没有淡入）—— 像马克笔把字刷在纸上',
      w: 1.4,
      apply(env, c, p) {
        // 硬切：到点才出现，出现就是满的。淡入会变成「字在浮现」，刷的感觉就没了
        const at = c.k * 0.82
        if (p < at) {
          c.alpha = 0
          return
        }
        const q = clamp01((p - at) / 0.06)
        c.sx *= lerp(1.1, 1, q)
        c.dx += (1 - q) * c.size * 0.1
      }
    })

    exit('slabOut', {
      name: '整句虚移出',
      desc: '整句朝一侧带残影移出去（下一句从另一侧刷进来）—— 实测两句交叉只有 0.27 秒',
      w: 1.3,
      apply(env, c, p) {
        const k = E.in(p)
        c.dx -= k * c.size * 2.6
        c.blur += k * c.size * 0.26
        c.alpha *= 1 - k
      }
    })

    // ── 运镜 ──────────────────────────────────────────────────────

    cam('pushParallax', {
      name: '缓推视差',
      desc: '极慢推近同时略微上移 —— 这套风格每一个镜头都在推，不推就是张海报配旁白',
      w: 2.2,
      get(env) {
        const p = clamp01(env.lt / Math.max(0.6, env.cut.d))
        return { s: 1 + 0.05 * p, y: -0.006 * p }
      }
    })

    cam('panThrough', {
      name: '横移穿字',
      desc: '匀速横移（刻意不加缓动），一句话走完刚好出画 —— 长句铺得比画面宽时用',
      w: 1.1,
      get(env) {
        const p = clamp01(env.lt / Math.max(0.6, env.cut.d))
        const dir = env.cut.index % 2 ? -1 : 1
        return { s: 1.04, x: (-0.05 + 0.1 * p) * dir }
      }
    })

    // ── 背景层 ────────────────────────────────────────────────────

    bg('rippleCut', {
      name: '剪纸波纹',
      desc: '一圈圈手撕纸的同心波纹从中间慢慢推出来，强调色和底色交替',
      w: 1.4,
      draw(e) {
        const { ctx, W, H, th, t } = e
        const cx = W * 0.5
        const cy = H * 0.46
        const reach = Math.hypot(W, H) * 0.62
        const rings = 7
        const grow = clamp01(t / 1.2)
        // 从外往内画：剪纸就是一层层叠出来的，内圈压在外圈上面
        for (let i = rings - 1; i >= 0; i -= 1) {
          const radius = ((reach * (i + 1)) / rings) * grow * (1 + 0.01 * Math.sin(t * 0.3 + i))
          if (radius <= 1) continue
          ctx.fillStyle = U.rgba(i % 2 ? th.alt || th.bg : th.accent, i % 2 ? 0.1 : 0.16)
          ctx.beginPath()
          for (let s = 0; s <= 64; s += 1) {
            const a = (s / 64) * TAU
            const rr = radius * (1 + 0.065 * Math.sin(a * 5 + i * 1.7 + t * 0.12))
            const px = cx + Math.cos(a) * rr
            const py = cy + Math.sin(a) * rr
            if (s === 0) ctx.moveTo(px, py)
            else ctx.lineTo(px, py)
          }
          ctx.closePath()
          ctx.fill()
        }
      }
    })

    bg('radialBurst', {
      name: '放射条纹',
      desc: '从中心散开的同色深浅条纹极慢旋转，比纯色底有压迫感 —— 主体被「捧出来」的那一段',
      w: 1.3,
      draw(e) {
        const { ctx, W, H, th, t } = e
        const cx = W * 0.5
        const cy = H * 0.44
        const reach = Math.hypot(W, H)
        const count = 11
        const step = TAU / count
        const spin = (t * 4 * Math.PI) / 180
        ctx.save()
        ctx.fillStyle = U.rgba(th.dark === false ? '#000000' : th.accent, th.dark === false ? 0.075 : 0.13)
        for (let i = 0; i < count; i += 1) {
          const a0 = spin + i * step
          ctx.beginPath()
          ctx.moveTo(cx + Math.cos(a0) * reach * 0.03, cy + Math.sin(a0) * reach * 0.03)
          ctx.lineTo(cx + Math.cos(a0) * reach, cy + Math.sin(a0) * reach)
          ctx.lineTo(cx + Math.cos(a0 + step * 0.5) * reach, cy + Math.sin(a0 + step * 0.5) * reach)
          ctx.lineTo(cx + Math.cos(a0 + step * 0.5) * reach * 0.03, cy + Math.sin(a0 + step * 0.5) * reach * 0.03)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
      }
    })

    // ── 垫底 ──────────────────────────────────────────────────────

    under('ghostRepeat', {
      name: '幽灵词墙',
      desc: '整句横向重复铺成几排、极低对比，逐行交替方向慢慢横飘 —— 画面空的时候垫它',
      w: 1.6,
      draw(e) {
        const { ctx, W, H, th, cut, lt, pOut } = e
        const text = String((cut && cut.text) || '').replace(/\s/g, '')
        if (!text) return
        const size = H * 0.155
        const rows = 5
        const font = th.fonts.display
        let unit = 0
        for (const ch of [...text]) unit += U.adv(font, ch) * size + size * 0.02
        if (unit <= 1) return
        const a = (1 - E.in(pOut) * 0.6) * 0.085 * clamp01(lt / 0.6)
        if (a <= 0.004) return
        const rowH = size * 1.06
        const top = H / 2 - (rows * rowH) / 2 + rowH / 2
        const drift = Math.sin((lt / 9) * TAU) * W * 0.03
        ctx.save()
        for (let r = 0; r < rows; r += 1) {
          const dir = r % 2 ? -1 : 1
          let x = -unit + (((r * unit * 0.37 + drift * dir) % unit) + unit) % unit
          const y = top + r * rowH
          while (x < W) {
            slab(ctx, text, { size, font, x, y, align: 'left', color: th.fg, alpha: a, track: 0.02 })
            x += unit + size * 0.6
          }
        }
        ctx.restore()
      }
    })

    // ── 转场 ──────────────────────────────────────────────────────

    trans('crashBlack', {
      name: '黑场爆点',
      desc: '切一下黑 + 猛推一下，转折 / 反转那一瞬用，全片两三次就够',
      w: 1,
      pre(e) {
        // 推一下：实测 1.18–1.3 倍，很快回去
        return { s: 1 + (1 - E.out(e.p)) * 0.2 }
      },
      draw(e) {
        const { ctx, W, H, th, p } = e
        // 黑场只占前三分之一（3–6 帧），后面让画面自己出来
        const dark = p < 0.34 ? 1 - p / 0.34 : 0
        if (dark > 0.004) {
          ctx.fillStyle = U.rgba('#000000', dark)
          ctx.fillRect(0, 0, W, H)
        }
        const flash = p > 0.34 && p < 0.55 ? (1 - (p - 0.34) / 0.21) * 0.3 : 0
        if (flash > 0.004) {
          ctx.fillStyle = U.rgba(th.accent, flash)
          ctx.fillRect(0, 0, W, H)
        }
      }
    })

    trans('blink', {
      name: '眨眼黑场',
      desc: '先黑两帧再硬切进来 —— 图文片里「SAME INTERACTION → NVIDIA」那一刀就是这样，黑场不渐变',
      w: 0.9,
      draw(e) {
        const { ctx, W, H, p, cut } = e
        // 按真实时长算两帧（30fps），不按进度比例：转场时长随句子长短在 0.1–0.3 秒之间变，黑场不该跟着变
        const sec = p * Math.max(0.04, (cut && cut.transD) || 0.2)
        if (sec >= 2 / 30) return
        ctx.fillStyle = '#000000'
        ctx.fillRect(0, 0, W, H)
      }
    })

    // ── 挂进主题偏好池 ────────────────────────────────────────────

    /**
     * 这一包的东西也给另外几套主题用（图文片那套手法本身不挑配色）。
     * reelInk 的池子在 THEMES 里写死了，这里不动它。
     */
    const grow = (themeKey, field, table, list) => {
      const th = L.THEMES[themeKey]
      if (!th || !th[field]) return
      th[field] = [...new Set([...th[field], ...list.filter((k) => table[k])])]
    }
    for (const [key, lays, ens, cams, bgs, trs] of [
      ['inkWhite', ['markerLine', 'engraveWall', 'stampRow'], ['blurRise', 'markerWipe'], ['pushParallax'], ['rippleCut', 'radialBurst'], ['crashBlack']],
      ['film', ['engraveWall', 'cutoutCollage'], ['blurRise'], ['pushParallax', 'panThrough'], ['rippleCut'], ['crashBlack']],
      ['fluo', ['markerLine', 'stampRow'], ['markerWipe', 'blurRise'], ['pushParallax'], ['radialBurst'], ['crashBlack']],
      ['guochao', ['markerLine', 'cutoutCollage'], ['markerWipe'], ['pushParallax'], ['radialBurst', 'rippleCut'], ['crashBlack']],
      ['cream', ['cutoutCollage', 'stampRow'], ['blurRise'], ['pushParallax'], ['rippleCut'], []]
    ]) {
      grow(key, 'layouts', L.LAYOUTS, lays)
      grow(key, 'enters', L.ENTERS, ens)
      grow(key, 'exits', L.EXITS, ['slabOut'])
      if (cams.length) grow(key, 'cams', L.CAMS, cams)
      if (bgs.length) grow(key, 'bgs', L.BGS, bgs)
      if (trs.length) grow(key, 'transes', L.TRANS, trs)
    }
    void clamp
  })()
