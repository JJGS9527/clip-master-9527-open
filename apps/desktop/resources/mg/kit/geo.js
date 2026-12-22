/**
 * MGKit.geo —— 二维地图 / 平面地球（SVG）。依赖：d3、topojson-client（合并疆域还要 topojson-server）。
 *
 *   <script src="kb-mg://lib/d3/dist/d3.min.js"></script>
 *   <script src="kb-mg://lib/topojson/dist/topojson-client.min.js"></script>
 *   <script src="kb-mg://lib/topojson-server/dist/topojson-server.min.js"></script>   （要 merge 才需要）
 *   <script src="kb-mg://lib/d3-geo-projection/dist/d3-geo-projection.min.js"></script>（要 robinson / winkel3 才需要）
 *   <script src="kb-mg://lib/mg/kit/geo.js"></script>
 *
 * 数据（都在 MG.delay 里 await）：
 *   MGKit.geo.world('50m' | '110m' | '10m') → { countries, land, borders, southSea, standard }   国家要素 properties：name（英文）、zh（中文）、iso2
 *     装了 china 数据包：standard = true，countries 自动换成中国标准画法（中国含台湾 / 港澳 / 藏南 / 阿克赛钦，邻国重叠部分已裁掉），
 *       southSea = 南海诸岛十段线（和国界一起画），borders = null（国界用 countries 描边）
 *     没装：standard = false，中国 / 印度边界不是标准画法 → 国内发布只画 land（海陆轮廓），不画国界、不高亮中国和印度
 *   MGKit.geo.china()        → { provinces, outline, southSea }              需要数据包 china（mg_data 下载）
 *   MGKit.geo.chinaCities()  → 地级市要素数组                                 需要数据包 china-city
 *   MGKit.geo.history(年份)  → { year, features }                            需要数据包 history（取最近的年份）；properties：name（英文）、zh（常见政权的中文名，没有是 null）、label
 *   MGKit.geo.country('法国' | 'FR' | 'France') / province('四川') / city('成都') / polity('唐' | 'Tang Empire') → 要素（先 load 过对应数据）
 *   MGKit.geo.labelPoint(要素) → [经, 纬]  标注点（最大那块多边形的质心：美国不会被阿拉斯加拉偏）
 *   MGKit.geo.merge([要素…]) → 一个合并后的要素（几个省拼成一个朝代的大致疆域；内部边界消失）
 *   MGKit.geo.worldStandard(world, china) → 旧写法兼容（world() 已经自动处理，直接用 world.countries）
 *
 * 画图：
 *   const map = MGKit.geo.map('#map', { projection: 'mercator' | 'equalEarth' | 'naturalEarth' | 'orthographic' | 'china' | 'robinson', fit: 要素或要素数组, padding: 60, extent: [[左, 上], [右, 下]] })
 *   map.sphere(attrs) / map.graticule(10, attrs) / map.features(要素数组, attrs 或 (f) => attrs, 图层名) → <path>[]
 *   map.highlight(要素, attrs) → <path>（放在 highlight 图层，最上面）
 *   map.route([[经, 纬], …], attrs) → { el, length }（大圆航线，d3 按球面画）；map.arc(起点, 终点, { bend }) → 平面上的抛物航线
 *   map.marker([经, 纬], { r, fill, ring }) → <g>；map.label([经, 纬], '文字', { size, fill, dx, dy, anchor, halo })
 *   map.xy([经, 纬]) → [x, y] 屏幕坐标（地球背面返回 null）
 *   map.camera(tl, { rotate: [-经, -纬], scale, center }, { at, duration, ease })   镜头移动（地球转、缩放）
 *   map.zoom(tl, 1.15, { at, duration, around: [经, 纬] })                         围绕一点推近 / 拉远（镜头缓推用它）
 *   map.zoomTo(tl, 要素或要素数组, { at, duration, padding })                        镜头推到某个区域
 *   map.southSeaInset(southSea, 背景要素, { x, y, w, h })                           右下角南海诸岛小图（横版中国地图惯例）
 *   map.arrow([[经, 纬], …], { color, width, tail: 'swallow' }) → { el, grow(tl, { at, duration }) }   进军箭头（尾宽头尖，从尾巴长出来）
 *   map.follow(tl, 路线, 元素, { at, duration, rotate })                            船 / 骆驼 / 军旗沿路线走（路线 = route / arc 的返回值）
 *   map.reveal(tl, <path>, { from: [经, 纬], at, duration })                         疆域从首都向外扩散地显现
 *   map.lift(tl, <path>, { at, scale, dy, dim })                                     版图抬起（放大 + 投影，其它区域变暗）
 *   map.labels(要素数组, { key: 'short' | 'zh' | 'name', size, minArea })           一批省名 / 国名
 *   map.declutter([标签…], { hide })                                                标签防重叠（重要的放前面；镜头动时每帧重排）
 *   MGKit.geo.mainPart(要素) → 只留本土（法国去掉海外领地）；zoomTo 默认就这么框
 *   await map.raster('kb-mg://lib/mg/assets/earth/earth-day.jpg', { filter, opacity }) 卫星图 / 地形底图（重投影；filter 'grayscale(1) sepia(.7) brightness(.55)' = 暗金地形）
 * 所有 <path> 都能直接交给 GSAP 做动画（fill / opacity / strokeDashoffset…）。
 */
; (function () {
  'use strict'
  const K = (window.MGKit = window.MGKit || {})
  const d3 = () => {
    if (!window.d3) throw new Error('MGKit.geo 要先引入 d3：<script src="kb-mg://lib/d3/dist/d3.min.js"></script>')
    return window.d3
  }
  const topo = () => {
    if (!window.topojson || !window.topojson.feature) throw new Error('MGKit.geo 要先引入 topojson-client：<script src="kb-mg://lib/topojson/dist/topojson-client.min.js"></script>')
    return window.topojson
  }
  const NS = 'http://www.w3.org/2000/svg'
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag)
    for (const k in attrs || {}) if (attrs[k] !== undefined && attrs[k] !== null) n.setAttribute(k, attrs[k])
    if (parent) parent.appendChild(n)
    return n
  }
  let uid = 0

  // ── ISO 3166 数字码 → 两位字母码（world-atlas 的要素 id 是数字码），中文名用浏览器自带的 Intl.DisplayNames ──
  const N2A = {}
  '004AF,008AL,012DZ,016AS,020AD,024AO,660AI,010AQ,028AG,032AR,051AM,533AW,036AU,040AT,031AZ,044BS,048BH,050BD,052BB,112BY,056BE,084BZ,204BJ,060BM,064BT,068BO,070BA,072BW,074BV,076BR,086IO,096BN,100BG,854BF,108BI,116KH,120CM,124CA,132CV,136KY,140CF,148TD,152CL,156CN,162CX,166CC,170CO,174KM,178CG,180CD,184CK,188CR,384CI,191HR,192CU,196CY,203CZ,208DK,262DJ,212DM,214DO,218EC,818EG,222SV,226GQ,232ER,233EE,231ET,238FK,234FO,242FJ,246FI,250FR,254GF,258PF,260TF,266GA,270GM,268GE,276DE,288GH,292GI,300GR,304GL,308GD,312GP,316GU,320GT,324GN,624GW,328GY,332HT,334HM,336VA,340HN,344HK,348HU,352IS,356IN,360ID,364IR,368IQ,372IE,376IL,380IT,388JM,392JP,400JO,398KZ,404KE,296KI,408KP,410KR,414KW,417KG,418LA,428LV,422LB,426LS,430LR,434LY,438LI,440LT,442LU,446MO,807MK,450MG,454MW,458MY,462MV,466ML,470MT,584MH,474MQ,478MR,480MU,175YT,484MX,583FM,498MD,492MC,496MN,500MS,504MA,508MZ,104MM,516NA,520NR,524NP,528NL,540NC,554NZ,558NI,562NE,566NG,570NU,574NF,580MP,578NO,512OM,586PK,585PW,275PS,591PA,598PG,600PY,604PE,608PH,612PN,616PL,620PT,630PR,634QA,638RE,642RO,643RU,646RW,654SH,659KN,662LC,666PM,670VC,882WS,674SM,678ST,682SA,686SN,690SC,694SL,702SG,703SK,705SI,090SB,706SO,710ZA,239GS,724ES,144LK,729SD,740SR,744SJ,748SZ,752SE,756CH,760SY,158TW,762TJ,834TZ,764TH,626TL,768TG,772TK,776TO,780TT,788TN,792TR,795TM,796TC,798TV,800UG,804UA,784AE,826GB,840US,581UM,858UY,860UZ,548VU,862VE,704VN,092VG,850VI,876WF,732EH,887YE,894ZM,716ZW,248AX,070BA,499ME,688RS,531CW,534SX,728SS,652BL,663MF,535BQ,831GG,832JE,833IM'
    .split(',')
    .forEach((s) => (N2A[s.slice(0, 3)] = s.slice(3)))
  // 国内习惯的叫法（CLDR 的中文名偏正式，有的太长）
  const ZH_FIX = { TW: '中国台湾', HK: '中国香港', MO: '中国澳门', US: '美国', GB: '英国', KR: '韩国', KP: '朝鲜', RU: '俄罗斯', CD: '刚果（金）', CG: '刚果（布）', CZ: '捷克', MK: '北马其顿', SZ: '斯威士兰', CI: '科特迪瓦', PS: '巴勒斯坦', EH: '西撒哈拉' }
  const EN_FIX = { Kosovo: '科索沃', 'N. Cyprus': '北塞浦路斯', Somaliland: '索马里兰' }
  let displayNames = null
  try {
    displayNames = new Intl.DisplayNames(['zh-CN'], { type: 'region' })
  } catch (e) { }
  function zhName(iso2, en) {
    if (iso2 && ZH_FIX[iso2]) return ZH_FIX[iso2]
    if (iso2 && displayNames) {
      try {
        const n = displayNames.of(iso2)
        if (n && n !== iso2) return n
      } catch (e) { }
    }
    return EN_FIX[en] || en || ''
  }

  // ── 数据加载（带缓存） ──
  const cache = new Map()
  function getJson(url, missing) {
    if (!cache.has(url)) {
      cache.set(
        url,
        fetch(url).then(async (r) => {
          if (!r.ok) throw new Error(missing || `读不到 ${url}（${r.status}）`)
          return r.json()
        })
      )
    }
    return cache.get(url)
  }
  const installed = (id) => ((window.MG && MG.config && MG.config.data) || []).includes(id)

  /**
   * 环绕方向修正：d3-geo 按球面理解多边形，外环必须顺时针。DataV / 历史疆域的 GeoJSON 是逆时针（RFC 7946），
   * 直接画会变成「整个地球减去这个省」——整屏被填满。面积超过半个球就把环全部反过来。
   */
  function rewind(feature) {
    const g = feature.geometry
    if (!g || (g.type !== 'Polygon' && g.type !== 'MultiPolygon')) return feature
    const fix = (rings) => {
      const poly = { type: 'Polygon', coordinates: rings }
      return d3().geoArea(poly) > 2 * Math.PI ? rings.map((r) => r.slice().reverse()) : rings
    }
    if (g.type === 'Polygon') g.coordinates = fix(g.coordinates)
    else g.coordinates = g.coordinates.map(fix)
    return feature
  }

  const state = { world: null, china: null, cities: null, history: new Map() }
  const note = (msg) => (window.MG && MG.warn ? MG.warn(msg) : console.warn(msg))
  /** Natural Earth 原数据里边界不符合中国标准画法的：中国、台湾、香港、澳门、印度（含藏南） */
  const NEEDS_STANDARD = new Set(['156', '158', '344', '446', '356'])

  const SUFFIX = /(维吾尔自治区|壮族自治区|回族自治区|特别行政区|自治区|省|市)$/
  const shortName = (name) => String(name || '').replace(SUFFIX, '') || name

  // ── 多边形布尔运算（polygon-clipping，用到时才加载） ──
  let clipperPromise = null
  function clipper() {
    if (window.polygonClipping) return Promise.resolve(window.polygonClipping)
    if (!clipperPromise) {
      clipperPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script')
        s.src = 'kb-mg://lib/polygon-clipping/dist/polygon-clipping.umd.min.js'
        s.onload = () => (window.polygonClipping ? resolve(window.polygonClipping) : reject(new Error('polygon-clipping 没有加载上')))
        s.onerror = () => reject(new Error('polygon-clipping 加载失败'))
        document.head.appendChild(s)
      })
    }
    return clipperPromise
  }
  const polysOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [])
  /** 经度范围（跨 180° 经线的国家——俄罗斯、斐济——按整圈算） */
  function lonLatBox(f) {
    const b = d3().geoBounds(f)
    const wrap = b[0][0] > b[1][0]
    return { x0: wrap ? -180 : b[0][0], x1: wrap ? 180 : b[1][0], y0: b[0][1], y1: b[1][1] }
  }

  /**
   * 世界各国换成「中国标准画法」（要 china 数据包）：
   * - 去掉 Natural Earth 里单列的台湾（158）、香港（344）、澳门（446），中国用数据包里的标准国界（含台湾、南海诸岛、藏南、阿克赛钦）；
   * - 和标准中国重叠的邻国（印度的藏南部分等）用多边形差集裁掉——之后画国界、高亮印度，都不会再把中国领土画进去。
   */
  async function standardize(raw, c) {
    if (state.std && state.std.raw === raw && state.std.china === c) return state.std.list
    const pc = await clipper()
    const C = polysOf(c.outline.geometry)
    const cb = lonLatBox(c.outline)
    const out = []
    for (const f of raw) {
      const id = String(f.id)
      if (id === '156' || id === '158' || id === '344' || id === '446') continue
      if (!f.geometry) {
        out.push(f)
        continue
      }
      const b = lonLatBox(f)
      if (b.x1 < cb.x0 - 1 || b.x0 > cb.x1 + 1 || b.y1 < cb.y0 - 1 || b.y0 > cb.y1 + 1) {
        out.push(f)
        continue
      }
      try {
        const diff = pc.difference(polysOf(f.geometry), C)
        if (!diff.length) continue
        out.push(rewind({ type: 'Feature', id: f.id, properties: Object.assign({}, f.properties, { clipped: true }), geometry: { type: 'MultiPolygon', coordinates: diff } }))
      } catch (e) {
        note(`${f.properties.zh || f.properties.name} 和标准中国国界的裁切失败（${e.message}），这个国家按原数据画`)
        out.push(f)
      }
    }
    out.push({ type: 'Feature', id: '156', properties: { name: 'China', zh: '中国', iso2: 'CN', standard: true }, geometry: c.outline.geometry })
    state.std = { raw, china: c, list: out }
    return out
  }

  /**
   * 世界地图数据。装了 china 数据包时（默认）自动换成中国标准画法：countries 里的中国是标准国界、没有单列的台湾 / 港澳、
   * 邻国和中国重叠的部分已裁掉，另给 southSea（南海诸岛十段线，要和国界一起画）；standard = true。
   * 没装时 standard = false：Natural Earth 原数据，中国 / 印度边界不是标准画法——国内发布不要画国界线（只画 land 海陆轮廓），
   * 也不要高亮中国、印度；先征得用户同意装 china 数据包。
   */
  /**
   * 去掉绕向反了的多边形：Natural Earth 10m 陆地里有 3 个马尔代夫小岛只有 4 个点、绕向反了，
   * d3 会把它当成「整个球减去这一小块」——推近到 10m 时整屏都被填成陆地（海不见了）。面积超过半个球的单块一律丢掉。
   */
  function fixInverted(feat) {
    const d3 = window.d3
    if (!feat || !d3 || !d3.geoArea) return feat
    const fixGeom = (g) => {
      if (!g) return g
      if (g.type === 'Polygon') return d3.geoArea(g) > 2 * Math.PI ? null : g
      if (g.type === 'MultiPolygon') {
        const keep = g.coordinates.filter((p) => d3.geoArea({ type: 'Polygon', coordinates: p }) <= 2 * Math.PI)
        return keep.length === g.coordinates.length ? g : { type: 'MultiPolygon', coordinates: keep }
      }
      return g
    }
    if (feat.type === 'FeatureCollection') {
      feat.features.forEach((f) => fixInverted(f))
      return feat
    }
    if (feat.type === 'Feature') {
      const g = fixGeom(feat.geometry)
      feat.geometry = g || { type: 'MultiPolygon', coordinates: [] }
    }
    return feat
  }

  async function world(res, opts) {
    const o = Object.assign({ standard: true }, typeof res === 'object' && res ? res : opts)
    const rs = typeof res === 'string' ? res : o.res
    const r = rs === '110m' || rs === '10m' ? rs : '50m'
    const t = await getJson(`kb-mg://lib/world-atlas/countries-${r}.json`)
    const raw = topo().feature(t, t.objects.countries).features
    for (const f of raw) {
      fixInverted(f)
      f.properties = f.properties || {}
      const iso2 = N2A[String(f.id)] || null
      f.properties.iso2 = iso2
      f.properties.zh = zhName(iso2, f.properties.name)
    }
    const out = {
      countries: raw,
      raw,
      land: fixInverted(topo().feature(t, t.objects.land)),
      borders: topo().mesh(t, t.objects.countries, (a, b) => a !== b),
      southSea: null,
      standard: false,
      topology: t
    }
    if (o.standard !== false && installed('china')) {
      const c = state.china || (await china())
      out.countries = await standardize(raw, c)
      out.southSea = c.southSea
      // 原数据的国界网格里有台湾、藏南的线，标准模式下不给（国界用 countries 的描边画）
      out.borders = null
      out.standard = true
    } else if (o.standard !== false) {
      note('没装 china 数据包：世界地图里中国 / 印度的边界不是标准画法——别画国界线（只画 land 海陆轮廓）、别高亮中国和印度；要画的话先征得用户同意，用 mg_data 装 china 数据包')
    }
    state.world = out
    return out
  }

  async function china() {
    if (!installed('china')) {
      throw new Error('中国行政区划数据包没有安装：用 mg_data 下载（action=install, pack=china；下载前先征得用户同意）')
    }
    const full = await getJson('kb-mg://data/china/geojson/china_province_full.geojson')
    const whole = await getJson('kb-mg://data/china/geojson/china_province.geojson')
    const provinces = []
    let southSea = null
    for (const f of full.features) {
      const code = String(f.properties && f.properties.adcode)
      if (code.includes('JD')) {
        f.properties.zh = '南海诸岛'
        f.properties.southSea = true
        southSea = rewind(f)
      }
      else if (f.properties && f.properties.name) {
        f.properties.short = shortName(f.properties.name)
        provinces.push(rewind(f))
      }
    }
    const outline = rewind(whole.features[0])
    state.china = { provinces, outline, southSea }
    return state.china
  }

  async function chinaCities() {
    if (!installed('china-city')) throw new Error('中国地级市数据包没有安装：用 mg_data 下载（pack=china-city；下载前先征得用户同意）')
    const fc = await getJson('kb-mg://data/china-city/geojson/china_province_city_full.geojson')
    const list = fc.features.filter((f) => f.properties && f.properties.name).map((f) => {
      f.properties.short = shortName(f.properties.name)
      return rewind(f)
    })
    state.cities = list
    return list
  }

  // 历史疆域数据（historical-basemaps）里常见政权的中文名；数据本身是英文、边界是示意，重要内容请自己核对
  const HISTORY_ZH = {
    'Han Empire': '汉', 'Sui Empire': '隋', 'Tang Empire': '唐', 'Song Empire': '宋', 'Northern Song': '北宋', 'Southern Song': '南宋', 'Song Dynasty': '宋',
    'Yuan Empire': '元', 'Great Khanate': '元（大汗之国）', 'Ming Empire': '明', 'Ming Chinese Empire': '明', 'Qing Empire': '清', 'Manchu Empire': '清',
    'Mongol Empire': '蒙古帝国', Xiongnu: '匈奴', 'Tufan Empire': '吐蕃', Tibet: '吐蕃', Uyghurs: '回鹘', 'Göktürks': '突厥', 'Western Gokturk Khaganate': '西突厥',
    Koguryo: '高句丽', Silla: '新罗', Paekche: '百济', Yamato: '大和', 'Nan-Zhao': '南诏', 'Min-Yue': '闽越', 'Nan-Yue': '南越', 'Zhangzhung Kingdom': '象雄',
    Yuezhi: '月氏', Liao: '辽', 'Liao Empire': '辽', Jin: '金', 'Jin Empire': '金', 'Xi Xia': '西夏', 'Western Xia': '西夏', 'Kara-Khitai': '西辽', 'Qara Khitai': '西辽',
    Rome: '罗马', 'Roman Empire': '罗马帝国', 'Roman Republic': '罗马共和国', 'Eastern Roman Empire': '东罗马帝国', 'Byzantine Empire': '拜占庭帝国', 'Western Roman Empire': '西罗马帝国',
    'Holy Roman Empire': '神圣罗马帝国', Parthia: '安息', 'Sasanian Empire': '萨珊波斯', 'Achaemenid Empire': '波斯（阿契美尼德）', 'Umayyad Caliphate': '倭马亚王朝（白衣大食）',
    'Abbasid Caliphate': '阿拔斯王朝（黑衣大食）', 'Mauryan Empire': '孔雀王朝', 'Gupta Empire': '笈多王朝', Carthage: '迦太基', 'Ptolemaic Kingdom': '托勒密埃及',
    'Seleucid Kingdom': '塞琉古王国', 'Macedon and Hellenic League': '马其顿', 'Macedonian Empire': '马其顿帝国', Bactria: '大夏（巴克特里亚）', Scythians: '斯基泰',
    'Khanate of the Golden Horde': '金帐汗国', 'Golden Horde': '金帐汗国', 'Chagatai Khanate': '察合台汗国', Ilkhanate: '伊儿汗国', 'Mamluke Sultanate': '马穆鲁克王朝',
    'Sultanate of Delhi': '德里苏丹国', 'Khmer Empire': '高棉帝国', 'Đại Việt': '大越', Champa: '占城', 'Srivijaya Empire': '三佛齐', 'Shogun Japan (Kamakura)': '日本（镰仓幕府）',
    'Ottoman Empire': '奥斯曼帝国', 'Russian Empire': '俄罗斯帝国', 'British Empire': '大英帝国', 'Timurid Empire': '帖木儿帝国', 'Mughal Empire': '莫卧儿帝国',
    'Safavid Empire': '萨法维王朝', 'Aztec Empire': '阿兹特克帝国', 'Inca Empire': '印加帝国', Mali: '马里帝国', 'Empire of Ghana': '加纳帝国', Axum: '阿克苏姆',
    Ethiopia: '埃塞俄比亚', 'Frankish Kingdom': '法兰克王国', 'Visigothic Kingdom': '西哥特王国', Khazars: '可萨汗国', Avars: '阿瓦尔', Huns: '匈人', Hainan: '海南',
    'Kingdom of France': '法兰西王国', France: '法国', Castile: '卡斯蒂利亚', Portugal: '葡萄牙', Venice: '威尼斯', 'Papal States': '教皇国', Hungary: '匈牙利', Poland: '波兰',
    'Teutonic Knights': '条顿骑士团', Novgorod: '诺夫哥罗德', 'Seljuk Caliphate': '塞尔柱', Georgia: '格鲁吉亚', Armenia: '亚美尼亚', Korea: '朝鲜', Joseon: '朝鲜王朝',
    Japan: '日本', 'Tokugawa Shogunate': '日本（德川幕府）', 'Empire of Japan': '日本帝国', China: '中国', 'Republic of China': '中华民国', USSR: '苏联', 'Soviet Union': '苏联'
  }
  const HISTORY_YEARS = [-123000, -10000, -8000, -5000, -4000, -3000, -2000, -1500, -1000, -700, -500, -400, -323, -300, -200, -100, -1, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1279, 1300, 1400, 1492, 1500, 1530, 1600, 1650, 1700, 1715, 1783, 1800, 1815, 1878, 1880, 1900, 1914, 1920, 1930, 1938, 1945, 1960, 1994, 2000, 2010]
  async function history(year) {
    if (!installed('history')) throw new Error('历史疆域数据包没有安装：用 mg_data 下载（pack=history, years=[要的年份]；下载前先征得用户同意）')
    const want = Number(year)
    const keyOf = (v) => (v < 0 ? `bc${-v}` : String(v))
    // 年份按远近排：最近那份没下载（只下了部分年份）就退到下一份已经下好的，并提醒差了多少年
    const order = HISTORY_YEARS.slice().sort((a, b) => Math.abs(a - want) - Math.abs(b - want) || a - b)
    const y0 = order[0]
    let y = y0
    let fc = null
    for (const v of order) {
      try {
        fc = await getJson(`kb-mg://data/history/geojson/world_${keyOf(v)}.geojson`)
        y = v
        break
      } catch (e) {
        cache.delete(`kb-mg://data/history/geojson/world_${keyOf(v)}.geojson`)
      }
    }
    if (!fc) throw new Error(`历史疆域一份年份都没有下载：mg_data install pack=history years=[${y0}]`)
    if (y !== y0) note(`历史疆域 ${y0} 年这一份没有下载，用的是已下载里最近的 ${y} 年（要准确就 mg_data install pack=history years=[${y0}]）`)
    const features = fc.features.filter((f) => f.geometry).map((f) => {
      const p = (f.properties = f.properties || {})
      const name = String(p.NAME || '').trim()
      p.name = name
      p.zh = HISTORY_ZH[name] || null
      p.label = p.zh || name
      return rewind(f)
    })
    const out = { year: y, features }
    state.history.set(y, out)
    return out
  }

  function need(what, value) {
    if (!value) throw new Error(`先 await MGKit.geo.${what}() 加载数据`)
    return value
  }
  function country(q) {
    const w = need('world', state.world)
    const s = String(q).trim()
    const hit =
      w.countries.find((f) => f.properties.zh === s || f.properties.iso2 === s.toUpperCase() || f.properties.name === s || String(f.id) === s) ||
      w.countries.find((f) => (f.properties.zh || '').includes(s) || (f.properties.name || '').toLowerCase() === s.toLowerCase()) ||
      null
    if (hit) return hit
    // 标准画法里台湾、香港、澳门不是国家：按省级行政区返回
    if (w.standard && state.china) {
      const p = province(s.replace(/^中国/, ''))
      if (p) return p
    }
    return null
  }
  function province(q) {
    const c = need('china', state.china)
    const s = shortName(String(q).trim())
    return c.provinces.find((f) => f.properties.short === s || f.properties.name === q) || c.provinces.find((f) => f.properties.name.startsWith(s)) || null
  }
  function city(q) {
    const list = need('chinaCities', state.cities)
    const s = shortName(String(q).trim())
    return list.find((f) => f.properties.short === s || f.properties.name === q) || list.find((f) => f.properties.name.startsWith(s)) || null
  }
  /** 历史疆域里按名字找（英文 NAME 或中文 zh，模糊匹配）；year 不给就用最近一次 history() 加载的 */
  function polity(q, year) {
    const h = year !== undefined ? state.history.get(year) : [...state.history.values()].pop()
    if (!h) throw new Error('先 await MGKit.geo.history(年份) 加载历史疆域')
    const s = String(q).trim().toLowerCase()
    return (
      h.features.find((f) => (f.properties.zh || '') === q || f.properties.name.toLowerCase() === s) ||
      h.features.find((f) => (f.properties.zh || '').includes(q) || f.properties.name.toLowerCase().includes(s)) ||
      null
    )
  }

  /**
   * 标注点：最大那块多边形的球面质心（经纬度）。美国算上阿拉斯加、法国算上法属圭亚那时，
   * 整体质心会落在海里或别国境内；标签、标记、镜头目标都用它更稳。数据里有 center 的（省份）直接用
   */
  function labelPoint(feature) {
    const p = (feature && feature.properties) || {}
    if (Array.isArray(p.center)) return p.center
    const g = feature && feature.geometry
    if (!g) return null
    if (g.type !== 'MultiPolygon') return d3().geoCentroid(feature)
    let best = null
    let area = -1
    for (const rings of g.coordinates) {
      const poly = { type: 'Polygon', coordinates: rings }
      const a = d3().geoArea(poly)
      if (a > area) {
        area = a
        best = poly
      }
    }
    return d3().geoCentroid(best)
  }

  /**
   * 本土部分：离最大那块陆地 15° 以内的多边形（法国去掉法属圭亚那 / 留尼汪，美国去掉阿拉斯加 / 夏威夷，日本四岛都在）。
   * 镜头推近（zoomTo）默认用它，不然「推到法国」会把南美洲也框进来
   */
  function mainPart(feature, maxDeg) {
    const g = feature && feature.geometry
    if (!g || g.type !== 'MultiPolygon' || g.coordinates.length < 2) return feature
    const D = d3()
    let best = 0
    let area = -1
    const parts = g.coordinates.map((rings, i) => {
      const poly = { type: 'Polygon', coordinates: rings }
      const a = D.geoArea(poly)
      if (a > area) {
        area = a
        best = i
      }
      return { rings, c: D.geoCentroid(poly) }
    })
    const c0 = parts[best].c
    const lim = ((maxDeg || 15) * Math.PI) / 180
    const keep = parts.filter((p) => D.geoDistance(p.c, c0) <= lim).map((p) => p.rings)
    return { type: 'Feature', id: feature.id, properties: feature.properties, geometry: { type: 'MultiPolygon', coordinates: keep } }
  }

  /** 若干要素合成一个（共享的内部边界消失）。要引入 topojson-server */
  function merge(features, props) {
    const list = (Array.isArray(features) ? features : [features]).filter(Boolean)
    if (!list.length) throw new Error('MGKit.geo.merge：没有要合并的要素（名字写错了？）')
    if (!window.topojson || !window.topojson.topology) throw new Error('MGKit.geo.merge 要先引入 topojson-server：<script src="kb-mg://lib/topojson-server/dist/topojson-server.min.js"></script>')
    const t = window.topojson.topology({ a: { type: 'FeatureCollection', features: list } }, 1e5)
    const geometry = window.topojson.merge(t, t.objects.a.geometries)
    return rewind({ type: 'Feature', properties: props || {}, geometry })
  }

  /** 旧写法兼容：world() 装了 china 数据包时已经是标准画法，直接返回 countries */
  function worldStandard(w, c) {
    if (w && w.standard) return w.countries
    if (!c) throw new Error('worldStandard 要 china 数据包：先 await MGKit.geo.china()')
    note('worldStandard：world() 没有按标准画法处理（没装 china 数据包时调用了 world()？），邻国和中国重叠的部分没有裁掉')
    const cn = { type: 'Feature', id: '156', properties: { name: 'China', zh: '中国', iso2: 'CN', standard: true }, geometry: c.outline.geometry }
    return [...w.countries.filter((f) => !['156', '158', '344', '446'].includes(String(f.id))), cn]
  }

  // ── 投影 ──
  function projection(type, opts) {
    const D = d3()
    const o = opts || {}
    let p
    switch (type) {
      case 'orthographic':
        p = D.geoOrthographic().clipAngle(90).precision(0.3)
        break
      case 'equalEarth':
        p = D.geoEqualEarth()
        break
      case 'naturalEarth':
        p = D.geoNaturalEarth1()
        break
      case 'equirectangular':
        p = D.geoEquirectangular()
        break
      case 'china':
        // 国内全国地图常用的等积圆锥（双标准纬线 25°N / 47°N，中央经线 105°E）
        p = D.geoConicEqualArea().parallels([25, 47]).rotate([-105, 0])
        break
      case 'robinson':
      case 'winkel3':
        if (!D.geoRobinson) throw new Error(`投影 ${type} 要先引入 d3-geo-projection`)
        p = type === 'robinson' ? D.geoRobinson() : D.geoWinkel3()
        break
      default:
        p = D.geoMercator()
    }
    if (o.rotate) p.rotate(o.rotate)
    if (o.center && p.center) p.center(o.center)
    return p
  }

  const asCollection = (x) => {
    if (!x) return null
    if (Array.isArray(x)) return { type: 'FeatureCollection', features: x }
    return x
  }

  class GeoMap {
    constructor(target, opts) {
      const o = opts || {}
      this.svg = typeof target === 'string' ? document.querySelector(target) : target
      if (!this.svg) throw new Error('MGKit.geo.map：找不到 SVG 元素 ' + target)
      this.w = o.width || Number(this.svg.getAttribute('width')) || MG.config.width
      this.h = o.height || Number(this.svg.getAttribute('height')) || MG.config.height
      if (!this.svg.getAttribute('viewBox')) this.svg.setAttribute('viewBox', `0 0 ${this.w} ${this.h}`)
      this.type = o.projection || 'mercator'
      this.proj = projection(this.type, o)
      // 画面外的几何裁掉（推近以后大半个世界都在画面外，不裁每帧都要生成、光栅化一整张世界的路径）；
      // 自适应重采样精度放宽到 1px（省一半以上的点，肉眼看不出差别）
      this.proj.clipExtent([[-60, -60], [this.w + 60, this.h + 60]])
      if (this.proj.precision) this.proj.precision(o.precision ?? 1)
      this.padding = o.padding ?? 40
      // extent：[[左, 上], [右, 下]] 只装进画面的这一块（右边留给小图 / 信息栏）；不给就是整张图减 padding
      this.extent = o.extent || null
      if (o.fit) this.fit(o.fit, this.padding)
      else this.proj.translate([this.w / 2, this.h / 2]).scale(o.scale || (this.type === 'orthographic' ? Math.min(this.w, this.h) * 0.42 : this.w / 6.4))
      this.path = d3().geoPath(this.proj)
      this.root = el('g', { class: 'mg-map' }, this.svg)
      this.layers = {}
      this.items = []
      for (const name of ['base', 'land', 'features', 'highlight', 'routes', 'markers', 'labels']) this.layer(name)
      // 镜头补间里只改投影参数、记一笔「脏了」；真正重算所有路径放到每帧截图前做一次（MG.onRender）。
      // 预览跳着渲染时中间帧不会把几十万个坐标点重投影一遍
      this._dirty = false
      if (window.MG && MG.onRender) MG.onRender(() => this.flush())
    }
    /** 有待重算的镜头变化就马上重算（自己读路径坐标之前可以先调它） */
    flush() {
      if (this._dirty) {
        this._dirty = false
        this.refresh()
      }
      return this
    }
    layer(name) {
      if (!this.layers[name]) this.layers[name] = el('g', { class: 'mg-layer-' + name }, this.root)
      return this.layers[name]
    }
    fit(target, padding, extent) {
      const p = padding ?? this.padding
      const ex = extent || this.extent || [[p, p], [this.w - p, this.h - p]]
      this.proj.fitExtent(ex, asCollection(target))
      return this
    }
    _add(geo, attrs, layer, tag) {
      // 合规：Natural Earth 原数据里的中国（含台湾 / 港澳单列）、印度（含藏南）不能直接画
      if (geo && geo.type === 'Feature' && NEEDS_STANDARD.has(String(geo.id)) && !(geo.properties && (geo.properties.standard || geo.properties.clipped))) {
        throw new Error(`「${(geo.properties && (geo.properties.zh || geo.properties.name)) || geo.id}」的国界不是中国标准画法：没装 china 数据包时只画 world.land（海陆轮廓）、不画国界；要画国界 / 高亮，先征得用户同意用 mg_data 装 china 数据包（装好后 world() 自动换成标准画法）`)
      }
      const node = el(tag || 'path', attrs, this.layer(layer || 'features'))
      node.__geo = geo
      this.items.push({ node, kind: 'path', geo })
      node.setAttribute('d', this.path(geo) || '')
      return node
    }
    sphere(attrs) {
      return this._add({ type: 'Sphere' }, Object.assign({ fill: '#0d1b2a' }, attrs), 'base')
    }
    graticule(step, attrs) {
      const s = step || 10
      return this._add(d3().geoGraticule().step([s, s])(), Object.assign({ fill: 'none', stroke: '#ffffff', 'stroke-opacity': 0.08, 'stroke-width': 1 }, attrs), 'base')
    }
    features(list, attrs, layer) {
      return (Array.isArray(list) ? list : [list]).filter(Boolean).map((f) => this._add(f, typeof attrs === 'function' ? attrs(f) : Object.assign({}, attrs), layer || 'features'))
    }
    highlight(feature, attrs) {
      return this._add(feature, Object.assign({ fill: '#ffcf3a', stroke: '#ffffff', 'stroke-width': 1.5 }, attrs), 'highlight')
    }
    /** 大圆航线（经纬度点串）。返回 { el, length }，length 用来做描边动画 */
    route(points, attrs) {
      const geo = { type: 'LineString', coordinates: points }
      const node = this._add(geo, Object.assign({ fill: 'none', stroke: '#ffcf3a', 'stroke-width': 4, 'stroke-linecap': 'round' }, attrs), 'routes')
      return { el: node, get length() { return node.getTotalLength() } }
    }
    /** 平面上的弧形航线（起点、终点经纬度；bend 弯曲程度，正数往上拱） */
    arc(from, to, opts) {
      const o = Object.assign({ bend: 0.25 }, opts)
      const node = el('path', Object.assign({ fill: 'none', stroke: '#ffcf3a', 'stroke-width': 4, 'stroke-linecap': 'round' }, o.attrs), this.layer('routes'))
      const item = { node, kind: 'arc', from, to, bend: o.bend }
      this.items.push(item)
      this._arc(item)
      return { el: node, get length() { return node.getTotalLength() } }
    }
    _arc(item) {
      const a = this.proj(item.from)
      const b = this.proj(item.to)
      if (!a || !b) return item.node.setAttribute('d', '')
      const mx = (a[0] + b[0]) / 2
      const my = (a[1] + b[1]) / 2
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      // 垂直于连线往「上」拱（屏幕 y 变小的方向）
      let nx = dy
      let ny = -dx
      if (ny > 0) { nx = -nx; ny = -ny }
      item.node.setAttribute('d', `M${a[0]},${a[1]} Q${mx + nx * item.bend},${my + ny * item.bend} ${b[0]},${b[1]}`)
    }
    /** 经纬度 → 屏幕坐标；正交投影（地球）在背面时返回 null */
    xy(lonlat) {
      if (this.type === 'orthographic') {
        const r = this.proj.rotate()
        if (d3().geoDistance(lonlat, [-r[0], -r[1]]) > Math.PI / 2 - 0.02) return null
      }
      return this.proj(lonlat)
    }
    marker(lonlat, opts) {
      const o = Object.assign({ r: 8, fill: '#ffcf3a', stroke: '#1a1204', ring: true }, opts)
      const g = el('g', {}, this.layer('markers'))
      const ring = o.ring ? el('circle', { r: o.r * 1.8, fill: 'none', stroke: o.fill, 'stroke-width': 2, opacity: 0.8, class: 'mg-ring' }, g) : null
      const dot = el('circle', { r: o.r, fill: o.fill, stroke: o.stroke, 'stroke-width': 2.5, class: 'mg-dot' }, g)
      const item = { node: g, kind: 'point', lonlat }
      this.items.push(item)
      this._point(item)
      g.ring = ring
      g.dot = dot
      return g
    }
    label(lonlat, text, opts) {
      const o = Object.assign({ size: 30, fill: '#ffffff', weight: 800, dx: 0, dy: -18, anchor: 'middle', halo: 'rgba(0,0,0,.65)', font: '"Noto Sans SC","Microsoft YaHei",sans-serif' }, opts)
      const g = el('g', {}, this.layer('labels'))
      const t = el('text', { x: o.dx, y: o.dy, 'text-anchor': o.anchor, 'font-size': o.size, 'font-weight': o.weight, fill: o.fill, 'font-family': o.font, stroke: o.halo || 'none', 'stroke-width': o.halo ? Math.max(3, o.size * 0.16) : 0, 'paint-order': 'stroke', 'stroke-linejoin': 'round' }, g)
      t.textContent = text
      const item = { node: g, kind: 'point', lonlat }
      this.items.push(item)
      this._point(item)
      g.text = t
      g.__dy0 = o.dy
      return g
    }

    /**
     * 标签防重叠：按传入顺序（重要的放前面）逐个检查，和已放好的重叠就上下挪开；挪不开的 hide: true 时藏起来。
     * 镜头动的时候每帧重新排（标签离远了自动回到原位）。返回 this
     */
    declutter(nodes, opts) {
      const o = Object.assign({ padding: 4, step: 8, maxShift: 64, hide: false }, opts)
      const list = nodes.filter(Boolean)
      const run = () => {
        const placed = []
        for (const g of list) {
          const t = g.text
          if (!t || g.getAttribute('visibility') === 'hidden') continue
          const dy0 = g.__dy0 || 0
          let ok = false
          const tries = [0]
          for (let s = o.step; s <= o.maxShift; s += o.step) tries.push(-s, s)
          for (const s of tries) {
            t.setAttribute('y', dy0 + s)
            const b = t.getBoundingClientRect()
            const box = { l: b.left - o.padding, t: b.top - o.padding, r: b.right + o.padding, b: b.bottom + o.padding }
            if (!placed.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t)) {
              placed.push(box)
              ok = true
              break
            }
          }
          if (!ok) {
            t.setAttribute('y', dy0)
            if (o.hide) t.setAttribute('visibility', 'hidden')
          } else t.removeAttribute('visibility')
        }
      }
      this.items.push({ kind: 'fn', fn: run })
      run()
      return this
    }
    _point(item) {
      const p = this.xy(item.lonlat)
      if (!p) {
        item.node.setAttribute('visibility', 'hidden')
        return
      }
      item.node.removeAttribute('visibility')
      item.node.setAttribute('transform', `translate(${p[0].toFixed(2)},${p[1].toFixed(2)})`)
    }
    /** 投影参数变了之后重算所有图形（镜头动画里每帧调用） */
    refresh() {
      for (const it of this.items) {
        if (it.kind === 'path') it.node.setAttribute('d', this.path(it.geo) || '')
        else if (it.kind === 'arc') this._arc(it)
        else if (it.kind === 'arrow') it.node.setAttribute('d', this._arrowPath(it))
        else if (it.kind === 'raster') this._raster(it)
        else if (it.kind === 'fn') it.fn()
        else this._point(it)
      }
      return this
    }

    /**
     * 进军箭头（历史地图的粗箭头）：沿经纬度点串的平滑曲线，尾部宽、头部窄，带箭头；grow 从尾巴长到头。
     * map.arrow([[经, 纬], …], { color, width: 26, headWidth: 2.3, headLength: 46, tail: 'swallow' | 'flat', opacity })
     */
    arrow(points, opts) {
      const o = Object.assign({ color: '#d9372b', stroke: 'rgba(0,0,0,.35)', width: 26, neck: 0.55, headWidth: 2.3, headLength: 46, tail: 'swallow', opacity: 0.92, progress: 1 }, opts)
      const node = el('path', { fill: o.color, stroke: o.stroke, 'stroke-width': 1.5, 'stroke-linejoin': 'round', opacity: o.opacity, class: 'mg-arrow' }, this.layer('routes'))
      const item = { node, kind: 'arrow', points, o, p: o.progress }
      this.items.push(item)
      node.setAttribute('d', this._arrowPath(item))
      const self = this
      return {
        el: node,
        set(p) {
          item.p = p
          node.setAttribute('d', self._arrowPath(item))
          return this
        },
        grow(tl, gopts) {
          const g = Object.assign({ at: 0, duration: 1.6, ease: 'power1.inOut' }, gopts)
          item.p = 0
          node.setAttribute('d', '')
          const proxy = { k: 0 }
          tl.to(proxy, { k: 1, duration: g.duration, ease: g.ease, immediateRender: false, onUpdate: () => this.set(proxy.k) }, g.at)
          return g.at + g.duration
        }
      }
    }
    _arrowPath(it) {
      const pts = it.points.map((p) => this.xy(p)).filter(Boolean)
      if (pts.length < 2 || !(it.p > 0)) return ''
      // Catmull-Rom 加密成折线，按长度取点
      const dense = []
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i]
        const p1 = pts[i]
        const p2 = pts[i + 1]
        const p3 = pts[i + 2] || p2
        for (let s = 0; s < 16; s++) {
          const t = s / 16
          const t2 = t * t
          const t3 = t2 * t
          dense.push([
            0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
            0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
          ])
        }
      }
      dense.push(pts[pts.length - 1])
      const cum = [0]
      for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]))
      const total = cum[cum.length - 1]
      const at = (s) => {
        let i = 1
        while (i < cum.length - 1 && cum[i] < s) i++
        const a = dense[i - 1]
        const b = dense[i]
        const seg = cum[i] - cum[i - 1] || 1
        const k = Math.max(0, Math.min(1, (s - cum[i - 1]) / seg))
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        const L = Math.hypot(dx, dy) || 1
        return { x: a[0] + dx * k, y: a[1] + dy * k, tx: dx / L, ty: dy / L }
      }
      const o = it.o
      const end = total * Math.min(1, it.p)
      if (end < 2) return ''
      const headLen = Math.min(o.headLength, end * 0.55)
      const bodyEnd = Math.max(0, end - headLen)
      const w0 = o.width
      const w1 = o.width * o.neck
      const left = []
      const right = []
      const step = 5
      for (let s = 0; s <= bodyEnd + 0.01; s += step) {
        const q = at(Math.min(s, bodyEnd))
        const w = (w0 + (w1 - w0) * (bodyEnd > 0 ? Math.min(s, bodyEnd) / bodyEnd : 1)) / 2
        left.push([q.x - q.ty * w, q.y + q.tx * w])
        right.push([q.x + q.ty * w, q.y - q.tx * w])
        if (s >= bodyEnd) break
      }
      const base = at(bodyEnd)
      const tip = at(end)
      const hw = (w1 * o.headWidth) / 2
      const f = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`
      let d = `M${f(left[0])}`
      for (const p of left.slice(1)) d += ` L${f(p)}`
      d += ` L${f([base.x - base.ty * hw, base.y + base.tx * hw])} L${f([tip.x, tip.y])} L${f([base.x + base.ty * hw, base.y - base.tx * hw])}`
      for (const p of right.slice().reverse()) d += ` L${f(p)}`
      if (o.tail === 'swallow') {
        const t0 = at(0)
        d += ` L${f([t0.x + t0.tx * w0 * 0.55, t0.y + t0.ty * w0 * 0.55])}`
      }
      return d + ' Z'
    }

    /** 让一个元素（船、骆驼、军旗图标的 <g>）沿路线走：route = map.route / map.arc 的返回值；rotate 跟着路线转向 */
    follow(tl, route, node, opts) {
      const o = Object.assign({ at: 0, duration: 2, ease: 'power1.inOut', rotate: true, offset: 0 }, opts)
      const n = typeof node === 'string' ? document.querySelector(node) : node
      if (n.parentNode !== this.layer('markers')) this.layer('markers').appendChild(n)
      n.setAttribute('visibility', 'hidden')
      const path = route.el || route
      const proxy = { k: 0 }
      let cur = -1
      const upd = () => {
        if (cur < 0) return
        const L = path.getTotalLength()
        if (!L) return
        const s = L * cur
        const p = path.getPointAtLength(s)
        const q = path.getPointAtLength(Math.min(L, s + 1))
        const r = path.getPointAtLength(Math.max(0, s - 1))
        const ang = (Math.atan2(q.y - r.y, q.x - r.x) * 180) / Math.PI + o.offset
        n.removeAttribute('visibility')
        n.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})${o.rotate ? ` rotate(${ang.toFixed(1)})` : ''}`)
      }
      // 镜头动了（refresh）也要按路线的新位置重摆
      this.items.push({ kind: 'fn', fn: upd })
      tl.to(proxy, {
        k: 1,
        duration: o.duration,
        ease: o.ease,
        immediateRender: false,
        onUpdate: () => {
          cur = proxy.k
          upd()
        }
      }, o.at)
      return o.at + o.duration
    }

    /** 从某点（首都）向外扩散地显现一块疆域：node = features / highlight 返回的 <path> */
    reveal(tl, node, opts) {
      const o = Object.assign({ from: null, at: 0, duration: 1.4, ease: 'power2.out' }, opts)
      const id = 'mgrev' + ++uid
      const defs = el('defs', {}, this.svg)
      const cp = el('clipPath', { id }, defs)
      const circle = el('circle', { r: 0 }, cp)
      node.setAttribute('clip-path', `url(#${id})`)
      const geo = node.__geo
      const k = { r: 0 }
      const place = () => {
        const c = o.from ? this.xy(o.from) : this.path.centroid(geo)
        if (!c) return
        const b = this.path.bounds(geo)
        const R = Math.max(...[b[0], [b[1][0], b[0][1]], b[1], [b[0][0], b[1][1]]].map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))) + 4
        circle.setAttribute('cx', c[0].toFixed(1))
        circle.setAttribute('cy', c[1].toFixed(1))
        circle.setAttribute('r', (R * k.r).toFixed(1))
      }
      this.items.push({ kind: 'fn', fn: place })
      place()
      tl.to(k, { r: 1, duration: o.duration, ease: o.ease, immediateRender: false, onUpdate: place, onComplete: () => node.removeAttribute('clip-path') }, o.at)
      return o.at + o.duration
    }

    /** 版图「抬起来」：放大一点、上移、加投影，其它区域变暗 */
    lift(tl, node, opts) {
      const o = Object.assign({ at: 0, duration: 0.6, scale: 1.06, dy: -14, dim: 0.35, shadow: true, ease: 'power2.out' }, opts)
      const g = el('g', { class: 'mg-lift' }, this.layer('highlight'))
      if (o.shadow) {
        const id = 'mgliftsh' + ++uid
        const defs = el('defs', {}, this.svg)
        const f = el('filter', { id, x: '-20%', y: '-20%', width: '140%', height: '150%' }, defs)
        el('feDropShadow', { dx: 0, dy: 16, stdDeviation: 12, 'flood-color': '#000', 'flood-opacity': 0.55 }, f)
        g.setAttribute('filter', `url(#${id})`)
      }
      g.appendChild(node)
      const k = { v: 0 }
      const apply = () => {
        const c = this.path.centroid(node.__geo)
        const s = 1 + (o.scale - 1) * k.v
        g.setAttribute('transform', `translate(${c[0].toFixed(1)} ${(c[1] + o.dy * k.v).toFixed(1)}) scale(${s.toFixed(4)}) translate(${(-c[0]).toFixed(1)} ${(-c[1]).toFixed(1)})`)
      }
      this.items.push({ kind: 'fn', fn: apply })
      tl.to(k, { v: 1, duration: o.duration, ease: o.ease, immediateRender: false, onUpdate: apply }, o.at)
      if (o.dim !== null && o.dim < 1) tl.to([this.layers.features, this.layers.land], { opacity: o.dim, duration: o.duration, immediateRender: false }, o.at)
      return o.at + o.duration
    }

    /** 一批要素的名字标签（省名 / 国名）：key 取 properties 的哪个字段；位置优先用数据里的 center，没有就算质心 */
    labels(features, opts) {
      const o = Object.assign({ key: 'short', size: 22, fill: '#ffffff', halo: 'rgba(0,0,0,.6)', minArea: 0, dy: 0 }, opts)
      const out = []
      for (const f of features) {
        const p = f.properties || {}
        const text = p[o.key] || p.zh || p.short || p.name
        if (!text) continue
        if (o.minArea && this.path.area(f) < o.minArea) continue
        const at = Array.isArray(p.center) ? p.center : Array.isArray(p.centroid) ? p.centroid : labelPoint(f)
        out.push(this.label(at, text, { size: o.size, fill: o.fill, halo: o.halo, dy: o.dy, weight: o.weight || 700 }))
      }
      return out
    }

    /**
     * 栅格底图（卫星图 / 地形）：把等距圆柱投影的图片重投影到当前投影上，放在最底层；镜头动时自动重算。
     * await map.raster('kb-mg://lib/mg/assets/earth/earth-day.jpg', { filter: 'grayscale(1) sepia(.7) brightness(.55)' })  暗金地形
     */
    async raster(src, opts) {
      const o = Object.assign({ opacity: 1, filter: '', scale: 0.5 }, opts)
      const img = new Image()
      img.src = src
      await img.decode()
      const sc = document.createElement('canvas')
      sc.width = img.naturalWidth
      sc.height = img.naturalHeight
      const sctx = sc.getContext('2d', { willReadFrequently: true })
      sctx.drawImage(img, 0, 0)
      const srcData = sctx.getImageData(0, 0, sc.width, sc.height).data
      const fo = el('foreignObject', { x: 0, y: 0, width: this.w, height: this.h }, null)
      this.layer('base').insertBefore(fo, this.layer('base').firstChild)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(this.w * o.scale)
      canvas.height = Math.round(this.h * o.scale)
      Object.assign(canvas.style, { width: `${this.w}px`, height: `${this.h}px`, display: 'block', opacity: String(o.opacity), filter: o.filter || '' })
      fo.appendChild(canvas)
      const item = { kind: 'raster', canvas, ctx: canvas.getContext('2d'), src: srcData, sw: sc.width, sh: sc.height, scale: o.scale, key: '' }
      this.items.push(item)
      this._raster(item)
      return canvas
    }
    _raster(it) {
      const p = this.proj
      const key = JSON.stringify([p.scale(), p.translate(), p.rotate ? p.rotate() : 0, p.center ? p.center() : 0])
      if (key === it.key) return
      it.key = key
      // 墨卡托 / 等距圆柱只是缩放平移（没转动）：画面上是一次仿射变换，直接用 CSS 变换上一次画好的图，
      // 只有缩小（边上会露空）、放大太多（糊）或者平移露出空白时才重算像素——镜头推拉时每帧只要一次 CSS 赋值
      const rot0 = p.rotate ? p.rotate() : [0, 0, 0]
      const flat = (this.type === 'mercator' || this.type === 'equirectangular') && !rot0[1] && !rot0[2]
      if (flat && it.ref && it.ref.rot === rot0[0] && it.ref.center === JSON.stringify(p.center ? p.center() : 0)) {
        const k = p.scale() / it.ref.s
        const t = p.translate()
        const ex = t[0] - k * it.ref.t[0]
        const ey = t[1] - k * it.ref.t[1]
        const covers = ex <= 0.5 && ey <= 0.5 && ex + k * this.w >= this.w - 0.5 && ey + k * this.h >= this.h - 0.5
        if (k >= 0.999 && k <= 1.6 && covers) {
          it.canvas.style.transformOrigin = '0 0'
          it.canvas.style.transform = `matrix(${k.toFixed(5)},0,0,${k.toFixed(5)},${ex.toFixed(2)},${ey.toFixed(2)})`
          return
        }
      }
      it.canvas.style.transform = ''
      it.ref = { s: p.scale(), t: p.translate().slice(), rot: rot0[0], center: JSON.stringify(p.center ? p.center() : 0) }
      const W = it.canvas.width
      const H = it.canvas.height
      const out = it.ctx.createImageData(W, H)
      const d = out.data
      const s = 1 / it.scale
      const sw = it.sw
      const sh = it.sh
      const src = it.src
      const put = (i, lon, lat) => {
        if (!(lat >= -90 && lat <= 90) || !Number.isFinite(lon)) return
        let u = Math.floor(((((lon + 180) % 360) + 360) % 360) / 360 * sw)
        const v = Math.min(sh - 1, Math.max(0, Math.floor(((90 - lat) / 180) * sh)))
        if (u >= sw) u = sw - 1
        const j = (v * sw + u) * 4
        d[i] = src[j]
        d[i + 1] = src[j + 1]
        d[i + 2] = src[j + 2]
        d[i + 3] = 255
      }
      const rot = p.rotate ? p.rotate() : [0, 0, 0]
      const separable = (this.type === 'mercator' || this.type === 'equirectangular') && !rot[1] && !rot[2]
      if (separable) {
        // 墨卡托 / 等距圆柱且不倾斜：经度只和 x 有关、纬度只和 y 有关，先各算一列
        const lonAt = new Float64Array(W)
        const latAt = new Float64Array(H)
        const y0 = this.h / 2
        const x0 = this.w / 2
        for (let x = 0; x < W; x++) lonAt[x] = (p.invert([(x + 0.5) * s, y0]) || [NaN])[0]
        for (let y = 0; y < H; y++) latAt[y] = (p.invert([x0, (y + 0.5) * s]) || [0, NaN])[1]
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put((y * W + x) * 4, lonAt[x], latAt[y])
      } else {
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const ll = p.invert([(x + 0.5) * s, (y + 0.5) * s])
            if (!ll) continue
            // 正交投影（地球）背面的点反算出来是 NaN 或者跑到另一侧：用正算回去核对
            if (this.type === 'orthographic') {
              const back = p(ll)
              if (!back || Math.abs(back[0] - (x + 0.5) * s) > 1.5 * s || Math.abs(back[1] - (y + 0.5) * s) > 1.5 * s) continue
            }
            put((y * W + x) * 4, ll[0], ll[1])
          }
        }
      }
      it.ctx.putImageData(out, 0, 0)
    }
    _params() {
      const p = this.proj
      return { rotate: p.rotate ? p.rotate().slice() : null, scale: p.scale(), translate: p.translate().slice(), center: p.center ? p.center().slice() : null }
    }
    _apply(s) {
      const p = this.proj
      if (s.rotate && p.rotate) p.rotate(s.rotate)
      if (s.center && p.center) p.center(s.center)
      p.scale(s.scale)
      p.translate(s.translate)
    }
    /**
     * 镜头动画：把投影参数（rotate 地球朝向 / scale 缩放 / center 中心 / translate 平移）补间到目标值。
     * 地球转到北京：map.camera(tl, { rotate: [-116.4, -39.9] }, { at: 1, duration: 2 })
     */
    camera(tl, to, opts) {
      const o = Object.assign({ at: 0, duration: 1.5, ease: 'power2.inOut' }, opts)
      let from = null
      const target = Object.assign({}, to)
      const proxy = { k: 0 }
      tl.to(proxy, {
        k: 1,
        duration: o.duration,
        ease: o.ease,
        immediateRender: false,
        onStart: () => {
          from = this._params()
        },
        onUpdate: () => {
          if (!from) from = this._params()
          const k = proxy.k
          const lerp = (a, b) => a + (b - a) * k
          const next = {
            rotate: from.rotate && target.rotate ? [0, 1, 2].map((i) => lerp(from.rotate[i] || 0, target.rotate[i] || 0)) : from.rotate,
            center: from.center && target.center ? [lerp(from.center[0], target.center[0]), lerp(from.center[1], target.center[1])] : from.center,
            // 缩放按几何级数插值，推近拉远的速度感才均匀
            scale: target.scale ? from.scale * Math.pow(target.scale / from.scale, k) : from.scale,
            translate: target.translate ? [lerp(from.translate[0], target.translate[0]), lerp(from.translate[1], target.translate[1])] : from.translate
          }
          this._apply(next)
          this._dirty = true
        }
      }, o.at)
      return this
    }
    /**
     * 围绕画面上一点缩放（默认画面中心）：map.zoom(tl, 1.15, { at, duration, around: [经, 纬] 或 { x, y } })
     * 「镜头缓推」用它：全程都以同一点为中心，卫星底图只做 CSS 缩放、不用逐帧重算
     */
    zoom(tl, factor, opts) {
      const o = Object.assign({ at: 0, duration: 2, ease: 'sine.inOut', around: null }, opts)
      const proxy = { k: 0 }
      let from = null
      const start = () => {
        const p = this.proj
        const ex = this.extent
        const mid = ex ? [(ex[0][0] + ex[1][0]) / 2, (ex[0][1] + ex[1][1]) / 2] : [this.w / 2, this.h / 2]
        const c = o.around ? (Array.isArray(o.around) ? this.proj(o.around) : [o.around.x, o.around.y]) : mid
        from = { s: p.scale(), t: p.translate().slice(), c }
      }
      tl.to(proxy, {
        k: 1,
        duration: o.duration,
        ease: o.ease,
        immediateRender: false,
        onStart: start,
        onUpdate: () => {
          if (!from) start()
          const r = Math.pow(factor, proxy.k)
          this.proj.scale(from.s * r)
          this.proj.translate([from.c[0] + r * (from.t[0] - from.c[0]), from.c[1] + r * (from.t[1] - from.c[1])])
          this._dirty = true
        }
      }, o.at)
      return o.at + o.duration
    }
    /** 镜头推到某些要素（算出能把它们装进画面的缩放和平移，再补间过去） */
    zoomTo(tl, target0, opts) {
      const o = Object.assign({ padding: this.padding, at: 0, duration: 1.8, ease: 'power2.inOut', extent: null, whole: false }, opts)
      // 默认只框本土（海外领地不算）；whole: true 框整个要素
      const target = o.whole ? target0 : Array.isArray(target0) ? target0.map((f) => mainPart(f)) : target0 && target0.type === 'Feature' ? mainPart(target0) : target0
      const probe = projection(this.type, {})
      const cur = this._params()
      if (cur.rotate && probe.rotate) probe.rotate(cur.rotate)
      if (this.type === 'orthographic' && probe.rotate) {
        const c = d3().geoCentroid(asCollection(target))
        probe.rotate([-c[0], -c[1]])
      }
      // 地图只占画面一块（extent）时，推近也只装进这一块
      const ex = o.extent || this.extent
      const box = ex ? [[ex[0][0] + o.padding, ex[0][1] + o.padding], [ex[1][0] - o.padding, ex[1][1] - o.padding]] : [[o.padding, o.padding], [this.w - o.padding, this.h - o.padding]]
      probe.fitExtent(box, asCollection(target))
      const dest = { scale: probe.scale(), translate: probe.translate() }
      if (probe.rotate && this.type === 'orthographic') dest.rotate = probe.rotate()
      return this.camera(tl, dest, o)
    }
    /** 横版中国地图右下角的南海诸岛小图 */
    southSeaInset(southSea, background, opts) {
      const o = Object.assign({ x: this.w - 260, y: this.h - 330, w: 220, h: 290, fill: '#2b3445', stroke: '#8fa3c4', frame: '#8fa3c4', dash: '#8fa3c4' }, opts)
      const g = el('g', { class: 'mg-south-sea' }, this.layer('labels'))
      const clipId = 'mgss' + ++uid
      const defs = el('defs', {}, g)
      const cp = el('clipPath', { id: clipId }, defs)
      el('rect', { x: o.x, y: o.y, width: o.w, height: o.h }, cp)
      el('rect', { x: o.x, y: o.y, width: o.w, height: o.h, fill: 'rgba(8,12,20,.85)', stroke: o.frame, 'stroke-width': 1.5 }, g)
      const inner = el('g', { 'clip-path': `url(#${clipId})` }, g)
      const pr = d3().geoMercator().fitExtent([[o.x + 8, o.y + 8], [o.x + o.w - 8, o.y + o.h - 8]], southSea)
      const path = d3().geoPath(pr)
      for (const f of background || []) el('path', { d: path(f) || '', fill: o.fill, stroke: o.stroke, 'stroke-width': 0.8 }, inner)
      el('path', { d: path(southSea) || '', fill: o.dash, stroke: o.dash, 'stroke-width': 0.6 }, inner)
      return g
    }
  }

  K.geo = {
    world,
    china,
    chinaCities,
    history,
    country,
    province,
    city,
    polity,
    historyZh: HISTORY_ZH,
    labelPoint,
    mainPart,
    merge,
    worldStandard,
    fixInverted,
    rewind,
    projection,
    zhName,
    shortName,
    has: installed,
    map: (target, opts) => new GeoMap(target, opts),
    GeoMap
  }
})()
