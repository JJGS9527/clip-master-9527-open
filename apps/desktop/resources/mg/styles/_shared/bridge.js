/*
 * 风格模板桥接：把 mg-styles-15 的片子接到 MG 运行时上（手写文件，scripts/build-mg-styles.mjs 不会覆盖它）。
 *
 * 每支片子自己的约定：window.renderAt(t) 画第 t 秒那一帧（纯函数，可以任意跳），准备好了置 window.__ready = true。
 * 模板 HTML 的 <head> 里第一个脚本就是这个（宿主插的运行时在它前面）：
 *   <script src="kb-mg://lib/mg/styles/_shared/bridge.js" data-style="flat-vector" data-size="1920x1080" data-seconds="10"></script>
 *
 * 做五件事：
 *  1. window.MGS：片子里写死的文字换成 MG.params 里的参数；长度 / 字符不合适就用原片的字并记一条提醒（write / preview 的结果里能看到）
 *  2. window.__ready 置真 → 放行交给 MG.delay 的准备（运行时等它再出第一帧）；初始化抛错也放行，不让运行时干等 45 秒
 *  3. MG.onRender(t) → window.renderAt(t)：t 夹在片长以内；返回 Promise 就交给 MG.delay，截图前等它画完
 *  4. MG.music({ track }) 铺原片声音（resources/mg/styles/<名>/audio.m4a，配乐 + 音效已按画面混好）。
 *     params.audio：不写 / true = 要；false = 不要；数字 = 音量（dB，如 -6）
 *  5. kb-mg://lib 的图片自动带 crossOrigin：场景页（kb-mg://scene）和库（kb-mg://lib）不同源，
 *     不带的话图片画进 canvas 后 getImageData / 当 WebGL 贴图会被当成跨域污染直接报错
 */
; (() => {
  'use strict'
  const MG = window.MG
  const me = document.currentScript
  const ds = (me && me.dataset) || {}
  const STYLE = String(ds.style || 'style')
  const SIZE = String(ds.size || '').split('x').map(Number)
  const SECONDS = Number(ds.seconds) > 0 ? Number(ds.seconds) : 10
  if (!MG || typeof MG.onRender !== 'function') {
    console.error('[mg-styles] 没有 MG 运行时：这个模板只能在程序的 MG 场景里渲染')
    return
  }
  const cfg = MG.config || {}
  const P = MG.params && typeof MG.params === 'object' ? MG.params : {}
  const say = (msg) => MG.warn(`风格模板 ${STYLE}：${msg}`)
  // 宿主据此认出风格模板（write / preview 的画面自检对原片不适用，只看脚本错误；见 renderer/lib/mgSceneTools.ts styleReview）
  window.__mgExtra = { style: STYLE, seconds: SECONDS }

  // ── 1. 参数 ─────────────────────────────────────────────────────────
  const has = (key) => Object.prototype.hasOwnProperty.call(P, key) && P[key] !== undefined && P[key] !== null
  /** 换行 / 制表 → 空格，去掉其余控制字符和首尾空白 */
  const clean = (v) => String(v).replace(/[\r\n\t]+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim()
  const chars = (s) => Array.from(s)
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
  // 同一个参数在片子里常常读好几次（四宫格的四个标签、量宽度和画各读一次）：只算一次、只提醒一次，几处拿到的一定一样
  const memo = new Map()
  const once = (kind, key, make) => {
    const id = `${kind}:${key}`
    if (!memo.has(id)) memo.set(id, make())
    const v = memo.get(id)
    return Array.isArray(v) ? v.slice() : v
  }
  /** 取文字参数：没传 → 原片的；不是文字 / 空的 → 原片的 + 提醒 */
  function text(key, def) {
    if (!has(key)) return def
    const raw = P[key]
    if (typeof raw !== 'string' && typeof raw !== 'number') {
      say(`参数 ${key} 要是文字，用了原片的「${def}」`)
      return def
    }
    const s = clean(raw)
    if (!s) {
      say(`参数 ${key} 是空的，用了原片的「${def}」`)
      return def
    }
    return s
  }

  const MGS = {
    /** 一段文字，最多 max 个字（超了截掉后面的） */
    str(key, def, max) {
      return once('str', key, () => {
        const s = text(key, def)
        const cs = chars(s)
        if (max && cs.length > max) {
          say(`参数 ${key} 最多 ${max} 个字（给了 ${cs.length} 个），后面的截掉了——排版按原片的长度做的，换短一点的说法`)
          return cs.slice(0, max).join('')
        }
        return s
      })
    },
    /** 字数必须和原片一样（逐字排版 / 逐字动画）：不一样就用原片的 */
    fixed(key, def) {
      return once('fixed', key, () => {
        const s = text(key, def)
        const n = chars(def).length
        if (chars(s).length !== n) {
          say(`参数 ${key} 要正好 ${n} 个字（给了「${s}」，${chars(s).length} 个；这一处是按字数逐字排版的），用了原片的「${def}」`)
          return def
        }
        return s
      })
    },
    /** 英文大写字标（字形是西文字体做的，没有中文）：A–Z / 0–9，原片带空格的才许空格；min–max 个字符 */
    word(key, def, max, min = 1) {
      return once('word', key, () => {
        const s = text(key, def).toUpperCase().replace(/\s+/g, ' ')
        const space = /\s/.test(def)
        if (!(space ? /^[A-Z0-9 ]+$/ : /^[A-Z0-9]+$/).test(s)) {
          say(`参数 ${key} 只能是英文字母 / 数字${space ? ' / 空格' : '（不带空格）'}——这个字标的字形是西文字体做的，用了原片的「${def}」`)
          return def
        }
        if (s.length < min || s.length > max) {
          say(`参数 ${key} 要${min === max ? `正好 ${max} ` : ` ${min}–${max} `}个字符（给了 ${s.length} 个），用了原片的「${def}」`)
          return def
        }
        return s
      })
    },
    /** 只能是英文字母和空格（手写体 / 霓虹灯管字的字形只有拉丁字母） */
    latin(key, def, max) {
      return once('latin', key, () => {
        const s = text(key, def).replace(/\s+/g, ' ')
        if (!/^[A-Za-z][A-Za-z ]*$/.test(s)) {
          say(`参数 ${key} 只能是英文字母和空格（这个手写字体没有中文 / 数字 / 标点），用了原片的「${def}」`)
          return def
        }
        if (s.length > max) {
          say(`参数 ${key} 最多 ${max} 个字母（给了 ${s.length} 个），用了原片的「${def}」`)
          return def
        }
        return s
      })
    },
    /** 一组文字，项数必须和原片一样（每一项对着一个镜头 / 一个位置）；空的项用原片那一项 */
    list(key, def) {
      return once('list', key, () => {
        if (!has(key)) return def.slice()
        const raw = P[key]
        if (!Array.isArray(raw) || raw.length !== def.length) {
          say(`参数 ${key} 要是 ${def.length} 项的数组（${Array.isArray(raw) ? `给了 ${raw.length} 项` : '给的不是数组'}；每一项对着一个镜头 / 位置），用了原片的`)
          return def.slice()
        }
        return raw.map((v, i) => {
          const s = typeof v === 'string' || typeof v === 'number' ? clean(v) : ''
          if (!s) {
            say(`参数 ${key} 第 ${i + 1} 项是空的 / 不是文字，用了原片的「${def[i]}」`)
            return def[i]
          }
          return s
        })
      })
    },
    /** 放进 innerHTML 的文字：和 str 一样，再转义 HTML */
    html(key, def, max) {
      return esc(MGS.str(key, def, max))
    },
    /** 数据卡片（数组的第 i 项）：{ label 中文 ≤4 字, en 英文 ≤7 个字母（转大写）, value 数字, unit 单位 ≤4 }，没给的字段用原片的；文字已转义 HTML */
    card(key, i, def) {
      return once('card', `${key}#${i}`, () => {
        const all = has(key) ? P[key] : undefined
        if (all !== undefined && !Array.isArray(all)) say(`参数 ${key} 要是数组（每张卡片一项），用了原片的`)
        const raw = Array.isArray(all) ? all[i] : undefined
        if (Array.isArray(all) && raw === undefined) say(`参数 ${key} 第 ${i + 1} 张卡片没给，用了原片的`)
        if (raw !== undefined && (raw === null || typeof raw !== 'object')) say(`参数 ${key} 第 ${i + 1} 项要是 { label, en, value, unit }，用了原片的`)
        const o = raw && typeof raw === 'object' ? raw : {}
        const pick = (field, max, upper) => {
          if (o[field] === undefined || o[field] === null) return def[field]
          let s = clean(o[field])
          if (upper) s = s.toUpperCase()
          if (!s) return def[field]
          const cs = chars(s)
          if (cs.length > max) {
            say(`参数 ${key}[${i}].${field} 最多 ${max} 个字（给了 ${cs.length} 个），后面的截掉了`)
            s = cs.slice(0, max).join('')
          }
          return s
        }
        let value = def.value
        if (o.value !== undefined && o.value !== null) {
          const n = Number(o.value)
          if (Number.isFinite(n)) value = n
          else say(`参数 ${key}[${i}].value 要是数字（给了「${String(o.value)}」），用了原片的 ${def.value}`)
        }
        return { label: esc(pick('label', 4)), en: esc(pick('en', 7, true)), value, unit: esc(pick('unit', 4)) }
      })
    }
  }
  window.MGS = MGS

  // ── 2. 就绪 ─────────────────────────────────────────────────────────
  let ready = false
  let flag = false
  let release = () => { }
  const gate = new Promise((resolve) => {
    release = resolve
  })
  Object.defineProperty(window, '__ready', {
    configurable: true,
    enumerable: true,
    get: () => flag,
    set: (v) => {
      flag = Boolean(v)
      if (flag && !ready) {
        ready = true
        release()
      }
    }
  })
  // 初始化抛错时片子永远不会置 __ready：放行，错误本身运行时已经记下来了（资源加载失败的 error 不冒泡到 window，不算）
  window.addEventListener('error', (e) => {
    if (!ready && (!e || !e.target || e.target === window)) release()
  })
  window.addEventListener('unhandledrejection', () => {
    if (!ready) release()
  })
  MG.delay(gate)

  // ── 3. 逐帧 ─────────────────────────────────────────────────────────
  const tMax = SECONDS - 0.001
  MG.onRender((t) => {
    if (!ready || typeof window.renderAt !== 'function') return
    const r = window.renderAt(Math.min(Math.max(0, Number(t) || 0), tMax))
    if (r && typeof r.then === 'function') MG.delay(r)
  })

  const W = Number(cfg.width) || 0
  const H = Number(cfg.height) || 0
  const D = Number(cfg.duration) || SECONDS
  if (SIZE.length === 2 && SIZE[0] > 0 && SIZE[1] > 0 && (W !== SIZE[0] || H !== SIZE[1])) {
    say(`画面是按 ${SIZE[0]}×${SIZE[1]} 做的，场景是 ${W}×${H}：会被裁掉 / 留空（write_mg_scene 用模板时别传 width / height）`)
  }
  if (D < SECONDS - 0.01) say(`原片 ${SECONDS} 秒，场景只有 ${D} 秒：${D} 秒以后的镜头（含结尾字标）被截掉了（要完整就别传 duration）`)
  else if (D > SECONDS + 0.01) say(`原片 ${SECONDS} 秒，场景 ${D} 秒：${SECONDS} 秒以后停在最后一帧、没有声音`)

  // ── 4. 原片声音 ──────────────────────────────────────────────────────
  const audio = P.audio
  if (!(audio === false || audio === 'none' || audio === 'off' || audio === 'false')) {
    const spec = { track: STYLE }
    if (typeof audio === 'number' && Number.isFinite(audio)) spec.gain = audio
    else if (audio !== undefined && audio !== true) say('参数 audio 只能是 true / false / 音量数字（dB），按 true 处理')
    // 片子被截短：原片声音在截断处收一下，别硬切
    if (D < SECONDS - 0.01) spec.fadeOut = Math.min(0.5, D / 4)
    MG.music(spec)
  }

  // ── 5. 库里的图片带 crossOrigin ──────────────────────────────────────
  try {
    const d = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
    if (d && d.get && d.set) {
      Object.defineProperty(HTMLImageElement.prototype, 'src', {
        configurable: true,
        enumerable: d.enumerable,
        get() {
          return d.get.call(this)
        },
        set(v) {
          if (this.crossOrigin === null && /^kb-mg:\/\/lib\//i.test(String(v))) this.crossOrigin = 'anonymous'
          d.set.call(this, v)
        }
      })
    }
  } catch (e) {
    say(`图片跨域补丁没装上（${e && e.message ? e.message : e}）`)
  }
})()
