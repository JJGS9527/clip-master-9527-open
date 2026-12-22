/**
 * MGKit.mapstory —— 地图演示「地图讲历史」风格 1：平面地图（复古纸质地形图 / 卫星图）上一条连续的镜头讲历史。
 * 参考片逐帧解读：参考/视频风格/视频参考分析/19-map-louisiana/解读.md
 *
 * 依赖（按顺序引入）：
 *   <script src="kb-mg://lib/d3/dist/d3.min.js"></script>
 *   <script src="kb-mg://lib/topojson/dist/topojson-client.min.js"></script>
 *   <script src="kb-mg://lib/topojson-server/dist/topojson-server.min.js"></script>
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/mg/kit/geo.js"></script>
 *   <script src="kb-mg://lib/mg/kit/mapstory.js"></script>
 *   页面：<canvas id="map"></canvas><div id="ui"></div>
 *   MG.delay(MGKit.mapstory.create({ canvas: '#map', ui: '#ui', story: MG.params.story }))
 *
 * 风格 1 可在 mapstory.js 后加载 mapstory-art.js。story.art: illustrated / classic；artMotion: 0..2；artShadow: 0..1。
 * 新增 port market plantation mine caravan harvest campsite drying cherry greenbean cup sack。单个动作可用 motion / shadow 覆盖。
 * story = { look: 'paper' | 'satellite', regions: [...], shots: [...], sfx: true }
 *
 * ── regions（地图上的板块，先声明、镜头里用 show 让它出现）──
 *   { id, name, color, of: ['法国' | 'FR' | 'France', …]（现代国家，几个就合并）, main: true（只要本土）,
 *     poly: [[经, 纬], …]（手写多边形，自动裁到海岸线；clip: false 不裁；≤6 个点的粗框自动磨圆揉成手绘边，rough: false 保留直边 / rough: true 点多也揉）, polity: 'Spanish Empire', year: 1800（历史疆域，要 history 数据包）,
 *     union: [别的板块 id], minus: [国家名或板块 id]（差集）, label: '显示的名字' | false, labelAt: [经, 纬], labelSize: 1（倍数）, labelRotate: 度 }
 *   中国 / 印度的国界只在装了 china 数据包时能画（geo.js 的合规规则），没装会提醒并跳过。
 *
 * ── shots（一镜一句话；at = 这一镜开始的秒数，镜头从这一刻飞过去）──
 *   { at, cam, look, show: [板块 id…]（不写沿用上一镜）, trans, bubble, scene, acts: [...] }
 *   不写 cam（也没有 trans / scene / look）= 接着说：同一个镜头接着慢推，上一镜的元素留着
 *   cam：'板块 id' | '国家名' | [经, 纬] | [[经, 纬], [经, 纬]] | [板块 id…] | { to: 板块 id / 国家名 / [经, 纬] / [[经, 纬], [经, 纬]]（框）, span: 画面横跨多少经度, zoom: 1（>1 更近）,
 *        along: [[经, 纬], …]（这一镜里镜头沿着走）, ease: 'fly' | 'dive'（加速俯冲）| 'cut', dur: 飞行秒数, drift: 1.025（每秒慢推）, y: 0.38（目标放在画面多高） }
 *   look：'paper' 纸质地形（默认）| 'satellite' 卫星图（0.6 秒交叉淡化）
 *   trans：'fly'（默认）| 'cut' | 'rewind'（倒带：压暗 + ◀◀◀ + 镜头快速倒飞回来；只给内容反转的那一句，「从头说起」不用）| 'bubble'（上一个画面缩进思维泡泡；bubble: { x, y, w } 泡泡在画面上的位置 0..1）| 'flash'（闪白）
 *   scene：{ image: 'MG.asset 名' 或地址, text, sub } —— 整屏插图 / 章节卡（从下面推上来，出去时往前冲散），这一镜的动作用屏幕坐标 pos: { x, y }
 *
 * ── acts（都按 at 秒出现；默认到下一次换镜头时退场，keep: true 一直留着，until: 秒 指定退场）──
 *   同一镜头连着几镜（cont）时：字块 / 道具最多留到后面第 2 镜开头，线 / 箭头第 3 镜，棋子人到换镜头；
 *   year、stat 同一时间只留一个（新的出来旧的收掉）；stat 太宽自动换行 / 缩小
 *   板块：highlight { target, circle: true, title, color }（提亮闪一下 + 手绘圈 + 黄色标题和箭头）| circle { target } | glow { pos }（金色光斑）
 *        paint { target, color, label }（换色）| takeover { target, color, from: [经, 纬], label, dur }（墨迹从一点浸满整块，易主）
 *        merge { targets: [a, b], color, label }（两块闪白合成一块）
 *   标注：label { pos | target, text, style: 'callout'（白色粗体逐字弹出 + 手绘弯箭头）| 'place'（衬线地名）| 'title'（黄色衬线大字）, sub: '（今海地）', dx, dy, rotate }
 *        year { text, pos }（白色衬线大年份，钉在地图上）| stat { value, unit, icon: 'coin', pos }（黄色大数字 + 翻转金币 + 单位逐字）
 *        note { text, pos }（钉在地图上的纸条）| pointer { points: [[经, 纬], …], dur }（白色指示箭头滑过去）
 *   线：  line { points, label, color, width }（河流 / 边界发光线，从头画到尾）| advance { points, color, width }（进军箭头，尾宽头尖）
 *        route { points 或 from / to, icon: 'ship', count, flag: 'fr', trail, dur, bend }（船队 / 商队沿航线走）
 *        follow { points, icons: ['crate', 'barrel'], count, dur }（货物一个接一个沿线漂）
 *   道具：icon { icon, pos, size, text, enter: 'pop' | 'drop' | 'fly', from: 'left' | 'right' | 'top', swap: { at, icon, text } }
 *        drop { icon, pos, count, spread }（从天而降、堆起来）| scatter { target, icon, count, size }（区域里随机弹出一片：方糖、咖啡豆、人口）
 *        burst { pos, icon }（放射箭头 + 光圈：扩张 / 野心）
 *   人物：figure { id, pos, hat, hatColor, coat, sash, skin, glasses, face, name, size, enter } | face { id, face } | move { id, to: [经, 纬], dur }
 *        hat：none / bicorne 双角帽 / tophat 礼帽 / crown 王冠 / shako 军帽 / wig 假发 / helmet 头盔 / conical 斗笠 / turban 头巾 / cap 便帽
 *             / pith 遮阳盔 / kepi 法式军帽 / fez 毡帽 / chief 酋长头饰 / beret 贝雷帽 / headwrap 包头布
 *        skin：light / tan / brown / dark 或颜色（深肤色自动画眼白）；glasses: true 圆眼镜
 *        face：neutral / happy / shock / sad / angry / smug
 *   插入：portrait { image, side: 'left' | 'right', name, height }（历史画像从画面边上滑进来）| photo { image, pos, caption, w, rotate }（钉在地图上的照片）
 *   清理：clear { ids: [act id…] }（把 keep 的东西收掉）
 * icon 名：ship coin money crate barrel town castle tent swords cannon crown scroll wheat sugar coffee
 *   cotton gold oil person soldier skull fire tree briefcase wallet tag（text）sign（text）house factory anchor book
 *   rubber cocoa diamond ivory chain rifle train ballot palm copper fist camp church plane hoe
 *   pyramid camel peanut idcard（text）shield gas maxim canal prison statue rings heart；别的字（emoji）原样画
 * 国旗 flag-<fr|it|ie|be|ru|de|nl|es|at|pt|jp|tr|cn|us|gb|white|red|deimp 德意志帝国|zaold 1928–94 南非
 *   |ng|gh|ke|dz|cd1960|cd|na|mz|ly|mg|tanganyika|tz|za|egk|eg|sn|ao|zw|rhod|et|tn|ma|rw1962|cm|sd1956|lr|gn|bw|bj|ug|so|zm|gw|er|zaunion|su|ml|bf|ci|sl|tg|td|ga|mw|bi|dj>（FLAGS 里加：竖条 v / 横条 h / 自定义 fn(x, y, w, h) 返回 SVG）
 * 位置 pos：[经, 纬] | 板块 id | { x, y }（屏幕 0..1，不跟地图动）
 */
; (function () {
  'use strict'
  const K = (window.MGKit = window.MGKit || {})
  const RAD = Math.PI / 180
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
  const lerp = (a, b, k) => a + (b - a) * k
  const note = (m) => (window.MG && MG.warn ? MG.warn(m) : console.warn(m))
  const isLL = (p) => Array.isArray(p) && p.length === 2 && typeof p[0] === 'number' && typeof p[1] === 'number'
  const isScreen = (p) => p && typeof p === 'object' && !Array.isArray(p) && typeof p.x === 'number' && typeof p.y === 'number'

  // 墨卡托「原始坐标」：x = 经度弧度（相对中央经线 LON0，接缝在 LON0 ± 180°），y 向下（和屏幕同向）。画面 = 原始坐标 × s + 平移
  // 讲太平洋两岸（俄国 ↔ 阿拉斯加）时把中央经线放到太平洋：story.centerLon = 150，接缝就落在大西洋
  let LON0 = 0
  const setLon0 = (v) => (LON0 = Number.isFinite(Number(v)) ? ((Number(v) + 540) % 360) - 180 : 0)
  const lon0 = () => LON0
  const wrapLon = (lon) => ((((lon - LON0 + 540) % 360) + 360) % 360) - 180
  function raw(ll) {
    const la = clamp(ll[1], -85, 85) * RAD
    return [wrapLon(ll[0]) * RAD, -Math.log(Math.tan(Math.PI / 4 + la / 2))]
  }
  /** 一组多边形坐标在原始坐标里的外框 [x0, y0, x1, y1] */
  function rawBoxOf(coordsList) {
    let x0 = Infinity
    let y0 = Infinity
    let x1 = -Infinity
    let y1 = -Infinity
    for (const poly of coordsList) for (const ring of poly) for (const p of ring) {
      const q = raw(p)
      if (q[0] < x0) x0 = q[0]
      if (q[0] > x1) x1 = q[0]
      if (q[1] < y0) y0 = q[1]
      if (q[1] > y1) y1 = q[1]
    }
    return [x0, y0, x1, y1]
  }

  // ── 颜色 ──
  function hex(c) {
    const s = String(c || '').trim()
    let m = /^#([0-9a-f]{6})$/i.exec(s)
    if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)]
    m = /^#([0-9a-f]{3})$/i.exec(s)
    if (m) return [...m[1]].map((x) => parseInt(x + x, 16))
    m = /^rgba?\(([^)]+)\)$/i.exec(s)
    if (m) return m[1].split(',').slice(0, 3).map((x) => Number(x) || 0)
    return [128, 128, 128]
  }
  const rgb = (a) => `rgb(${a.map((v) => Math.round(clamp(v, 0, 255))).join(',')})`
  const mix = (c1, c2, k) => {
    const a = hex(c1)
    const b = hex(c2)
    return rgb([0, 1, 2].map((i) => lerp(a[i], b[i], clamp(k, 0, 1))))
  }
  /** 中文颜色名 → 色值（参考片的配色） */
  const NAMED = {
    red: '#c8242b', 红: '#c8242b', blue: '#2a4fb0', 蓝: '#2a4fb0', navy: '#233a7a', 深蓝: '#233a7a', teal: '#2aa3a8', 青: '#2aa3a8', cyan: '#3cc6d6',
    orange: '#e08a1e', 橙: '#e08a1e', green: '#3fa53a', 绿: '#3fa53a', purple: '#7b4fb0', 紫: '#7b4fb0', yellow: '#e2bf36', 黄: '#e2bf36',
    brown: '#8a5a3a', 棕: '#8a5a3a', pink: '#d4567a', 粉: '#d4567a', gray: '#8c8c8c', 灰: '#8c8c8c', white: '#f2efe6', 白: '#f2efe6', black: '#2b2b2b', 黑: '#2b2b2b'
  }
  const PALETTE = ['#c8242b', '#2a4fb0', '#2aa3a8', '#e08a1e', '#3fa53a', '#7b4fb0', '#e2bf36', '#8a5a3a', '#d4567a', '#4f8fd6']
  const color = (c, i) => (c && NAMED[c] ? NAMED[c] : /^#|^rgb/i.test(String(c || '')) ? String(c) : PALETTE[(i || 0) % PALETTE.length])

  // ── 底图配色（参考片取色） ──
  const SEA = '#5f9ea2'
  const LAND = '#cdb57f'
  const COAST = 'rgba(78,64,40,.55)'
  const INK = '#2b2219'
  // 字体名用单引号：这两串会拼进 HTML 的 style="…" 属性里（双引号会把属性截断）
  const SERIF = "'Noto Serif SC','Source Han Serif SC','Songti SC','STZhongsong','SimSun',Georgia,serif"
  const SANS = "'Noto Sans SC','Microsoft YaHei','PingFang SC',sans-serif"

  // ── 数据 ──
  const getJson = (url) => fetch(url).then((r) => {
    if (!r.ok) throw new Error(`读不到 ${url}`)
    return r.json()
  })
  const NEEDS_STANDARD = new Set(['156', '158', '344', '446', '356'])
  function findCountry(list, q) {
    const s = String(q).trim()
    const low = s.toLowerCase()
    return (
      list.find((f) => f.properties.zh === s || (f.properties.iso2 || '') === s.toUpperCase() || (f.properties.name || '').toLowerCase() === low || String(f.id) === s) ||
      list.find((f) => (f.properties.zh || '').includes(s) || (s.length > 1 && s.includes(f.properties.zh || '\u0000'))) ||
      null
    )
  }
  /** 几何 / 要素 / 要素集合 → 多边形坐标数组（topojson.feature 对 GeometryCollection 返回的是 FeatureCollection） */
  const polysOf = (g) => {
    if (!g) return []
    if (g.type === 'FeatureCollection') return g.features.flatMap((f) => polysOf(f.geometry))
    if (g.type === 'Feature') return polysOf(g.geometry)
    if (g.type === 'GeometryCollection') return g.geometries.flatMap(polysOf)
    return g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []
  }
  function bboxLL(coordsList) {
    let x0 = 180
    let y0 = 90
    let x1 = -180
    let y1 = -90
    for (const poly of coordsList) for (const ring of poly) for (const p of ring) {
      if (p[0] < x0) x0 = p[0]
      if (p[0] > x1) x1 = p[0]
      if (p[1] < y0) y0 = p[1]
      if (p[1] > y1) y1 = p[1]
    }
    return [x0, y0, x1, y1]
  }
  const boxHit = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]

  /**
   * 跨 180° 经线的环（俄罗斯楚科奇、斐济）在数据里是经度跳变 ±360 的连续点：d3 按球面画没问题，
   * 但多边形布尔运算（平面）会把它当成横贯全球的长条，画出来是一道道横跨太平洋的弧。
   * 做布尔运算前把每个环的经度接成连续的（不跳），整个环挪到中央经线 ±180° 以内。
   */
  function unwrapPolys(polys) {
    return polys.map((poly) => poly.map((ring) => {
      const out = []
      let off = 0
      for (let k = 0; k < ring.length; k++) {
        let lon = ring[k][0] + off
        if (k) {
          const d = lon - out[k - 1][0]
          if (d > 180) {
            off -= 360
            lon -= 360
          } else if (d < -180) {
            off += 360
            lon += 360
          }
        }
        out.push([lon, ring[k][1]])
      }
      // 绕极点的环（南极洲）接不上：保持原样
      if (out.length > 2 && Math.abs(out[out.length - 1][0] - out[0][0]) > 1) return ring
      let c = 0
      for (const p of out) c += p[0]
      c /= out.length
      const shift = 360 * Math.round((LON0 - c) / 360)
      return shift ? out.map((p) => [p[0] + shift, p[1]]) : out
    }))
  }
  const hasJumps = (polys) => polys.some((poly) => poly.some((ring) => ring.some((p, k) => k && Math.abs(p[0] - ring[k - 1][0]) > 180)))

  /**
   * 手写粗框揉成手绘边：先把每个角磨圆（半径 ≈ 短边的 20%，最多到边长的 40%），
   * 再沿周长加密、按板块 id 定的相位往外/往里起伏（振幅 ≈ 短边的 4%，三个整数频率叠加，首尾接得上）。
   * 同一个 id 每次出来一样（不随机），换镜头不会抖。ring 是首尾相同的 [[经, 纬]…]
   */
  function softRing(ring, id) {
    const P = ring.slice(0, -1)
    if (P.length < 3) return ring
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, cx = 0, cy = 0
    for (const [x, y] of P) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      cx += x / P.length; cy += y / P.length
    }
    const s = Math.min(x1 - x0, y1 - y0)
    if (!(s > 0)) return ring
    let seed = 7
    for (const ch of String(id)) seed = (seed * 31 + ch.charCodeAt(0)) % 9973
    const ph = [seed * 0.37, seed * 0.71, seed * 1.13]
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
    // 1) 磨圆角
    const R = s * 0.2
    const pts = []
    for (let i = 0; i < P.length; i++) {
      const p0 = P[(i - 1 + P.length) % P.length], p1 = P[i], p2 = P[(i + 1) % P.length]
      const d1 = dist(p1, p0), d2 = dist(p1, p2)
      if (!(d1 > 0) || !(d2 > 0)) continue
      const r1 = Math.min(R, d1 * 0.4), r2 = Math.min(R, d2 * 0.4)
      const a = [p1[0] + ((p0[0] - p1[0]) * r1) / d1, p1[1] + ((p0[1] - p1[1]) * r1) / d1]
      const b = [p1[0] + ((p2[0] - p1[0]) * r2) / d2, p1[1] + ((p2[1] - p1[1]) * r2) / d2]
      for (let k = 0; k <= 6; k++) {
        const t = k / 6, u = 1 - t
        pts.push([u * u * a[0] + 2 * u * t * p1[0] + t * t * b[0], u * u * a[1] + 2 * u * t * p1[1] + t * t * b[1]])
      }
    }
    if (pts.length < 3) return ring
    // 2) 沿周长加密 + 起伏
    const n = pts.length
    let L = 0
    for (let i = 0; i < n; i++) L += dist(pts[i], pts[(i + 1) % n])
    if (!(L > 0)) return ring
    const step = s * 0.05
    const amp = s * 0.04
    const out = []
    let acc = 0
    const push = (q, u) => {
      const dx = q[0] - cx, dy = q[1] - cy
      const len = Math.hypot(dx, dy) || 1
      const w = 2 * Math.PI * u
      const k = amp * (0.55 * Math.sin(3 * w + ph[0]) + 0.3 * Math.sin(7 * w + ph[1]) + 0.15 * Math.sin(13 * w + ph[2]))
      out.push([q[0] + (dx / len) * k, q[1] + (dy / len) * k])
    }
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n]
      const d = dist(p, q)
      const m = Math.max(1, Math.ceil(d / step))
      for (let j = 0; j < m; j++) push([p[0] + ((q[0] - p[0]) * j) / m, p[1] + ((q[1] - p[1]) * j) / m], (acc + (d * j) / m) / L)
      acc += d
    }
    out.push(out[0].slice())
    return out
  }

  /** 手写多边形裁到海岸线：只拿和它外框相交的陆地块做交集（全球陆地一起算太慢） */
  function clipToLand(pc, polyCoords, landPolys) {
    const box = bboxLL(polyCoords)
    const near = landPolys.filter((lp) => boxHit(lp.box, box)).map((lp) => lp.coords)
    if (!near.length) return []
    return pc.intersection(polyCoords, near)
  }

  async function buildRegions(defs, world, landFeat, history) {
    const pc = await clipperLoad()
    const G = K.geo
    const landPolys = unwrapPolys(polysOf(landFeat)).map((coords) => ({ coords, box: bboxLL([coords]) }))
    const out = new Map()
    // 中国标准画法裁过的邻国：geo.js 是按平面直接做差集的，跨 180° 的国家（俄罗斯）会坏，这里用原数据接好经度重做一遍
    let chinaPolys = null
    const fixClipped = async (f) => {
      const rawF = (world.raw || []).find((x) => String(x.id) === String(f.id))
      if (!rawF || !hasJumps(polysOf(rawF.geometry))) return f
      if (!chinaPolys) {
        const c = await G.china()
        chinaPolys = unwrapPolys(polysOf(c.outline))
      }
      const geom = pc.difference(unwrapPolys(polysOf(rawF.geometry)), chinaPolys)
      return G.rewind({ type: 'Feature', id: f.id, properties: f.properties, geometry: { type: 'MultiPolygon', coordinates: geom } })
    }
    for (const [i, d0] of defs.entries()) {
      const d = d0 || {}
      const id = String(d.id || d.name || `r${i}`)
      try {
        let parts = []
        const of = d.of === undefined ? [] : Array.isArray(d.of) ? d.of : [d.of]
        for (const q of of) {
          let f = findCountry(world.countries, q)
          if (!f) {
            note(`板块「${id}」：没找到国家「${q}」（写中文国名、英文名或两位代码）`)
            continue
          }
          if (NEEDS_STANDARD.has(String(f.id)) && !(f.properties.standard || f.properties.clipped)) {
            note(`板块「${id}」：「${q}」的国界不是中国标准画法（没装 china 数据包），这块不画`)
            continue
          }
          if (f.properties.clipped) f = await fixClipped(f)
          if (d.main) f = G.mainPart(f)
          parts.push(unwrapPolys(polysOf(f.geometry)))
        }
        if (Array.isArray(d.poly) && d.poly.length >= 3) {
          let ring = d.poly.map((p) => [Number(p[0]), Number(p[1])])
          if (ring[0][0] !== ring[ring.length - 1][0] || ring[0][1] !== ring[ring.length - 1][1]) ring.push(ring[0].slice())
          // 手写的粗框（≤6 个点）画出来是方块，像贴了张色纸：自动揉成手绘的自然边（rough: false 关掉，要直边时用）
          if (d.rough !== false && (d.rough === true || ring.length <= 7)) ring = softRing(ring, id)
          const poly = unwrapPolys([[ring]])
          parts.push(d.clip === false ? poly : clipToLand(pc, poly, landPolys))
        }
        if (d.polity) {
          if (!history) note(`板块「${id}」：历史疆域要 history 数据包（mg_data install pack=history，先征得用户同意），这块没画`)
          else {
            const h = await G.history(Number(d.year) || 1800)
            const s = String(d.polity).toLowerCase()
            const f = h.features.find((x) => (x.properties.name || '').toLowerCase() === s || x.properties.zh === d.polity) || h.features.find((x) => (x.properties.name || '').toLowerCase().includes(s))
            if (f) parts.push(unwrapPolys(polysOf(f.geometry)))
            else note(`板块「${id}」：${h.year} 年的历史疆域里没有「${d.polity}」`)
          }
        }
        for (const u of Array.isArray(d.union) ? d.union : []) {
          const r = out.get(String(u))
          if (r) parts.push(polysOf(r.feature.geometry))
          else note(`板块「${id}」：union 里的「${u}」要写在它前面`)
        }
        parts = parts.filter((p) => p && p.length)
        if (!parts.length) continue
        let geom = parts.length === 1 ? parts[0] : pc.union(...parts)
        for (const m of Array.isArray(d.minus) ? d.minus : d.minus ? [d.minus] : []) {
          const r = out.get(String(m))
          const c = r ? null : findCountry(world.countries, m)
          const sub = r ? polysOf(r.feature.geometry) : c ? unwrapPolys(polysOf(c.geometry)) : null
          if (sub) geom = pc.difference(geom, sub)
          else note(`板块「${id}」：minus 里的「${m}」没找到`)
        }
        if (!geom.length) continue
        const feature = G.rewind({ type: 'Feature', properties: { id, name: d.name || id }, geometry: { type: 'MultiPolygon', coordinates: geom } })
        const box = bboxLL(geom)
        const main = G.mainPart(feature)
        const mbox = bboxLL(polysOf(main.geometry))
        const lp = isLL(d.labelAt) ? d.labelAt : G.labelPoint(feature)
        const rb = rawBoxOf(polysOf(main.geometry))
        const text = d.label === false ? '' : String(d.label || d.name || '')
        // 国名字号跟板块大小走（推近变大、拉远变小）：板块宽度的一半分给这几个字，字多就小一点
        const labelK = ((Math.min(rb[2] - rb[0], (rb[3] - rb[1]) * 1.6) * 0.5) / Math.max(2.2, text.length * 0.9)) * (Number(d.labelSize) || 1)
        out.set(id, {
          id, def: d, feature, box, mbox, rawBox: rb, labelAt: lp, labelRaw: raw(lp), labelK, text,
          baseColor: color(d.color, i), hasChina: of.some((q) => { const f = findCountry(world.countries, q); return f && String(f.id) === '156' })
        })
      } catch (e) {
        note(`板块「${id}」没做成：${e.message}`)
      }
    }
    return out
  }

  let clipperP = null
  function clipperLoad() {
    if (window.polygonClipping) return Promise.resolve(window.polygonClipping)
    if (!clipperP) clipperP = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'kb-mg://lib/polygon-clipping/dist/polygon-clipping.umd.min.js'
      s.onload = () => resolve(window.polygonClipping)
      s.onerror = () => reject(new Error('polygon-clipping 加载失败'))
      document.head.appendChild(s)
    })
    return clipperP
  }

  // ── 镜头 ──
  // 状态 = 目标点（原始坐标）放在画面上的锚点（ax, ay 像素），缩放 s；换成 d3.interpolateZoom 用的 [中心 x, 中心 y, 画面宽]
  function makeCamera(W, H, shots, resolveTarget) {
    const portrait = H > W * 1.2
    const padX = W * 0.1
    const padT = H * (portrait ? 0.13 : 0.1)
    const padB = H * (portrait ? 0.36 : 0.22)
    const plan = []
    const toView = (P, ay, s) => ({ x: P[0], y: P[1] - (ay - H / 2) / s, w: W / s, s })
    const fromVec = (v) => ({ x: v[0], y: v[1], w: v[2], s: W / v[2] })
    // 每一镜：从上一镜漂移到的位置飞过来（时长按距离算，0.5–1.5 秒）
    const driftView = (i, t) => {
      const p = plan[i]
      const t0 = p.at + (p.flyDur || 0)
      const t1 = plan[i + 1] ? plan[i + 1].at : t0 + 30
      const dt = Math.max(0, t - t0)
      const s = p.s * Math.pow(p.drift, dt)
      let P = p.P
      if (p.along) {
        const k = clamp((t - t0) / Math.max(0.5, t1 - t0), 0, 1)
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
        P = alongAt(p.along, e)
      }
      return toView(P, p.ay, s)
    }
    // 一遍算完：每一镜先定目标，再按上一镜（已经定好飞行时长）漂移到的位置算这一镜怎么飞过来
    shots.forEach((sh, i) => {
      // 简写：板块 id / 国家名 / [经, 纬] / [[经, 纬], [经, 纬]] 框 / [板块 id…] 都当成 { to }
      const cam = typeof sh.cam === 'string' || Array.isArray(sh.cam) ? { to: sh.cam } : sh.cam || {}
      const at = Number(sh.at) || 0
      // 没写镜头、也没有转场 / 插图 / 换底图：同一个镜头接着慢推（元素也接着留着），不重新起飞
      if (i > 0 && cam.to === undefined && !cam.along && !sh.trans && !sh.scene && !sh.look && !plan[i - 1].along) {
        const prev = plan[i - 1]
        const v = driftView(i - 1, at)
        /**
         * 接着说的句子越多，慢推越慢：每秒 1.025 连推 10 句（30 秒）会放大到 2 倍，人物和地名一个个被挤出画面
         * （2026-11-19 贝宁：一个镜头连说 11 句，女战士最后只剩半个）。从这个镜头开头算，放大到 1.15 倍后改成极慢，1.3 倍后停住。
         */
        const base = prev.base || prev.s
        const ratio = v.s / base
        const want = Number(cam.drift) > 0 ? clamp(Number(cam.drift), 0.9, 1.25) : ratio >= 1.3 ? 1 : ratio >= 1.15 ? Math.min(prev.drift, 1.006) : prev.drift
        plan.push({ at, P: prev.P.slice(), s: v.s, base, ay: prev.ay, ax: W / 2, along: null, ease: 'cut', drift: want, dur: null, rewind: false, cont: true, flyDur: 0 })
        return
      }
      const tg = cam.to !== undefined ? resolveTarget(cam.to) : null
      // 思维泡泡那一镜：主体放低一点（泡泡在它头顶上）
      const ayFrac = typeof cam.y === 'number' ? clamp(cam.y, 0.15, 0.85) : sh.trans === 'bubble' && portrait ? 0.58 : (padT + (H - padT - padB) / 2) / H
      let P
      let s
      if (tg && tg.box) {
        const bw = Math.max(1e-4, tg.box[2] - tg.box[0])
        const bh = Math.max(1e-4, tg.box[3] - tg.box[1])
        s = Math.min((W - 2 * padX) / bw, (H - padT - padB) / bh)
        P = [(tg.box[0] + tg.box[2]) / 2, (tg.box[1] + tg.box[3]) / 2]
      } else if (tg && tg.point) {
        P = tg.point
        s = W / (((Number(cam.span) || 30) * RAD))
      } else if (plan.length) {
        const last = plan[plan.length - 1]
        P = last.P.slice()
        s = last.s
      } else {
        P = raw([0, 30])
        s = W / (120 * RAD)
      }
      if (Number(cam.span) > 0 && tg && tg.box) s = W / (Number(cam.span) * RAD)
      if (Number(cam.zoom) > 0) s *= Number(cam.zoom)
      const along = Array.isArray(cam.along) && cam.along.length >= 2 ? cam.along.filter(isLL).map(raw) : null
      if (along) P = along[0]
      const ease = cam.ease === 'dive' || cam.ease === 'cut' ? cam.ease : sh.trans === 'cut' || sh.trans === 'bubble' || sh.trans === 'flash' || sh.scene ? 'cut' : 'fly'
      const drift = Number(cam.drift) > 0 ? clamp(Number(cam.drift), 0.9, 1.25) : sh.scene ? 1 : 1.025
      const p = { at, P, s, ay: ayFrac * H, ax: W / 2, along, ease, drift, dur: Number(cam.dur) > 0 ? Number(cam.dur) : null, rewind: sh.trans === 'rewind', flyDur: 0 }
      if (i > 0 && ease !== 'cut') {
        const from = driftView(i - 1, at)
        const to = toView(P, p.ay, s)
        p.interp = d3.interpolateZoom([from.x, from.y, from.w], [to.x, to.y, to.w])
        p.flyDur = p.dur || (p.rewind ? 1.25 : ease === 'dive' ? 0.8 : clamp(0.4 + (p.interp.duration / 1000) * 0.32, 0.5, 1.5))
      }
      plan.push(p)
    })
    const easeFly = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
    const easeDive = (k) => k * k * k
    function viewAt(t) {
      let i = 0
      while (i + 1 < plan.length && plan[i + 1].at <= t) i++
      const p = plan[i]
      if (i > 0 && p.interp && t < p.at + p.flyDur) {
        const k = clamp((t - p.at) / p.flyDur, 0, 1)
        return fromVec(p.interp(p.ease === 'dive' ? easeDive(k) : easeFly(k)))
      }
      return driftView(i, t)
    }
    function shotIndexAt(t) {
      let i = 0
      while (i + 1 < plan.length && plan[i + 1].at <= t) i++
      return i
    }
    return { plan, viewAt, shotIndexAt, toView, padT, padB, portrait }
  }
  function alongAt(pts, k) {
    const seg = []
    let tot = 0
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      seg.push(d)
      tot += d
    }
    let s = k * tot
    for (let i = 0; i < seg.length; i++) {
      if (s <= seg[i] || i === seg.length - 1) {
        const q = seg[i] ? clamp(s / seg[i], 0, 1) : 0
        return [lerp(pts[i][0], pts[i + 1][0], q), lerp(pts[i][1], pts[i + 1][1], q)]
      }
      s -= seg[i]
    }
    return pts[pts.length - 1]
  }
  /** 沿线走时的方向（原始坐标里的单位向量） */
  function alongDir(pts, k) {
    const a = alongAt(pts, Math.max(0, k - 0.01))
    const b = alongAt(pts, Math.min(1, k + 0.01))
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]
  }
  /** 平滑（Catmull-Rom）加密：河流、航线不要折线感 */
  function smooth(pts, n) {
    if (pts.length < 3) return pts.slice()
    const out = []
    const N = n || 8
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i]
      const p1 = pts[i]
      const p2 = pts[i + 1]
      const p3 = pts[i + 2] || p2
      for (let s = 0; s < N; s++) {
        const t = s / N
        const t2 = t * t
        const t3 = t2 * t
        out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)))
      }
    }
    out.push(pts[pts.length - 1])
    return out
  }
  /** 两点之间的弧线（原始坐标里往北拱 bend 倍的距离） */
  function arcPts(a, b, bend) {
    const mx = (a[0] + b[0]) / 2
    const my = (a[1] + b[1]) / 2
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    let nx = dy
    let ny = -dx
    if (ny > 0) {
      nx = -nx
      ny = -ny
    }
    const c = [mx + nx * bend, my + ny * bend]
    const out = []
    for (let i = 0; i <= 32; i++) {
      const t = i / 32
      out.push([(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]])
    }
    return out
  }

  K.mapstory = K.mapstory || {}
  Object.assign(K.mapstory, { _u: { raw, rawBoxOf, setLon0, lon0, wrapLon, hex, rgb, mix, color, clamp, lerp, RAD, isLL, isScreen, note, SEA, LAND, COAST, INK, SERIF, SANS, getJson, buildRegions, makeCamera, alongAt, alongDir, smooth, arcPts, polysOf, bboxLL, findCountry } })
})()

  // ════════════════════════════════════════════════════════════════════════
  // 底图渲染（Canvas 2D）：海 → 陆地（投影 + 浮雕）→ 板块 → 纸纹 → 海岸线 / 描边 → 国名 → 发光线 / 进军箭头
  // ════════════════════════════════════════════════════════════════════════
  ; (function () {
    'use strict'
    const M = window.MGKit.mapstory
    const { raw, hex, mix, clamp, lerp, RAD, SEA, LAND, COAST, SERIF, lon0 } = M._u

    /** 可平铺的斑驳纸纹（灰度，128 为中性）：几层环面值噪声 + 细颗粒 */
    function mottleTile(size, rnd) {
      const c = document.createElement('canvas')
      c.width = c.height = size
      const ctx = c.getContext('2d')
      const img = ctx.createImageData(size, size)
      const layers = [[4, 26], [8, 18], [16, 11], [32, 7], [64, 4]].map(([n, amp]) => {
        const g = new Float32Array(n * n)
        for (let i = 0; i < g.length; i++) g[i] = rnd() * 2 - 1
        return { n, amp, g }
      })
      const sm = (t) => t * t * (3 - 2 * t)
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          let v = 0
          for (const L of layers) {
            const fx = (x / size) * L.n
            const fy = (y / size) * L.n
            const x0 = Math.floor(fx)
            const y0 = Math.floor(fy)
            const tx = sm(fx - x0)
            const ty = sm(fy - y0)
            const at = (i, j) => L.g[((j % L.n) * L.n + (i % L.n))]
            const a = at(x0, y0)
            const b = at(x0 + 1, y0)
            const cc = at(x0, y0 + 1)
            const d = at(x0 + 1, y0 + 1)
            v += (a + (b - a) * tx + (cc - a) * ty + (a - b - cc + d) * tx * ty) * L.amp
          }
          v += (rnd() - 0.5) * 14
          const k = (y * size + x) * 4
          const g = clamp(128 + v, 0, 255)
          img.data[k] = img.data[k + 1] = img.data[k + 2] = g
          img.data[k + 3] = 255
        }
      }
      ctx.putImageData(img, 0, 0)
      return c
    }

    // 墨卡托原始 y 的范围（北纬 84° 到南纬 84°，南极洲也有地形）：预先把等距圆柱的卫星图拉成墨卡托，之后每帧只要一次 drawImage
    const LAT_N = 84
    const LAT_S = -84
    const Y_TOP = raw([0, LAT_N])[1]
    const Y_BOT = raw([0, LAT_S])[1]

    /** 卫星图 → 墨卡托画布；relief = true 时做成「浮雕灰度」（高通 + 斜光，乘到土黄陆地上） */
    async function mercImage(src, relief) {
      const img = new Image()
      img.src = src
      await img.decode()
      const sw = img.naturalWidth
      const sh = img.naturalHeight
      const s = document.createElement('canvas')
      s.width = sw
      s.height = sh
      const sctx = s.getContext('2d', { willReadFrequently: true })
      sctx.drawImage(img, 0, 0)
      if (relief) {
        const id = sctx.getImageData(0, 0, sw, sh)
        const d = id.data
        const N = sw * sh
        const lum = new Float32Array(N)
        for (let i = 0; i < N; i++) lum[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11
        // 积分图做盒式模糊（半径 10 像素）：亮度减去模糊 = 只留地形细节，森林 / 沙漠的大片明暗去掉
        const R = 10
        const sat = new Float64Array((sw + 1) * (sh + 1))
        for (let y = 0; y < sh; y++) {
          let row = 0
          for (let x = 0; x < sw; x++) {
            row += lum[y * sw + x]
            sat[(y + 1) * (sw + 1) + x + 1] = sat[y * (sw + 1) + x + 1] + row
          }
        }
        for (let y = 0; y < sh; y++) {
          const y0 = Math.max(0, y - R)
          const y1 = Math.min(sh, y + R + 1)
          for (let x = 0; x < sw; x++) {
            const x0 = Math.max(0, x - R)
            const x1 = Math.min(sw, x + R + 1)
            const sum = sat[y1 * (sw + 1) + x1] - sat[y0 * (sw + 1) + x1] - sat[y1 * (sw + 1) + x0] + sat[y0 * (sw + 1) + x0]
            const blur = sum / ((y1 - y0) * (x1 - x0))
            const i = y * sw + x
            const hp = lum[i] - blur
            // 斜光（左上）：和右下邻点的亮度差
            const j = Math.min(N - 1, i + sw + 1)
            const emb = lum[i] - lum[j]
            const v = clamp(232 + hp * 1.6 + emb * 1.4, 120, 255)
            d[i * 4] = v
            d[i * 4 + 1] = clamp(v - 6, 0, 255)
            d[i * 4 + 2] = clamp(v - 20, 0, 255)
            d[i * 4 + 3] = 255
          }
        }
        sctx.putImageData(id, 0, 0)
      }
      const out = document.createElement('canvas')
      out.width = sw
      const k = sw / (2 * Math.PI)
      out.height = Math.round((Y_BOT - Y_TOP) * k)
      const octx = out.getContext('2d')
      octx.imageSmoothingEnabled = true
      for (let y = 0; y < out.height; y++) {
        const ry = Y_TOP + (y + 0.5) / k
        const lat = (2 * Math.atan(Math.exp(-ry)) - Math.PI / 2) / RAD
        const v = clamp(((90 - lat) / 180) * sh, 0, sh - 1)
        octx.drawImage(s, 0, Math.floor(v), sw, 1, 0, y, sw, 1)
      }
      if (!relief) {
        // 卫星图稍微压暗、提一点饱和（参考片的卫星段偏深蓝）
        octx.globalCompositeOperation = 'multiply'
        octx.fillStyle = 'rgb(205,214,222)'
        octx.fillRect(0, 0, out.width, out.height)
        octx.globalCompositeOperation = 'source-over'
      }
      return { canvas: out, k }
    }

    /** 墨卡托画布按当前镜头画到屏幕上（跨 ±180° 时左右各补一张） */
    function drawMerc(ctx, merc, view, W, H) {
      const s = view.s
      const tx = W / 2 - s * view.x
      const ty = H / 2 - s * view.y
      const sc = s / merc.k
      // 图片最左边是西经 180°：相对中央经线 LON0 平移
      const x0 = tx - s * (Math.PI + lon0() * RAD)
      const y0 = ty + s * Y_TOP
      const wPx = merc.canvas.width * sc
      for (const off of [0, -wPx, wPx]) {
        const x = x0 + off
        if (x > W || x + wPx < 0) continue
        ctx.drawImage(merc.canvas, x, y0, wPx, merc.canvas.height * sc)
      }
    }

    function makeRenderer(opts) {
      const { W, H, lands, regionsBy, rnd } = opts
      const tile = mottleTile(512, rnd)
      const proj = d3.geoMercator().precision(0.7).rotate([-lon0(), 0])
      proj.clipExtent([[-40, -40], [W + 40, H + 40]])
      const geoPath = d3.geoPath(proj)
      let pattern = null
      const setView = (view) => {
        proj.scale(view.s).translate([W / 2 - view.s * view.x, H / 2 - view.s * view.y])
      }
      const pathOf = (feat) => {
        const p = new Path2D()
        geoPath.context(p)(feat)
        return p
      }
      const lodOf = (view) => {
        const span = view.w / RAD
        if (span > 100 && lands['110m']) return '110m'
        if (span < 14 && lands['10m']) return '10m'
        return '50m'
      }
      /** 纸纹：贴在地图上跟着走，缩放时两个八度交叉淡化（不会越放越糊、也不会突然跳） */
      function texture(ctx, view, alpha) {
        if (!pattern) pattern = ctx.createPattern(tile, 'repeat')
        const s = view.s
        const tx = W / 2 - s * view.x
        const ty = H / 2 - s * view.y
        const L = Math.log2((s * 0.35) / 512)
        const oct = Math.floor(L)
        const frac = L - oct
        ctx.save()
        ctx.globalCompositeOperation = 'soft-light'
        for (const [size, w] of [[512 * Math.pow(2, frac), 1 - frac], [256 * Math.pow(2, frac), frac]]) {
          if (w < 0.02) continue
          const k = size / 512
          pattern.setTransform(new DOMMatrix([k, 0, 0, k, tx % size, ty % size]))
          ctx.globalAlpha = alpha * w
          ctx.fillStyle = pattern
          ctx.fillRect(0, 0, W, H)
        }
        ctx.restore()
      }
      function regionFill(r) {
        const st = r.st
        let c = st.color
        if (st.mix > 0 && st.colorTo) c = mix(c, st.colorTo, st.mix)
        if (st.flash > 0) c = mix(c, '#ffffff', st.flash * 0.42)
        if (st.white > 0) c = mix(c, '#fbf8ef', st.white)
        return c
      }
      function noisyCircle(cx, cy, r, seed) {
        const p = new Path2D()
        const n = 90
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2
          const w = 1 + 0.09 * Math.sin(a * 5 + seed) + 0.06 * Math.sin(a * 11 + seed * 2.3) + 0.04 * Math.sin(a * 23 + seed * 0.7)
          const x = cx + Math.cos(a) * r * w
          const y = cy + Math.sin(a) * r * w
          if (i) p.lineTo(x, y)
          else p.moveTo(x, y)
        }
        p.closePath()
        return p
      }
      const scr = (rp, view) => [W / 2 + (rp[0] - view.x) * view.s, H / 2 + (rp[1] - view.y) * view.s]
      function polyline(ctx, pts, k) {
        // pts：屏幕坐标；k：画到第几成（按长度）
        if (pts.length < 2 || k <= 0) return 0
        const cum = [0]
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
        const end = cum[cum.length - 1] * clamp(k, 0, 1)
        ctx.beginPath()
        ctx.moveTo(pts[0][0], pts[0][1])
        for (let i = 1; i < pts.length; i++) {
          if (cum[i] <= end) ctx.lineTo(pts[i][0], pts[i][1])
          else {
            const q = (end - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1)
            ctx.lineTo(lerp(pts[i - 1][0], pts[i][0], q), lerp(pts[i - 1][1], pts[i][1], q))
            break
          }
        }
        return end
      }
      /** 进军箭头：尾宽头尖（和 geo.js 的 arrow 同一套形状，画在 Canvas 上） */
      function advancePath(pts, k, w0) {
        const cum = [0]
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
        const total = cum[cum.length - 1]
        const end = total * clamp(k, 0, 1)
        if (end < 4) return null
        const at = (s) => {
          let i = 1
          while (i < cum.length - 1 && cum[i] < s) i++
          const a = pts[i - 1]
          const b = pts[i]
          const seg = cum[i] - cum[i - 1] || 1
          const q = clamp((s - cum[i - 1]) / seg, 0, 1)
          const dx = b[0] - a[0]
          const dy = b[1] - a[1]
          const L = Math.hypot(dx, dy) || 1
          return { x: a[0] + dx * q, y: a[1] + dy * q, tx: dx / L, ty: dy / L }
        }
        const headLen = Math.min(w0 * 1.9, end * 0.5)
        const bodyEnd = Math.max(0, end - headLen)
        const w1 = w0 * 0.55
        const L = []
        const R = []
        for (let s = 0; s <= bodyEnd + 0.01; s += 5) {
          const q = at(Math.min(s, bodyEnd))
          const w = (w0 + (w1 - w0) * (bodyEnd > 0 ? Math.min(s, bodyEnd) / bodyEnd : 1)) / 2
          L.push([q.x - q.ty * w, q.y + q.tx * w])
          R.push([q.x + q.ty * w, q.y - q.tx * w])
          if (s >= bodyEnd) break
        }
        const base = at(bodyEnd)
        const tip = at(end)
        const hw = w1 * 1.25
        const p = new Path2D()
        p.moveTo(L[0][0], L[0][1])
        for (const q of L.slice(1)) p.lineTo(q[0], q[1])
        p.lineTo(base.x - base.ty * hw, base.y + base.tx * hw)
        p.lineTo(tip.x, tip.y)
        p.lineTo(base.x + base.ty * hw, base.y - base.tx * hw)
        for (const q of R.slice().reverse()) p.lineTo(q[0], q[1])
        const t0 = at(0)
        p.lineTo(t0.x + t0.tx * w0 * 0.5, t0.y + t0.ty * w0 * 0.5)
        p.closePath()
        return p
      }

      /**
       * 画一整帧地图。state = { look（0 纸 → 1 卫星）, regions（显示中的板块，带 st 状态）, merged（合并出来的板块）, lines, advances, southSea }
       * 每帧从头画（画面只由时间决定）
       */
      function draw(ctx, view, state) {
        setView(view)
        const lod = lodOf(view)
        const landP = pathOf(lands[lod])
        const satMix = clamp(state.look, 0, 1)
        // ① 海 + 陆地
        if (satMix < 1) {
          ctx.fillStyle = SEA
          ctx.fillRect(0, 0, W, H)
          ctx.save()
          ctx.shadowColor = 'rgba(28,48,50,.42)'
          ctx.shadowBlur = clamp(view.s / 400, 4, 14)
          ctx.shadowOffsetY = clamp(view.s / 900, 1.5, 5)
          ctx.fillStyle = LAND
          ctx.fill(landP)
          ctx.restore()
          if (state.relief) {
            ctx.save()
            ctx.clip(landP)
            ctx.globalCompositeOperation = 'multiply'
            ctx.globalAlpha = 0.85
            drawMerc(ctx, state.relief, view, W, H)
            ctx.restore()
          }
        }
        if (satMix > 0 && state.sat) {
          ctx.save()
          ctx.globalAlpha = satMix
          drawMerc(ctx, state.sat, view, W, H)
          ctx.restore()
          // 推近了：高清瓦片盖在上面（放大倍数 1.1–1.45 之间淡入，不会一下跳清楚）
          if (state.satTiles) state.satTiles.draw(ctx, view, satMix)
        }
        // ② 板块（卫星底上半透明，透出地形）
        const shown = state.regions.filter((r) => r.st.vis > 0.003)
        const rpaths = new Map()
        for (const r of shown) {
          const geo = lod === '10m' && r.f10 ? r.f10 : r.feature
          const p = pathOf(geo)
          rpaths.set(r, p)
          ctx.save()
          ctx.globalAlpha = r.st.vis * lerp(0.94, 0.66, satMix)
          ctx.fillStyle = regionFill(r)
          ctx.fill(p)
          // 易主：新颜色从一点浸开
          if (r.st.wipe > 0 && r.st.wipeColor) {
            ctx.clip(p)
            const c = r.wipeFrom ? scr(r.wipeFrom, view) : [W / 2, H / 2]
            const b = r.rawBox
            const corners = [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]].map((q) => scr(q, view))
            const R = Math.max(...corners.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1]))) * 1.18
            ctx.fillStyle = r.st.wipeColor
            ctx.fill(noisyCircle(c[0], c[1], R * r.st.wipe, r.seed || 1))
          }
          ctx.restore()
        }
        // ③ 纸纹压在陆地和板块上（卫星图上不加）
        if (satMix < 1) texture(ctx, view, 0.55 * (1 - satMix))
        if (shown.length && state.relief && satMix < 1) {
          // 板块上也透一点地形
          ctx.save()
          const all = new Path2D()
          for (const r of shown) all.addPath(rpaths.get(r))
          ctx.clip(all)
          ctx.globalCompositeOperation = 'multiply'
          ctx.globalAlpha = 0.35 * (1 - satMix)
          drawMerc(ctx, state.relief, view, W, H)
          ctx.restore()
        }
        // ④ 海岸线
        if (satMix < 1) {
          ctx.save()
          ctx.globalAlpha = 1 - satMix
          ctx.strokeStyle = COAST
          ctx.lineWidth = 1.1
          ctx.stroke(landP)
          ctx.restore()
        }
        // ⑤ 板块描边 + 高亮外发光
        for (const r of shown) {
          const p = rpaths.get(r)
          ctx.save()
          ctx.globalAlpha = r.st.vis
          if (r.st.glow > 0) {
            ctx.shadowColor = r.st.glowColor || '#fff6c8'
            ctx.shadowBlur = 26 * r.st.glow
            ctx.strokeStyle = r.st.glowColor || '#fff6c8'
            ctx.lineWidth = 5 * r.st.glow
            ctx.stroke(p)
            ctx.shadowBlur = 0
          }
          ctx.strokeStyle = 'rgba(20,16,12,.85)'
          ctx.lineWidth = clamp(view.s / 1400, 1.2, 2.6)
          ctx.lineJoin = 'round'
          ctx.stroke(p)
          ctx.restore()
        }
        // 南海诸岛十段线：画了中国（标准画法）就一起画
        if (state.southSea && shown.some((r) => r.hasChina)) {
          ctx.save()
          ctx.globalAlpha = 0.9
          ctx.strokeStyle = 'rgba(20,16,12,.85)'
          ctx.fillStyle = 'rgba(20,16,12,.85)'
          ctx.lineWidth = 1.2
          const p = pathOf(state.southSea)
          ctx.fill(p)
          ctx.stroke(p)
          ctx.restore()
        }
        // ⑥ 国名（衬线、奶油色，跟着地图缩放）
        for (const r of shown) {
          const st = r.st
          const texts = st.labelMix > 0 && st.labelTo !== undefined ? [[st.label, 1 - st.labelMix], [st.labelTo, st.labelMix]] : [[st.label, 1]]
          // 参考片的国名不大：推近时字跟着变大，但封顶 90 像素（1080 宽），太小（< 13）不画
          const size = clamp(r.labelK * view.s * 0.72, 0, 90 * (Math.min(W, H) / 1080))
          if (size < 13) continue
          const p = scr(r.labelRaw, view)
          // 国名避让算好的挪动量（见 create 里「国名避让」）
          const nudge = state.labelShift && state.t != null ? state.labelShift(r, state.t) : null
          if (nudge) {
            p[0] += nudge[0]
            p[1] += nudge[1]
          }
          if (p[0] < -400 || p[0] > W + 400 || p[1] < -200 || p[1] > H + 200) continue
          for (const [text, a] of texts) {
            if (!text || a <= 0.01) continue
            ctx.save()
            ctx.translate(p[0], p[1])
            if (r.def.labelRotate) ctx.rotate((Number(r.def.labelRotate) || 0) * RAD)
            ctx.font = `600 ${size.toFixed(1)}px ${SERIF}`
            ctx.textAlign = 'center'
            ctx.textBaseline = 'middle'
            ctx.globalAlpha = st.vis * a * (st.labelVis ?? 1)
            ctx.shadowColor = 'rgba(0,0,0,.35)'
            ctx.shadowBlur = size * 0.08
            ctx.shadowOffsetY = size * 0.03
            ctx.fillStyle = 'rgba(244,236,214,.86)'
            const lines = String(text).split('/')
            lines.forEach((ln, i) => ctx.fillText(ln, 0, (i - (lines.length - 1) / 2) * size * 1.05))
            ctx.restore()
          }
        }
        // ⑦ 进军箭头
        for (const a of state.advances) {
          if (a.st.k <= 0 || a.st.vis <= 0) continue
          const pts = a.raw.map((q) => scr(q, view))
          const w0 = a.width * (view.s / a.sRef)
          const p = advancePath(pts, a.st.k, clamp(w0, 6, 140))
          if (!p) continue
          ctx.save()
          ctx.globalAlpha = a.st.vis * 0.94
          ctx.shadowColor = 'rgba(0,0,0,.35)'
          ctx.shadowBlur = 10
          ctx.shadowOffsetY = 4
          // 浅色描边垫底：红箭头压在红色板块上也看得出来
          ctx.lineJoin = 'round'
          ctx.strokeStyle = 'rgba(255,248,230,.9)'
          ctx.lineWidth = 7
          ctx.stroke(p)
          ctx.fillStyle = a.color
          ctx.fill(p)
          ctx.shadowBlur = 0
          ctx.strokeStyle = 'rgba(20,16,12,.6)'
          ctx.lineWidth = 2
          ctx.stroke(p)
          ctx.restore()
        }
        // ⑧ 发光线（河流 / 边界 / 航迹）：外发光 + 白芯，从头画到尾
        for (const L of state.lines) {
          if (L.st.k <= 0 || L.st.vis <= 0) continue
          const pts = L.raw.map((q) => scr(q, view))
          const w = clamp(L.width * Math.pow(view.s / L.sRef, 0.5), 2, 18)
          ctx.save()
          ctx.lineCap = 'round'
          ctx.lineJoin = 'round'
          ctx.globalAlpha = L.st.vis
          if (L.dash) {
            ctx.setLineDash([w * 2.2, w * 1.8])
            ctx.strokeStyle = L.color
            ctx.lineWidth = w
            polyline(ctx, pts, L.st.k)
            ctx.stroke()
          } else {
            ctx.shadowColor = L.color
            ctx.shadowBlur = w * 3.2
            ctx.strokeStyle = L.color
            ctx.lineWidth = w * 2.2
            polyline(ctx, pts, L.st.k)
            ctx.stroke()
            ctx.shadowBlur = w * 1.2
            ctx.strokeStyle = '#ffffff'
            ctx.lineWidth = w * 0.9
            polyline(ctx, pts, L.st.k)
            ctx.stroke()
          }
          ctx.restore()
        }
      }
      return { draw, setView, proj, lodOf }
    }

    Object.assign(M._u, { mercImage, makeRenderer })
  })()

  // ════════════════════════════════════════════════════════════════════════
  // 高清卫星瓦片（装了 earth-hd 数据包时）：自带的 4096 像素卫星图推到一个国家以内会发糊，
  // 推近的那几段换成 NASA GIBS 的 Web 墨卡托瓦片（256 像素，0–8 级）。镜头表是定的，
  // 开渲染前就能算出每一帧要哪些瓦片 —— 全部预先读好，画的时候只按镜头挑瓦片贴上去（逐帧确定、不等网络）
  // ════════════════════════════════════════════════════════════════════════
  ; (function () {
    'use strict'
    const M = window.MGKit.mapstory
    const { clamp, RAD, lon0, note } = M._u
    const TILE = 256
    /** 自带卫星图每个原始单位（弧度）多少像素（mercImage 的 k） */
    const BASE_K = 4096 / (2 * Math.PI)
    const TAU = Math.PI * 2
    /** 镜头缩放 → 第几级：瓦片像素是屏幕像素的 0.8–1.6 倍 */
    const zoomFor = (s) => clamp(Math.ceil(Math.log2((s * TAU) / TILE) - 0.32), 0, 8)
    /** 比自带底图放大了多少倍（> 1.1 才开始换瓦片） */
    const upOf = (s) => s / BASE_K

    /** 视口（外扩 margin 倍）里第 z 级的瓦片；i 是不折回的列号（跨 180° 时接着数），x 是真正的列号 */
    function visibleTiles(view, W, H, z, margin) {
      const n = 2 ** z
      const hw = (W / 2 / view.s) * margin
      const hh = (H / 2 / view.s) * margin
      const lonA = (view.x - hw) / RAD + lon0()
      const lonB = (view.x + hw) / RAD + lon0()
      const i0 = Math.floor(((lonA + 180) / 360) * n)
      const i1 = Math.floor(((lonB + 180) / 360) * n)
      const j0 = clamp(Math.floor(((Math.PI + view.y - hh) / TAU) * n), 0, n - 1)
      const j1 = clamp(Math.floor(((Math.PI + view.y + hh) / TAU) * n), 0, n - 1)
      const out = []
      if (i1 - i0 > 64) return out
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const x = ((i % n) + n) % n
          out.push({ z, i, x, y: j, key: `${z}/${j}/${x}` })
        }
      return out
    }

    /**
     * 卫星瓦片层。plan(times, viewAt) 算出要哪些瓦片，load() 预先读好（有总时限），draw(ctx, view, alpha) 每帧贴。
     * tint：和自带卫星图一样压暗一点（mercImage 里的 multiply），两种底图交叉淡化时颜色接得上
     */
    function makeSatTiles(W, H, opts) {
      // 时限 40 秒：场景就绪总共只等 90 秒（字体、10m 海岸线也要时间）；超时没读到的块用自带的卫星图，下次渲染时已经在缓存里
      const o = Object.assign({ layer: 'relief-merc', tint: 'rgb(205,214,222)', maxTiles: 700, budgetMs: 40000 }, opts)
      const keys = new Set()
      const bitmaps = new Map()
      const layerCanvas = document.createElement('canvas')
      layerCanvas.width = W
      layerCanvas.height = H
      const lctx = layerCanvas.getContext('2d')
      const api = {
        keys,
        bitmaps,
        /** 某一刻的镜头要不要瓦片、要哪些（外扩 15%：慢推、抖动不会露边） */
        need(view) {
          if (upOf(view.s) < 1.1) return
          const z = zoomFor(view.s)
          for (const t of visibleTiles(view, W, H, z, 1.15)) keys.add(t.key)
        },
        async load() {
          const list = [...keys]
          if (list.length > o.maxTiles) {
            note(`高清卫星瓦片要 ${list.length} 块，超过上限 ${o.maxTiles}，只读前 ${o.maxTiles} 块（其余位置用自带的卫星图）`)
            list.length = o.maxTiles
          }
          const t0 = performance.now()
          let next = 0
          let miss = 0
          const worker = async () => {
            while (next < list.length) {
              const key = list[next++]
              if (performance.now() - t0 > o.budgetMs) {
                miss += 1
                continue
              }
              try {
                // 限时也要覆盖正在等待的最后一批请求，否则断网时会卡住 MG.delay。
                const signal = AbortSignal.timeout(Math.max(1, Math.ceil(t0 + o.budgetMs - performance.now())))
                const r = await fetch(`kb-mg://data/earth-hd/${o.layer}/${key}.jpg`, { signal })
                if (!r.ok) throw new Error(String(r.status))
                const img = await createImageBitmap(await r.blob())
                const c = document.createElement('canvas')
                c.width = img.width
                c.height = img.height
                const g = c.getContext('2d')
                g.drawImage(img, 0, 0)
                if (o.tint) {
                  g.globalCompositeOperation = 'multiply'
                  g.fillStyle = o.tint
                  g.fillRect(0, 0, c.width, c.height)
                }
                img.close && img.close()
                bitmaps.set(key, await createImageBitmap(c))
              } catch (e) {
                miss += 1
              }
            }
          }
          await Promise.all(Array.from({ length: 12 }, worker))
          if (miss) note(`高清卫星瓦片有 ${miss} 块没读到（网络不通或超时），那些位置用自带的卫星图`)
          return { loaded: bitmaps.size, miss }
        },
        /** 第 z 级的某块没有：往上找一级、两级，用父瓦片的那一角 */
        pick(z, x, y) {
          for (let up = 0; up <= 2 && z - up >= 0; up++) {
            const zz = z - up
            const f = 2 ** up
            const bm = bitmaps.get(`${zz}/${Math.floor(y / f)}/${Math.floor(x / f)}`)
            if (bm) {
              const sz = bm.width / f
              return { bm, sx: (x % f) * sz, sy: (y % f) * sz, sw: sz }
            }
          }
          return null
        },
        draw(ctx, view, alpha) {
          if (!bitmaps.size) return
          const a = alpha * clamp((upOf(view.s) - 1.1) / 0.35, 0, 1)
          if (a <= 0.003) return
          const z = zoomFor(view.s)
          const n = 2 ** z
          const w = (TAU / n) * view.s
          lctx.clearRect(0, 0, W, H)
          lctx.imageSmoothingQuality = 'high'
          for (const t of visibleTiles(view, W, H, z, 1.02)) {
            const p = api.pick(z, t.x, t.y)
            if (!p) continue
            const lonW = (t.i / n) * 360 - 180
            const x0 = W / 2 + ((lonW - lon0()) * RAD - view.x) * view.s
            const y0 = H / 2 + ((t.y / n) * TAU - Math.PI - view.y) * view.s
            // 多画半个像素：相邻瓦片之间不留缝
            lctx.drawImage(p.bm, p.sx, p.sy, p.sw, p.sw, Math.floor(x0), Math.floor(y0), Math.ceil(w + 1), Math.ceil(w + 1))
          }
          ctx.save()
          ctx.globalAlpha = a
          ctx.drawImage(layerCanvas, 0, 0)
          ctx.restore()
        }
      }
      return api
    }

    Object.assign(M._u, { makeSatTiles, satZoomFor: zoomFor })
  })()

  // ════════════════════════════════════════════════════════════════════════
  // 美术：道具图标（100×100，扁平 + 深色描边）、国旗、棋子人（自己设计的桌游棋子造型）、手绘箭头
  // ════════════════════════════════════════════════════════════════════════
  ; (function () {
    'use strict'
    const M = window.MGKit.mapstory
    const { INK } = M._u
    let uid = 0
    const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`

    const FLAGS = {
      fr: { v: ['#1f3f9e', '#ffffff', '#d6262c'] }, it: { v: ['#1f8a46', '#ffffff', '#cf2b37'] }, ie: { v: ['#1f8a46', '#ffffff', '#f08a24'] },
      be: { v: ['#222222', '#f6cf2c', '#d6262c'] }, ru: { h: ['#ffffff', '#1f4fb0', '#d6262c'] }, de: { h: ['#222222', '#d6262c', '#f2c12e'] },
      nl: { h: ['#c8242b', '#ffffff', '#1f3f9e'] }, es: { h: ['#c8242b', '#f2c12e', '#f2c12e', '#c8242b'] }, at: { h: ['#c8242b', '#ffffff', '#c8242b'] },
      pt: { vv: [['#1f7a3a', 0.4], ['#d6262c', 0.6]] }, jp: { disc: ['#ffffff', '#c8242b'] }, tr: { crescent: '#d6262c' }, cn: { star: '#d6262c' },
      us: { us: 1 }, gb: { gb: 1 }, white: { h: ['#f4f1e8'] }, red: { h: ['#c8242b'] },
      // 非洲殖民史系列：独立时的国旗 + 宗主国的旧国旗（fn = 自己画）
      deimp: { h: ['#222222', '#ffffff', '#d6262c'] },
      zaold: { h: ['#f08a24', '#ffffff', '#1f4fb0'] },
      ng: { v: ['#1f8a46', '#ffffff', '#1f8a46'] },
      gh: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#ce1126', '#fcd116', '#006b3f']) + star(x + w / 2, y + h / 2, h * 0.16, '#111111') },
      ke: {
        fn: (x, y, w, h) =>
          stripesH(x, y, w, h, ['#111111', '#ffffff', '#bb0000', '#bb0000', '#ffffff', '#006600'], [0.3, 0.05, 0.15, 0.15, 0.05, 0.3]) +
          `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w * 0.08}" ry="${h * 0.36}" fill="#bb0000" stroke="#111" stroke-width="1.2"/><path d="M${x + w / 2},${y + h * 0.18}V${y + h * 0.82}" stroke="#fff" stroke-width="1.4"/>`
      },
      dz: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w / 2 + 0.4}" height="${h}" fill="#006233"/><rect x="${x + w / 2}" y="${y}" width="${w / 2}" height="${h}" fill="#ffffff"/>` + crescent(x + w / 2, y + h / 2, h * 0.28, '#d21034', '#ffffff') },
      cd1960: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0f53b4"/>` + star(x + w * 0.55, y + h / 2, h * 0.3, '#f7d618') + [0, 1, 2, 3, 4, 5].map((i) => star(x + w * 0.1, y + h * (0.1 + i * 0.16), h * 0.06, '#f7d618')).join('') },
      cd: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#007fff"/><path d="M${x},${y + h * 0.82}L${x + w * 0.82},${y}H${x + w}V${y + h * 0.18}L${x + w * 0.18},${y + h}H${x}Z" fill="#f7d618"/><path d="M${x},${y + h * 0.88}L${x + w * 0.88},${y}H${x + w}V${y + h * 0.12}L${x + w * 0.12},${y + h}H${x}Z" fill="#ce1021"/>` + star(x + w * 0.17, y + h * 0.25, h * 0.15, '#f7d618') },
      na: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#009543"/><path d="M${x},${y}H${x + w}L${x},${y + h}Z" fill="#003580"/><path d="M${x},${y + h * 0.92}L${x + w * 0.92},${y}H${x + w}V${y + h * 0.08}L${x + w * 0.08},${y + h}H${x}Z" fill="#ffffff"/><path d="M${x},${y + h * 0.98}L${x + w * 0.98},${y}H${x + w}V${y + h * 0.02}L${x + w * 0.02},${y + h}H${x}Z" fill="#d21034"/><circle cx="${x + w * 0.18}" cy="${y + h * 0.26}" r="${h * 0.1}" fill="#ffce00"/>` },
      mz: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#007168', '#ffffff', '#000000', '#ffffff', '#fce100'], [0.3, 0.04, 0.32, 0.04, 0.3]) + `<path d="M${x},${y}L${x + w * 0.45},${y + h / 2}L${x},${y + h}Z" fill="#d21034"/>` + star(x + w * 0.15, y + h / 2, h * 0.14, '#fce100') },
      ly: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#e70013', '#000000', '#239e46'], [0.25, 0.5, 0.25]) + crescent(x + w / 2, y + h / 2, h * 0.17, '#ffffff', '#000000') },
      mg: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w / 3 + 0.4}" height="${h}" fill="#ffffff"/>` + stripesH(x + w / 3, y, (w * 2) / 3, h, ['#fc3d32', '#007e3a']) },
      tanganyika: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#1eb53a', '#fcd116', '#000000', '#fcd116', '#1eb53a'], [0.4, 0.04, 0.12, 0.04, 0.4]) },
      tz: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#1eb53a"/><path d="M${x + w},${y}V${y + h}H${x}Z" fill="#00a3dd"/><path d="M${x},${y + h * 0.8}L${x + w * 0.8},${y}H${x + w}V${y + h * 0.2}L${x + w * 0.2},${y + h}H${x}Z" fill="#fcd116"/><path d="M${x},${y + h * 0.9}L${x + w * 0.9},${y}H${x + w}V${y + h * 0.1}L${x + w * 0.1},${y + h}H${x}Z" fill="#000000"/>` },
      za: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#de3831', '#ffffff', '#007a4d', '#ffffff', '#002395'], [0.33, 0.06, 0.22, 0.06, 0.33]) + `<path d="M${x},${y}L${x + w * 0.4},${y + h / 2}L${x},${y + h}Z" fill="#000000" stroke="#ffb612" stroke-width="${h * 0.05}"/>` },
      // ── 非洲殖民史第二季（2026-11-19）──
      /** 埃及王国（1922–1953）：绿底白新月三星 */
      egk: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0b8a3c"/>` + crescent(x + w * 0.42, y + h / 2, h * 0.3, '#ffffff', '#0b8a3c') + [0, 1, 2].map((i) => star(x + w * 0.6, y + h * (0.3 + i * 0.2), h * 0.07, '#ffffff')).join('') },
      /** 今天的埃及：红白黑 + 金鹰（简化成金色盾形） */
      eg: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#ce1126', '#ffffff', '#000000']) + `<path d="M${x + w / 2 - h * 0.1},${y + h * 0.4}h${h * 0.2}v${h * 0.12}l${-h * 0.1},${h * 0.1}l${-h * 0.1},${-h * 0.1}Z" fill="#c09300"/>` },
      sn: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w / 3 + 0.4}" height="${h}" fill="#00853f"/><rect x="${x + w / 3}" y="${y}" width="${w / 3 + 0.4}" height="${h}" fill="#fdef42"/><rect x="${x + (w * 2) / 3}" y="${y}" width="${w / 3}" height="${h}" fill="#e31b23"/>` + star(x + w / 2, y + h / 2, h * 0.17, '#00853f') },
      /** 安哥拉：红黑 + 黄色半个齿轮和星（简化） */
      ao: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#cc092f', '#000000']) + `<path d="M${x + w * 0.42},${y + h * 0.36}A${h * 0.2},${h * 0.2} 0 1 0 ${x + w * 0.6},${y + h * 0.64}" fill="none" stroke="#ffcb00" stroke-width="${h * 0.06}"/>` + star(x + w * 0.5, y + h * 0.47, h * 0.08, '#ffcb00') },
      zw: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#319208', '#ffd200', '#de2010', '#000000', '#de2010', '#ffd200', '#319208']) + `<path d="M${x},${y}L${x + w * 0.42},${y + h / 2}L${x},${y + h}Z" fill="#ffffff" stroke="#000" stroke-width="1.2"/>` + star(x + w * 0.13, y + h / 2, h * 0.13, '#de2010') },
      /** 罗得西亚（1968–1979）：绿白绿竖条 */
      rhod: { v: ['#1a7f3c', '#ffffff', '#1a7f3c'] },
      /** 埃塞俄比亚旧三色旗（绿黄红，帝国时期中间有狮子，这里不画） */
      et: { h: ['#078930', '#fcdd09', '#da121a'] },
      tn: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#e70013"/><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.25}" fill="#ffffff"/>` + crescent(x + w / 2, y + h / 2, h * 0.19, '#e70013', '#ffffff') },
      ma: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#c1272d"/>` + star(x + w / 2, y + h / 2, h * 0.24, 'none').replace('fill="none"', `fill="none" stroke="#006233" stroke-width="${h * 0.045}"`) },
      /** 卢旺达 1962 年的国旗：红黄绿竖条，中间黑色 R */
      rw1962: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w / 3 + 0.4}" height="${h}" fill="#e2001a"/><rect x="${x + w / 3}" y="${y}" width="${w / 3 + 0.4}" height="${h}" fill="#fad201"/><rect x="${x + (w * 2) / 3}" y="${y}" width="${w / 3}" height="${h}" fill="#00a651"/><text x="${x + w / 2}" y="${y + h * 0.68}" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="${h * 0.5}" fill="#000">R</text>` },
      cm: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w / 3 + 0.4}" height="${h}" fill="#007a5e"/><rect x="${x + w / 3}" y="${y}" width="${w / 3 + 0.4}" height="${h}" fill="#ce1126"/><rect x="${x + (w * 2) / 3}" y="${y}" width="${w / 3}" height="${h}" fill="#fcd116"/>` + star(x + w / 2, y + h / 2, h * 0.16, '#fcd116') },
      /** 苏丹 1956 年的国旗：蓝黄绿横条 */
      sd1956: { h: ['#0047ab', '#fcd116', '#138808'] },
      // ── 非洲殖民史第三季（2026-11-19）──
      /** 利比里亚：11 道红白条 + 蓝角白星（照着美国国旗做的） */
      lr: { fn: (x, y, w, h) => stripesH(x, y, w, h, Array.from({ length: 11 }, (_, i) => (i % 2 ? '#ffffff' : '#bf0a30'))) + `<rect x="${x}" y="${y}" width="${w * 0.36}" height="${(h * 5) / 11}" fill="#002868"/>` + star(x + w * 0.18, y + (h * 5) / 22, h * 0.15, '#ffffff') },
      gn: { v: ['#ce1126', '#fcd116', '#009460'] },
      bw: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#75aadb', '#ffffff', '#000000', '#ffffff', '#75aadb'], [0.375, 0.0625, 0.125, 0.0625, 0.375]) },
      bj: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w * 0.4 + 0.4}" height="${h}" fill="#008751"/>` + stripesH(x + w * 0.4, y, w * 0.6, h, ['#fcd116', '#e8112d']) },
      ug: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#000000', '#fcdc04', '#d90000', '#000000', '#fcdc04', '#d90000']) + `<circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.22}" fill="#ffffff"/><path d="M${x + w / 2 - h * 0.06},${y + h * 0.62}V${y + h * 0.4}l${h * 0.1},${-h * 0.06}" stroke="#555" stroke-width="${h * 0.04}" fill="none"/>` },
      so: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#4189dd"/>` + star(x + w / 2, y + h / 2, h * 0.26, '#ffffff') },
      zm: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#198a00"/><rect x="${x + w * 0.73}" y="${y + h * 0.36}" width="${w * 0.09 + 0.3}" height="${h * 0.64}" fill="#de2010"/><rect x="${x + w * 0.82}" y="${y + h * 0.36}" width="${w * 0.09 + 0.3}" height="${h * 0.64}" fill="#000000"/><rect x="${x + w * 0.91}" y="${y + h * 0.36}" width="${w * 0.09}" height="${h * 0.64}" fill="#ef7d00"/><path d="M${x + w * 0.76},${y + h * 0.16}q${w * 0.06},${-h * 0.1} ${w * 0.12},0q${-w * 0.06},${h * 0.04} ${-w * 0.12},0Z" fill="#ef7d00"/>` },
      gw: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w / 3 + 0.4}" height="${h}" fill="#ce1126"/>` + stripesH(x + w / 3, y, (w * 2) / 3, h, ['#fcd116', '#009e49']) + star(x + w / 6, y + h / 2, h * 0.16, '#000000') },
      er: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#12ad2b', '#4189dd']) + `<path d="M${x},${y}L${x + w},${y + h / 2}L${x},${y + h}Z" fill="#ea0437"/><circle cx="${x + w * 0.25}" cy="${y + h / 2}" r="${h * 0.17}" fill="none" stroke="#ffc726" stroke-width="${h * 0.04}"/>` },
      /** 南非联邦 / 南非 1910–1928 用的红船旗（简化：红底 + 左上英国旗块） */
      // 苏联（1922–1991）：红底，左上角金色五角星 + 镰刀锤子（简化）。冷战题材里代表苏联别用 ru（那是 1991 年后的俄罗斯三色旗）
      su: {
        fn: (x, y, w, h) => {
          const cx = x + w * 0.17, cy = y + h * 0.4, r = h * 0.11, s = h * 0.045
          const a0 = (-50 * Math.PI) / 180
          return (
            `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#cc0000"/>` +
            star(x + w * 0.17, y + h * 0.13, h * 0.06, '#ffd700') +
            `<path d="M${cx + r * Math.cos(a0)},${cy + r * Math.sin(a0)}A${r},${r} 0 1 1 ${cx - r},${cy}" fill="none" stroke="#ffd700" stroke-width="${s}" stroke-linecap="round"/>` +
            `<path d="M${cx - r * 0.62},${cy + r * 0.78}l${-r * 0.42},${r * 0.42}" stroke="#ffd700" stroke-width="${s * 1.3}" stroke-linecap="round"/>` +
            `<path d="M${cx - r * 0.75},${cy + r * 0.2}L${cx + r * 0.55},${cy - r * 1.1}" stroke="#ffd700" stroke-width="${s * 1.1}" stroke-linecap="round"/>` +
            `<path d="M${cx + r * 0.13},${cy - r * 1.52}L${cx + r * 0.97},${cy - r * 0.68}" stroke="#ffd700" stroke-width="${s * 1.7}"/>`
          )
        }
      },
      // ── 非洲殖民史第四季（2026-11-20）──
      ml: { v: ['#14b53a', '#fcd116', '#ce1126'] },
      bf: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#ef2b2d', '#009e49']) + star(x + w / 2, y + h / 2, h * 0.17, '#fcd116') },
      ci: { v: ['#f77f00', '#ffffff', '#009e60'] },
      sl: { h: ['#1eb53a', '#ffffff', '#0072c6'] },
      tg: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#006a4e', '#ffce00', '#006a4e', '#ffce00', '#006a4e']) + `<rect x="${x}" y="${y}" width="${w * 0.4}" height="${h * 0.6}" fill="#d21034"/>` + star(x + w * 0.2, y + h * 0.3, h * 0.15, '#ffffff') },
      td: { v: ['#002664', '#fecb00', '#c60c30'] },
      ga: { h: ['#009e60', '#fcd116', '#3a75c4'] },
      mw: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#000000', '#ce1126', '#339e35']) + `<path d="M${x + w / 2 - h * 0.2},${y + h * 0.3}A${h * 0.2},${h * 0.2} 0 0 1 ${x + w / 2 + h * 0.2},${y + h * 0.3}Z" fill="#ce1126"/>` },
      bi: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ce1126"/><path d="M${x},${y}L${x + w / 2},${y + h / 2}L${x},${y + h}ZM${x + w},${y}L${x + w / 2},${y + h / 2}L${x + w},${y + h}Z" fill="#1eb53a"/><path d="M${x},${y}L${x + w},${y + h}M${x + w},${y}L${x},${y + h}" stroke="#fff" stroke-width="${h * 0.12}"/><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.26}" fill="#ffffff"/>` + [[0, -0.1], [-0.08, 0.06], [0.08, 0.06]].map(([dx, dy]) => star(x + w / 2 + dx * h, y + h / 2 + dy * h, h * 0.055, '#ce1126')).join('') },
      dj: { fn: (x, y, w, h) => stripesH(x, y, w, h, ['#6ab2e7', '#12ad2b']) + `<path d="M${x},${y}L${x + w * 0.5},${y + h / 2}L${x},${y + h}Z" fill="#ffffff"/>` + star(x + w * 0.16, y + h / 2, h * 0.11, '#d7141a') },
      zaunion: { fn: (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#c8242b"/><rect x="${x}" y="${y}" width="${w * 0.45}" height="${h * 0.5}" fill="#012169"/><path d="M${x},${y}L${x + w * 0.45},${y + h * 0.5}M${x + w * 0.45},${y}L${x},${y + h * 0.5}" stroke="#fff" stroke-width="${h * 0.08}"/><path d="M${x + w * 0.225},${y}V${y + h * 0.5}M${x},${y + h * 0.25}H${x + w * 0.45}" stroke="#fff" stroke-width="${h * 0.12}"/><path d="M${x + w * 0.225},${y}V${y + h * 0.5}M${x},${y + h * 0.25}H${x + w * 0.45}" stroke="#c8102e" stroke-width="${h * 0.06}"/>` }
    }
    /** 横条纹（k = 每条占多少，不给就均分） */
    function stripesH(x, y, w, h, cols, k) {
      let s = ''
      let cy = y
      cols.forEach((c, i) => {
        const hh = h * (k ? k[i] : 1 / cols.length)
        s += `<rect x="${x}" y="${cy}" width="${w}" height="${hh + 0.4}" fill="${c}"/>`
        cy += hh
      })
      return s
    }
    function star(cx, cy, r, fill) {
      let d = ''
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const rr = i % 2 ? r * 0.4 : r
        d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)},${(cy + Math.sin(a) * rr).toFixed(1)}`
      }
      return `<path d="${d}Z" fill="${fill}"/>`
    }
    /** 新月 + 五角星（阿尔及利亚、利比亚）：bg = 底色（挖出月牙） */
    function crescent(cx, cy, r, fill, bg) {
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/><circle cx="${cx + r * 0.28}" cy="${cy}" r="${r * 0.82}" fill="${bg}"/>` + star(cx + r * 0.62, cy, r * 0.42, fill)
    }
    /** 国旗布面（给船帆、旗杆用）：x, y, w, h 里画条纹；返回 SVG 片段 */
    function flagCloth(code, x, y, w, h) {
      const f = FLAGS[String(code || '').toLowerCase()] || (Array.isArray(code) ? { v: code } : FLAGS.white)
      let s = ''
      if (f.fn) s = f.fn(x, y, w, h)
      else if (f.v) f.v.forEach((c, i) => (s += `<rect x="${x + (w / f.v.length) * i}" y="${y}" width="${w / f.v.length + 0.4}" height="${h}" fill="${c}"/>`))
      else if (f.h) f.h.forEach((c, i) => (s += `<rect x="${x}" y="${y + (h / f.h.length) * i}" width="${w}" height="${h / f.h.length + 0.4}" fill="${c}"/>`))
      else if (f.vv) {
        let cx = x
        for (const [c, k] of f.vv) {
          s += `<rect x="${cx}" y="${y}" width="${w * k + 0.4}" height="${h}" fill="${c}"/>`
          cx += w * k
        }
      } else if (f.disc) s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f.disc[0]}"/><circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.3}" fill="${f.disc[1]}"/>`
      else if (f.crescent) s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f.crescent}"/><circle cx="${x + w * 0.4}" cy="${y + h / 2}" r="${h * 0.28}" fill="#fff"/><circle cx="${x + w * 0.46}" cy="${y + h / 2}" r="${h * 0.23}" fill="${f.crescent}"/>`
      else if (f.star) {
        const sx = x + w * 0.2
        const sy = y + h * 0.3
        const r = h * 0.17
        let d = ''
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5
          const rr = i % 2 ? r * 0.4 : r
          d += `${i ? 'L' : 'M'}${(sx + Math.cos(a) * rr).toFixed(1)},${(sy + Math.sin(a) * rr).toFixed(1)}`
        }
        s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f.star}"/><path d="${d}Z" fill="#f6d33c"/>`
      } else if (f.us) {
        for (let i = 0; i < 7; i++) s += `<rect x="${x}" y="${y + (h / 7) * i}" width="${w}" height="${h / 7 + 0.3}" fill="${i % 2 ? '#ffffff' : '#c8242b'}"/>`
        s += `<rect x="${x}" y="${y}" width="${w * 0.42}" height="${(h * 4) / 7}" fill="#2a3f8f"/>`
        for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) s += `<circle cx="${x + w * 0.06 + j * w * 0.1}" cy="${y + h * 0.1 + i * h * 0.17}" r="${h * 0.035}" fill="#fff"/>`
      } else if (f.gb) {
        const cx = x + w / 2
        const cy = y + h / 2
        s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#2a3f8f"/>`
        s += `<path d="M${x},${y}L${x + w},${y + h}M${x + w},${y}L${x},${y + h}" stroke="#fff" stroke-width="${h * 0.2}"/>`
        s += `<path d="M${x},${y}L${x + w},${y + h}M${x + w},${y}L${x},${y + h}" stroke="#c8242b" stroke-width="${h * 0.07}"/>`
        s += `<path d="M${cx},${y}V${y + h}M${x},${cy}H${x + w}" stroke="#fff" stroke-width="${h * 0.32}"/>`
        s += `<path d="M${cx},${y}V${y + h}M${x},${cy}H${x + w}" stroke="#c8242b" stroke-width="${h * 0.18}"/>`
      }
      return s
    }
    function clipWrap(pathD, inner) {
      const id = `mscl${++uid}`
      return `<defs><clipPath id="${id}"><path d="${pathD}"/></clipPath></defs><g clip-path="url(#${id})">${inner}</g><path d="${pathD}" fill="none" ${S}/>`
    }
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

    const ICONS = {
      ship: (o) => {
        const sail1 = 'M28,20 Q40,16 52,20 Q55,36 52,54 Q40,50 28,54 Q25,37 28,20Z'
        const sail2 = 'M57,28 Q66,25 74,28 Q76,40 74,52 Q66,49 57,52 Q55,40 57,28Z'
        return `<ellipse cx="50" cy="86" rx="36" ry="5" fill="rgba(0,0,0,.25)"/>` +
          `<path d="M40,12V62M65,22V62" ${S}/>` +
          `<path d="M10,60 L90,60 Q86,74 76,80 L26,80 Q14,74 10,60Z" fill="#a8432a" ${S}/><path d="M16,67H84" stroke="#e8c27a" stroke-width="4"/>` +
          clipWrap(sail1, flagCloth(o.flag || 'white', 26, 14, 30, 42)) + clipWrap(sail2, flagCloth(o.flag || 'white', 55, 22, 22, 32)) +
          `<path d="M40,12 L50,8 L40,5Z" fill="${o.pennant || '#c8242b'}" ${S}/>`
      },
      coin: (o) => `<circle cx="50" cy="50" r="40" fill="#f2c14e" ${S}/><circle cx="50" cy="50" r="30" fill="none" stroke="#c99a2a" stroke-width="4"/><text x="50" y="62" font-size="36" font-weight="900" text-anchor="middle" fill="#a87a14" font-family="Georgia,serif">${esc(o.text || '¢')}</text>`,
      money: () => [0, 1, 2].map((i) => `<g transform="translate(${-i * 4},${-i * 9})"><rect x="16" y="56" width="68" height="30" rx="3" fill="#8fbf74" ${S}/><rect x="24" y="61" width="52" height="20" rx="2" fill="none" stroke="#5f8f4a" stroke-width="2.5"/><circle cx="50" cy="71" r="7" fill="#d9ecc6" stroke="#5f8f4a" stroke-width="2.5"/><rect x="45" y="56" width="10" height="30" fill="#f4f0e2" opacity=".9"/></g>`).join(''),
      crate: () => `<rect x="18" y="26" width="64" height="58" fill="#b9814b" ${S}/><path d="M18,45H82M18,65H82" ${S}/><path d="M22,30L78,80M78,30L22,80" stroke="#8c5a2c" stroke-width="5"/><rect x="18" y="26" width="64" height="58" fill="none" ${S}/>`,
      barrel: () => `<path d="M28,18 Q50,12 72,18 Q80,50 72,82 Q50,88 28,82 Q20,50 28,18Z" fill="#a8652f" ${S}/><path d="M25,34 Q50,28 75,34M23,66 Q50,72 77,66" stroke="#3b3b3b" stroke-width="5" fill="none"/><path d="M40,16 Q36,50 40,85M60,16 Q64,50 60,85" stroke="#7a4520" stroke-width="2.5" fill="none"/>`,
      town: () => `<path d="M8,84V56L22,44L36,56V84Z" fill="#f1e2c4" ${S}/><path d="M6,57L22,42L38,57" fill="#b5462e" ${S}/><path d="M34,84V40L50,26L66,40V84Z" fill="#f6ead2" ${S}/><path d="M31,42L50,22L69,42" fill="#c0503a" ${S}/><path d="M50,22V6M44,10H56" ${S}/><path d="M64,84V58L78,48L92,58V84Z" fill="#ead8b6" ${S}/><path d="M61,59L78,45L95,59" fill="#a8432a" ${S}/><rect x="45" y="64" width="10" height="20" fill="#6b4a2b"/><rect x="16" y="64" width="8" height="8" fill="#6b4a2b"/><rect x="74" y="64" width="8" height="8" fill="#6b4a2b"/>`,
      house: () => `<path d="M22,86V50L50,28L78,50V86Z" fill="#f3e6cc" ${S}/><path d="M16,52L50,22L84,52" fill="#b5462e" ${S}/><rect x="43" y="62" width="14" height="24" fill="#6b4a2b"/>`,
      castle: () => `<path d="M20,86V36H30V28H40V36H60V28H70V36H80V86Z" fill="#c9bfae" ${S}/><path d="M42,86V64Q50,56 58,64V86Z" fill="#5a4630" ${S}/><path d="M50,28V8L64,13L50,18" fill="#c8242b" ${S}/>`,
      tent: () => `<path d="M10,84L50,20L90,84Z" fill="#e6d6b0" ${S}/><path d="M50,20L40,84H60Z" fill="#8a6a40" ${S}/>`,
      swords: () => `<path d="M20,20L72,72M80,20L28,72" stroke="#d9dde2" stroke-width="9" stroke-linecap="round"/><path d="M20,20L72,72M80,20L28,72" stroke="${INK}" stroke-width="2.5" fill="none"/><path d="M64,80L80,64M36,80L20,64" stroke="#8a5a2c" stroke-width="8" stroke-linecap="round"/><circle cx="82" cy="82" r="5" fill="#d9a43a" ${S}/><circle cx="18" cy="82" r="5" fill="#d9a43a" ${S}/>`,
      cannon: () => `<path d="M20,52L78,32L84,46L28,64Z" fill="#4a4a4a" ${S}/><circle cx="38" cy="70" r="14" fill="#8a5a2c" ${S}/><circle cx="38" cy="70" r="4" fill="${INK}"/>`,
      crown: () => `<path d="M14,74L18,32L36,52L50,24L64,52L82,32L86,74Z" fill="#f2c14e" ${S}/><rect x="14" y="70" width="72" height="12" fill="#e0a92e" ${S}/><circle cx="50" cy="60" r="5" fill="#c8242b"/><circle cx="30" cy="64" r="4" fill="#2a4fb0"/><circle cx="70" cy="64" r="4" fill="#2a4fb0"/>`,
      scroll: (o) => `<path d="M22,20H74V78Q74,86 66,86H30" fill="#f1e2bc" ${S}/><path d="M22,20Q14,20 14,28Q14,34 22,34H30V20" fill="#e3cf9e" ${S}/><path d="M30,86Q22,86 22,78V34" fill="none" ${S}/><path d="M36,40H64M36,52H64M36,64H56" stroke="#8a7550" stroke-width="3"/><circle cx="62" cy="74" r="7" fill="#c8242b" ${S}/>${o.text ? `<text x="50" y="98" font-size="14" text-anchor="middle" fill="${INK}">${esc(o.text)}</text>` : ''}`,
      wheat: () => `<path d="M50,90V30" ${S}/>${[0, 1, 2, 3].map((i) => `<ellipse cx="${42}" cy="${36 + i * 12}" rx="7" ry="11" transform="rotate(-30 42 ${36 + i * 12})" fill="#e3b54a" ${S}/><ellipse cx="${58}" cy="${36 + i * 12}" rx="7" ry="11" transform="rotate(30 58 ${36 + i * 12})" fill="#e3b54a" ${S}/>`).join('')}<ellipse cx="50" cy="24" rx="6" ry="11" fill="#e3b54a" ${S}/>`,
      sugar: () => `<path d="M50,18L82,34V70L50,86L18,70V34Z" fill="#fbf6ef" ${S}/><path d="M18,34L50,50L82,34M50,50V86" fill="none" ${S}/><path d="M50,50L82,34V70L50,86Z" fill="#e2dccf"/><path d="M18,34L50,18L82,34L50,50Z" fill="#ffffff"/><path d="M50,18L82,34V70L50,86L18,70V34Z M18,34L50,50L82,34M50,50V86" fill="none" ${S}/>`,
      coffee: () => `<ellipse cx="50" cy="50" rx="26" ry="36" transform="rotate(25 50 50)" fill="#7a4524" ${S}/><path d="M38,22 Q58,48 44,80" stroke="#3e2210" stroke-width="5" fill="none" transform="rotate(25 50 50)"/>`,
      cotton: () => `<path d="M50,90V60" ${S}/><circle cx="38" cy="44" r="16" fill="#fbf8f0" ${S}/><circle cx="62" cy="44" r="16" fill="#fbf8f0" ${S}/><circle cx="50" cy="30" r="16" fill="#fbf8f0" ${S}/><path d="M34,60Q50,70 66,60L60,54H40Z" fill="#6a8a3a" ${S}/>`,
      gold: () => `<path d="M14,80L24,62H48L58,80Z" fill="#f2c14e" ${S}/><path d="M42,80L52,62H76L86,80Z" fill="#f2c14e" ${S}/><path d="M28,62L38,44H62L72,62Z" fill="#f6d36a" ${S}/>`,
      oil: () => `<rect x="24" y="22" width="52" height="64" rx="5" fill="#2e2e2e" ${S}/><path d="M24,40H76M24,68H76" stroke="#5a5a5a" stroke-width="4"/><path d="M50,46 Q40,58 50,64 Q60,58 50,46Z" fill="#f2c14e"/>`,
      person: (o) => `<circle cx="50" cy="22" r="12" fill="${o.fill || '#1c1c1c'}"/><path d="M32,40Q50,34 68,40L72,72H62L60,96H40L38,72H28Z" fill="${o.fill || '#1c1c1c'}"/>`,
      soldier: (o) => `<circle cx="46" cy="26" r="11" fill="${o.fill || '#1c1c1c'}"/><rect x="38" y="8" width="16" height="10" fill="${o.fill || '#1c1c1c'}"/><path d="M30,42Q46,36 62,42L64,72H56L54,96H38L36,72H28Z" fill="${o.fill || '#1c1c1c'}"/><path d="M70,14V84" stroke="${o.fill || '#1c1c1c'}" stroke-width="5"/>`,
      skull: () => `<path d="M50,14C28,14 18,30 20,48C21,58 28,62 30,66V80H70V66C72,62 79,58 80,48C82,30 72,14 50,14Z" fill="#f4f0e4" ${S}/><circle cx="38" cy="46" r="9" fill="${INK}"/><circle cx="62" cy="46" r="9" fill="${INK}"/><path d="M46,62L50,54L54,62Z" fill="${INK}"/><path d="M40,80V70M50,80V70M60,80V70" ${S}/>`,
      fire: () => `<path d="M50,8C56,28 78,36 76,62C74,80 62,90 50,90C36,90 24,80 24,62C24,46 36,40 38,26C44,34 46,40 46,46C50,36 50,22 50,8Z" fill="#f08a24" ${S}/><path d="M50,48C54,58 64,62 62,74C60,82 56,86 50,86C44,86 38,82 38,74C38,66 46,62 50,48Z" fill="#f6d33c"/>`,
      tree: () => `<rect x="44" y="60" width="12" height="28" fill="#7a4a24" ${S}/><circle cx="50" cy="42" r="28" fill="#4f9a3a" ${S}/>`,
      briefcase: () => `<path d="M38,30V22H62V30" fill="none" stroke="#5a5a5a" stroke-width="6"/><rect x="14" y="30" width="72" height="52" rx="6" fill="#cfd4da" ${S}/><path d="M14,48H86" stroke="#9aa3ad" stroke-width="3"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M${22 + i * 14},34V78" stroke="#b6bdc6" stroke-width="2"/>`).join('')}<rect x="44" y="44" width="12" height="9" fill="#8a8f96" ${S}/>`,
      wallet: () => `<path d="M14,36Q14,28 22,28H74Q84,28 84,38V74Q84,82 74,82H22Q14,82 14,74Z" fill="#8a5130" ${S}/><path d="M60,46H86V64H60Q54,64 54,55Q54,46 60,46Z" fill="#a8653c" ${S}/><circle cx="64" cy="55" r="3" fill="#f2c14e"/><path d="M22,28L60,14L66,28" fill="#7a4524" ${S}/>`,
      tag: (o) => `<path d="M30,18H80V82H30L12,50Z" fill="${o.fill || '#d0405a'}" ${S}/><circle cx="28" cy="50" r="5" fill="#fff" ${S}/><path d="M28,45Q20,20 6,12" stroke="#4a4a4a" stroke-width="2.5" fill="none"/><text x="56" y="58" font-size="${(o.text || '').length > 4 ? 15 : 20}" font-weight="900" text-anchor="middle" fill="#ffffff" font-family="Arial Black,Microsoft YaHei,sans-serif">${esc(o.text || '$')}</text>`,
      sign: (o) => `<path d="M24,96V10M24,18H92" stroke="#f1ede4" stroke-width="7" stroke-linecap="round"/><path d="M24,96V10M24,18H92" stroke="${INK}" stroke-width="1.5" fill="none"/><path d="M50,18V26M84,18V26" stroke="#9a9a9a" stroke-width="2"/><g class="ms-sign-board"><rect x="40" y="26" width="56" height="34" rx="2" fill="${o.fill || '#d61f2e'}" ${S}/><text class="ms-sign-text" x="68" y="${(o.text || '').length > 5 ? 47 : 50}" font-size="${(o.text || '').length > 5 ? 11 : 15}" font-weight="900" text-anchor="middle" fill="#ffffff" font-family="Arial Black,Microsoft YaHei,sans-serif">${esc(o.text || '出售')}</text></g><path d="M12,96Q18,84 22,96M26,96Q32,82 36,96" stroke="#4f9a3a" stroke-width="3" fill="none"/>`,
      factory: () => `<path d="M10,86V50L32,38V50L54,38V50L76,38V86Z" fill="#b9b2a6" ${S}/><rect x="70" y="14" width="10" height="32" fill="#8a5a3a" ${S}/><circle cx="76" cy="10" r="5" fill="#d0ccc4"/><rect x="20" y="62" width="10" height="10" fill="#f6d36a"/><rect x="42" y="62" width="10" height="10" fill="#f6d36a"/>`,
      anchor: () => `<circle cx="50" cy="20" r="8" fill="none" ${S} stroke-width="5"/><path d="M50,28V86M32,40H68M18,62Q22,86 50,86Q78,86 82,62" stroke="#4a5a6a" stroke-width="7" fill="none" stroke-linecap="round"/>`,
      book: () => `<path d="M14,24Q32,18 50,26Q68,18 86,24V82Q68,76 50,84Q32,76 14,82Z" fill="#f4ead2" ${S}/><path d="M50,26V84" ${S}/><path d="M22,36Q34,32 44,36M22,48Q34,44 44,48M56,36Q66,32 78,36M56,48Q66,44 78,48" stroke="#8a7550" stroke-width="2.5" fill="none"/>`,
      // ── 非洲殖民史系列 ──
      /** 橡胶：割开的树干流出白色乳胶、滴进桶里 */
      rubber: () => `<rect x="16" y="6" width="28" height="88" rx="4" fill="#8a5a34" ${S}/><path d="M16,30L44,42M16,48L44,60" stroke="#4e2c14" stroke-width="3.5"/><path d="M44,60 Q54,60 56,70" stroke="#f6f3ea" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M50,70H84L80,92H54Z" fill="#9aa3ad" ${S}/><ellipse cx="67" cy="71" rx="16" ry="3.5" fill="#f6f3ea" ${S} stroke-width="2"/>`,
      /** 可可豆荚 */
      cocoa: () => `<g transform="rotate(-24 50 54)"><ellipse cx="50" cy="54" rx="24" ry="38" fill="#c8742a" ${S}/><path d="M40,20 Q32,54 42,90M50,16V92M60,20 Q68,54 58,90" stroke="#8a4a1a" stroke-width="3" fill="none"/></g><path d="M58,16 Q62,4 72,4" stroke="#5a7a2a" stroke-width="6" fill="none" stroke-linecap="round"/>`,
      diamond: () => `<path d="M18,38L33,18H67L82,38L50,88Z" fill="#c4ecfa" ${S}/><path d="M18,38H82M33,18L42,38L50,88L58,38L67,18M42,38L50,18L58,38" fill="none" stroke="#5aa0c0" stroke-width="2.5"/><path d="M18,38L33,18H67L82,38L50,88Z" fill="none" ${S}/><path d="M28,32L36,24" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`,
      /** 象牙 */
      ivory: () => `<path d="M16,88 Q18,40 58,16 Q82,4 88,12 Q72,22 58,40 Q40,62 38,90Z" fill="#f4ecd6" ${S}/><path d="M18,78H38M20,68H42" stroke="#c9b98f" stroke-width="2.5"/>`,
      /** 锁链（奴隶贸易、强迫劳动） */
      chain: () => [0, 1, 2, 3].map((i) => `<ellipse cx="${18 + i * 21}" cy="${i % 2 ? 50 : 50}" rx="${i % 2 ? 7 : 15}" ry="${i % 2 ? 15 : 9}" fill="none" stroke="#7a7f86" stroke-width="7"/><ellipse cx="${18 + i * 21}" cy="50" rx="${i % 2 ? 7 : 15}" ry="${i % 2 ? 15 : 9}" fill="none" stroke="${INK}" stroke-width="1.6"/>`).join(''),
      rifle: () => `<path d="M6,60L70,40L74,49L22,66Z" fill="#6b4a2b" ${S}/><path d="M6,60L2,78L20,76L22,66Z" fill="#6b4a2b" ${S}/><path d="M62,43L96,32" stroke="#3a3a3a" stroke-width="6" stroke-linecap="round"/><path d="M40,58 Q42,68 50,68" stroke="${INK}" stroke-width="3" fill="none"/>`,
      /** 蒸汽火车头（殖民铁路） */
      train: () => `<path d="M6,88H94" stroke="#6b5232" stroke-width="4"/><rect x="44" y="30" width="34" height="40" fill="#3a3f46" ${S}/><rect x="40" y="24" width="42" height="8" fill="#2a2e34" ${S}/><rect x="8" y="44" width="40" height="26" rx="12" fill="#4a5058" ${S}/><rect x="14" y="26" width="10" height="20" fill="#2a2e34" ${S}/><circle cx="19" cy="18" r="7" fill="#d8d4cc"/><circle cx="30" cy="10" r="5" fill="#e6e2da"/><rect x="50" y="36" width="22" height="14" fill="#f6d36a" ${S}/><circle cx="22" cy="76" r="10" fill="#c8242b" ${S}/><circle cx="50" cy="76" r="10" fill="#c8242b" ${S}/><circle cx="72" cy="79" r="7" fill="#c8242b" ${S}/>`,
      /** 投票箱（选举、公投） */
      ballot: () => `<path d="M40,8H64V48H40Z" fill="#fbf8f0" ${S}/><path d="M45,24L51,32L60,18" stroke="#2a8a3a" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="16" y="44" width="68" height="46" rx="3" fill="#3a6ad8" ${S}/><rect x="36" y="44" width="28" height="6" fill="#1a2a5a"/><path d="M28,66H72" stroke="rgba(255,255,255,.5)" stroke-width="3"/>`,
      /** 油棕（棕榈油） */
      palm: () => `<path d="M50,94 Q46,64 50,36" stroke="#7a5230" stroke-width="9" fill="none"/>` + [[-40, 20], [-22, 4], [0, -2], [22, 4], [40, 20]].map(([dx, dy]) => `<path d="M50,36 Q${50 + dx * 0.6},${18 + dy} ${50 + dx},${40 + dy}" stroke="#3f8a34" stroke-width="7" fill="none" stroke-linecap="round"/>`).join('') + `<circle cx="44" cy="44" r="6" fill="#d8481c" ${S}/><circle cx="56" cy="44" r="6" fill="#e86a1c" ${S}/><circle cx="50" cy="52" r="6" fill="#c8361a" ${S}/>`,
      /** 铜（加丹加的十字形铜锭） */
      copper: () => `<path d="M38,8H62V38H92V62H62V92H38V62H8V38H38Z" fill="#c8703a" ${S}/><path d="M42,12H58V42H88" stroke="#e8a06a" stroke-width="3" fill="none"/>`,
      /** 举起的拳头（独立运动、起义） */
      fist: (o) => `<path d="M32,94V60 Q28,40 38,32 H70 Q80,34 78,48 V62 Q76,74 64,78 V94Z" fill="${o.fill || '#7a4a2a'}" ${S}/><path d="M40,32V48M50,32V48M60,32V48M70,34V48" stroke="${INK}" stroke-width="2.5"/><path d="M36,52 Q52,50 62,58" stroke="${INK}" stroke-width="3" fill="none"/>`,
      /** 铁丝网营地（集中营、拘留营） */
      camp: () => `<path d="M14,86L30,62L46,86Z M54,86L70,62L86,86Z" fill="#cfc6b2" ${S}/><path d="M8,90V30M92,90V30M50,90V30" stroke="#5a4a3a" stroke-width="5"/><path d="M8,38H92M8,52H92" stroke="#6a6a6a" stroke-width="2.5"/>` + [18, 32, 64, 78].map((x) => `<path d="M${x - 4},${34}L${x + 4},${42}M${x + 4},${34}L${x - 4},${42}M${x - 4},${48}L${x + 4},${56}M${x + 4},${48}L${x - 4},${56}" stroke="#4a4a4a" stroke-width="2"/>`).join(''),
      /** 教堂（传教士） */
      church: () => `<path d="M24,88V50L50,30L76,50V88Z" fill="#f3e6cc" ${S}/><path d="M18,52L50,26L82,52" fill="#8a5a3a" ${S}/><path d="M50,26V6M42,13H58" stroke="${INK}" stroke-width="4"/><path d="M43,88V70Q50,62 57,70V88Z" fill="#6b4a2b" ${S}/>`,
      /** 双翼飞机（1911 年利比亚：第一次空袭） */
      plane: () => `<rect x="8" y="34" width="84" height="8" rx="3" fill="#c9b98a" ${S}/><rect x="14" y="58" width="72" height="8" rx="3" fill="#c9b98a" ${S}/><path d="M30,42V58M70,42V58" stroke="${INK}" stroke-width="3"/><path d="M40,46H76 Q86,50 76,54H40Z" fill="#8a7a5a" ${S}/><path d="M40,50H14L8,42V58Z" fill="#8a7a5a" ${S}/><path d="M80,40V60" stroke="${INK}" stroke-width="4"/>`,
      /** 锄头（种植园、强迫种植） */
      hoe: () => `<path d="M20,90L72,20" stroke="#8a5a2c" stroke-width="8" stroke-linecap="round"/><path d="M62,14L88,30L80,40L58,26Z" fill="#8a8f96" ${S}/>`,
      // ── 非洲殖民史第二季 ──
      /** 金字塔（埃及） */
      pyramid: () => `<path d="M8,86L50,18L92,86Z" fill="#e2c27a" ${S}/><path d="M50,18L66,86H92Z" fill="#c9a45a" ${S}/><path d="M22,66H78M32,50H68" stroke="#b08a48" stroke-width="2"/>`,
      /** 骆驼（沙漠商队） */
      camel: () => `<path d="M14,48Q20,30 34,40Q42,22 52,38Q60,24 70,40L80,36Q88,30 90,40L84,46V56Q70,64 30,60Z" fill="#c9965a" ${S}/><path d="M32,60V88M42,60V88M66,60V88M76,58V88" stroke="#8a5a2c" stroke-width="6" stroke-linecap="round"/><circle cx="86" cy="38" r="2" fill="${INK}"/>`,
      /** 花生（塞内加尔的经济作物） */
      peanut: () => `<path d="M38,14Q62,10 62,32Q62,44 56,50Q66,58 64,74Q60,92 40,90Q20,88 22,70Q24,56 34,50Q24,40 26,28Q28,16 38,14Z" fill="#d9a866" ${S}/><path d="M34,30Q44,34 54,28M30,70Q42,76 56,70" stroke="#a87a3a" stroke-width="2.5" fill="none"/>`,
      /** 身份证（卢旺达：殖民当局把「民族」写进证件） */
      idcard: (o) => `<rect x="8" y="22" width="84" height="58" rx="6" fill="#f3ead2" ${S}/><circle cx="30" cy="46" r="10" fill="#8a6a4a" ${S}/><path d="M18,72Q30,56 42,72" fill="#8a6a4a" ${S}/><path d="M52,40H84M52,52H80M52,64H74" stroke="#8a7a5a" stroke-width="4" stroke-linecap="round"/>${o && o.text ? `<rect x="46" y="60" width="44" height="18" rx="3" fill="#c8242b"/><text x="68" y="74" text-anchor="middle" font-size="14" font-weight="900" fill="#fff" font-family="Microsoft YaHei,sans-serif">${esc(String(o.text).slice(0, 4))}</text>` : ''}`,
      /** 盾牌和长矛（非洲王国的军队：阿杜瓦、马赫迪） */
      shield: () => `<path d="M76,10L24,90" stroke="#8a5a2c" stroke-width="5" stroke-linecap="round"/><path d="M78,6L72,22L84,16Z" fill="#8a8f96" ${S}/><ellipse cx="44" cy="54" rx="22" ry="32" fill="#a8743a" ${S}/><path d="M44,24V84" stroke="#f3e6cc" stroke-width="4"/><ellipse cx="44" cy="54" rx="8" ry="12" fill="#5a3a1a"/>`,
      /** 毒气罐（1935–1936 意大利在埃塞俄比亚用芥子气） */
      gas: () => `<rect x="34" y="30" width="32" height="56" rx="10" fill="#6a7a3a" ${S}/><rect x="42" y="16" width="16" height="16" rx="3" fill="#4a5a2a" ${S}/><path d="M50,46L60,64H40Z" fill="#f2c14e" stroke="${INK}" stroke-width="2"/><path d="M70,24Q82,14 90,22Q84,30 92,36" stroke="#b8c86a" stroke-width="5" fill="none" stroke-linecap="round"/>`,
      /** 机枪（马克沁：恩图曼战役） */
      maxim: () => `<path d="M14,52H70V62H14Z" fill="#4a4a4a" ${S}/><rect x="34" y="42" width="30" height="24" rx="4" fill="#6a6a6a" ${S}/><path d="M70,54H92" stroke="${INK}" stroke-width="5"/><path d="M44,66L30,90M54,66L68,90" stroke="#5a3a1a" stroke-width="6" stroke-linecap="round"/><circle cx="49" cy="54" r="4" fill="#2a2a2a"/>`,
      /** 运河（苏伊士）：两岸 + 一条水道 + 小船 */
      /** 监狱铁窗（罗本岛、政治犯） */
      prison: () => `<rect x="14" y="16" width="72" height="70" rx="4" fill="#8a8f96" ${S}/><rect x="24" y="26" width="52" height="50" fill="#2a2e34"/>${[0, 1, 2, 3].map((i) => `<path d="M${32 + i * 12},26V76" stroke="#c9ced6" stroke-width="5"/>`).join('')}<path d="M24,51H76" stroke="#c9ced6" stroke-width="4"/>`,
      /** 王室雕像 / 被掠走的文物 */
      statue: () => `<rect x="30" y="80" width="40" height="10" rx="2" fill="#6a4a2a" ${S}/><path d="M40,80V52Q34,44 38,34Q42,22 50,22Q58,22 62,34Q66,44 60,52V80Z" fill="#b8823a" ${S}/><circle cx="50" cy="16" r="9" fill="#b8823a" ${S}/><path d="M36,44H24M64,44H78" stroke="#8a5a2a" stroke-width="6" stroke-linecap="round"/>`,
      /** 奥运五环 */
      rings: () => [['#0081c8', 24, 42], ['#222', 50, 42], ['#ee334e', 76, 42], ['#fcb131', 37, 58], ['#00a651', 63, 58]].map(([c, x, y]) => `<circle cx="${x}" cy="${y}" r="12" fill="none" stroke="${c}" stroke-width="5"/>`).join(''),
      /** 心（婚姻、爱情） */
      heart: () => `<path d="M50,86Q14,60 14,36Q14,18 32,18Q44,18 50,30Q56,18 68,18Q86,18 86,36Q86,60 50,86Z" fill="#e0405a" ${S}/>`,
      canal: () => `<path d="M8,20H40V86H8ZM60,20H92V86H60Z" fill="#e2c27a" ${S}/><path d="M40,20V86H60V20Z" fill="#5fa8c8" ${S}/><path d="M44,56H56L54,44H46Z" fill="#f3f3f3" stroke="${INK}" stroke-width="2"/><path d="M50,44V30" stroke="${INK}" stroke-width="2"/>`
    }
    function flagIcon(code) {
      const cloth = 'M30,16 Q46,10 60,16 Q74,22 90,16 V54 Q74,60 60,54 Q46,48 30,54 Z'
      return `<path d="M28,10V96" stroke="#6b5232" stroke-width="5" stroke-linecap="round"/><circle cx="28" cy="9" r="4" fill="#d9a43a" ${S}/>` + clipWrap(cloth, flagCloth(code, 30, 10, 60, 50))
    }
    /** 图标 → SVG 字符串（100×100）；不认识的当文字 / emoji 画 */
    function iconSvg(name, o) {
      const opt = o || {}
      const n = String(name || '').trim()
      let body
      if (/^flag-/.test(n)) body = flagIcon(n.slice(5))
      else if (ICONS[n]) body = ICONS[n](opt)
      else body = `<text x="50" y="72" font-size="64" text-anchor="middle" font-family="Segoe UI Emoji,Noto Color Emoji,sans-serif">${esc(n || '?')}</text>`
      return `<svg viewBox="0 0 100 100" width="100" height="100" overflow="visible" xmlns="http://www.w3.org/2000/svg">${body}</svg>`
    }

    // ── 棋子人：桌游棋子（圆头 + 领圈 + 钟形身子 + 底座），身子是阵营色；脸只有点眼和嘴 ──
    const HATS = {
      none: () => '',
      bicorne: (c) => `<path d="M14,40 Q60,4 106,40 Q60,30 14,40Z" fill="${c || '#1f2433'}" ${S}/><path d="M18,39 Q60,31 102,39" stroke="#d9a43a" stroke-width="3" fill="none"/><circle cx="60" cy="28" r="6" fill="#2a4fb0" ${S}/><circle cx="60" cy="28" r="2.5" fill="#d6262c"/>`,
      tophat: (c) => `<rect x="36" y="4" width="48" height="34" rx="3" fill="${c || '#1f1f24'}" ${S}/><rect x="36" y="28" width="48" height="6" fill="#8a2a2a"/><ellipse cx="60" cy="38" rx="36" ry="6" fill="${c || '#1f1f24'}" ${S}/>`,
      crown: () => `<path d="M30,38L32,12L46,26L60,6L74,26L88,12L90,38Z" fill="#f2c14e" ${S}/><circle cx="60" cy="24" r="4" fill="#c8242b"/>`,
      shako: (c) => `<path d="M38,40L40,8H80L82,40Z" fill="${c || '#1f2433'}" ${S}/><rect x="38" y="34" width="44" height="7" fill="#d9a43a" ${S}/><path d="M60,8 Q56,-6 64,-12 Q66,-2 60,8Z" fill="#d6262c" ${S}/>`,
      wig: () => `<path d="M24,52 Q18,14 60,12 Q102,14 96,52 Q92,40 86,36 Q60,22 34,36 Q28,40 24,52Z" fill="#f2efe8" ${S}/><circle cx="26" cy="56" r="8" fill="#f2efe8" ${S}/><circle cx="94" cy="56" r="8" fill="#f2efe8" ${S}/>`,
      helmet: (c) => `<path d="M28,46 Q28,10 60,10 Q92,10 92,46Z" fill="${c || '#b9a26a'}" ${S}/><path d="M40,12 Q60,-14 80,12" fill="#c8242b" ${S}/>`,
      conical: (c) => `<path d="M8,40 L60,4 L112,40 Q60,48 8,40Z" fill="${c || '#e2c98a'}" ${S}/>`,
      turban: (c) => `<path d="M30,40 Q24,10 60,10 Q96,10 90,40 Q60,30 30,40Z" fill="${c || '#f4f0e6'}" ${S}/><path d="M36,22 Q60,34 86,20" stroke="#cfc8b8" stroke-width="3" fill="none"/><circle cx="60" cy="20" r="5" fill="#c8242b" ${S}/>`,
      cap: (c) => `<path d="M30,40 Q30,14 60,14 Q90,14 90,40Z" fill="${c || '#5a4a3a'}" ${S}/><path d="M60,40 Q90,36 100,42 Q90,46 60,44Z" fill="${c || '#5a4a3a'}" ${S}/>`,
      // ── 非洲殖民史系列 ──
      /** 殖民遮阳盔（白色软木盔：殖民官员、探险家） */
      pith: (c) => `<path d="M28,40 Q30,6 60,6 Q90,6 92,40Z" fill="${c || '#efe6cf'}" ${S}/><path d="M12,42 Q60,28 108,42 Q60,54 12,42Z" fill="${c || '#efe6cf'}" ${S}/><path d="M30,32 Q60,24 90,32" stroke="#a89870" stroke-width="3.5" fill="none"/>`,
      /** 法式平顶军帽（法国殖民军官） */
      kepi: (c) => `<path d="M38,40V12 Q60,6 82,12V40Z" fill="${c || '#c8242b'}" ${S}/><rect x="38" y="28" width="44" height="12" fill="#1f2a5a" ${S}/><path d="M36,40 Q62,52 86,40Z" fill="#141414" ${S}/>`,
      /** 毡帽（奥斯曼 / 北非） */
      fez: (c) => `<path d="M40,40L44,8H76L80,40Z" fill="${c || '#b8202a'}" ${S}/><path d="M60,8 Q74,10 76,28" stroke="#141414" stroke-width="3" fill="none"/><circle cx="76" cy="30" r="3.5" fill="#141414"/>`,
      /** 酋长 / 国王的羽饰头冠（前殖民时代的王国） */
      chief: (c) => [-34, -17, 0, 17, 34].map((a) => `<ellipse cx="60" cy="10" rx="7" ry="20" transform="rotate(${a} 60 40)" fill="${a ? '#f4ecd6' : '#c8242b'}" ${S}/>`).join('') + `<rect x="28" y="30" width="64" height="12" rx="4" fill="${c || '#d9a43a'}" ${S}/><circle cx="44" cy="36" r="3" fill="#c8242b"/><circle cx="60" cy="36" r="3" fill="#1f8a46"/><circle cx="76" cy="36" r="3" fill="#c8242b"/>`,
      /** 贝雷帽（游击队、解放运动） */
      beret: (c) => `<path d="M26,40 Q22,16 60,14 Q100,16 94,34 Q80,42 60,40 Q40,44 26,40Z" fill="${c || '#2f3a2a'}" ${S}/><circle cx="62" cy="14" r="3.5" fill="${c || '#2f3a2a'}" ${S}/><path d="M38,30L42,24L46,30L40,27H44Z" fill="#d6262c"/>`,
      /** 包头巾（西非的 gele） */
      headwrap: (c) => `<path d="M26,42 Q20,18 44,10 Q60,2 78,10 Q102,20 94,42 Q60,32 26,42Z" fill="${c || '#e8a02a'}" ${S}/><path d="M38,20 Q60,30 84,16M34,32 Q60,40 90,28" stroke="rgba(0,0,0,.25)" stroke-width="3" fill="none"/>`
    }
    /** 肤色：写名字或色值（light 浅 / tan 小麦 / brown 棕 / dark 深） */
    const SKINS = { light: '#f3d9bf', tan: '#e0b48a', brown: '#a8683c', dark: '#6b4226' }
    const FACES = {
      neutral: `<circle cx="50" cy="56" r="3.6" fill="${INK}"/><circle cx="70" cy="56" r="3.6" fill="${INK}"/><path d="M54,70H66" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`,
      happy: `<circle cx="50" cy="55" r="3.6" fill="${INK}"/><circle cx="70" cy="55" r="3.6" fill="${INK}"/><path d="M50,66 Q60,76 70,66" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
      shock: `<circle cx="50" cy="53" r="6" fill="#fff" ${S} stroke-width="2"/><circle cx="70" cy="53" r="6" fill="#fff" ${S} stroke-width="2"/><circle cx="50" cy="53" r="2.4" fill="${INK}"/><circle cx="70" cy="53" r="2.4" fill="${INK}"/><ellipse cx="60" cy="74" rx="7" ry="10" fill="#7a1f24" ${S} stroke-width="2"/><ellipse cx="60" cy="79" rx="4" ry="3" fill="#e2707a"/>`,
      sad: `<circle cx="50" cy="57" r="3.6" fill="${INK}"/><circle cx="70" cy="57" r="3.6" fill="${INK}"/><path d="M52,73 Q60,66 68,73" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M45,62 Q42,70 45,73 Q48,70 45,62Z" fill="#5ab4ff"/>`,
      angry: `<path d="M44,47L55,51M76,47L65,51" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/><circle cx="50" cy="56" r="3.4" fill="${INK}"/><circle cx="70" cy="56" r="3.4" fill="${INK}"/><path d="M52,72 Q60,66 68,72" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
      smug: `<path d="M45,56H55M65,56H75" stroke="${INK}" stroke-width="3.4" stroke-linecap="round"/><path d="M52,69 Q62,72 70,64" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`
    }
    /** 棋子人 SVG（120×170）：o = { hat, hatColor, coat, sash, skin } */
    function figureSvg(o) {
      const coat = o.coat || '#2a4fb0'
      const skin = SKINS[o.skin] || o.skin || '#f3d9bf'
      // 圆框眼镜（卢蒙巴、尼雷尔这类戴眼镜的人物）
      // 深肤色：眼睛下面垫一点眼白，墨色的点眼才看得清
      const lum = (() => {
        const m = /^#([0-9a-f]{6})$/i.exec(skin)
        if (!m) return 1
        const v = parseInt(m[1], 16)
        return (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255
      })()
      const eyeWhite = lum < 0.55 ? `<circle cx="50" cy="56" r="5.6" fill="#f6f1e8"/><circle cx="70" cy="56" r="5.6" fill="#f6f1e8"/>` : ''
      const glasses = o.glasses ? `<circle cx="50" cy="56" r="7.5" fill="rgba(255,255,255,.15)" ${S} stroke-width="2.4"/><circle cx="70" cy="56" r="7.5" fill="rgba(255,255,255,.15)" ${S} stroke-width="2.4"/><path d="M57.5,56H62.5" ${S} stroke-width="2.4"/>` : ''
      const hat = HATS[o.hat] ? o.hat : 'none'
      const faces = Object.keys(FACES).map((k) => `<g class="ms-face ms-face-${k}" opacity="${k === (o.face || 'neutral') ? 1 : 0}">${FACES[k]}</g>`).join('')
      return `<svg viewBox="0 0 120 170" width="120" height="170" overflow="visible" xmlns="http://www.w3.org/2000/svg">` +
        `<ellipse cx="60" cy="162" rx="40" ry="7" fill="rgba(0,0,0,.28)"/>` +
        `<path d="M26,156 Q24,120 42,104 Q36,98 40,92 H80 Q84,98 78,104 Q96,120 94,156 Z" fill="${coat}" ${S}/>` +
        (o.sash ? `<path d="M44,104 L88,150 L80,156 L38,110Z" fill="${o.sash}" opacity=".95"/>` : '') +
        `<path d="M52,108 V150" stroke="rgba(255,255,255,.35)" stroke-width="2"/><circle cx="60" cy="118" r="2.6" fill="#f2c14e"/><circle cx="60" cy="130" r="2.6" fill="#f2c14e"/><circle cx="60" cy="142" r="2.6" fill="#f2c14e"/>` +
        `<rect x="22" y="152" width="76" height="11" rx="5" fill="${coat}" ${S}/><rect x="22" y="152" width="76" height="5" rx="3" fill="rgba(255,255,255,.18)"/>` +
        `<ellipse cx="60" cy="94" rx="24" ry="6" fill="${o.collar || '#f4efe4'}" ${S}/>` +
        `<circle cx="60" cy="60" r="31" fill="${skin}" ${S}/><circle cx="44" cy="68" r="5" fill="#f29a8a" opacity=".45"/><circle cx="76" cy="68" r="5" fill="#f29a8a" opacity=".45"/>` +
        eyeWhite + faces + glasses + `<g class="ms-hat">${HATS[hat](o.hatColor)}</g></svg>`
    }

    /** 手绘弯箭头（从 a 到 b，屏幕像素，局部坐标）：白色粗线 + 箭头 */
    function handArrow(a, b, o) {
      const opt = o || {}
      const mx = (a[0] + b[0]) / 2
      const my = (a[1] + b[1]) / 2
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const L = Math.hypot(dx, dy) || 1
      const bend = opt.bend ?? 0.22
      const c = [mx - (dy / L) * L * bend, my + (dx / L) * L * bend]
      const t = [b[0] - c[0], b[1] - c[1]]
      const tl = Math.hypot(t[0], t[1]) || 1
      const ux = t[0] / tl
      const uy = t[1] / tl
      const hs = opt.head ?? 16
      const h1 = [b[0] - ux * hs - uy * hs * 0.7, b[1] - uy * hs + ux * hs * 0.7]
      const h2 = [b[0] - ux * hs + uy * hs * 0.7, b[1] - uy * hs - ux * hs * 0.7]
      const col = opt.color || '#ffffff'
      const w = opt.width || 4.5
      return {
        d: `M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${c[0].toFixed(1)},${c[1].toFixed(1)} ${b[0].toFixed(1)},${b[1].toFixed(1)}`,
        head: `M${h1[0].toFixed(1)},${h1[1].toFixed(1)} L${b[0].toFixed(1)},${b[1].toFixed(1)} L${h2[0].toFixed(1)},${h2[1].toFixed(1)}`,
        color: col,
        width: w
      }
    }

    Object.assign(M._u, { iconSvg, figureSvg, handArrow, flagCloth, ICONS, HATS, FACES, esc })
  })()

  // ════════════════════════════════════════════════════════════════════════
  // 搭场景：数据 → 板块 → 镜头 → 轨道（板块状态都是「时间 → 值」的关键帧，跳着渲染也一样）→ 叠加层 → 动作 → 转场
  // ════════════════════════════════════════════════════════════════════════
  ; (function () {
    'use strict'
    const M = window.MGKit.mapstory
    const U = M._u
    const { raw, mix, color, clamp, lerp, RAD, isLL, isScreen, note, SERIF, SANS, INK, handArrow, esc } = U

    // ── 关键帧轨道 ──
    const EASE = {
      linear: (k) => k,
      in: (k) => k * k * k,
      out: (k) => 1 - Math.pow(1 - k, 3),
      inout: (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2),
      sine: (k) => -(Math.cos(Math.PI * k) - 1) / 2
    }
    class Track {
      constructor(v0, kind) {
        this.v0 = v0
        this.kind = kind || 'num'
        this.segs = []
        this.done = false
      }
      to(t0, dur, v, ease) {
        this.segs.push({ t0, t1: t0 + Math.max(0, dur || 0), v, ease: EASE[ease] || EASE.inout })
        this.done = false
        return this
      }
      _lerp(a, b, k) {
        if (this.kind === 'color') return mix(a, b, k)
        if (this.kind === 'text') return k < 0.5 ? a : b
        return lerp(a, b, k)
      }
      fin() {
        this.segs.sort((a, b) => a.t0 - b.t0)
        const done = []
        for (const s of this.segs) {
          s.from = this._eval(s.t0, done)
          done.push(s)
        }
        this.done = true
      }
      _eval(t, segs) {
        let v = this.v0
        for (const s of segs) {
          if (t < s.t0) break
          if (t >= s.t1) v = s.v
          else v = this._lerp(s.from, s.v, s.ease((t - s.t0) / (s.t1 - s.t0)))
        }
        return v
      }
      at(t) {
        if (!this.done) this.fin()
        return this._eval(t, this.segs)
      }
      /** 文字轨道：[当前, 下一个, 交叉进度] */
      pair(t) {
        if (!this.done) this.fin()
        let v = this.v0
        for (const s of this.segs) {
          if (t < s.t0) break
          if (t >= s.t1) v = s.v
          else return [s.from, s.v, (t - s.t0) / (s.t1 - s.t0)]
        }
        return [v, null, 0]
      }
    }

    const CSS = `
  .ms-item{position:absolute;left:0;top:0;width:0;height:0;will-change:transform;pointer-events:none}
  .ms-in{position:absolute;left:0;top:0;transform-origin:0 0}
  .ms-abs{position:absolute}
  .ms-letters{white-space:nowrap;display:inline-block}
  .ms-letters span{display:inline-block;transform-origin:50% 90%}
  .ms-callout{font:900 60px ${SANS};color:#fff;text-shadow:0 3px 0 rgba(0,0,0,.35),0 0 14px rgba(0,0,0,.55);letter-spacing:.02em}
  .ms-sub{font:900 46px ${SANS};color:#ffe23a;text-shadow:0 3px 0 rgba(0,0,0,.4),0 0 12px rgba(0,0,0,.5)}
  .ms-place{font:600 48px ${SERIF};color:#fbf3dc;text-shadow:0 2px 3px rgba(0,0,0,.65),0 0 10px rgba(0,0,0,.35)}
  .ms-title{font:800 70px ${SERIF};color:#ffe94a;-webkit-text-stroke:2px rgba(60,40,0,.55);paint-order:stroke fill;text-shadow:0 4px 10px rgba(0,0,0,.45)}
  .ms-line-label{font:italic 700 50px ${SERIF};color:#ffe94a;text-shadow:0 2px 4px rgba(0,0,0,.6)}
  .ms-year{font:600 190px ${SERIF};color:#f7f3ea;text-shadow:0 8px 24px rgba(0,0,0,.45),0 2px 2px rgba(0,0,0,.35);letter-spacing:.02em}
  .ms-stat-v{font:900 130px "Arial Black","Bahnschrift",${SANS};color:#ffe23a;-webkit-text-stroke:3px rgba(70,50,0,.6);paint-order:stroke fill;text-shadow:0 6px 12px rgba(0,0,0,.4)}
  .ms-stat-u{font:900 64px ${SANS};color:#fff;text-shadow:0 3px 0 rgba(0,0,0,.4),0 0 12px rgba(0,0,0,.5)}
  .ms-note{font:700 40px ${SANS};color:#3a2c1a;background:#f6ecd2;padding:18px 26px;border-radius:6px;box-shadow:0 10px 26px rgba(0,0,0,.4);white-space:pre-line;line-height:1.35;border:2px solid rgba(80,60,30,.35)}
  .ms-name{font:800 30px ${SANS};color:#fff;background:rgba(20,16,12,.78);padding:4px 14px;border-radius:999px;white-space:nowrap}
  .ms-photo{background:#fbf8f0;padding:14px 14px 54px;box-shadow:0 14px 30px rgba(0,0,0,.45);border-radius:3px}
  .ms-photo img{display:block;object-fit:cover}
  .ms-photo b{position:absolute;left:0;right:0;bottom:10px;text-align:center;font:700 30px ${SANS};color:#3a2c1a}
  .ms-portrait img{display:block;height:100%;width:auto;filter:drop-shadow(0 18px 30px rgba(0,0,0,.5))}
  .ms-layer{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none}
  `

    async function create(opts) {
      const o = opts || {}
      const story = o.story || {}
      // Only style 1 loads the illustration library. Embedded legacy HTML and globe tools stay on the original artwork.
      const art = story.art === 'classic' ? null : M.illustrations
      const { iconSvg, figureSvg } = art || U
      const iconSize = name => art
        ? /^(port|plantation|market|mine|caravan|harvest|camp|campsite|hoe)$/.test(name) ? 318
          : /^(town|factory|castle|train|ship|tag|sign)$/.test(name) ? 238 : 184
        : /^(tag|sign)$/.test(name) ? 190 : 130
      const W = MG.config.width
      const H = MG.config.height
      const u = Math.min(W, H) / 1080
      const G = window.MGKit.geo
      if (!G) throw new Error('mapstory 要先引入 geo.js')
      const canvas = typeof o.canvas === 'string' ? document.querySelector(o.canvas) : o.canvas
      const ui = typeof o.ui === 'string' ? document.querySelector(o.ui) : o.ui
      if (!canvas || !ui) throw new Error('mapstory：找不到 canvas / ui 元素')
      canvas.width = W
      canvas.height = H
      Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' })
      Object.assign(ui.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px', overflow: 'hidden' })
      const st = document.createElement('style')
      st.textContent = CSS
      document.head.appendChild(st)
      const ctx = canvas.getContext('2d')
      const rnd = MG.random ? MG.random(Number(story.seed) || 7) : Math.random
      const sfxOn = story.sfx !== false
      const sfxGain = Number(story.sfxGain) || 0
      const sfxList = []
      const sfx = (id, at, gain) => {
        if (sfxOn && Number.isFinite(at) && at >= 0) sfxList.push({ id, at, gain: (gain ?? -10) + sfxGain })
      }
      if (document.fonts && document.fonts.ready) await document.fonts.ready

      // ── 数据 ──（中央经线先定：之后所有原始坐标都相对它）
      U.setLon0(story.centerLon)
      const w50 = await G.world('50m')
      const t110 = await U.getJson('kb-mg://lib/world-atlas/land-110m.json')
      const lands = { '50m': w50.land, '110m': topojson.feature(t110, t110.objects.land) }
      const hasHistory = G.has && G.has('history')
      const defs = Array.isArray(story.regions) ? story.regions : []
      const regions = await U.buildRegions(defs, w50, w50.land, hasHistory)
      // 板块颜色太像海（青色、蓝绿）：整块涂满时看着像一片海，海岸线也认不出来
      {
        const sea = U.hex(U.SEA)
        const seaLike = (c) => {
          const x = U.hex(c)
          return Math.hypot(x[0] - sea[0], x[1] - sea[1], x[2] - sea[2]) < 75
        }
        defs.forEach((d, i) => {
          if (seaLike(U.color(d.color, i))) note(`板块「${d.id}」的颜色 ${U.color(d.color, i)} 和海（${U.SEA}）太像，涂满了像一片海：换个颜色（别用青色 / 蓝绿）`)
        })
          // 换色 / 易主 / 合并时给的新颜色也查（独立那一镜最容易挑个青色）
          ; (Array.isArray(story.shots) ? story.shots : []).forEach((s, i) =>
            (Array.isArray(s.acts) ? s.acts : []).forEach((a) => {
              if (a && ['paint', 'takeover', 'merge'].includes(a.do) && a.color && seaLike(U.color(a.color, 0)))
                note(`第 ${i + 1} 镜「${a.do}」的颜色 ${a.color} 和海太像，涂满了像一片海：换个颜色（别用青色 / 蓝绿）`)
            })
          )
      }
      const countryBox = (q) => {
        const f = U.findCountry(w50.countries, q)
        if (!f) return null
        const m = G.mainPart(f)
        return { box: U.rawBoxOf(U.polysOf(m.geometry)), point: raw(G.labelPoint(f)) }
      }
      const resolveTarget = (q) => {
        if (isLL(q)) return { point: raw(q) }
        if (Array.isArray(q) && q.length === 2 && isLL(q[0]) && isLL(q[1])) {
          // 两个角先换成原始坐标（相对中央经线）再取外框：框可以跨 180° 经线
          const a = raw(q[0])
          const b = raw(q[1])
          return { box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])] }
        }
        const list = Array.isArray(q) ? q : [q]
        let box = null
        for (const x of list) {
          const r = regions.get(String(x))
          const b = r ? r.rawBox : (countryBox(x) || {}).box
          if (!b) {
            note(`镜头目标「${x}」没找到（写板块 id、国家名或 [经, 纬]）`)
            continue
          }
          box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b.slice()
        }
        return box ? { box } : null
      }
      const shots = (Array.isArray(story.shots) ? story.shots : []).map((s, i) => Object.assign({ at: i * 4 }, s)).sort((a, b) => a.at - b.at)
      if (!shots.length) shots.push({ at: 0, cam: [10, 30] })
      const cam = U.makeCamera(W, H, shots, resolveTarget)
      const D = MG.config.duration
      // 推得很近（画面不到 14 个经度）才加载 10m 精细海岸线
      let minSpan = 999
      cam.plan.forEach((p, i) => {
        const t1 = shots[i + 1] ? shots[i + 1].at : D
        const sEnd = p.s * Math.pow(p.drift, Math.max(0, t1 - p.at))
        minSpan = Math.min(minSpan, W / sEnd / RAD)
      })
      if (minSpan < 14) {
        try {
          const t10 = await U.getJson('kb-mg://lib/world-atlas/land-10m.json')
          // 10m 里有几个绕向反了的小岛（会把整屏填成陆地），先去掉
          lands['10m'] = G.fixInverted ? G.fixInverted(topojson.feature(t10, t10.objects.land)) : topojson.feature(t10, t10.objects.land)
          const w10 = await G.world('10m')
          const r10 = await U.buildRegions(defs, w10, lands['10m'], hasHistory)
          for (const [id, r] of r10) if (regions.get(id)) regions.get(id).f10 = r.feature
        } catch (e) {
          note(`精细海岸线（10m）没加载上：${e.message}，推近时用 50m`)
        }
      }
      const looks = new Set([story.look || 'paper', ...shots.map((s) => s.look).filter(Boolean)])
      const relief = await U.mercImage('kb-mg://lib/mg/assets/earth/earth-day.jpg', true).catch((e) => (note(`地形浮雕没做成：${e.message}`), null))
      const sat = looks.has('satellite') ? await U.mercImage('kb-mg://lib/mg/assets/earth/earth-day.jpg', false).catch(() => null) : null
      // 高清卫星瓦片（装了 earth-hd 数据包才有）：只在卫星图那几段、推得比自带底图清楚的范围更近时用
      let satTiles = null
      if (sat && ((MG.config && MG.config.data) || []).includes('earth-hd')) {
        const spans = []
        let since = story.look === 'satellite' ? 0 : null
        for (const sh of shots) {
          if (!sh.look) continue
          const on = sh.look === 'satellite'
          if (on && since === null) since = Number(sh.at) || 0
          if (!on && since !== null) {
            spans.push([since, (Number(sh.at) || 0) + 0.7])
            since = null
          }
        }
        if (since !== null) spans.push([since, D])
        const tiles = U.makeSatTiles(W, H)
        for (const [a, b] of spans) for (let t = a; t <= b + 1e-6; t += 1 / 12) tiles.need(cam.viewAt(Math.min(t, D)))
        if (tiles.keys.size) {
          const r = await tiles.load()
          if (r.loaded) satTiles = tiles
        }
      }

      // ── 板块状态轨道 ──
      let seed = 1
      const allRegions = [...regions.values()]
      const mkTracks = (r) => {
        r.tr = {
          vis: new Track(0), color: new Track(r.baseColor, 'color'), flash: new Track(0), white: new Track(0), glow: new Track(0),
          wipe: new Track(0), wipeColor: new Track(r.baseColor, 'text'), label: new Track(r.text, 'text'), labelVis: new Track(1)
        }
        r.seed = seed++ * 1.7
        r.st = { vis: 0, color: r.baseColor, flash: 0, white: 0, glow: 0, wipe: 0, label: r.text, labelVis: 1, mix: 0 }
      }
      allRegions.forEach(mkTracks)
      const lookTr = new Track(story.look === 'satellite' ? 1 : 0)
      const fxTr = { rewind: new Track(0), flash: new Track(0) }
      const lines = []
      const advances = []

      // ── 每镜的板块显隐（show 不写就沿用上一镜；合并以后用合并出来的那块代替） ──
      const merges = []
      shots.forEach((sh) => (sh.acts || []).forEach((a) => {
        if (a && a.do === 'merge') merges.push({ at: Number(a.at) || sh.at, targets: (a.targets || []).map(String), act: a })
      }))
      const pc = window.polygonClipping
      for (const m of merges) {
        const rs = m.targets.map((id) => regions.get(id)).filter(Boolean)
        if (rs.length < 2) {
          note(`merge：targets 至少两个已声明的板块（${m.targets.join('、')}）`)
          continue
        }
        try {
          const geom = pc.union(...rs.map((r) => U.polysOf(r.feature.geometry)))
          const id = String(m.act.into || m.act.id || `merge-${m.targets.join('+')}`)
          const feature = G.rewind({ type: 'Feature', properties: { id }, geometry: { type: 'MultiPolygon', coordinates: geom } })
          const box = U.bboxLL(geom)
          const lp = isLL(m.act.labelAt) ? m.act.labelAt : G.labelPoint(feature)
          const rb = U.rawBoxOf(U.polysOf(G.mainPart(feature).geometry))
          const text = String(m.act.label || '')
          const nr = {
            id, def: { labelRotate: m.act.labelRotate }, feature, box, mbox: box, rawBox: rb, labelAt: lp, labelRaw: raw(lp),
            labelK: (Math.min(rb[2] - rb[0], (rb[3] - rb[1]) * 1.6) * 0.5) / Math.max(2.2, text.length * 0.9), text, baseColor: color(m.act.color, 2), hasChina: rs.some((r) => r.hasChina)
          }
          if (rs.every((r) => r.f10) && pc) nr.f10 = G.rewind({ type: 'Feature', properties: { id }, geometry: { type: 'MultiPolygon', coordinates: pc.union(...rs.map((r) => U.polysOf(r.f10.geometry))) } })
          mkTracks(nr)
          regions.set(id, nr)
          allRegions.push(nr)
          m.into = nr
          m.rs = rs
        } catch (e) {
          note(`merge 没做成：${e.message}`)
        }
      }
      /**
       * 合并不是永久的：之后哪一镜又单独对其中一块 paint / takeover / highlight（联邦解散、各自独立），合并就到那一镜为止，
       * 几块重新分开显示。以前合并后永远用合并出来的那块代替，之后对原来那几块的动作画面上全看不到
       * （2026-11-19：纳米比亚「南非统治」合并后 1990 年的独立、卢旺达-乌隆迪合并后 1962 年的独立都没显示出来）。
       */
      for (const m of merges) {
        const k = shots.findIndex((sh) => sh.at > m.at && (sh.acts || []).some((a) => a && a !== m.act && ['paint', 'takeover', 'highlight', 'merge'].includes(a.do) && [a.target, ...(Array.isArray(a.targets) ? a.targets : [])].some((t) => m.targets.includes(String(t)))))
        m.until = k >= 0 ? shots[k].at : Infinity
        // 分开那一刻：原来几块的闪白和国名恢复（合并时把它们设成了白、国名隐藏）
        if (m.into && Number.isFinite(m.until)) for (const r of m.rs || []) {
          r.tr.white.to(m.until, 0, 0)
          r.tr.labelVis.to(m.until + 0.1, 0.4, 1)
        }
      }
      const mergedAt = (m, t) => m.into && m.at < t && t < m.until
      let prevShow = new Set()
      shots.forEach((sh, i) => {
        let show = Array.isArray(sh.show) ? new Set(sh.show.map(String)) : new Set(prevShow)
        // 合并到期了：合并出来的那块换回原来的几块
        for (const m of merges) if (m.into && sh.at >= m.until && show.has(m.into.id)) {
          show.delete(m.into.id)
          m.targets.forEach((x) => show.add(x))
        }
        for (const m of merges) if (mergedAt(m, sh.at) && m.targets.some((x) => show.has(x))) {
          m.targets.forEach((x) => show.delete(x))
          show.add(m.into.id)
        }
        for (const id of show) if (!regions.get(id)) {
          note(`第 ${i + 1} 镜 show 里的板块「${id}」没声明（regions 里加上）`)
          show.delete(id)
        }
        // 这一镜要给它上色 / 易主 / 高亮的板块，没写进 show 也自动显示出来（不然动作做了，画面上什么都看不到）
        // 2026-11-19 摩洛哥：「建起了里夫共和国」paint 了 rifRep，但 show 里没有它，整句画面上没有变化
        for (const a of Array.isArray(sh.acts) ? sh.acts : []) {
          if (!a || !['paint', 'takeover', 'highlight'].includes(a.do)) continue
          const id = String(a.target || '')
          if (id && regions.get(id) && !show.has(id) && !merges.some((m) => mergedAt(m, sh.at) && m.targets.includes(id))) show.add(id)
        }
        const t = sh.at
        for (const r of allRegions) {
          const was = prevShow.has(r.id)
          const now = show.has(r.id)
          if (i === 0 && now) r.tr.vis.to(0, 0, 1)
          else if (now && !was) r.tr.vis.to(t + 0.1, 0.4, 1, 'out')
          else if (!now && was) r.tr.vis.to(t, 0.3, 0, 'inout')
        }
        // 分开的那一镜：merge 动作把原来几块直接关掉了（vis → 0，不经过 show），上面的显隐比较看到它们「一直在 show 里」不会再打开，
        // 这里显式打开、把合并出来的那块关掉（2026-11-19 塞内加尔：1960 年单独独立那一镜塞内加尔整块不见了）
        for (const m of merges) if (m.into && m.until === t) {
          m.into.tr.vis.to(t, 0.3, 0, 'inout')
          for (const r of m.rs || []) if (show.has(r.id)) r.tr.vis.to(t + 0.1, 0.4, 1, 'out')
        }
        if (sh.look) lookTr.to(t, 0.6, sh.look === 'satellite' ? 1 : 0, 'inout')
        // 这一镜里刚合并出来的那块：显示是 merge 动作自己打开的（不在 show 里），要记进 prevShow，
        // 不然下一镜（尤其是紧接着就分开的那一镜）不知道它在画面上，永远关不掉
        // （2026-11-19 塞内加尔：1959 马里联邦、1960 紧接着分开，结尾整张非洲图上「马里联邦」还在）
        const tNext = i + 1 < shots.length ? shots[i + 1].at : Infinity
        prevShow = new Set(show)
        for (const m of merges) if (m.into && m.at >= t && m.at < tNext) prevShow.add(m.into.id)
      })

      // ── 叠加层（HTML）：跟着地图走的元素 = 锚点（原始坐标）+ 设计时的缩放 sRef ──
      const layers = { bubble: null, scene: document.createElement('div'), items: document.createElement('div'), fx: document.createElement('div') }
      // 叠放顺序：地图 →（思维泡泡）→ 地图上的元素 → 整屏插图（盖住上一镜没退完的元素）→ 倒带 / 闪白
      for (const k of ['items', 'scene', 'fx']) {
        layers[k].className = 'ms-layer'
        ui.appendChild(layers[k])
      }
      const items = []
      const byAct = new Map()
      const tl = gsap.timeline({ paused: true })
      // 叠加元素放哪一层：地图镜头放 items 层；整屏插图那一镜放进插图里面（跟着插图一起推上来、冲散）
      let itemParent = layers.items
      function item(html, place, t0, t1, act) {
        const el = document.createElement('div')
        el.className = 'ms-item'
        const inner = document.createElement('div')
        inner.className = 'ms-in'
        inner.innerHTML = html || ''
        el.appendChild(inner)
        itemParent.appendChild(el)
        const it = Object.assign({ el, inner, t0, t1: t1 ?? Infinity, mode: 'map', kind: act && act.do }, place)
        if (art && act && /^(icon|drop|scatter|burst|route|follow|figure|stat)$/.test(act.do)) {
          it.pose = art.mount(inner, act, story, u)
        }
        el.style.display = 'none'
        items.push(it)
        if (act && act.id) {
          const list = byAct.get(String(act.id)) || []
          list.push(it)
          byAct.set(String(act.id), list)
        }
        return it
      }
      /** 位置：[经, 纬] / 板块 id / 国家名 / { x, y }（屏幕）→ 叠加层的定位 */
      function placeOf(p, fallbackRaw) {
        if (isScreen(p)) return { screen: [clamp(p.x, -0.5, 1.5) * W, clamp(p.y, -0.5, 1.5) * H] }
        if (isLL(p)) return { raw: raw(p) }
        if (typeof p === 'string') {
          const r = regions.get(p)
          if (r) return { raw: r.labelRaw.slice() }
          const c = countryBox(p)
          if (c) return { raw: c.point }
          note(`位置「${p}」没找到（写 [经, 纬]、板块 id、国家名或 { x, y }）`)
        }
        return { raw: fallbackRaw ? fallbackRaw.slice() : [0, 0] }
      }
      const sAt = (t) => cam.viewAt(t).s
      const shotOfTime = (t) => cam.shotIndexAt(t)
      /** 下一个真正换镜头的镜（没写镜头的「接着说」不算换） */
      const nextMove = (i) => {
        let j = i + 1
        while (cam.plan[j] && cam.plan[j].cont) j++
        return cam.plan[j] || null
      }
      /** 这一镜属于哪一镜（接着说的镜头往回找到开头那一镜：整屏插图、思维泡泡都跟着它） */
      const ownerOf = (i) => {
        let k = i
        while (k > 0 && cam.plan[k].cont) k--
        return k
      }
      /**
       * 动作默认在下一次换镜头、镜头飞出去一半时退场（跟着地图飞走再消失）；
       * 至少留 1.3 秒（念到句尾才出的东西也看得清）
       */
      function endOf(a, i) {
        if (a.keep) return Number(a.until) > 0 ? Number(a.until) : Infinity
        if (Number(a.until) > 0) return Number(a.until)
        const nx = nextMove(i)
        const t = Number(a.at) || 0
        let end = nx ? Math.max(nx.at + (nx.flyDur ? Math.min(0.55, nx.flyDur * 0.6) : 0), t + 1.3) : Infinity
        /**
         * 好几句话共用一个镜头时（后面几镜都「沿用」），道具、纸条、大数字一直留着会越堆越多，镜头慢推还会把它们越放越大
         * （2026-11-18 马达加斯加那集：一张纸条从 1948 挂到 2005，压着五句话）。
         * 所以字块和道具最多留到后面第 2 句开头（自己这句 + 下一句），线和箭头留到第 3 句；棋子人照旧留到换镜头（后面还要换表情）。
         */
        const CAP = { note: 2, stat: 2, year: 2, label: 2, icon: 2, drop: 2, scatter: 2, burst: 2, glow: 2, circle: 2, pointer: 2, highlight: 3, line: 3, advance: 3, route: 3, follow: 3 }
        let k = CAP[a.do]
        /**
         * 棋子人：留到这个镜头里最后一次对它 face / move 的那一句，至少留 4 句；不再提它就收掉。
         * 以前一直留到换镜头，一个镜头连说十几句时满屏都是人（2026-11-19 乌干达：一个画面挤了 7 个棋子人）。
         */
        if (a.do === 'figure' && a.id) {
          let last = i
          for (let j = i + 1; shots[j] && cam.plan[j] && cam.plan[j].cont; j++)
            if ((shots[j].acts || []).some((b) => b && (b.do === 'face' || b.do === 'move') && String(b.id) === String(a.id))) last = j
          k = Math.max(4, last - i + 1)
        }
        if (k && shots[i + k] && cam.plan[i + k] && cam.plan[i + k].cont) end = Math.min(end, Math.max(shots[i + k].at + 0.1, t + 1.3))
        return end
      }
      const popIn = (it, t, ease) => tl.fromTo(it.inner, { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.32, ease: ease || 'back.out(2.2)', immediateRender: false }, t)
      const popOut = (it, t) => {
        if (Number.isFinite(t)) tl.to(it.inner, { scale: 0.6, opacity: 0, duration: 0.24, ease: 'power2.in', immediateRender: false }, t)
      }
      const initHidden = (it) => gsap.set(it.inner, { scale: 0, opacity: 0 })
      function letters(text, cls) {
        return `<span class="ms-letters ${cls || ''}">${Array.from(String(text)).map((c) => `<span>${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('')}</span>`
      }
      const typeIn = (root, t, per) => {
        const spans = root.querySelectorAll('.ms-letters span')
        if (!spans.length) return t
        gsap.set(spans, { opacity: 0, scale: 0 })
        tl.to(spans, { opacity: 1, scale: 1, duration: 0.16, ease: 'back.out(3)', stagger: per || 0.035, immediateRender: false }, t)
        return t + spans.length * (per || 0.035) + 0.16
      }
      const shotTarget = (i) => cam.plan[i].P

      // ── 动作（ACTS 定义在下面，建动作的循环在 ACTS 之后） ──
      const figures = new Map()

      function regionOf(a) {
        const r = regions.get(String(a.target || ''))
        if (!r) throw new Error(`板块「${a.target}」没声明`)
        return r
      }
      function circleItem(r, a, t, end, sRef) {
        const b = r.rawBox
        const C = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
        const rx = ((b[2] - b[0]) / 2) * sRef * 1.12 + 22 * u
        const ry = ((b[3] - b[1]) / 2) * sRef * 1.12 + 22 * u
        const pts = []
        const start = -2.3
        for (let k = 0; k <= 80; k++) {
          const ang = start + (k / 80) * Math.PI * 2 * 1.07
          const wob = 1 + 0.035 * Math.sin(ang * 3 + 1) + (k / 80) * 0.05
          pts.push([Math.cos(ang) * rx * wob, Math.sin(ang) * ry * wob])
        }
        let len = 0
        for (let k = 1; k < pts.length; k++) len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])
        const d = 'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')
        const col = a.color || '#ffe94a'
        const it = item(`<svg class="ms-abs" style="left:0;top:0;overflow:visible" width="1" height="1"><path d="${d}" fill="none" stroke="${col}" stroke-width="${5 * u}" stroke-linecap="round" transform="rotate(-12)" stroke-dasharray="${len.toFixed(0)}" stroke-dashoffset="${len.toFixed(0)}" style="filter:drop-shadow(0 2px 2px rgba(0,0,0,.4))"/></svg>`, { raw: C, sRef }, t, end, a)
        const path = it.inner.querySelector('path')
        tl.fromTo(path, { attr: { 'stroke-dashoffset': len } }, { attr: { 'stroke-dashoffset': 0 }, duration: 0.4, ease: 'power1.inOut', immediateRender: false }, t)
        tl.set(it.inner, { opacity: 1, scale: 1 }, t)
        gsap.set(it.inner, { opacity: 0 })
        popOut(it, end)
        sfx('swipe', t + 0.05, -14)
        return { C, rx, ry }
      }
      function titleItem(text, anchorRaw, sRef, t, end, a, offY) {
        const arrowY = -(offY || 10)
        const html = `<div class="ms-abs ms-title" style="left:0;top:${arrowY - 64 * u - 74 * u}px;transform:translateX(-50%);white-space:nowrap">${esc(text)}</div>` +
          `<svg class="ms-abs" style="left:0;top:0;overflow:visible" width="1" height="1"><path d="M0,${arrowY - 60 * u} L0,${arrowY - 6 * u}" stroke="#ffe94a" stroke-width="${7 * u}" stroke-linecap="round"/><path d="M${-13 * u},${arrowY - 22 * u} L0,${arrowY - 4 * u} L${13 * u},${arrowY - 22 * u}" fill="none" stroke="#ffe94a" stroke-width="${7 * u}" stroke-linecap="round" stroke-linejoin="round"/></svg>`
        const it = item(html, { raw: anchorRaw, sRef }, t, end, a)
        initHidden(it)
        popIn(it, t)
        popOut(it, end)
        sfx('pop', t, -8)
        return it
      }

      const ACTS = {
        highlight(a, t, end, sRef) {
          const r = regionOf(a)
          r.tr.flash.to(t, 0.12, 1, 'out').to(t + 0.75, 0.7, 0, 'inout')
          r.tr.glow.to(t, 0.15, 1, 'out').to(t + 0.9, 0.6, 0, 'inout')
          if (a.color) r.tr.glow.v0 = 0
          sfx('ding', t, -12)
          let geo = null
          if (a.circle !== false) geo = circleItem(r, a, t + 0.05, end, sRef)
          if (a.title) {
            const b = r.rawBox
            const top = [(b[0] + b[2]) / 2, geo ? geo.C[1] - geo.ry / sRef : b[1]]
            titleItem(a.title, top, sRef, t + 0.12, end, a, 6 * u)
          }
        },
        circle(a, t, end, sRef) {
          circleItem(regionOf(a), a, t, end, sRef)
        },
        glow(a, t, end, sRef, fb) {
          const P = placeOf(a.pos || a.target, fb)
          const sz = (Number(a.size) || 150) * u
          const it = item(`<div class="ms-abs" style="left:${-sz / 2}px;top:${-sz / 2}px;width:${sz}px;height:${sz}px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,235,1) 0%,rgba(255,214,90,.95) 16%,rgba(255,170,40,.55) 34%,rgba(255,150,30,0) 70%);mix-blend-mode:screen"></div>` +
            `<div class="ms-abs ms-rays" style="left:${-sz}px;top:${-2 * u}px;width:${sz * 2}px;height:${4 * u}px;background:linear-gradient(90deg,transparent,rgba(255,240,180,.95),transparent)"></div>` +
            `<div class="ms-abs ms-rays" style="left:${-2 * u}px;top:${-sz * 0.7}px;width:${4 * u}px;height:${sz * 1.4}px;background:linear-gradient(180deg,transparent,rgba(255,240,180,.85),transparent)"></div>`, Object.assign(P, { sRef }), t, Math.min(end, t + (Number(a.dur) || 1.8)), a)
          initHidden(it)
          tl.fromTo(it.inner, { scale: 0, opacity: 0 }, { scale: 1.3, opacity: 1, duration: 0.22, ease: 'power2.out', immediateRender: false }, t)
            .to(it.inner, { scale: 0.85, duration: 0.35, ease: 'sine.inOut', yoyo: true, repeat: 2, immediateRender: false }, t + 0.22)
            .to(it.inner, { scale: 0, opacity: 0, duration: 0.3, immediateRender: false }, Math.min(end, t + (Number(a.dur) || 1.8)) - 0.3)
          sfx('sparkle', t, -12)
        },
        paint(a, t) {
          const r = regionOf(a)
          r.tr.color.to(t, Number(a.dur) || 0.3, color(a.color, 0))
          if (a.label !== undefined) r.tr.label.to(t, 0.4, String(a.label || ''))
          sfx('pop', t, -14)
        },
        takeover(a, t, end) {
          const r = regionOf(a)
          const dur = Number(a.dur) || 1.3
          const c = color(a.color, 1)
          r.wipeFrom = isLL(a.from) ? raw(a.from) : null
          if (!r.wipeFrom) {
            const b = r.rawBox
            r.wipeFrom = [b[2], (b[1] + b[3]) / 2]
          }
          r.tr.wipeColor.to(t, 0, c)
          r.tr.wipe.to(t, dur, 1, 'sine').to(t + dur, 0, 0)
          r.tr.color.to(t + dur, 0, c)
          if (a.label !== undefined) r.tr.label.to(t + dur * 0.35, 0.5, String(a.label || ''))
          sfx('whoosh-soft', t + dur * 0.4, -12)
        },
        merge(a, t) {
          const m = merges.find((x) => x.act === a || (x.act.at === a.at && x.targets.join() === (a.targets || []).join()))
          if (!m || !m.into) return
          for (const r of m.rs) {
            r.tr.white.to(t, 0.12, 1, 'out')
            r.tr.vis.to(t + 0.14, 0, 0)
            r.tr.labelVis.to(t, 0.12, 0)
          }
          m.into.tr.vis.to(t + 0.13, 0, 1)
          m.into.tr.white.to(t + 0.13, 0, 1).to(t + 0.25, 0.85, 0, 'inout')
          m.into.tr.labelVis.to(t, 0, 0).to(t + 0.6, 0.4, 1)
          sfx('reveal', t, -10)
        },
        label(a, t, end, sRef, fb, i) {
          const P = placeOf(a.pos || a.target, fb)
          const style = a.style || (a.target && regions.get(String(a.target)) ? 'title' : 'callout')
          if (style === 'title') {
            titleItem(String(a.text || ''), P.raw || [0, 0], sRef, t, end, a, 8 * u)
            return
          }
          if (style === 'place') {
            const rot = Number(a.rotate) || 0
            const arrow = a.arrow !== false
            const dy = Number(a.dy) || 42 * u
            const plate = art && a.plate !== false && (a.plate || !arrow)
              ? `background:#213836f5;color:#fff4d9;font:700 ${(Number(a.size)||39)*u}px ${SANS};text-shadow:none;letter-spacing:.05em;padding:${8*u}px ${20*u}px;border-radius:${6*u}px;border-left:${6*u}px solid #f2b858;box-shadow:0 ${4*u}px ${7*u}px #2c211c45;`
              : ''
            const html = `<div class="ms-abs ms-place" style="${plate}left:0;top:${dy}px;transform:translateX(-50%) rotate(${rot}deg);white-space:nowrap">${esc(a.text || '')}</div>` +
              (arrow ? `<svg class="ms-abs" style="overflow:visible" width="1" height="1"><path d="M${-10 * u},${dy - 2}L${-3 * u},${6 * u}" stroke="#fbf3dc" stroke-width="${2.5 * u}" stroke-linecap="round"/><path d="M${-9 * u},${12 * u}L${-3 * u},${6 * u}L${4 * u},${11 * u}" fill="none" stroke="#fbf3dc" stroke-width="${2.5 * u}" stroke-linecap="round"/></svg>` : '')
            const it = item(html, Object.assign(P, { sRef }), t, end, a)
            gsap.set(it.inner, { opacity: 0, y: 14 })
            tl.to(it.inner, { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out', immediateRender: false }, t)
            popOut(it, end)
            sfx('pop', t, -14)
            return
          }
          // callout：白色粗体逐字弹出（略向右下斜）+ 手绘弯箭头指过去；sub 黄字在下面
          const len = Array.from(String(a.text || '')).length
          const tw = len * 56 * u
          // 目标点在画面右半边：字放到左边（别出框）；上半边太靠上：字放到下面
          const v0 = cam.viewAt(Math.max(t, cam.plan[i].at + (cam.plan[i].flyDur || 0)))
          const sx = P.screen ? P.screen[0] : W / 2 + ((P.raw || [0, 0])[0] - v0.x) * v0.s
          const sy = P.screen ? P.screen[1] : H / 2 + ((P.raw || [0, 0])[1] - v0.y) * v0.s
          const left = a.dx !== undefined ? Number(a.dx) < 0 : sx > W * 0.55
          const below = a.dy !== undefined ? Number(a.dy) > 0 : sy < H * 0.2
          const dx = a.dx !== undefined ? Number(a.dx) : left ? -70 * u : 70 * u
          const dy = a.dy !== undefined ? Number(a.dy) : below ? 120 * u : -190 * u
          const rot = a.rotate !== undefined ? Number(a.rotate) || 0 : left ? -7 : 7
          const tip = [0, below ? 10 * u : -10 * u]
          const from = [dx + (left ? -8 : 8) * u, dy + (below ? -6 : 72) * u]
          const ar = handArrow(from, tip, { bend: left ? -0.25 : 0.25, head: 16 * u, width: 5 * u })
          // 字块左边缘：右边放 = 箭头起点稍左；左边放 = 右边缘对着箭头起点（也别超出画面）
          let bx = left ? dx - tw * 0.85 : dx - tw * 0.15
          bx = clamp(sx + bx, 24 * u, W - tw - 24 * u) - sx
          const html = `<div class="ms-abs" style="left:${bx}px;top:${dy}px;transform:rotate(${rot}deg);transform-origin:${left ? '100%' : '0'} 50%;white-space:nowrap">${letters(a.text || '', 'ms-callout')}` +
            (a.sub ? `<div class="ms-sub-wrap" style="margin:4px 0 0 ${tw * 0.35}px">${letters(a.sub, 'ms-sub')}</div>` : '') + `</div>` +
            `<svg class="ms-abs" style="overflow:visible" width="1" height="1"><path class="ms-ar" d="${ar.d}" fill="none" stroke="${ar.color}" stroke-width="${ar.width}" stroke-linecap="round" style="filter:drop-shadow(0 2px 2px rgba(0,0,0,.45))"/><path class="ms-arh" d="${ar.head}" fill="none" stroke="${ar.color}" stroke-width="${ar.width}" stroke-linecap="round" stroke-linejoin="round"/></svg>`
          const it = item(html, Object.assign(P, { sRef }), t, end, a)
          tl.set(it.inner, { opacity: 1, scale: 1 }, t)
          gsap.set(it.inner, { opacity: 0 })
          const main = it.inner.querySelector('.ms-callout')
          const spans = main.querySelectorAll('span')
          gsap.set(spans, { opacity: 0, scale: 0 })
          tl.to(spans, { opacity: 1, scale: 1, duration: 0.14, ease: 'back.out(3)', stagger: 0.035, immediateRender: false }, t)
          const arT = t + Math.min(0.5, spans.length * 0.035)
          const arP = it.inner.querySelector('.ms-ar')
          const arH = it.inner.querySelector('.ms-arh')
          gsap.set(arP, { attr: { 'stroke-dasharray': 600, 'stroke-dashoffset': 600 } })
          gsap.set(arH, { opacity: 0 })
          tl.to(arP, { attr: { 'stroke-dashoffset': 0 }, duration: 0.3, ease: 'power1.out', immediateRender: false }, arT).to(arH, { opacity: 1, duration: 0.05, immediateRender: false }, arT + 0.25)
          sfx('swipe-text', t, -9)
          if (a.sub) {
            const subT = Number(a.subAt) > 0 ? Number(a.subAt) : arT + 0.35
            const subSpans = it.inner.querySelectorAll('.ms-sub span')
            gsap.set(subSpans, { opacity: 0, scale: 0 })
            tl.to(subSpans, { opacity: 1, scale: 1, duration: 0.14, ease: 'back.out(3)', stagger: 0.035, immediateRender: false }, subT)
            sfx('pop', subT, -12)
          }
          popOut(it, end)
        },
        year(a, t, end, sRef, fb) {
          const P = placeOf(a.pos, fb)
          const it = item(`<div class="ms-abs ms-year" style="left:0;top:0;transform:translate(-50%,-50%);white-space:nowrap;font-size:${(Number(a.size) || 190) * u}px">${esc(a.text || '')}</div>`, Object.assign(P, { sRef }), t, end, a)
          gsap.set(it.inner, { opacity: 0, scale: 0.82 })
          tl.to(it.inner, { opacity: 1, scale: 1, duration: 0.35, ease: 'power3.out', immediateRender: false }, t)
          popOut(it, end)
          sfx('impact', t, -14)
        },
        stat(a, t, end, sRef, fb) {
          const P = placeOf(a.pos || a.target, fb)
          const icon = a.icon === false ? '' : a.icon || 'coin'
          const isz = 110 * u
          // 太长（「100万：900万」+「欧洲人：阿尔及利亚人」）会出画：先把单位换到第二行，还宽就整体缩小
          const wOf = (s, px) => [...String(s || '')].reduce((n, ch) => n + (/[\u2E80-\uFFFF]/.test(ch) ? 1 : 0.62), 0) * px
          const vW = wOf(a.value ?? '', 130 * u) + (icon ? isz + 10 * u : 0)
          const uW = wOf(a.unit, 64 * u)
          const maxW = W * 0.9
          const wrap = vW + uW + 10 * u > maxW
          const k = Math.min(1, maxW / Math.max(1, wrap ? Math.max(vW, uW) : vW + uW + 10 * u))
          const html = `<div class="ms-abs" style="left:0;top:0;transform:translate(-50%,-50%)${k < 1 ? ` scale(${k.toFixed(3)})` : ''};display:flex;align-items:center;justify-content:center;gap:${10 * u}px ${10 * u}px;white-space:nowrap${wrap ? `;flex-wrap:wrap;width:${Math.ceil(Math.max(vW, uW) + 4)}px` : ''}">` +
            `<span class="ms-stat-v">${esc(a.value ?? '')}</span>` +
            (icon ? `<span class="ms-coin" style="display:inline-block;width:${isz}px;height:${isz}px;perspective:400px"><span class="ms-coin-in" style="display:block;width:100%;height:100%;transform-style:preserve-3d">${iconSvg(icon, { text: a.coinText }).replace('width="100" height="100"', `width="${isz}" height="${isz}"`)}</span></span>` : '') +
            (a.unit ? letters(a.unit, 'ms-stat-u') : '') + `</div>`
          const it = item(html, Object.assign(P, { sRef }), t, end, a)
          tl.set(it.inner, { opacity: 1, scale: 1 }, t)
          gsap.set(it.inner, { opacity: 0 })
          const coin = it.inner.querySelector('.ms-coin')
          const coinIn = it.inner.querySelector('.ms-coin-in')
          const v = it.inner.querySelector('.ms-stat-v')
          if (coin) {
            gsap.set(coin, { scale: 0 })
            tl.to(coin, { scale: 1, duration: 0.3, ease: 'back.out(2.5)', immediateRender: false }, t)
            const spin = Math.max(1, Math.ceil((Math.min(end, t + 30) - t) / 1.1))
            tl.fromTo(coinIn, { rotationY: 0 }, { rotationY: 360 * spin, duration: 1.1 * spin, ease: 'none', immediateRender: false }, t)
            sfx('coin', t, -8)
          }
          gsap.set(v, { scale: 0, opacity: 0 })
          tl.to(v, { scale: 1, opacity: 1, duration: 0.28, ease: 'back.out(3)', immediateRender: false }, t + (coin ? 0.25 : 0))
          sfx('pop', t + 0.25, -10)
          if (a.unit) {
            typeIn(it.inner, t + 0.5, 0.05)
            sfx('type', t + 0.5, -16)
          }
          popOut(it, end)
        },
        note(a, t, end, sRef, fb) {
          const P = placeOf(a.pos || a.target, fb)
          const rot = a.rotate !== undefined ? Number(a.rotate) : -3
          const it = item(`<div class="ms-abs ms-note" style="left:0;top:0;transform:translate(-50%,-100%) rotate(${rot}deg);font-size:${(Number(a.size) || 40) * u}px;width:max-content;max-width:${W * 0.6}px">${esc(a.text || '')}<i style="position:absolute;left:50%;top:-10px;width:20px;height:20px;margin-left:-10px;border-radius:50%;background:#c8242b;box-shadow:0 2px 3px rgba(0,0,0,.4)"></i></div>`, Object.assign(P, { sRef }), t, end, a)
          initHidden(it)
          popIn(it, t)
          popOut(it, end)
          sfx('page', t, -10)
        },
        pointer(a, t, end, sRef, fb) {
          const pts = (Array.isArray(a.points) ? a.points : [a.pos]).filter(isLL).map(raw)
          if (!pts.length) pts.push(fb.slice())
          const dir = (a.dir !== undefined ? Number(a.dir) : 20) * RAD
          const L = 110 * u
          const svg = `<svg class="ms-abs" style="overflow:visible" width="1" height="1"><g transform="rotate(${(dir / RAD).toFixed(1)})"><path d="M${-L},${-11 * u} L${-30 * u},${-11 * u} L${-30 * u},${-28 * u} L0,0 L${-30 * u},${28 * u} L${-30 * u},${11 * u} L${-L},${11 * u}Z" fill="#ffffff" stroke="rgba(0,0,0,.25)" stroke-width="2" style="filter:drop-shadow(0 4px 4px rgba(0,0,0,.45))"/></g></svg>`
          const dur = Number(a.dur) || Math.max(0.6, (Math.min(end, t + 4) - t) * 0.7)
          const it = item(svg, { raw: pts[0].slice(), sRef, moving: (tt) => U.alongAt(pts.length > 1 ? pts : [pts[0], pts[0]], clamp((tt - t - 0.3) / dur, 0, 1)) }, t, end, a)
          const ox = -Math.cos(dir) * W * 0.7
          const oy = -Math.sin(dir) * W * 0.7
          gsap.set(it.inner, { x: ox, y: oy, opacity: 1 })
          tl.to(it.inner, { x: 0, y: 0, duration: 0.32, ease: 'power3.out', immediateRender: false }, t)
          if (Number.isFinite(end)) tl.to(it.inner, { x: ox, y: oy, duration: 0.3, ease: 'power2.in', immediateRender: false }, end - 0.3)
          sfx('swipe', t, -12)
        },
        line(a, t, end, sRef, fb) {
          const pts = (Array.isArray(a.points) ? a.points : []).filter(isLL)
          if (pts.length < 2) throw new Error('line 要 points（至少两个 [经, 纬]）')
          const rp = U.smooth(pts.map(raw), 6)
          const dur = Number(a.dur) || 0.6
          const L = { raw: rp, sRef, width: (Number(a.width) || 4) * u, color: a.color || '#8fd8ff', dash: Boolean(a.dash), st: { k: 0, vis: 1 }, tr: { k: new Track(0), vis: new Track(0) } }
          L.tr.k.to(t, dur, 1, 'inout')
          L.tr.vis.to(t, 0, 1)
          if (Number.isFinite(end)) L.tr.vis.to(end - 0.25, 0.3, 0)
          lines.push(L)
          if (a.id) byAct.set(String(a.id), (byAct.get(String(a.id)) || []).concat([{ track: L }]))
          if (a.label) {
            const at = isLL(a.labelAt) ? raw(a.labelAt) : rp[Math.floor(rp.length * 0.4)]
            const it = item(`<div class="ms-abs" style="left:${(Number(a.labelDx) || 18) * u}px;top:${(Number(a.labelDy) || -30) * u}px;transform:rotate(${Number(a.labelRotate) || -8}deg);white-space:nowrap">${letters(a.label, 'ms-line-label')}</div>`, { raw: at, sRef }, t, end, a)
            tl.set(it.inner, { opacity: 1, scale: 1 }, t)
            gsap.set(it.inner, { opacity: 0 })
            typeIn(it.inner, t + dur * 0.5, 0.04)
            popOut(it, end)
          }
          sfx('light-sweep', t, -14)
        },
        advance(a, t, end, sRef) {
          const pts = (Array.isArray(a.points) ? a.points : []).filter(isLL)
          if (pts.length < 2) throw new Error('advance 要 points（至少两个 [经, 纬]）')
          const A = { raw: U.smooth(pts.map(raw), 8), sRef, width: (Number(a.width) || 38) * u, color: color(a.color, 0), st: { k: 0, vis: 1 }, tr: { k: new Track(0), vis: new Track(0) } }
          const dur = Number(a.dur) || 1.2
          A.tr.k.to(t, dur, 1, 'inout')
          A.tr.vis.to(t, 0, 1)
          if (Number.isFinite(end)) A.tr.vis.to(end - 0.25, 0.3, 0)
          advances.push(A)
          if (a.id) byAct.set(String(a.id), (byAct.get(String(a.id)) || []).concat([{ track: A }]))
          sfx('whoosh', t + dur * 0.5, -12)
        },
        route(a, t, end, sRef, fb) {
          let pts
          if (Array.isArray(a.points) && a.points.filter(isLL).length >= 2) pts = U.smooth(a.points.filter(isLL).map(raw), 6)
          else if (isLL(a.from) && isLL(a.to)) pts = U.arcPts(raw(a.from), raw(a.to), a.bend !== undefined ? Number(a.bend) : 0.18)
          else throw new Error('route 要 points 或 from / to')
          const dur = Number(a.dur) || Math.max(1.2, (Math.min(end, t + 6) - t) * 0.85)
          const n = clamp(Number(a.count) || 1, 1, 8)
          const icon = a.icon || 'ship'
          const sz = (Number(a.size) || (art ? (n === 1 ? 193 : 142) : 92)) * u
          const gap = Number(a.gap) || 0.05
          for (let k = 0; k < n; k++) {
            const lag = k * gap
            const side = art ? (k - (n - 1) / 2) * sz * Math.min(.68, 2.5 / n) : (k % 2 ? 1 : -1) * Math.ceil(k / 2) * sz * .14
            const prog = (tt) => clamp(EASE.inout(clamp((tt - t) / dur, 0, 1)) * (1 + lag) - lag, 0, 1)
            const it = item(`<div class="ms-abs ms-bob" style="left:${-sz / 2}px;top:${-sz * 0.8 + side}px;width:${sz}px;height:${sz}px">${iconSvg(icon, { flag: a.flag }).replace('width="100" height="100"', `width="${sz}" height="${sz}"`)}</div>`, {
              raw: pts[0].slice(), sRef, bob: !art || icon === 'ship' || icon === 'boat', moving: (tt) => U.alongAt(pts, prog(tt)), flip: (tt) => U.alongDir(pts, prog(tt))[0] < 0
            }, t, end, a)
            initHidden(it)
            popIn(it, t + k * 0.08)
            popOut(it, end)
          }
          if (a.trail) {
            const L = { raw: pts, sRef, width: 4 * u, color: a.trailColor || 'rgba(255,255,255,.85)', dash: true, st: { k: 0, vis: 1 }, tr: { k: new Track(0), vis: new Track(0) } }
            L.tr.k.to(t, dur, 1, 'inout')
            L.tr.vis.to(t, 0, 1)
            if (Number.isFinite(end)) L.tr.vis.to(end - 0.25, 0.3, 0)
            lines.push(L)
          }
          sfx('pop', t, -12)
          sfx('whoosh-soft', t + dur * 0.4, -16)
        },
        follow(a, t, end, sRef) {
          const pts = (Array.isArray(a.points) ? a.points : []).filter(isLL)
          if (pts.length < 2) throw new Error('follow 要 points')
          const rp = U.smooth(pts.map(raw), 6)
          const icons = Array.isArray(a.icons) && a.icons.length ? a.icons : [a.icon || 'crate']
          const n = clamp(Number(a.count) || 5, 1, 16)
          const total = Number(a.dur) || Math.max(2, (Math.min(end, t + 8) - t) * 0.9)
          const travel = Number(a.travel) || total * 0.6
          const gap = n > 1 ? (total - travel) / (n - 1) : 0
          const sz = (Number(a.size) || (art ? 98 : 64)) * u
          for (let k = 0; k < n; k++) {
            const t0 = t + k * gap
            const it = item(`<div class="ms-abs ms-bob" style="left:${-sz / 2}px;top:${-sz * 0.6}px;width:${sz}px;height:${sz}px">${iconSvg(icons[k % icons.length]).replace('width="100" height="100"', `width="${sz}" height="${sz}"`)}</div>`, {
              raw: rp[0].slice(), sRef, bob: true, moving: (tt) => U.alongAt(rp, clamp((tt - t0) / travel, 0, 1))
            }, t0, Math.min(end, a.pile ? end : t0 + travel + 0.3), a)
            initHidden(it)
            popIn(it, t0)
            if (!a.pile) tl.to(it.inner, { opacity: 0, scale: 0.5, duration: 0.25, immediateRender: false }, t0 + travel)
            else popOut(it, end)
            if (k < 6) sfx('pop', t0, -18)
          }
        },
        icon(a, t, end, sRef, fb) {
          const P = placeOf(a.pos || a.target, fb)
          const sz = (Number(a.size) || iconSize(a.icon)) * u
          const center = a.anchor === 'center' || (!/^flag-|^sign$|^tag$|^town$|^house$|^castle$|^tent$|^tree$|^factory$|^person$|^soldier$/.test(String(a.icon || '')) && a.anchor !== 'bottom')
          const box = (name, extra) => `<div class="ms-abs ${extra || ''}" style="left:${-sz / 2}px;top:${center ? -sz / 2 : -sz * 0.94}px;width:${sz}px;height:${sz}px">${iconSvg(name, { text: extra === 'ms-swap' ? a.swap.text : a.text, flag: a.flag, fill: a.fill }).replace('width="100" height="100"', `width="${sz}" height="${sz}"`)}</div>`
          const swap = a.swap && typeof a.swap === 'object'
          const it = item(box(a.icon || 'crate') + (swap ? box(a.swap.icon || a.icon || 'crate', 'ms-swap') : ''), Object.assign(P, { sRef }), t, end, a)
          const enter = a.enter || 'pop'
          if (enter === 'drop') {
            gsap.set(it.inner, { y: -H * 0.6, opacity: 1, scale: 1 })
            tl.to(it.inner, { y: 0, duration: 0.6, ease: 'bounce.out', immediateRender: false }, t)
            sfx('thud', t + 0.3, -10)
          } else if (enter === 'fly') {
            const from = a.from === 'left' ? [-W, 0] : a.from === 'top' ? [0, -H] : [W, 0]
            gsap.set(it.inner, { x: from[0], y: from[1], opacity: 1, scale: 1, filter: 'blur(8px)' })
            tl.to(it.inner, { x: 0, y: 0, filter: 'blur(0px)', duration: 0.38, ease: 'power3.out', immediateRender: false }, t)
            sfx('whoosh', t + 0.2, -10)
          } else {
            initHidden(it)
            popIn(it, t)
            sfx('pop', t, -10)
          }
          if (swap) {
            const sw = it.inner.querySelector('.ms-swap')
            gsap.set(sw, { opacity: 0 })
            const ts = Number(a.swap.at) > 0 ? Number(a.swap.at) : t + 1.5
            const first = it.inner.firstElementChild
            tl.to(first, { opacity: 0, duration: 0.08, immediateRender: false }, ts).fromTo(sw, { opacity: 0, scale: 1.25 }, { opacity: 1, scale: 1, duration: 0.25, ease: 'back.out(3)', immediateRender: false }, ts)
            sfx('stamp', ts, -8)
          }
          popOut(it, end)
        },
        drop(a, t, end, sRef, fb) {
          const P = placeOf(a.pos || a.target, fb)
          const n = clamp(Number(a.count) || 6, 1, 24)
          const sz = (Number(a.size) || (art ? 120 : 90)) * u
          const spread = (Number(a.spread) || 90) * u
          let html = ''
          const offs = []
          for (let k = 0; k < n; k++) {
            const ang = rnd() * Math.PI * 2
            const r = Math.sqrt(rnd()) * spread
            const ox = Math.cos(ang) * r
            const oy = Math.sin(ang) * r * 0.45 - Math.floor(k / 5) * sz * 0.18
            offs.push([ox, oy])
            html += `<div class="ms-abs ms-drop" style="left:${ox - sz / 2}px;top:${oy - sz * 0.8}px;width:${sz}px;height:${sz}px;transform:rotate(${((rnd() - 0.5) * 24).toFixed(1)}deg)">${iconSvg(a.icon || 'money', { text: a.text }).replace('width="100" height="100"', `width="${sz}" height="${sz}"`)}</div>`
          }
          const it = item(html, Object.assign(P, { sRef }), t, end, a)
          tl.set(it.inner, { opacity: 1, scale: 1 }, t)
          gsap.set(it.inner, { opacity: 0 })
          const els = it.inner.querySelectorAll('.ms-drop')
          gsap.set(els, { y: -H * 0.55, opacity: 0 })
          const per = Number(a.stagger) || 0.11
          els.forEach((e, k) => tl.to(e, { y: 0, opacity: 1, duration: 0.5, ease: 'bounce.out', immediateRender: false }, t + k * per))
          sfx(a.icon === 'money' || !a.icon ? 'cash' : 'thud', t + 0.25, -9)
          for (let k = 1; k < Math.min(n, 4); k++) sfx('thud', t + k * per + 0.25, -18)
          popOut(it, end)
        },
        scatter(a, t, end, sRef) {
          const r = regionOf(a)
          const n = clamp(Number(a.count) || 14, 1, 160)
          const sz = (Number(a.size) || 46) * u
          const feat = G.mainPart(r.feature)
          const b = U.bboxLL(U.polysOf(feat.geometry))
          const pts = []
          let tries = 0
          while (pts.length < n && tries < n * 60) {
            tries++
            const ll = [lerp(b[0], b[2], rnd()), lerp(b[1], b[3], rnd())]
            if (d3.geoContains(feat, ll)) pts.push(raw(ll))
          }
          const A = r.labelRaw
          const icons = Array.isArray(a.icons) && a.icons.length ? a.icons : [a.icon || 'person']
          let html = ''
          pts.forEach((p, k) => {
            const x = (p[0] - A[0]) * sRef
            const y = (p[1] - A[1]) * sRef
            html += `<div class="ms-abs ms-sc" style="left:${(x - sz / 2).toFixed(1)}px;top:${(y - sz * 0.85).toFixed(1)}px;width:${sz}px;height:${sz}px">${iconSvg(icons[k % icons.length]).replace('width="100" height="100"', `width="${sz}" height="${sz}"`)}</div>`
          })
          const it = item(html, { raw: A.slice(), sRef }, t, end, a)
          tl.set(it.inner, { opacity: 1, scale: 1 }, t)
          gsap.set(it.inner, { opacity: 0 })
          const els = it.inner.querySelectorAll('.ms-sc')
          gsap.set(els, { scale: 0, opacity: 0, transformOrigin: '50% 85%' })
          const dur = Number(a.dur) || clamp(n * 0.03, 0.5, 2)
          tl.to(els, { scale: 1, opacity: 1, duration: 0.2, ease: 'back.out(3)', stagger: { each: dur / n, from: 'random' }, immediateRender: false }, t)
          for (let k = 0; k < Math.min(6, Math.ceil(dur / 0.18)); k++) sfx('pop', t + k * 0.18, -17)
          popOut(it, end)
        },
        burst(a, t, end, sRef, fb) {
          const P = placeOf(a.pos || a.target, fb)
          const R = (Number(a.size) || 130) * u
          let arrows = ''
          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * 360
            arrows += `<g class="ms-ray" transform="rotate(${ang})"><path d="M${R * 0.45},0 L${R * 0.95},0 M${R * 0.8},${-R * 0.12} L${R * 0.98},0 L${R * 0.8},${R * 0.12}" stroke="#fff" stroke-width="${7 * u}" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>`
          }
          const iz = R * 1.1
          const html = `<div class="ms-abs" style="left:${-R * 1.1}px;top:${-R * 1.1}px;width:${R * 2.2}px;height:${R * 2.2}px;border-radius:50%;background:radial-gradient(circle,rgba(150,200,255,.0) 40%,rgba(150,200,255,.55) 58%,rgba(120,180,255,0) 72%)"></div>` +
            `<svg class="ms-abs ms-rays" style="overflow:visible" width="1" height="1">${arrows}</svg>` +
            (a.icon ? `<div class="ms-abs ms-bc" style="left:${-iz / 2}px;top:${-iz / 2}px;width:${iz}px;height:${iz}px">${iconSvg(a.icon).replace('width="100" height="100"', `width="${iz}" height="${iz}"`)}</div>` : '')
          const it = item(html, Object.assign(P, { sRef }), t, end, a)
          initHidden(it)
          popIn(it, t)
          const rays = it.inner.querySelector('.ms-rays')
          tl.fromTo(rays, { scale: 0.6, opacity: 0 }, { scale: 1.25, opacity: 1, duration: 0.6, ease: 'power2.out', repeat: Math.max(0, Math.min(12, Math.floor((Math.min(end, t + 8) - t) / 0.6) - 1)), immediateRender: false }, t)
          sfx('whoosh-up', t, -12)
          popOut(it, end)
        },
        figure(a, t, end, sRef, fb) {
          const P = placeOf(a.pos || a.target, fb)
          const size = (Number(a.size) || (art ? 246 : 180)) * u
          const k = size / 170
          const html = `<div class="ms-abs ms-fig" style="left:${-60 * k}px;top:${-166 * k}px;width:${120 * k}px;height:${170 * k}px;transform-origin:50% 100%">${figureSvg({ hat: a.hat, hatColor: a.hatColor, coat: color(a.coat, 1), sash: a.sash ? color(a.sash, 0) : '', skin: a.skin, face: a.face, collar: a.collar, glasses: a.glasses }).replace('width="120" height="170"', `width="${120 * k}" height="${170 * k}"`)}</div>` +
            (a.name ? `<div class="ms-abs ms-name" style="left:0;top:${10 * u}px;transform:translateX(-50%);font-size:${30 * u}px">${esc(a.name)}</div>` : '')
          const moveTr = new Track(P.raw ? P.raw[0] : 0)
          const moveTrY = new Track(P.raw ? P.raw[1] : 0)
          const hop = new Track(0)
          const it = item(html, Object.assign(P, { sRef, bob: 'fig', moving: P.raw ? (tt) => [moveTr.at(tt), moveTrY.at(tt)] : null, hop }), t, end, a)
          const enter = a.enter || 'pop'
          if (enter === 'drop') {
            gsap.set(it.inner, { y: -H * 0.5, opacity: 1, scale: 1 })
            tl.to(it.inner, { y: 0, duration: 0.55, ease: 'bounce.out', immediateRender: false }, t)
          } else if (enter === 'slide') {
            gsap.set(it.inner, { x: a.from === 'right' ? W : -W, opacity: 1, scale: 1 })
            tl.to(it.inner, { x: 0, duration: 0.4, ease: 'power3.out', immediateRender: false }, t)
          } else {
            initHidden(it)
            popIn(it, t, 'back.out(2.6)')
          }
          sfx('pop', t, -9)
          popOut(it, end)
          const list = figures.get(String(a.id || '')) || []
          list.push({ it, t, end, moveTr, moveTrY, hop })
          if (a.id) figures.set(String(a.id), list)
        },
        face(a, t) {
          const f = (figures.get(String(a.id || '')) || []).filter((x) => x.t <= t + 0.01).pop()
          if (!f) throw new Error(`没有 id 为「${a.id}」的人物（先 figure）`)
          const want = a.face || 'neutral'
          const faces = f.it.inner.querySelectorAll('.ms-face')
          faces.forEach((g) => tl.set(g, { attr: { opacity: g.classList.contains(`ms-face-${want}`) ? 1 : 0 } }, t))
          const fig = f.it.inner.querySelector('.ms-fig')
          tl.fromTo(fig, { scaleY: 1, scaleX: 1 }, { scaleY: 1.1, scaleX: 0.94, duration: 0.1, yoyo: true, repeat: 1, ease: 'sine.out', immediateRender: false }, t)
          if (want === 'shock') sfx('hit', t, -12)
          else if (want === 'happy') sfx('ding', t, -16)
        },
        move(a, t) {
          const f = (figures.get(String(a.id || '')) || []).filter((x) => x.t <= t + 0.01).pop()
          if (!f) throw new Error(`没有 id 为「${a.id}」的人物（先 figure）`)
          const to = isLL(a.to) ? raw(a.to) : typeof a.to === 'string' && regions.get(a.to) ? regions.get(a.to).labelRaw : null
          if (!to) throw new Error('move 要 to（[经, 纬] 或板块 id）')
          const dur = Number(a.dur) || 0.6
          f.moveTr.to(t, dur, to[0], 'inout')
          f.moveTrY.to(t, dur, to[1], 'inout')
          f.hop.to(t, dur / 2, 1, 'out').to(t + dur / 2, dur / 2, 0, 'in')
          sfx('jump', t, -14)
        },
        portrait(a, t, end) {
          const src = a.image ? (MG.asset && MG.asset(a.image)) || a.image : ''
          if (!src) throw new Error('portrait 要 image（素材名或地址）')
          const h = clamp(Number(a.height) || 0.48, 0.2, 0.9) * H
          const left = a.side !== 'right'
          const html = `<div class="ms-abs ms-portrait" style="${left ? 'left:0' : 'right:0'};top:0;height:${h}px;transform:translateX(${left ? '-6%' : '6%'})"><img src="${esc(src)}" style="height:100%">` +
            (a.name ? `<div class="ms-name" style="position:absolute;${left ? 'left:12%' : 'right:12%'};bottom:6%;font-size:${32 * u}px">${esc(a.name)}</div>` : '') + `</div>`
          const it = item(html, { screen: [left ? 0 : W, H * (Number(a.y) || 0.92) - h], sRef: 1, mode: 'screen', side: left ? 'left' : 'right' }, t, end, a)
          it.inner.style.width = W + 'px'
          if (!left) it.inner.style.left = -W + 'px'
          const off = left ? -W * 0.6 : W * 0.6
          gsap.set(it.inner, { x: off, opacity: 1, filter: 'blur(10px)' })
          tl.to(it.inner, { x: 0, filter: 'blur(0px)', duration: 0.34, ease: 'power3.out', immediateRender: false }, t)
          if (Number.isFinite(end)) tl.to(it.inner, { x: off, filter: 'blur(10px)', duration: 0.3, ease: 'power2.in', immediateRender: false }, end - 0.3)
          sfx('whip', t + 0.1, -9)
        },
        photo(a, t, end, sRef, fb) {
          const src = a.image ? (MG.asset && MG.asset(a.image)) || a.image : ''
          if (!src) throw new Error('photo 要 image（素材名或地址）')
          const P = placeOf(a.pos || a.target, fb)
          const w = (Number(a.w) || 340) * u
          const rot = a.rotate !== undefined ? Number(a.rotate) : -4
          const it = item(`<div class="ms-abs ms-photo" style="left:0;top:0;transform:translate(-50%,-100%) rotate(${rot}deg)"><img src="${esc(src)}" style="width:${w}px;height:${w * (Number(a.ratio) || 0.75)}px">${a.caption ? `<b style="font-size:${30 * u}px">${esc(a.caption)}</b>` : ''}<i style="position:absolute;left:50%;top:-10px;width:22px;height:22px;margin-left:-11px;border-radius:50%;background:#c8242b;box-shadow:0 2px 3px rgba(0,0,0,.4)"></i></div>`, Object.assign(P, { sRef }), t, end, a)
          gsap.set(it.inner, { scale: 0, opacity: 0, rotation: -14 })
          tl.to(it.inner, { scale: 1, opacity: 1, rotation: 0, duration: 0.42, ease: 'back.out(2)', immediateRender: false }, t)
          sfx('shutter', t, -12)
          popOut(it, end)
        },
        clear(a, t) {
          for (const id of Array.isArray(a.ids) ? a.ids : [a.ids]) {
            for (const x of byAct.get(String(id)) || []) {
              if (x.track) x.track.tr.vis.to(t, 0.3, 0)
              else {
                x.t1 = Math.min(x.t1, t + 0.3)
                popOut(x, t)
              }
            }
          }
        }
      }

      // 整屏插图 / 章节卡：从下面推上来；出去时往前冲散，露出下一镜的地图。这一镜的动作放在插图里面（跟着插图一起进出）
      const scenes = []
      const sceneItems = new Map()
      shots.forEach((sh, i) => {
        if (!sh.scene) return
        const sc = sh.scene
        const t0 = sh.at
        const nx = nextMove(i)
        const t1 = nx ? nx.at : D + 1
        const el = document.createElement('div')
        el.className = 'ms-layer'
        el.style.cssText += 'display:none;overflow:hidden'
        const src = sc.image ? (MG.asset && MG.asset(sc.image)) || sc.image : ''
        const big = (Number(sc.size) || 96) * u
        el.innerHTML = (src
          ? `<img class="ms-kb" src="${esc(src)}" style="position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover">`
          : `<div class="ms-kb" style="position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,#f3e7c9 0%,#e2cfa2 60%,#c9b07c 100%)"></div>`) +
          `<div style="position:absolute;inset:0;background:radial-gradient(ellipse 75% 70% at 50% 45%,transparent 55%,rgba(0,0,0,.45) 100%)"></div>` +
          (sc.text ? `<div style="position:absolute;left:8%;right:8%;top:${src ? 12 : 30}%;text-align:center;font:800 ${big}px ${SERIF};color:${src ? '#fff' : '#3a2a14'};text-shadow:${src ? '0 6px 20px rgba(0,0,0,.6)' : '0 2px 0 rgba(255,255,255,.4)'};line-height:1.2">${esc(sc.text)}` +
            (sc.sub ? `<div style="margin-top:${big * 0.35}px;font:600 ${46 * u}px ${SANS};color:${src ? '#ffe9b0' : '#6a4f28'};text-shadow:${src ? '0 3px 10px rgba(0,0,0,.6)' : 'none'}">${esc(sc.sub)}</div>` : '') + `</div>` : '')
        const inner = document.createElement('div')
        inner.className = 'ms-layer'
        el.appendChild(inner)
        layers.scene.appendChild(el)
        scenes.push({ el, t0, t1 })
        sceneItems.set(i, inner)
        const kb = el.querySelector('.ms-kb')
        gsap.set(el, { yPercent: 100, filter: 'blur(14px)', opacity: 1, scale: 1 })
        tl.to(el, { yPercent: 0, filter: 'blur(0px)', duration: 0.36, ease: 'power3.out', immediateRender: false }, t0)
        tl.fromTo(kb, { scale: 1 }, { scale: 1.08, duration: Math.max(0.5, t1 - t0), ease: 'none', immediateRender: false }, t0)
        if (nx) tl.to(el, { scale: 1.35, opacity: 0, filter: 'blur(18px)', duration: 0.4, ease: 'power2.in', immediateRender: false }, t1 - 0.05)
        sfx('whoosh-up', t0 + 0.15, -10)
        if (nx) sfx('whoosh', t1 + 0.15, -12)
      })

      // ── 建动作 ──
      // 大年份、大数字同一时间只留一个：新的出来，旧的就收掉（几句话同一个镜头时，「1948」「1960」会叠在一起）
      const atOf = (a, sh, j) => (Number.isFinite(Number(a.at)) && a.at !== null && a.at !== '' ? Number(a.at) : sh.at + 0.5 + j * 0.6)
      const SOLO = { year: [], stat: [] }
      shots.forEach((sh) => (Array.isArray(sh.acts) ? sh.acts : []).forEach((a, j) => a && SOLO[a.do] && !a.keep && SOLO[a.do].push(atOf(a, sh, j))))
      for (const k in SOLO) SOLO[k].sort((x, y) => x - y)
      shots.forEach((sh, i) => {
        itemParent = sceneItems.get(ownerOf(i)) || layers.items
        const acts = Array.isArray(sh.acts) ? sh.acts : []
        acts.forEach((a0, j) => {
          if (!a0 || typeof a0 !== 'object') return
          const a = Object.assign({}, a0, { __src: a0 })
          const t = atOf(a, sh, j)
          a.at = t
          let end = endOf(a, i)
          if (SOLO[a.do] && !a.keep) {
            const nx = SOLO[a.do].find((x) => x > t + 0.05)
            if (nx !== undefined && nx < end) end = nx
          }
          // 设计尺寸按「镜头到位那一刻」的缩放算（飞行中途出现的元素，到位时正好是写的大小）
          const arrive = cam.plan[i].at + (cam.plan[i].flyDur || 0)
          const sRef = sAt(Math.max(t, arrive))
          try {
            if (ACTS[a.do]) ACTS[a.do](a, t, end, sRef, shotTarget(i), i, sh)
            else note(`第 ${i + 1} 镜：没有「${a.do}」这种动作`)
          } catch (e) {
            note(`第 ${i + 1} 镜的「${a.do}」没做成：${e.message}`)
          }
        })
      })

      // ── 字块避让：大数字 / 年份 / 纸条不出画、不压字幕那一行、不和同时在画面上的别的字叠在一起 ──
      // 镜头表是定的：每个字块出来那一刻（和出来后 3 秒）在屏幕上的位置都能先算出来，挪动量是常数，逐帧确定
      // story.avoid = false 关掉（位置完全照写的来）
      // 量好的字块和几个工具函数留给后面的「国名避让」用（国名画在地图画布上，要等板块状态那一套建好才能算）
      let avoidCtx = null
      if (story.avoid !== false) {
        const MOVABLE = new Set(['stat', 'year', 'note'])
        // 挪的是前三种 + 没带箭头的标注 / 高亮标题；带箭头的标注、道具、棋子人当障碍（它们指着 / 站在某个点上，不挪）
        const canMove = (it) => MOVABLE.has(it.kind) || ((it.kind === 'label' || it.kind === 'highlight') && !it.inner.querySelector('svg'))
        // line：河流 / 铁路的黄色斜体标签也当障碍（2026-11-19 塞内加尔：大年份「1854」压在「塞内加尔河」上）
        const TEXTY = new Set(['stat', 'year', 'note', 'label', 'highlight', 'icon', 'figure', 'line', ...(art ? ['route', 'follow'] : [])])
        const uiBox = ui.getBoundingClientRect()
        const solid = items.filter((it) => TEXTY.has(it.kind) && it.el.parentElement === layers.items)
        for (const it of solid) {
          // 量这一块字在缩放 1、锚点在原点时的外框（只量 HTML 字块，不量箭头 svg）
          const prevT = it.inner.style.transform
          it.el.style.display = ''
          it.el.style.transform = 'translate(0px,0px)'
          it.inner.style.transform = 'none'
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
          for (const c of it.inner.children) {
            if (c.tagName.toLowerCase() === 'svg') continue
            const r = c.getBoundingClientRect()
            if (!r.width || !r.height) continue
            x0 = Math.min(x0, r.left - uiBox.left)
            y0 = Math.min(y0, r.top - uiBox.top)
            x1 = Math.max(x1, r.right - uiBox.left)
            y1 = Math.max(y1, r.bottom - uiBox.top)
          }
          it.inner.style.transform = prevT
          it.el.style.display = 'none'
          it.box = Number.isFinite(x0) ? [x0, y0, x1, y1] : null
          it.nudge = [0, 0]
        }
        const anchorAt = (it, t) => {
          if (it.screen) return [it.screen[0], it.screen[1], 1]
          const v = cam.viewAt(t)
          const R = it.moving ? it.moving(t) : it.raw
          return [W / 2 + (R[0] - v.x) * v.s, H / 2 + (R[1] - v.y) * v.s, v.s / it.sRef]
        }
        const rectAt = (it, t, extra) => {
          const [x, y, k] = anchorAt(it, t)
          const n = extra || it.nudge
          return [x + it.box[0] * k + n[0], y + it.box[1] * k + n[1], x + it.box[2] * k + n[0], y + it.box[3] * k + n[1]]
        }
        const shown = (it, t) => it.t0 <= t + 0.1 && it.t1 > t
        const inter = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]))
        const area = (a) => Math.max(1, (a[2] - a[0]) * (a[3] - a[1]))
        const M = 18 * u
        // 字幕那一行（竖屏 66% / 横屏 84% 高度）上下留一点
        const band = cam.portrait ? [H * 0.6, H * 0.74] : [H * 0.79, H * 0.91]
        const done = []
        const movers = solid.filter((it) => it.box && canMove(it)).sort((a, b) => a.t0 - b.t0)
        for (const it of movers) {
          const tA = Math.min(it.t0 + 0.6, it.t1 - 0.1)
          const tB = Math.min(it.t1 - 0.3, tA + 3)
          const others = solid.filter((o) => o !== it && o.box && (!canMove(o) || done.includes(o)))
          // 大年份 / 大数字常常一直挂到这一镜结束：后面才出来的棋子人、道具也要躲（只看开头 3 秒会被后来的人压住）
          const ts = new Set([tA, tB])
          for (const o of others) if (o.t0 + 0.35 > tA && o.t0 + 0.35 < it.t1 - 0.1) ts.add(o.t0 + 0.35)
          let times = [...ts].sort((a, b) => a - b)
          if (times.length > 8) times = times.filter((_, k) => k % Math.ceil(times.length / 8) === 0 || k === times.length - 1)
          const bad = (n) => {
            let cost = 0
            for (const t of times) {
              const r = rectAt(it, t, n)
              // 出画（2026-11-18 加纳那集：大年份为了躲棋子人被挤出右边一半，出画比压一点东西难看得多，权重加到 5）
              cost += (Math.max(0, M - r[0]) + Math.max(0, r[2] - (W - M)) + Math.max(0, M - r[1]) + Math.max(0, r[3] - (H - M))) * 5
              // 压字幕
              const ov = Math.max(0, Math.min(r[3], band[1]) - Math.max(r[1], band[0]))
              cost += ov * 1.5
              // 挪到字幕下面不如挪到上面（画面下沿离主体远，竖屏下面还有平台的按钮）
              if (n[1] > 0 && r[1] > band[1]) cost += 120 * u
              // 和别的字重叠
              for (const o of others) if (shown(o, t)) cost += Math.sqrt(inter(r, rectAt(o, t))) * 2
            }
            return cost
          }
          const base = bad([0, 0])
          if (base < 2) {
            done.push(it)
            continue
          }
          // 试几种挪法：上下左右按字块大小分几档，选代价最小的；同样干净时挪得少的优先
          const r0 = rectAt(it, tA, [0, 0])
          const h = r0[3] - r0[1]
          const w = r0[2] - r0[0]
          let best = [0, 0]
          let bestCost = base
          for (const fy of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, -2.9, 3.4, -3.4, -3.9])
            for (const fx of [0, 0.4, -0.4, 0.8, -0.8]) {
              const n = [fx * w, fy * (h + M)]
              const c = bad(n) + (Math.abs(n[0]) + Math.abs(n[1])) * 0.02
              if (c < bestCost - 0.5) {
                bestCost = c
                best = n
              }
            }
          // 竖着整个挪到字幕行上面（字块落在字幕行里、上下挪都不够的时候）
          const up = [0, Math.min(0, band[0] - M - r0[3])]
          const cu = bad(up) + Math.abs(up[1]) * 0.02
          if (cu < bestCost - 0.5) best = up
          it.nudge = best
          done.push(it)
        }
        avoidCtx = { solid: solid.filter((o) => o.box), rectAt, shown, inter, band, M }
      }

      // ── 转场：倒带 / 闪白 / 思维泡泡 / 整屏插图；镜头飞行的气流声 ──
      const fxDiv = (css) => {
        const d = document.createElement('div')
        d.className = 'ms-layer'
        d.style.cssText += css
        layers.fx.appendChild(d)
        return d
      }
      const vign = fxDiv('background:radial-gradient(ellipse 70% 62% at 50% 45%,transparent 45%,rgba(4,10,12,.92) 100%);opacity:0')
      const softVign = fxDiv('background:radial-gradient(ellipse 80% 70% at 50% 45%,transparent 60%,rgba(20,24,20,.28) 100%)')
      const flashEl = fxDiv('background:#fffdf6;opacity:0')
      const rwIcon = fxDiv(`display:none`)
      rwIcon.innerHTML = `<svg style="position:absolute;left:50%;top:${(cam.portrait ? 0.4 : 0.45) * 100}%;transform:translate(-50%,-50%);overflow:visible" width="${360 * u}" height="${130 * u}" viewBox="0 0 360 130">${[0, 1, 2].map((k) => `<path class="ms-rw" d="M${110 + k * 100},10 L${20 + k * 100},65 L${110 + k * 100},120Z" fill="#f4fbff" opacity=".95" style="filter:drop-shadow(0 0 12px rgba(160,220,255,.9))"/>`).join('')}</svg>`
      const rewinds = []
      cam.plan.forEach((p, i) => {
        if (!i) return
        const sh = shots[i]
        if (p.rewind) {
          const dur = p.flyDur || 1.2
          fxTr.rewind.to(p.at, 0.15, 1, 'out').to(p.at + dur - 0.1, 0.3, 0, 'inout')
          rewinds.push([p.at, p.at + dur + 0.1])
          sfx('rewind', p.at, -6)
        } else if (p.ease === 'dive') sfx('zoom', p.at + p.flyDur * 0.7, -10)
        else if (p.flyDur > 0.45) sfx('whoosh-soft', p.at + p.flyDur * 0.5, -15)
        if (sh.trans === 'flash') {
          fxTr.flash.to(p.at, 0, 1).to(p.at, 0.45, 0, 'out')
          sfx('shutter', p.at, -8)
        }
      })

      // 思维泡泡：上一个画面（照原样再画一遍）连同云朵形的遮罩一起缩到画面上方，新画面在下面
      const bubbles = []
      let bub = null
      shots.forEach((sh, i) => {
        if (sh.trans !== 'bubble' || i === 0) return
        const b = sh.bubble || {}
        const nx = nextMove(i)
        bubbles.push({
          t0: sh.at, end: nx ? nx.at : Infinity, mem: cam.viewAt(sh.at - 0.02),
          x: clamp(Number(b.x ?? 0.5), 0.1, 0.9) * W, y: clamp(Number(b.y ?? (cam.portrait ? 0.24 : 0.3)), 0.1, 0.9) * H, w: clamp(Number(b.w ?? (cam.portrait ? 0.72 : 0.42)), 0.25, 0.95) * W,
          to: isScreen(b.to) ? [b.to.x * W, b.to.y * H] : null
        })
        sfx('bubble', sh.at + 0.35, -8)
        sfx('pop', sh.at + 0.6, -14)
      })
      if (bubbles.length) {
        const cloud = (() => {
          // 云朵：椭圆一圈 11 个鼓包（单位宽 1，高 0.69）
          let d = ''
          const n = 11
          const pts = []
          for (let k = 0; k <= 220; k++) {
            const a = (k / 220) * Math.PI * 2
            const bump = Math.pow(Math.abs(Math.sin((a * n) / 2)), 0.55)
            const r = 1 + 0.075 * bump
            pts.push([Math.cos(a) * 0.46 * r, Math.sin(a) * 0.32 * r])
          }
          pts.forEach((p, k) => (d += `${k ? 'L' : 'M'}${p[0].toFixed(4)},${p[1].toFixed(4)}`))
          return d + 'Z'
        })()
        const wrap = document.createElement('div')
        wrap.className = 'ms-layer'
        wrap.style.cssText += 'display:none;transform-origin:0 0'
        const bc = document.createElement('canvas')
        bc.width = W
        bc.height = H
        bc.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;clip-path:url(#ms-cloud)`
        wrap.innerHTML = `<svg style="position:absolute;left:0;top:0;overflow:visible" width="${W}" height="${H}"><defs><clipPath id="ms-cloud" clipPathUnits="userSpaceOnUse"><path class="ms-cp" d="${cloud}"/></clipPath></defs></svg>`
        wrap.appendChild(bc)
        const outline = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        outline.setAttribute('width', W)
        outline.setAttribute('height', H)
        outline.style.cssText = 'position:absolute;left:0;top:0;overflow:visible'
        outline.innerHTML = `<path class="ms-co" d="${cloud}" fill="none" stroke="#ffffff" vector-effect="non-scaling-stroke" stroke-width="7" style="filter:drop-shadow(0 4px 8px rgba(0,0,0,.35))"/>`
        wrap.appendChild(outline)
        ui.insertBefore(wrap, layers.items)
        const dots = document.createElement('div')
        dots.className = 'ms-layer'
        dots.innerHTML = `<i class="ms-d1" style="position:absolute;width:${44 * u}px;height:${44 * u}px;margin:${-22 * u}px 0 0 ${-22 * u}px;border-radius:50%;background:rgba(255,255,255,.18);border:${6 * u}px solid #fff;box-sizing:border-box"></i><i class="ms-d2" style="position:absolute;width:${26 * u}px;height:${26 * u}px;margin:${-13 * u}px 0 0 ${-13 * u}px;border-radius:50%;background:rgba(255,255,255,.18);border:${5 * u}px solid #fff;box-sizing:border-box"></i>`
        ui.insertBefore(dots, layers.items)
        bub = { wrap, bc, bctx: bc.getContext('2d'), cp: wrap.querySelector('.ms-cp'), co: outline.querySelector('.ms-co'), dots, d1: dots.querySelector('.ms-d1'), d2: dots.querySelector('.ms-d2') }
      }

      // ── 音效：同一个声音 0.12 秒内不重复，任何两个声音至少隔 0.05 秒 ──
      sfxList.sort((a, b) => a.at - b.at)
      let lastAt = -1
      const lastBy = {}
      for (const s of sfxList) {
        if (s.at < 0.02 || s.at > D - 0.1) continue
        if (lastBy[s.id] !== undefined && s.at - lastBy[s.id] < 0.12) continue
        if (s.at - lastAt < 0.05) continue
        MG.sfx(s.id, { at: Math.round(s.at * 1000) / 1000, gain: clamp(s.gain, -30, 0) })
        lastAt = s.at
        lastBy[s.id] = s.at
      }

      // ── 每帧：镜头 → 板块状态 → 画地图 → 泡泡 → 叠加层 → 特效 ──
      const renderer = U.makeRenderer({ W, H, lands, rnd })
      const state = { look: 0, regions: allRegions, lines, advances, relief, sat, satTiles, southSea: w50.southSea || null }
      const updRegions = (t) => {
        for (const r of allRegions) {
          const T = r.tr
          const s = r.st
          s.vis = T.vis.at(t)
          if (s.vis <= 0.003) continue
          s.color = T.color.at(t)
          s.flash = T.flash.at(t)
          s.white = T.white.at(t)
          s.glow = T.glow.at(t)
          s.wipe = T.wipe.at(t)
          s.wipeColor = T.wipeColor.at(t)
          const lp = T.label.pair(t)
          s.label = lp[0]
          s.labelTo = lp[1] === null ? undefined : lp[1]
          s.labelMix = lp[2]
          s.labelVis = T.labelVis.at(t)
        }
        for (const L of lines) {
          L.st.k = L.tr.k.at(t)
          L.st.vis = L.tr.vis.at(t)
        }
        for (const A of advances) {
          A.st.k = A.tr.k.at(t)
          A.st.vis = A.tr.vis.at(t)
        }
        state.look = lookTr.at(t)
      }
      const easeIO = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)

      // ── 国名避让：画布上的国名（埃及、法国…）不压字幕那一行、不被道具 / 棋子人 / 大数字挡住 ──
      // 每一镜算一个挪动量（屏幕像素，这一镜里不变，逐帧确定），换镜头时缓过去；尽量还留在自己板块里。
      // 2026-11-17 DeepSeek 实测：「埃及」落在字幕行上，「法国」被雷赛布的棋子人盖住
      if (avoidCtx) {
        const { solid, rectAt, shown, inter, band, M } = avoidCtx
        const maxSize = 90 * (Math.min(W, H) / 1080)
        const shifts = new Map()
        const labelRect = (r, view, n) => {
          const text = String(r.st.labelMix > 0.5 && r.st.labelTo !== undefined ? r.st.labelTo : r.st.label || '')
          const size = clamp(r.labelK * view.s * 0.72, 0, maxSize)
          if (!text || size < 13) return null
          const lines = text.split('/')
          const w = Math.max(...lines.map((ln) => Array.from(ln).reduce((s, c) => s + (/[\u2e80-\uffff]/.test(c) ? 1 : 0.6), 0))) * size
          const h = lines.length * size * 1.05
          // 和画布上画国名同一个投影（renderer 里的 scr）
          const p = [W / 2 + (r.labelRaw[0] - view.x) * view.s, H / 2 + (r.labelRaw[1] - view.y) * view.s]
          return { rect: [p[0] - w / 2 + n[0], p[1] - h / 2 + n[1], p[0] + w / 2 + n[0], p[1] + h / 2 + n[1]], w, h, size }
        }
        cam.plan.forEach((p, i) => {
          const next = cam.plan[i + 1]
          const tA = p.at + (p.flyDur || 0) + 0.25
          // 整镜都看（句尾才出来的纸条 / 道具也算）：开头、结尾，再加这一镜里每个字块刚出来的时候（最多 7 个时刻）
          const tB = Math.max(tA, next ? next.at - 0.15 : tA + 2.5)
          const ts = new Set([tA, tB])
          for (const o of solid) if (o.t0 + 0.35 > tA && o.t0 + 0.35 < tB) ts.add(o.t0 + 0.35)
          let times = [...ts].sort((a, b) => a - b)
          if (times.length > 7) times = times.filter((_, k) => k % Math.ceil(times.length / 7) === 0 || k === times.length - 1)
          if (tB - tA <= 0.3) times = [tA]
          // 国名之间也不能叠（加纳里面套着阿散蒂，两个名字压在一起）：先排的国名当后排的障碍
          const placed = []
          for (const r of allRegions) {
            const cost = (n) => {
              let c = 0
              let seen = false
              for (const t of times) {
                updRegions(t)
                if (r.st.vis < 0.3 || (r.st.labelVis ?? 1) < 0.3) continue
                const view = cam.viewAt(t)
                const L = labelRect(r, view, n)
                if (!L) continue
                seen = true
                const R = L.rect
                for (const q of placed) {
                  if (q.r.st.vis < 0.3 || (q.r.st.labelVis ?? 1) < 0.3) continue
                  const Q = labelRect(q.r, view, q.n)
                  if (Q) c += Math.sqrt(inter(R, Q.rect)) * 2
                }
                // 压字幕那一行（最要紧）
                c += Math.max(0, Math.min(R[3], band[1]) - Math.max(R[1], band[0])) * (R[2] - R[0] > 0 ? 1 : 0) * 1.5
                // 被同时在画面上的道具 / 棋子人 / 字块挡住
                for (const o of solid) if (shown(o, t)) c += Math.sqrt(inter(R, rectAt(o, t))) * 2
                // 出画
                c += Math.max(0, M - R[0]) + Math.max(0, R[2] - (W - M)) + Math.max(0, M - R[1]) + Math.max(0, R[3] - (H - M))
                // 挪出自己的板块（国名得在它那块地上）：中心离板块外框多远
                const b = r.rawBox
                const bx0 = W / 2 + (b[0] - view.x) * view.s
                const by0 = H / 2 + (b[1] - view.y) * view.s
                const bx1 = W / 2 + (b[2] - view.x) * view.s
                const by1 = H / 2 + (b[3] - view.y) * view.s
                const cx = (R[0] + R[2]) / 2
                const cy = (R[1] + R[3]) / 2
                c += (Math.max(0, bx0 - cx) + Math.max(0, cx - bx1) + Math.max(0, by0 - cy) + Math.max(0, cy - by1)) * 0.6
              }
              return seen ? c : null
            }
            const base = cost([0, 0])
            if (base === null) continue
            if (base < 2) {
              placed.push({ r, n: [0, 0] })
              continue
            }
            // 量一下字号，按字号分档试挪法
            updRegions(tA)
            const L0 = labelRect(r, cam.viewAt(tA), [0, 0])
            if (!L0) {
              placed.push({ r, n: [0, 0] })
              continue
            }
            let best = [0, 0]
            let bestCost = base
            for (const fy of [0, -1.2, 1.2, -2.2, 2.2, -3.2, 3.2, -4.4, 4.4])
              for (const fx of [0, -0.6, 0.6, -1.2, 1.2]) {
                const n = [fx * L0.w, fy * L0.size]
                const c = cost(n)
                if (c === null) continue
                const total = c + (Math.abs(n[0]) + Math.abs(n[1])) * 0.02
                if (total < bestCost - 0.5) {
                  bestCost = total
                  best = n
                }
              }
            if (best[0] || best[1]) {
              if (!shifts.has(r.id)) shifts.set(r.id, [])
              shifts.get(r.id)[i] = best
            }
            placed.push({ r, n: best })
          }
        })
        if (shifts.size) {
          state.labelShift = (r, t) => {
            const list = shifts.get(r.id)
            if (!list) return null
            const i = cam.shotIndexAt(t)
            const cur = list[i] || [0, 0]
            const prev = i > 0 ? list[i - 1] || [0, 0] : cur
            const p = cam.plan[i]
            const k = easeIO(clamp((t - p.at) / Math.max(0.35, p.flyDur || 0.4), 0, 1))
            return [lerp(prev[0], cur[0], k), lerp(prev[1], cur[1], k)]
          }
        }
      }
      function drawBubble(t) {
        if (!bub) return
        const b = bubbles.find((x) => t >= x.t0 && t < x.end + 0.3)
        if (!b) {
          if (bub.on) {
            bub.wrap.style.display = 'none'
            bub.dots.style.display = 'none'
            bub.on = false
          }
          return
        }
        if (!bub.on) {
          bub.wrap.style.display = ''
          bub.dots.style.display = ''
          bub.on = true
        }
        const k = easeIO(clamp((t - b.t0) / 0.6, 0, 1))
        const out = Number.isFinite(b.end) ? clamp((t - b.end) / 0.25, 0, 1) : 0
        const Wc = W * 0.96
        const sw = lerp(1, b.w / Wc, k) * (1 - out)
        const cx = lerp(W / 2, b.x, k)
        const cy = lerp(H / 2, b.y, k)
        bub.wrap.style.transform = `translate(${(cx - (W / 2) * sw).toFixed(2)}px,${(cy - (H / 2) * sw).toFixed(2)}px) scale(${sw.toFixed(5)})`
        const cw = lerp(2.7 * Math.max(W, H), Wc, k)
        const tf = `translate(${W / 2},${H / 2}) scale(${cw.toFixed(2)})`
        bub.cp.setAttribute('transform', tf)
        bub.co.setAttribute('transform', tf)
        bub.co.setAttribute('stroke-width', (7 * u).toFixed(2))
        bub.co.style.opacity = String(clamp((k - 0.3) / 0.4, 0, 1))
        renderer.draw(bub.bctx, b.mem, state)
        // 下面两个小泡泡（念头冒出来的方向）
        const bh = (b.w / Wc) * Wc * 0.69
        const from = [b.x - b.w * 0.12, b.y + bh * 0.48]
        const to = b.to || [b.x - b.w * 0.2, b.y + bh * 0.95]
        const d1 = clamp((t - b.t0 - 0.55) / 0.15, 0, 1) * (1 - out)
        const d2 = clamp((t - b.t0 - 0.65) / 0.15, 0, 1) * (1 - out)
        const p1 = [lerp(from[0], to[0], 0.35), lerp(from[1], to[1], 0.35)]
        const p2 = [lerp(from[0], to[0], 0.8), lerp(from[1], to[1], 0.8)]
        bub.d1.style.transform = `translate(${p1[0]}px,${p1[1]}px) scale(${d1})`
        bub.d2.style.transform = `translate(${p2[0]}px,${p2[1]}px) scale(${d2})`
      }
      MG.onRender((t) => {
        const view = cam.viewAt(t)
        updRegions(t)
        // 国名避让只管主画面（思维泡泡里那张缩小的旧画面不挪）
        state.t = t
        renderer.draw(ctx, view, state)
        state.t = null
        drawBubble(t)
        for (const sc of scenes) {
          const on = t >= sc.t0 - 0.02 && t <= sc.t1 + 0.5
          if (on !== sc.on) {
            sc.el.style.display = on ? '' : 'none'
            sc.on = on
          }
        }
        for (const it of items) {
          const on = t >= it.t0 - 0.02 && t <= it.t1 + 0.35
          if (!on) {
            if (it.shown) {
              it.el.style.display = 'none'
              it.shown = false
            }
            continue
          }
          if (!it.shown) {
            it.el.style.display = ''
            it.shown = true
          }
          let x
          let y
          let k = 1
          if (it.screen) {
            x = it.screen[0]
            y = it.screen[1]
          } else {
            const R = it.moving ? it.moving(t) : it.raw
            x = W / 2 + (R[0] - view.x) * view.s
            y = H / 2 + (R[1] - view.y) * view.s
            k = view.s / it.sRef
          }
          if (k > 16 || k < 0.04 || x < -W * 2 || x > W * 3 || y < -H * 2 || y > H * 3) {
            it.el.style.visibility = 'hidden'
            continue
          }
          it.el.style.visibility = ''
          if (it.pose) it.pose(Math.max(0, t - it.t0))
          // 字块避让算出来的挪动量（屏幕像素，常数）
          if (it.nudge) {
            x += it.nudge[0]
            y += it.nudge[1]
          }
          let extra = ''
          if (it.hop) y -= it.hop.at(t) * 46 * u * k
          if (it.flip && it.flip(t)) extra += ' scaleX(-1)'
          if (it.bob === true) extra += ` rotate(${(Math.sin(t * 2.7 + it.t0 * 3) * 4).toFixed(2)}deg)`
          it.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${k.toFixed(4)})${extra}`
        }
        const rw = fxTr.rewind.at(t)
        canvas.style.filter = rw > 0.002 ? `saturate(${(1 - 0.65 * rw).toFixed(3)}) brightness(${(1 - 0.2 * rw).toFixed(3)}) contrast(${(1 + 0.08 * rw).toFixed(3)})` : ''
        vign.style.opacity = String(rw * 0.9)
        const inRw = rewinds.some(([a, b]) => t >= a && t <= b)
        rwIcon.style.display = inRw ? '' : 'none'
        if (inRw) rwIcon.style.opacity = String(clamp(rw * 1.4, 0, 1) * (0.82 + 0.18 * Math.sin(t * 18)))
        flashEl.style.opacity = String(fxTr.flash.at(t))
      })
      MG.add(tl)
      return { cam, regions, items }
    }

    M.create = create
    M.Track = Track
  })()
