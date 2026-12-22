/**
 * MGKit.travelglobe —— 地图演示 风格 3 / 4「旅游地球」：两层地图讲一个地方。
 *
 * 第一层：太空地球（globeintro.js 那颗：晨昏线、夜景、云层、大气辉光），讲国家、省 / 洲这种大地方，镜头从太空一层层推近；
 * 第二层：平面地图（卫星底图 + 国界 / 省界 / 地级市界 + 手写的路线、河流、道路、景区范围），讲市、县、镇、景点这种小地方；
 * 两层之间：镜头推进云层（云团迎面扑过来、整屏被云盖住）→ 换到另一层；回去是镜头往后退出云层。
 * 视频素材：从地图推进云层 → 整屏播放视频 → 退出云层回到地图（图片素材不穿云，直接当照片卡钉在地图上）。
 *
 * 依赖（和 globeintro 一样）：d3、topojson-client、topojson-server、gsap、kit/geo.js、kit/mapstory.js（卫星瓦片、自带卫星图、道具图标）
 *   页面：<div id="stage"></div>
 *   <script type="module">
 *     import { createTravelGlobe } from 'kb-mg://lib/mg/kit/travelglobe.js'
 *     MG.delay(createTravelGlobe({ stage: '#stage', story: MG.params.story }))
 *   </script>
 *
 * story = { accent, look: 'satellite' | 'illustrated', clouds: true, frameY, regions: [...], steps: [...] }
 *   regions：和 globeintro 一样 { id, of: ['贵州'] | ['安顺']（国家 / 省 / 地级市，地级市要 china-city 数据包）, poly, color, label, en }
 *
 * ── steps（一镜一句话，at = 开始秒数）──
 *   { at, cam, layer: 'auto' | 'globe' | 'map', level, hop, fromCut, video, trans, acts: [...] }
 *   cam：'space' | 区域 id | 国家 / 省 / 市名 | [经, 纬] | { to, span（画面横跨多少经度）, level, tilt, heading, zoom, dur }
 *   layer 不写（auto）：太空、区域或画面横跨 ≥ 4.5° → 太空地球；更小 → 平面地图。不写 cam = 接着说（同一层、同一个镜头接着慢推）。
 *   level：country 30° / province 8° / city 1.8° / county 0.8° / town 0.35° / spot 0.22°（没写 span 时按它定远近）
 *   hop：平面地图上两个地方离得远（> 4° 或 > 2.5 倍画面），自动退出云层回太空飞过去再推进；hop:false 强制平移。
 *   video：{ src: 素材名, in: 起点秒, rate, fit: 'cover' | 'contain', ll: [经, 纬] } —— 推进云层后整屏播这段视频（场景里静音，原声由工具另放）。
 *   fromCut：这一镜从别的画面直接切进来（风格 4 的地图插段开头），不做云层，镜头从近处退到位 / 从远处推到位。
 *
 * ── acts（都按 at 秒出现；默认到下一次换镜头时退场，keep: true 一直留着，until: 秒）──
 *   太空地球那一层：和 globeintro 完全一样（highlight / pin / label / photo / card / stat / title / chapter / arc / dots / icon / gallery / bars …）。
 *   平面地图那一层：
 *     pin       { pos, text, sub, color, icon（emoji：🍜 ⛰️ 🏯 💧，有了就画成圆形图标点）, stem }
 *     label     { pos | target, text, sub, style: 'tag' | 'place' | 'big' }
 *     highlight { target, color, title, en, fill }      区域填色 + 边界一笔描出来 + 名字
 *     border    { target, color }
 *     route     { points: [[经, 纬], …] | from / to（+ via）, mode: car | bus | walk | hike | train | plane | boat | bike, color, label: '45 km · 约 1 小时', bend, dur }
 *               路线一笔画出来，交通工具图标沿线走，终点亮一下，中间弹出距离 / 时间
 *     line      { points, kind: 'river' | 'road' | 'rail' | 'trail' | 'border', label, color, width, dur }   河流、道路、铁路、步道
 *     area      { points（多边形）, color, label }          景区 / 保护区 / 古镇范围（半透明 + 虚线边）
 *     dots      { points: [[经, 纬], …] | [{ pos, text }] }
 *     icon      { icon, pos, size, text }                 道具图标（mapstory 那套 + emoji）
 *     photo     { image, pos, caption, sub, w, ratio }    照片卡挂在画面上方，虚线引线连到地点
 *   card / stat / title / chapter / gallery / 信息图面板 这些和位置无关的，两层都能用（交给 globeintro 的界面层画）。
 *
 * story.mode = 'overlay'（透明底，风格 4 叠在真实素材上）：只画 story.overlay = [{ type: 'wipe', at（云最厚的那一刻）, dir: 'in' | 'out' }, { type: 'tag', at, until, text, sub, kicker, icon }]
 *
 * 地图数据：省界要 china 包，地级市界 / 地级市高亮要 china-city 包；卫星底图装了 earth-hd 更清楚（最细约 500 米一像素，县、镇一级会软，
 * 所以推得很近时底图自动柔化，细节靠路线、河流、景区范围、图标这些矢量元素）。
 */
import { createGlobeIntro } from './globeintro.js'
import { flightOptions, createCloudPass, phaseAt } from './globe-flight.js'

const DEG = Math.PI / 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const c01 = (v) => clamp(v, 0, 1)
const lerp = (a, b, k) => a + (b - a) * k
const smooth = (a, b, x) => {
  const t = c01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const easeIO = (x) => {
  const t = c01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
const easeOut = (x) => 1 - Math.pow(1 - c01(x), 3)
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const isLL = (p) => Array.isArray(p) && p.length === 2 && typeof p[0] === 'number' && typeof p[1] === 'number'
const isScreen = (p) => p && typeof p === 'object' && !Array.isArray(p) && typeof p.x === 'number' && typeof p.y === 'number'
const warn = (m) => (window.MG && MG.warn ? MG.warn(m) : console.warn(m))
const SANS = "'Noto Sans SC','Source Han Sans SC','Microsoft YaHei','PingFang SC',sans-serif"
const NAMED = {
  orange: '#ff9f2e', 橙: '#ff9f2e', red: '#ff4d4f', 红: '#ff4d4f', gold: '#ffc95c', 金: '#ffc95c', yellow: '#ffd84a', 黄: '#ffd84a', green: '#3ddc84', 绿: '#3ddc84',
  teal: '#2fd3c9', 青: '#2fd3c9', blue: '#4ea8ff', 蓝: '#4ea8ff', purple: '#a77bff', 紫: '#a77bff', pink: '#ff6fae', 粉: '#ff6fae', white: '#ffffff', 白: '#ffffff'
}
const PALETTE = ['#ffc95c', '#4ea8ff', '#3ddc84', '#ff6fae', '#a77bff', '#2fd3c9', '#ff9f2e']
const colorOf = (c, i) => (c && NAMED[c] ? NAMED[c] : /^#|^rgb/i.test(String(c || '')) ? String(c) : PALETTE[(i || 0) % PALETTE.length])

/**
 * 穿越过渡：镜头往前冲（或往后退）+ 整个画面模糊，TIN 秒到最模糊（这一刻两层交叉淡化），再 TOUT 秒变清楚；
 * 中间几缕薄云从镜头两边掠过（真实卫星云图裁出来的，半透明），不再整屏铺白。
 */
const TIN = 0.45
const TOUT = 0.5
/** 最模糊那一刻前后多久两层交叉淡化 */
const XF = 0.14
const CLOUD_TEX = 'kb-mg://lib/mg/assets/planets/earth-clouds.jpg'
/** 平面地图上跳远地方：退出云层 → 地球上飞 HOP 秒 → 再推进云层 */
const HOP = 1.8
/** 画面横跨超过这么多经度用太空地球，更小用平面地图 */
const SPAN_GLOBE = 4.5
const LEVEL_SPAN = { country: 30, 国家: 30, province: 8, state: 8, 省: 8, city: 1.8, prefecture: 1.8, 市: 1.8, county: 0.9, district: 0.9, 县: 0.9, 区: 0.9, town: 0.45, 镇: 0.45, village: 0.36, 村: 0.36, spot: 0.32, scenic: 0.32, 景点: 0.32 }
/** 比例尺取整：1 2 5 × 10ⁿ */
const niceLen = (m) => {
  const p = 10 ** Math.floor(Math.log10(m))
  const k = m / p
  return (k >= 5 ? 5 : k >= 2 ? 2 : 1) * p
}
const VEHICLE = { car: '🚗', drive: '🚗', taxi: '🚕', bus: '🚌', walk: '🚶', hike: '🥾', train: '🚄', rail: '🚄', metro: '🚇', plane: '✈️', flight: '✈️', boat: '⛴️', ship: '⛴️', ferry: '⛴️', bike: '🚲', cycle: '🚲', cable: '🚡' }
/** 平面地图上的动作（要经纬度 / 区域）；其它的交给 globeintro 的界面层 */
// 交通工具统一使用深蓝描边和高对比的车身。图形与轨迹分层，终点停稳后缩回到站点内。
function travelSign(mode) {
  const dark = '#132d46', white = '#fffaf0', glass = '#64bbd0', trim = '#f29038'
  const path = (d, fill = 'none', stroke = dark, w = 3.6) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`
  const rect = (x,y,w,h,r,fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`
  const circle = (x,y,r,fill,sw = 3.8) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${dark}" stroke-width="${sw}"/>`
  const cab = (rail,bus) => {
    const paint = rail ? white : trim
    return (rail ? path('M11 57L24 42M53 57L40 42M18 51H46') : rect(13,39,10,15,3,dark)+rect(41,39,10,15,3,dark)) +
      path(bus || rail ? 'M12 42V19Q12 8 24 8H40Q52 8 52 19V42Q52 49 44 49H20Q12 49 12 42Z' : 'M9 43V31L14 25L19 15Q20 12 25 12H39Q44 12 45 15L50 25L55 31V43Q55 47 50 47H14Q9 47 9 43Z',paint) +
      path(rail || bus ? 'M17 19Q17 15 21 15H43Q47 15 47 19V29H17Z' : 'M17 27L22 16H42L47 27Z',glass) +
      path('M23 24L28 19M32 24L35 21','none',white,2.5) +
      rect(13,32,38,3,1,rail ? trim : dark) + circle(19,39.5,3.2,white,2.2)+circle(45,39.5,3.2,white,2.2)+rect(27,39,10,3,1,dark)
  }
  let shape
  if (['plane','flight'].includes(mode)) shape=path('M29 9Q32 2 35 9L37 24L58 37V42L36 36L35 49L42 55V58L32 55L22 58V55L29 49L28 36L6 42V37L27 24Z',white)+path('M32 14V26','none',trim,3)
  else if (['boat','ship','ferry'].includes(mode)) shape=rect(28,7,8,10,1,dark)+path('M15 37V16H49V37Z',white)+rect(20,20,24,7,1,glass)+path('M7 36L32 28L57 36L47 49H17Z',trim)+path('M32 30V45M10 53Q16 57 25 52Q32 57 39 52Q47 57 54 53')
  else if (['bike','cycle'].includes(mode)) shape=circle(15,42,11,glass)+circle(49,42,11,glass)+path('M15 42L25 24H43L31 42ZM49 42L39 15H48M31 42L22 17H16','none',dark,4)
  else if (['walk','hike'].includes(mode)) shape=circle(36,10,6,trim)+path('M15 54L30 34L35 20L43 30L53 28M45 55L42 43L30 34M35 20L22 21L14 31','none',dark,6)
  else if (mode==='cable') shape=path('M5 17L59 7M32 13V22')+path('M15 24H49L54 45L45 53H19L10 45Z',trim)+rect(18,28,28,13,2,glass)+path('M32 26V42')
  else if(mode==='place')shape=path('M32 58Q13 38 13 26A19 19 0 1 1 51 26Q51 38 32 58Z',dark)+circle(32,25,8,white,0)
  else shape=cab(['train','rail','metro'].includes(mode), mode==='bus')
  return `<svg width="86%" height="86%" viewBox="0 0 64 64" stroke-linecap="round" stroke-linejoin="round">${shape}</svg>`
}

const MAP_ACTS = new Set(['pin', 'label', 'highlight', 'border', 'route', 'line', 'area', 'dots', 'icon', 'photo', 'arc'])
const GEO_ONLY = new Set(['pin', 'highlight', 'border', 'route', 'line', 'area', 'dots', 'arc'])

/** 墨卡托原始坐标（弧度，y 向下为正）——和 mapstory 的 raw() 一致（中央经线 0） */
const rawLL = (ll) => {
  const la = clamp(ll[1], -85, 85) * DEG
  return [ll[0] * DEG, -Math.log(Math.tan(Math.PI / 4 + la / 2))]
}
const unraw = (p) => [p[0] / DEG, (2 * Math.atan(Math.exp(-p[1])) - Math.PI / 2) / DEG]

const CSS = (u, accent) => `
.tg-stage{position:absolute;left:0;top:0;overflow:hidden;font-family:${SANS};color:#fff}
.tg-layer{position:absolute;left:0;top:0}
.tg-root{position:absolute;left:0;top:0;overflow:hidden;pointer-events:none;font-family:${SANS};color:#fff}
.tg-a{position:absolute;left:0;top:0;will-change:transform}
.tg-in{position:absolute;left:0;top:0}
.tg-badge{position:absolute;left:${-38 * u}px;top:${-38 * u}px;width:${76 * u}px;height:${76 * u}px;border-radius:50%;background:#fff;border:${5 * u}px solid var(--c,${accent});box-sizing:border-box;display:flex;align-items:center;justify-content:center;font-size:${40 * u}px;line-height:1;box-shadow:0 ${8 * u}px ${20 * u}px rgba(0,0,0,.45),0 0 ${18 * u}px var(--c,${accent})}
.tg-ring{position:absolute;left:${-38 * u}px;top:${-38 * u}px;width:${76 * u}px;height:${76 * u}px;border-radius:50%;border:${3 * u}px solid var(--c,${accent});box-sizing:border-box}
.tg-veh{position:absolute;left:${-32 * u}px;top:${-32 * u}px;width:${64 * u}px;height:${64 * u}px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;font-size:${36 * u}px;line-height:1;box-shadow:0 ${6 * u}px ${16 * u}px rgba(0,0,0,.5);border:${4 * u}px solid var(--c,${accent});box-sizing:border-box}
.tg-pill{position:absolute;left:0;top:0;transform:translate(-50%,-50%);white-space:nowrap;padding:${8 * u}px ${18 * u}px;border-radius:${30 * u}px;background:rgba(9,13,24,.78);border:${2 * u}px solid var(--c,${accent});font-size:${28 * u}px;font-weight:800;box-shadow:0 ${8 * u}px ${20 * u}px rgba(0,0,0,.4)}
.tg-pill small{font-size:${20 * u}px;font-weight:700;opacity:.75;margin-left:${8 * u}px}
.tg-vid{position:absolute;left:0;top:0;overflow:hidden;background:#000}
.tg-vid video{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;transform-origin:50% 50%}
.tg-vid video.bg{filter:blur(${30 * u}px) brightness(.6);transform:scale(1.15)}
.tg-vid video.fg{object-fit:contain}
.tg-lt{position:absolute;left:${54 * u}px;top:${150 * u}px;display:flex;align-items:center;gap:${16 * u}px;padding:${14 * u}px ${30 * u}px ${14 * u}px ${18 * u}px;border-radius:${50 * u}px;background:rgba(9,13,24,.72);border:${2 * u}px solid rgba(255,255,255,.22);box-shadow:0 ${12 * u}px ${30 * u}px rgba(0,0,0,.45);white-space:nowrap}
.tg-lt .ic{width:${64 * u}px;height:${64 * u}px;border-radius:50%;background:var(--c,${accent});color:#141414;display:flex;align-items:center;justify-content:center;font-size:${34 * u}px}
.tg-lt .k{font-size:${18 * u}px;font-weight:800;letter-spacing:.3em;color:var(--c,${accent})}
.tg-lt b{display:block;font-size:${44 * u}px;font-weight:900;line-height:1.1}
.tg-lt i{display:block;font-style:normal;font-size:${22 * u}px;font-weight:700;opacity:.78;letter-spacing:.08em}
.tg-photo{position:absolute;left:0;top:0;background:#fbfaf7;padding:${10 * u}px ${10 * u}px 0;border-radius:${16 * u}px;box-shadow:0 ${22 * u}px ${50 * u}px rgba(0,0,0,.55)}
.tg-photo .im{overflow:hidden;border-radius:${9 * u}px;background:#222}
.tg-photo img{display:block;width:100%;height:100%;object-fit:cover}
.tg-photo .cap{padding:${12 * u}px ${8 * u}px ${14 * u}px;color:#141414;font-size:${32 * u}px;font-weight:900;display:flex;align-items:baseline;gap:${12 * u}px}
.tg-photo .cap small{font-size:${19 * u}px;font-weight:700;color:#7a756b;letter-spacing:.14em}
.tg-photo .cap::before{content:'';flex:none;width:${8 * u}px;height:${24 * u}px;border-radius:${3 * u}px;background:var(--c,${accent});align-self:center}
`

/**
 * 真实的云：从卫星云图（白云黑底，亮度就是云的厚度）里挑几块有纹理的区域裁出来，亮度当透明度、四周羽化，
 * 背光的薄处压一点灰蓝。读不到云图就用分形噪声做（看起来也是一缕缕的，不是棉花团）。
 */
async function cloudSprites(rnd, n = 9) {
  const out = []
  const SW = 560
  const SH = 380
  const toSprite = (src, sx, sy, sw, sh) => {
    const c = document.createElement('canvas')
    c.width = SW
    c.height = SH
    const g = c.getContext('2d')
    g.imageSmoothingQuality = 'high'
    g.drawImage(src, sx, sy, sw, sh, 0, 0, SW, SH)
    const id = g.getImageData(0, 0, SW, SH)
    const d = id.data
    for (let y = 0; y < SH; y++)
      for (let x = 0; x < SW; x++) {
        const i = (y * SW + x) * 4
        const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255
        const ex = (x / SW - 0.5) * 2
        const ey = (y / SH - 0.5) * 2
        const edge = 1 - smooth(0.45, 1, Math.sqrt(ex * ex + ey * ey))
        const a = smooth(0.1, 0.78, l) * edge
        const v = 196 + 59 * smooth(0.15, 0.9, l)
        d[i] = v - 8
        d[i + 1] = v - 3
        d[i + 2] = Math.min(255, v + 4)
        d[i + 3] = Math.round(a * 255)
      }
    g.putImageData(id, 0, 0)
    return c
  }
  try {
    const img = new Image()
    img.src = CLOUD_TEX
    await img.decode()
    const iw = img.naturalWidth
    const ih = img.naturalHeight
    // 缩小一份算每块的亮度（挑「有云、但不是整块白」的地方）
    const pw = 256
    const ph = Math.round((pw * ih) / iw)
    const p = document.createElement('canvas')
    p.width = pw
    p.height = ph
    const pg = p.getContext('2d')
    pg.drawImage(img, 0, 0, pw, ph)
    const pd = pg.getImageData(0, 0, pw, ph).data
    const cw = Math.round(iw * 0.085)
    const ch = Math.round((cw * SH) / SW)
    for (let k = 0; k < 90 && out.length < n; k++) {
      const sx = Math.floor(rnd() * (iw - cw))
      const sy = Math.floor(ih * 0.12 + rnd() * (ih * 0.76 - ch))
      let sum = 0
      let sq = 0
      let cnt = 0
      for (let y = Math.floor((sy * ph) / ih); y < ((sy + ch) * ph) / ih; y++)
        for (let x = Math.floor((sx * pw) / iw); x < ((sx + cw) * pw) / iw; x++) {
          const v = pd[(y * pw + x) * 4] / 255
          sum += v
          sq += v * v
          cnt++
        }
      const m = sum / Math.max(1, cnt)
      const sd = Math.sqrt(Math.max(0, sq / Math.max(1, cnt) - m * m))
      if (m > 0.22 && m < 0.6 && sd > 0.12) out.push(toSprite(img, sx, sy, cw, ch))
    }
  } catch (e) {
    warn('云图没读到，用程序生成的云')
  }
  // 补足：分形噪声
  while (out.length < n) {
    const N = 96
    const base = Array.from({ length: (N + 1) * (N + 1) }, () => rnd())
    const noise = (x, y) => {
      const xi = Math.floor(x) % N
      const yi = Math.floor(y) % N
      const fx = x - Math.floor(x)
      const fy = y - Math.floor(y)
      const s = (q) => q * q * (3 - 2 * q)
      const at = (i, j) => base[(j % N) * (N + 1) + (i % N)]
      return lerp(lerp(at(xi, yi), at(xi + 1, yi), s(fx)), lerp(at(xi, yi + 1), at(xi + 1, yi + 1), s(fx)), s(fy))
    }
    const src = document.createElement('canvas')
    src.width = 280
    src.height = 190
    const g = src.getContext('2d')
    const id = g.createImageData(280, 190)
    const ox = rnd() * 40
    const oy = rnd() * 40
    for (let y = 0; y < 190; y++)
      for (let x = 0; x < 280; x++) {
        let v = 0
        let amp = 0.55
        let f = 0.025
        for (let o = 0; o < 5; o++) {
          v += noise(ox + x * f, oy + y * f) * amp
          amp *= 0.5
          f *= 2.1
        }
        const c = clamp((v - 0.42) * 2.6, 0, 1) * 255
        const i = (y * 280 + x) * 4
        id.data[i] = id.data[i + 1] = id.data[i + 2] = c
        id.data[i + 3] = 255
      }
    g.putImageData(id, 0, 0)
    out.push(toSprite(src, 0, 0, 280, 190))
  }
  return out
}

/**
 * 穿越的云：events = [{ peak, dir: 'in'（往前冲：云从远处迎面掠过）| 'out'（往后退：云从身边往远处缩） }]
 * 只是几缕薄云 + 一层很淡的雾（最浓 0.3），挡不住画面——接缝靠整个画面的模糊和两层交叉淡化盖住。
 * 云块往外飞时沿径向拖 3 道残影，看起来是高速穿过去的。
 */
async function makeClouds(W, H, rnd, events, opt = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const sprites = await cloudSprites(rnd)
  const haze = opt.haze ?? 0.14
  const NP = 12
  const puffs = Array.from({ length: NP }, (_, k) => {
    // 别正对着镜头中心（中心要能看到下一层），多数在画面四周
    const a = rnd() * Math.PI * 2
    return { dx: Math.cos(a), dy: Math.sin(a), rr: 0.38 + Math.sqrt(rnd()) * 0.8, z0: 0.75 + (k / NP) * 1.6 + rnd() * 0.2, size: 0.8 + rnd() * 0.7, sp: k % sprites.length, rot: (rnd() - 0.5) * 0.9, flip: rnd() < 0.5 }
  })
  const SPEED = 2.1
  const cx = W / 2
  const cy = H * (opt.cy ?? 0.46)
  const draw = (t) => {
    ctx.clearRect(0, 0, W, H)
    let any = false
    for (const e of events) {
      const t0 = e.peak - TIN
      const t1 = e.peak + TOUT
      if (t < t0 - 0.02 || t > t1 + 0.02) continue
      any = true
      const env = smooth(t0 - 0.02, t0 + 0.2, t) * (1 - smooth(t1 - 0.25, t1, t))
      // 往前冲：时间正着走；往后退：倒着走（云从身边往远处缩）
      const local = e.dir === 'out' ? t1 - t : t - t0
      const list = puffs.map((p) => ({ p, z: p.z0 - local * SPEED })).filter((o) => o.z > 0.06 && o.z < 2.6).sort((a, b) => b.z - a.z)
      for (const { p, z } of list) {
        const al = smooth(2.6, 1.7, z) * smooth(0.06, 0.45, z) * 0.46 * env
        if (al <= 0.01) continue
        // 3 道残影：沿着离开中心的方向
        for (let tap = 2; tap >= 0; tap--) {
          const zz = z + tap * 0.05 * (e.dir === 'out' ? -1 : 1)
          if (zz <= 0.05) continue
          const sc = 1 / zz
          const x = cx + p.dx * p.rr * W * 0.55 * sc
          const y = cy + p.dy * p.rr * H * 0.4 * sc
          const sw = p.size * W * 0.7 * sc
          const sh = sw * 0.68
          if (x + sw < 0 || x - sw > W || y + sh < 0 || y - sh > H) continue
          ctx.save()
          ctx.globalAlpha = al * (tap === 0 ? 1 : tap === 1 ? 0.42 : 0.2)
          ctx.translate(x, y)
          ctx.rotate(p.rot + Math.atan2(p.dy, p.dx) * 0.15)
          if (p.flip) ctx.scale(-1, 1)
          ctx.drawImage(sprites[p.sp], -sw / 2, -sh / 2, sw, sh)
          ctx.restore()
        }
      }
      // 很淡的一层雾：最模糊那一刻最浓，中间比四周淡（中间要透出画面）
      const f = haze * Math.exp(-(((t - e.peak) / 0.2) ** 2)) * env
      if (f > 0.004) {
        const gr = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.08, cx, cy, Math.max(W, H) * 0.7)
        gr.addColorStop(0, `rgba(240,245,252,${(f * 0.55).toFixed(3)})`)
        gr.addColorStop(1, `rgba(226,234,244,${f.toFixed(3)})`)
        ctx.fillStyle = gr
        ctx.fillRect(0, 0, W, H)
      }
    }
    canvas.style.display = any ? '' : 'none'
  }
  return { canvas, draw }
}

/** 穿越时整个画面怎么动：往前冲 = 放大 + 模糊 + 微微提亮；往后退 = 新画面从放大缩回来。返回 { k（0..1 模糊程度）, scale } */
function passFx(events, t) {
  let best = { k: 0, scale: 1 }
  for (const e of events) {
    if (t < e.peak - TIN || t > e.peak + TOUT) continue
    const pre = smooth(e.peak - TIN, e.peak, t)
    const post = 1 - smooth(e.peak, e.peak + TOUT, t)
    const k = t < e.peak ? pre * pre : post * post * (3 - 2 * post) * 0.98 + 0.02 * post
    // 一直 ≥ 1.0：模糊把边缘往里吃，放大一点就看不到黑边
    const scale = t < e.peak ? (e.dir === 'out' ? 1 + 0.12 * pre : 1 + 0.3 * pre * pre) : 1 + (e.dir === 'out' ? 0.2 : 0.16) * post * post
    if (k > best.k) best = { k, scale }
  }
  return best
}

// ════════════════════════════════════════════════════════════════════════
export async function createTravelGlobe(opts = {}) {
  const story = opts.story || {}
  const flight = flightOptions(story.flight)
  const approach = flight?.approach ?? TIN
  const reveal = flight?.reveal ?? TOUT
  const settle = flight ? reveal * 0.57 : 0.22
  const W = MG.config.width
  const H = MG.config.height
  const D = MG.config.duration
  const u = Math.min(W, H) / 1080
  const portrait = H > W * 1.05
  const accent = colorOf(story.accent || 'gold')
  const frameY = clamp(Number(story.frameY) || (portrait ? 0.44 : 0.46), 0.25, 0.6)
  const rnd = MG.random ? MG.random(Number(story.seed) || 23) : Math.random
  const cloudLayer = async (list, opt) => {
    const active = story.clouds === false ? [] : list
    if (flight) {
      try {
        return createCloudPass(W, H, active, flight, frameY, story.seed)
      } catch (err) {
        warn('体积云初始化失败，改用贴图云层：' + err.message)
        return makeClouds(W, H, rnd, active, { cy: frameY, haze: 0.82 })
      }
    }
    return makeClouds(W, H, rnd, active, opt)
  }
  const sfxOn = story.sfx !== false
  const sfx = (id, at, gain = -12) => {
    if (sfxOn && Number.isFinite(at) && at >= 0 && at < D) MG.sfx(id, { at: Math.round(at * 1000) / 1000, gain: clamp(gain + (Number(story.sfxGain) || 0), -30, 0) })
  }
  const stage = typeof opts.stage === 'string' ? document.querySelector(opts.stage) : opts.stage
  if (!stage) throw new Error('travelglobe：找不到舞台元素（opts.stage）')
  stage.className = 'tg-stage'
  Object.assign(stage.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' })
  const style = document.createElement('style')
  style.textContent = CSS(u, accent)
  document.head.appendChild(style)
  if (document.fonts && document.fonts.ready) await document.fonts.ready
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } })
  const layerEl = (tag, z) => {
    const e = document.createElement(tag)
    e.className = tag === 'canvas' ? 'tg-layer' : 'tg-root'
    Object.assign(e.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px', zIndex: String(z) })
    if (tag === 'canvas') {
      e.width = W
      e.height = H
    }
    stage.appendChild(e)
    return e
  }

  // ── 透明叠加层（风格 4：盖在真实素材上的云层转场、地点牌）──
  if (story.mode === 'overlay') {
    const list = Array.isArray(story.overlay) ? story.overlay : []
    const wipes = list.filter((x) => x && x.type === 'wipe' && Number.isFinite(Number(x.at))).map((x) => ({ peak: Number(x.at), dir: x.dir === 'out' ? 'out' : 'in' }))
    // 盖在真实素材上：素材那一侧的模糊由工具在时间线上挂「变焦模糊」效果做，这里只有薄云和一点点雾
    const clouds = await cloudLayer(wipes, { haze: 0.1 })
    clouds.canvas.className = 'tg-layer'
    Object.assign(clouds.canvas.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px', zIndex: '5' })
    const root = layerEl('div', 4)
    for (const w of wipes) sfx('whoosh', w.peak - 0.32, -11)
    for (const x of list) {
      if (!x || x.type !== 'tag' || !x.text) continue
      const t0 = Number(x.at) || 0
      const t1 = Number.isFinite(Number(x.until)) ? Number(x.until) : t0 + 3.5
      const col = colorOf(x.color || accent)
      const el = document.createElement('div')
      el.className = 'tg-lt'
      el.style.setProperty('--c', col)
      if (Number(x.y) > 0) el.style.top = `${clamp(Number(x.y), 0.03, 0.62) * H}px`
      el.innerHTML = `<div class="ic">${flight && (!x.icon || x.icon === '📍') ? travelSign('place') : esc(x.icon || '📍')}</div><div>${x.kicker ? `<div class="k">${esc(x.kicker)}</div>` : ''}<b>${esc(x.text)}</b>${x.sub ? `<i>${esc(x.sub)}</i>` : ''}</div>`
      el.style.opacity = '0'
      root.appendChild(el)
      tl.fromTo(el, { opacity: 0, x: -60 * u }, { opacity: 1, x: 0, duration: 0.55 }, t0)
      tl.fromTo(el.querySelector('.ic'), { scale: 0, rotation: -40 }, { scale: 1, rotation: 0, duration: 0.5, ease: 'back.out(2.4)' }, t0 + 0.15)
      tl.to(el, { opacity: 0, x: -30 * u, duration: 0.35, ease: 'power2.in' }, Math.max(t0 + 0.8, t1 - 0.35))
      sfx('swipe', t0, -12)
      sfx('pop', t0 + 0.18, -14)
    }
    stage.appendChild(clouds.canvas)
    tl.to({}, { duration: 0.01 }, Math.max(0, D - 0.01))
    MG.add(tl)
    MG.onRender((t) => clouds.draw(t))
    return { mode: 'overlay' }
  }

  // ── 完整模式：地球 + 平面地图 + 视频 + 云层 ──
  const G = window.MGKit && window.MGKit.geo
  const U = window.MGKit && window.MGKit.mapstory && window.MGKit.mapstory._u
  if (!G) throw new Error('travelglobe 要先引入 geo.js')
  if (!U) throw new Error('travelglobe 要先引入 mapstory.js（卫星瓦片、图标）')
  const world = await G.world('50m')
  const hasChina = G.has('china')
  const hasCity = G.has('china-city')
  const china = hasChina ? await G.china().catch(() => null) : null
  const cities = hasCity ? await G.chinaCities().catch(() => null) : null
  const find = (q) => {
    const s = String(q || '').trim()
    if (!s) return null
    try {
      const f = G.country(s)
      if (f) return f
    } catch (e) {
      // 没有
    }
    if (cities) {
      try {
        return G.city(s)
      } catch (e) {
        return null
      }
    }
    return null
  }

  // 区域（平面地图这一层自己也要：高亮、取景）
  const regions = new Map()
    ; (Array.isArray(story.regions) ? story.regions : []).forEach((d, i) => {
      if (!d) return
      const id = String(d.id || d.name || `r${i}`)
      const feats = []
      if (Array.isArray(d.poly) && d.poly.length >= 3) {
        const ring = d.poly.map((p) => [Number(p[0]), Number(p[1])])
        ring.push(ring[0])
        feats.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring.slice().reverse()] } })
      }
      for (const q of Array.isArray(d.of) ? d.of : d.of ? [d.of] : []) {
        const f = find(q)
        if (f) feats.push(f.properties && f.properties.zh && !f.properties.adcode ? G.mainPart(f) : f)
        else warn(`区域「${id}」：没找到「${q}」（国家 / 省要 china 数据包标准画法，地级市要 china-city 数据包）`)
      }
      if (!feats.length) return
      const feature = feats.length === 1 ? feats[0] : { type: 'Feature', properties: {}, geometry: { type: 'GeometryCollection', geometries: feats.map((f) => f.geometry) } }
      const b = d3.geoBounds(feature)
      let [w, s] = b[0]
      let [e, n] = b[1]
      if (e < w) e += 360
      const p0 = feats[0].properties || {}
      const center = Array.isArray(d.labelAt) ? d.labelAt : feats.length === 1 && (p0.center || p0.zh) ? G.labelPoint(feats[0]) : [(w + e) / 2, (s + n) / 2]
      regions.set(id, { id, feature, box: { w, s, e, n }, center, color: colorOf(d.color, i), label: d.label === false ? '' : String(d.label || p0.zh || p0.short || p0.name || id), en: d.en ? String(d.en) : '' })
    })

  /** 镜头目标 → { space } | { ll, span（经度跨度）, box? } */
  const targetOf = (cam) => {
    const c = typeof cam === 'string' || Array.isArray(cam) ? { to: cam } : cam && typeof cam === 'object' ? cam : {}
    const to = c.to !== undefined ? c.to : c.ll
    if (to === 'space' || c.space === true) return { space: true }
    const levelSpan = c.level !== undefined ? LEVEL_SPAN[String(c.level)] : undefined
    let ll = null
    let span = Number(c.span) > 0 ? Number(c.span) : levelSpan
    let box = null
    if (isLL(to)) ll = [Number(to[0]), Number(to[1])]
    else if (to !== undefined) {
      const r = regions.get(String(to))
      const f = r ? null : find(to)
      if (r) {
        box = r.box
        ll = r.center
      } else if (f) {
        const bb = d3.geoBounds(f)
        let e = bb[1][0]
        if (e < bb[0][0]) e += 360
        box = { w: bb[0][0], s: bb[0][1], e, n: bb[1][1] }
        ll = G.labelPoint(f)
      }
    }
    if (!ll) return null
    if (box && !(span > 0)) {
      // 区域：按竖屏取景，宽度能装下、高度能装进中间那一块
      const k = Math.cos(((box.s + box.n) / 2) * DEG)
      const wDeg = (box.e - box.w) * 1.25
      const hDeg = ((box.n - box.s) * 1.25 * (W / (H * (portrait ? 0.46 : 0.62)))) / Math.max(0.3, k)
      span = Math.max(wDeg, hDeg, 0.2)
    }
    if (!(span > 0)) span = 2
    if (Number(c.zoom) > 0) span /= Number(c.zoom)
    return { ll, span: clamp(span, 0.18, 160), box, cam: c }
  }
  const angDist = (a, b) => {
    const p = a[1] * DEG
    const q = b[1] * DEG
    const d = Math.sin(p) * Math.sin(q) + Math.cos(p) * Math.cos(q) * Math.cos((b[0] - a[0]) * DEG)
    return Math.acos(clamp(d, -1, 1)) / DEG
  }

  // ── 每一镜：在哪一层、什么时候换层 ──
  const steps = (Array.isArray(story.steps) ? story.steps : Array.isArray(story.shots) ? story.shots : []).map((s, i) => Object.assign({ at: i * 4 }, s)).sort((a, b) => a.at - b.at)
  if (!steps.length) steps.push({ at: 0, cam: 'space' })
  const events = [] // 云层：{ peak, dir }
  const switches = [] // { t, layer, step }
  let prev = { layer: 'none', tgt: null }
  const info = steps.map((s, i) => {
    const moving = i === 0 || (s.cam !== undefined && s.cam !== null && s.cam !== '') || Boolean(s.trans) || Boolean(s.video) || Boolean(s.fromCut)
    let layer = prev.layer
    let tgt = prev.tgt
    const vid = s.video ? (typeof s.video === 'string' ? { src: s.video } : s.video) : null
    if (moving) {
      if (vid) {
        layer = 'video'
        if (isLL(vid.ll)) tgt = { ll: vid.ll, span: 1 }
        else if (s.cam !== undefined) tgt = targetOf(s.cam) || tgt
      } else {
        const t = s.cam !== undefined ? targetOf(s.cam) : null
        if (s.cam !== undefined && !t) warn(`第 ${i + 1} 镜：镜头目标「${JSON.stringify(s.cam)}」没找到（写区域 id、国家 / 省 / 市名或 [经, 纬]）`)
        tgt = t || tgt
        const want = s.layer === 'globe' || s.layer === 'map' ? s.layer : null
        layer = want || (!tgt || tgt.space || tgt.span >= SPAN_GLOBE ? 'globe' : 'map')
        if (layer === 'map' && (!tgt || tgt.space)) layer = 'globe'
      }
    }
    const T0 = Number(s.at) || 0
    const from = i === 0 || s.fromCut ? 'none' : prev.layer
    const rec = { i, s, T0, layer, tgt, prevLayer: from, prevTgt: prev.tgt, moving, vid, enter: T0, hop: false, P: T0 }
    if (moving && from !== 'none' && layer !== from) {
      rec.P = T0 + approach
      const finer = (from === 'globe' && layer !== 'globe') || (from === 'map' && layer === 'video')
      events.push({ peak: rec.P, dir: finer ? 'in' : 'out' })
      switches.push({ t: rec.P, layer, i })
      rec.enter = rec.P + settle
    } else if (moving && layer === 'map' && from === 'map' && tgt && prev.tgt && !prev.tgt.space) {
      const far = angDist(tgt.ll, prev.tgt.ll)
      rec.hop = s.hop === true || (s.hop !== false && far > Math.max(4, 2.5 * Math.max(tgt.span, prev.tgt.span)))
      if (rec.hop) {
        rec.P = T0 + approach
        rec.P2 = rec.P + HOP
        events.push({ peak: rec.P, dir: 'out' }, { peak: rec.P2, dir: 'in' })
        switches.push({ t: rec.P, layer: 'globe', i }, { t: rec.P2, layer: 'map', i })
        rec.enter = rec.P2 + settle
      }
    } else if (moving && from === 'none') switches.push({ t: T0, layer, i })
    else if (moving && layer === 'video' && from === 'video') {
      // 视频接视频：短一点的云层切换
      rec.P = T0 + approach
      events.push({ peak: rec.P, dir: 'in' })
      switches.push({ t: rec.P, layer, i })
      rec.enter = rec.P + settle
    }
    prev = { layer, tgt }
    return rec
  })
  switches.sort((a, b) => a.t - b.t)
  const layerAt = (t) => {
    let L = switches.length ? switches[0].layer : 'globe'
    for (const s of switches) if (s.t <= t + 1e-6) L = s.layer
    return L
  }
  /** 下一次换镜头（动了的镜）是第几镜 */
  const nextMove = (i) => info.find((r) => r.i > i && r.moving)

  // ── 地球那一层的镜头表（globeintro 画；被盖住的时段跟着走、但不画三维）──
  const lowSpan = (tg) => flight ? Math.max(2.1, (tg?.span || 2) * 1.95) : clamp((tg && tg.span ? tg.span : 2) * 1.3, 1.6, 4)
  /** 地球推进到多高时换成平面地图：和平面地图起始的远近一样（交叉淡化时两层对得上） */
  const diveSpan = (tg) => flight ? lowSpan(tg) : Math.max(1.2, (tg && tg.span ? tg.span : 2) * 1.9)
  const align = (tg) => flight ? { matchMap: true, tilt: 0, heading: 0, orbit: 0, drift: 0, y: tg?.cam?.y || frameY } : {}
  const gShots = []
  const mapActs = [] // { a, i }
  for (const r of info) {
    const acts = (Array.isArray(r.s.acts) ? r.s.acts : []).map((a) => ({ ...a }))
    // 换层的镜：东西在云散开之后才出来
    for (const a of acts) if (Number.isFinite(Number(a.at)) && Number(a.at) < r.enter) a.at = r.enter
    const ui = []
    for (const a of acts) {
      if (!a || !a.do) continue
      if (r.layer === 'globe') ui.push(a)
      else if (r.layer === 'map' && MAP_ACTS.has(a.do) && !(a.do === 'photo' && a.pos === undefined) && !(a.do === 'label' && isScreen(a.pos)) && !(a.do === 'icon' && isScreen(a.pos))) mapActs.push({ a, i: r.i })
      else if (r.layer === 'video' && GEO_ONLY.has(a.do)) warn(`第 ${r.i + 1} 镜在播视频：「${a.do}」要地图，没画（视频上能放 card / stat / chapter / title / label { x, y }）`)
      else ui.push(r.layer === 'video' && a.do === 'photo' ? { ...a, pos: undefined } : a)
    }
    const tg = r.tgt && !r.tgt.space ? r.tgt : null
    const camOf = (tgt, extra = {}) => (tgt ? { to: tgt.ll, span: extra.span || tgt.span, ...extra } : 'space')
    if (!r.moving) {
      gShots.push({ at: r.T0, acts: ui })
      continue
    }
    if (r.layer === 'globe') {
      if (r.prevLayer === 'globe' || r.prevLayer === 'none') gShots.push({ at: r.T0, cam: r.s.cam !== undefined ? (tg ? { ...(r.tgt.cam || {}), to: tg.ll, span: tg.span } : 'space') : 'space', ...(r.s.trans ? { trans: r.s.trans } : {}), acts: ui })
      else {
        // 从平面地图 / 视频回到地球：先切到那个地方的上空（低空），云散开时往后拉出来
        const pt = r.prevTgt && !r.prevTgt.space ? r.prevTgt : tg
        gShots.push({ at: r.T0, cam: camOf(pt, { ...align(pt), span: lowSpan(pt) }), trans: 'cut', acts: [] })
        gShots.push({ at: r.P - 0.05, cam: tg ? { ...(r.tgt.cam || {}), to: tg.ll, span: tg.span, dur: 2.0 } : { to: 'space', dur: 2.2 }, acts: ui })
      }
    } else {
      const ll = tg || r.prevTgt
      if (r.hop) {
        gShots.push({ at: r.T0, cam: camOf(r.prevTgt, { ...align(r.prevTgt), span: lowSpan(r.prevTgt) }), trans: 'cut', acts: [] })
        gShots.push({ at: r.P - 0.05, cam: camOf(tg, { ...align(tg), span: lowSpan(tg), dur: HOP + 0.1 }), acts: ui })
      } else if (r.prevLayer === 'globe') gShots.push({ at: r.T0, cam: camOf(ll, { ...align(ll), span: diveSpan(ll), dur: approach + (flight ? 0.04 : 0.15) }), acts: ui })
      else gShots.push({ at: r.T0, cam: camOf(ll, { span: lowSpan(ll) }), trans: 'cut', acts: ui })
    }
  }

  // ── 平面地图的镜头 ──
  const viewOf = (tg) => {
    const p = rawLL(tg.ll)
    const s = W / (tg.span * DEG)
    const fy = Number(tg.cam && tg.cam.y) > 0 ? clamp(Number(tg.cam.y), 0.2, 0.7) : frameY
    return { x: p[0], y: p[1] - ((fy - 0.5) * H) / s, s }
  }
  const scaleView = (v, k) => {
    // 以画面上目标点（frameY 那一点）为中心缩放
    const ty = v.y + ((frameY - 0.5) * H) / v.s
    const s = v.s * k
    return { x: v.x, y: ty - ((frameY - 0.5) * H) / s, s }
  }
  const fPlans = [] // { start, dur, from, to, drift, kind }
  const FLY = (start, to, opt = {}) => fPlans.push({ start, to, from: opt.from || null, dur: opt.dur, drift: opt.drift ?? 0.02, kind: opt.kind || 'fly', factor: opt.factor })
  for (const r of info) {
    if (!r.moving) continue
    const n = nextMove(r.i)
    if (r.layer === 'map' && r.tgt && !r.tgt.space) {
      const to = viewOf(r.tgt)
      const enterMap = (peak, factor) => FLY(peak - XF, to, {
        from: scaleView(to, factor), dur: flight ? reveal * 1.35 + XF : 1.5, kind: flight ? 'arrive' : 'fly'
      })
      const dur = Number(r.tgt.cam && r.tgt.cam.dur) > 0 ? Number(r.tgt.cam.dur) : undefined
      if (r.hop) enterMap(r.P2, r.tgt.span / lowSpan(r.tgt))
      else if (r.prevLayer === 'map' && !r.s.fromCut) FLY(r.T0, to, { dur })
      else if (flight && r.prevLayer === 'video') enterMap(r.P, 1.65)
      else if (r.prevLayer === 'video') FLY(r.P - XF, to, { from: scaleView(to, 1.6), dur: 1.4 })
      else if (r.prevLayer === 'none') FLY(r.T0, to, { from: scaleView(to, r.s.fromCut ? 1 / 1.8 : 1), dur: r.s.fromCut ? 1.6 : 0.01 })
      else enterMap(r.P, r.tgt.span / diveSpan(r.tgt))
    }
    // 这一镜在平面地图上、下一镜离开平面地图（或跳远）：离开前镜头往后退 / 往前推
    if (r.layer === 'map' && n && (n.layer !== 'map' || n.hop)) FLY(n.T0, null, { kind: 'leave', factor: n.layer === 'video' ? 1.8 : flight ? r.tgt.span / lowSpan(r.tgt) : 0.5, dur: approach + XF })
  }
  fPlans.sort((a, b) => a.start - b.start)
  const evalPlan = (p, t) => {
    const lt = t - p.start
    const k = c01(lt / Math.max(0.01, p.dur))
    let v
    if (p.kind === 'leave') {
      // 往前推（进视频）先慢后快；往后退（回太空）先快后慢
      const e = flight ? k * k * (1.65 - 0.65 * k) : p.factor > 1 ? k * k * k : easeOut(k)
      return scaleView(p.from, Math.exp(Math.log(p.factor) * e))
    }
    if (p.interp) {
      const z = p.interp(p.kind === 'arrive' ? easeOut(k) : easeIO(k))
      v = { x: z[0], y: z[1], s: W / z[2] }
    } else v = { ...p.to }
    const after = lt - p.dur
    if (after > 0 && p.drift) v = scaleView(v, Math.exp(p.drift * after))
    return v
  }
  {
    let last = null
    for (const p of fPlans) {
      const cur = last ? evalPlan(last, p.start) : null
      if (p.kind === 'leave') {
        p.from = cur || (p.to ? p.to : { x: 0, y: 0, s: 1000 })
      } else {
        if (!p.from) p.from = cur || p.to
        const a = [p.from.x, p.from.y, W / p.from.s]
        const b = [p.to.x, p.to.y, W / p.to.s]
        p.interp = d3.interpolateZoom(a, b)
        if (!(p.dur > 0)) p.dur = clamp((p.interp.duration / 1000) * 0.9, 0.9, 2.4)
      }
      last = p
    }
  }
  const flatViewAt = (t) => {
    let p = null
    for (const q of fPlans) if (q.start <= t + 1e-9) p = q
    if (!p) p = fPlans[0]
    if (!p) return { x: 0, y: 0, s: 1000 }
    return evalPlan(p, Math.max(t, p.start))
  }

  // ── 画布 / 层（下 → 上）：地球 · 平面地图 · 地图上的元素 · 视频 · 界面（卡片、章节）· 云 ──
  // 地球、平面地图、地图上的元素、视频、界面都装在 worldEl 里：穿越时整个一起放大 + 模糊；薄云在它上面
  const worldEl = document.createElement('div')
  Object.assign(worldEl.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px', zIndex: '1', transformOrigin: `50% ${(frameY * 100).toFixed(1)}%` })
  stage.appendChild(worldEl)
  const inWorld = (tag, z) => {
    const e = layerEl(tag, z)
    worldEl.appendChild(e)
    return e
  }
  const glCanvas = inWorld('canvas', 1)
  const flatCanvas = inWorld('canvas', 2)
  const flatRoot = inWorld('div', 3)
  const vidRoot = inWorld('div', 4)
  const uiRoot = inWorld('div', 5)
  const clouds = await cloudLayer(events, { cy: frameY })
  clouds.canvas.className = 'tg-layer'
  Object.assign(clouds.canvas.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px', zIndex: '6' })
  stage.appendChild(clouds.canvas)
  /** 两层的权重：最模糊那一刻前后 XF 秒交叉淡化，其余时间只有当前那一层 */
  const LAYERS = ['globe', 'map', 'video']
  const mixAt = (t) => {
    const w = { globe: 0, map: 0, video: 0 }
    const s = switches.find((x) => Math.abs(t - x.t) < XF && x.t > 0 && (!flight || !info[x.i].s.fromCut))
    if (!s) {
      w[layerAt(t)] = 1
      return w
    }
    const k = smooth(s.t - XF, s.t + XF, t)
    w[layerAt(s.t - 1e-3)] += 1 - k
    w[s.layer] += k
    return w
  }
  flatRoot.className = 'gi-root tg-root'

  // 平面地图的底图：自带卫星图（一直垫着）+ earth-hd 高清瓦片（装了才有）
  const look = story.look === 'illustrated' ? 'illustrated' : 'satellite'
  const hasHD = (MG.config.data || []).includes('earth-hd')
  const flatTimes = []
  for (let t = 0; t <= D; t += 1 / 6) if (layerAt(t) === 'map' || layerAt(t + approach) === 'map' || layerAt(Math.max(0, t - reveal)) === 'map') flatTimes.push(t)
  const usesFlat = flatTimes.length > 0
  const flatReady = (async () => {
    if (!usesFlat) return { merc: null, tiles: null }
    const merc = await U.mercImage('kb-mg://lib/mg/assets/earth/earth-day.jpg', false).catch(() => null)
    let tiles = null
    if (hasHD && U.makeSatTiles) {
      tiles = U.makeSatTiles(W, H, { tint: 'rgb(226,231,238)', maxTiles: 600, budgetMs: flight ? 14000 : 40000 })
      for (const t of flatTimes) tiles.need(flatViewAt(t))
      await tiles.load()
    } else if (usesFlat) warn('没装 earth-hd 数据包：平面地图用自带的卫星图，推到市、县一级会比较糊（征得用户同意后 mg_data install pack=earth-hd）')
    return { merc, tiles }
  })()

  // ── 地球那一层 ──
  const globeActive = (t) => mixAt(t).globe > 0
  const globePromise = createGlobeIntro({
    canvas: glCanvas,
    ui: uiRoot,
    story: { flight, accent: story.accent, regions: story.regions, shots: gShots, sfx: story.sfx, sfxGain: story.sfxGain, clouds: story.globeClouds !== false, frameY: story.frameY, seed: story.seed },
    active: globeActive
  })
  const [globe, base] = await Promise.all([globePromise, flatReady])
  if (!hasCity && mapActs.some((x) => x.a.do === 'highlight')) warn('平面地图的地级市高亮要 china-city 数据包（征得用户同意后 mg_data install pack=china-city）；没装时只能高亮国家 / 省或手写 poly')

  // ── 平面地图：投影、矢量边界 ──
  const proj = d3.geoMercator().precision(0.6)
  const fctx = flatCanvas.getContext('2d')
  const path = d3.geoPath(proj, fctx)
  const setView = (v) => proj.scale(v.s).translate([W / 2 - v.s * v.x, H / 2 - v.s * v.y])
  const toScreen = (ll, v) => {
    const p = rawLL(ll)
    return [W / 2 + (p[0] - v.x) * v.s, H / 2 + (p[1] - v.y) * v.s]
  }
  const viewBox = (v) => {
    const a = unraw([v.x - W / 2 / v.s, v.y - H / 2 / v.s])
    const b = unraw([v.x + W / 2 / v.s, v.y + H / 2 / v.s])
    return { w: a[0], n: a[1], e: b[0], s: b[1] }
  }
  const boxed = (list) =>
    (list || []).map((f) => {
      const b = d3.geoBounds(f)
      return { f, w: b[0][0], s: b[0][1], e: b[1][0] < b[0][0] ? b[1][0] + 360 : b[1][0], n: b[1][1] }
    })
  const borders = {
    countries: boxed(world.countries),
    provinces: china ? boxed(china.provinces) : [],
    cities: cities ? boxed(cities) : []
  }
  const hits = (list, vb) => list.filter((x) => !(x.e < vb.w || x.w > vb.e || x.n < vb.s || x.s > vb.n))
  const baseC = document.createElement('canvas')
  baseC.width = W
  baseC.height = H
  const bctx = baseC.getContext('2d')
  // 细纹理：推得很近、底图柔化时压一层颗粒，不显得糊成一片
  const grain = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 256
    const g = c.getContext('2d')
    const id = g.createImageData(256, 256)
    for (let i = 0; i < id.data.length; i += 4) {
      const v = 128 + (rnd() - 0.5) * 70
      id.data[i] = id.data[i + 1] = id.data[i + 2] = v
      id.data[i + 3] = 255
    }
    g.putImageData(id, 0, 0)
    return fctx.createPattern(c, 'repeat')
  })()
  const Y_TOP = rawLL([0, 84])[1]
  const drawBase = (v) => {
    bctx.fillStyle = '#16314d'
    bctx.fillRect(0, 0, W, H)
    if (base.merc) {
      const m = base.merc
      const sc = v.s / m.k
      const x0 = W / 2 - v.s * v.x - v.s * Math.PI
      const y0 = H / 2 - v.s * v.y + v.s * Y_TOP
      const wPx = m.canvas.width * sc
      for (const off of [0, -wPx, wPx]) {
        if (x0 + off > W || x0 + off + wPx < 0) continue
        bctx.drawImage(m.canvas, x0 + off, y0, wPx, m.canvas.height * sc)
      }
    }
    if (base.tiles) base.tiles.draw(bctx, v, 1)
    // 底图比原始分辨率放大了多少倍：放大越多越柔化
    const detailed = base.tiles && (!flight || base.tiles.bitmaps.size)
    const native = detailed ? 65536 / (2 * Math.PI) : 4096 / (2 * Math.PI)
    const up = v.s / native
    const blur = flight ? clamp((up - 2) * 0.32, 0, 4) * u : clamp((up - 1.8) * 0.9, 0, 9) * u
    const filt = look === 'illustrated' ? 'saturate(0.62) brightness(1.12) contrast(0.9) sepia(0.25)' : 'saturate(1.12) contrast(1.04)'
    fctx.save()
    fctx.filter = `${blur > 0.3 ? `blur(${blur.toFixed(1)}px) ` : ''}${filt}`
    if (flight) fctx.drawImage(baseC, 0, 0, W, H)
    else fctx.drawImage(baseC, -12, -12, W + 24, H + 24)
    fctx.restore()
    if (flight && up > 1.7 && world.land) {
      // 卫星图过度放大时，以同一投影的矢量海岸线保持海陆分界清晰。
      fctx.save()
      fctx.globalAlpha = smooth(1.7, 6, up)
      fctx.beginPath()
      path(world.land)
      fctx.fillStyle = 'rgba(126,152,99,.39)'
      fctx.fill()
      fctx.lineWidth = 3.6 * u
      fctx.strokeStyle = 'rgba(211,243,230,.76)'
      fctx.stroke()
      fctx.rect(0, 0, W, H)
      fctx.fillStyle = 'rgba(17,94,126,.74)'
      fctx.fill('evenodd')
      fctx.restore()
    }
    if (up > 2.5) {
      fctx.save()
      fctx.globalAlpha = clamp((up - 2.5) * 0.03, 0, 0.12)
      fctx.globalCompositeOperation = 'overlay'
      fctx.fillStyle = grain
      fctx.fillRect(0, 0, W, H)
      fctx.restore()
    }
    if (look === 'illustrated') {
      fctx.save()
      fctx.globalCompositeOperation = 'multiply'
      fctx.fillStyle = 'rgba(244,234,214,0.55)'
      fctx.fillRect(0, 0, W, H)
      fctx.restore()
    }
  }
  const drawBorders = (v) => {
    const vb = viewBox(v)
    const span = vb.e - vb.w
    fctx.save()
    fctx.lineJoin = 'round'
    fctx.lineCap = 'round'
    const stroke = (list, width, alpha, dash) => {
      fctx.setLineDash(dash || [])
      fctx.lineWidth = width * u
      fctx.strokeStyle = `rgba(255,255,255,${alpha})`
      fctx.shadowColor = 'rgba(0,0,0,0.45)'
      fctx.shadowBlur = 4 * u
      for (const x of hits(list, vb)) {
        fctx.beginPath()
        path(x.f)
        fctx.stroke()
      }
    }
    if (span < 10 && borders.cities.length) stroke(borders.cities, 1.6, 0.42, [6 * u, 5 * u])
    if (borders.provinces.length) stroke(borders.provinces, 2.4, 0.6)
    if (!flight || world.standard || !hits(borders.countries, vb).some(({ f }) => ['156','158','344','446','356'].includes(String(f.id)))) {
      stroke(borders.countries, 3.4, 0.85)
    }
    fctx.restore()
  }
  /** 地图的「真地图」感：经纬网、比例尺、指北针（推得越近越要它们撑细节） */
  const drawCarto = (v) => {
    if (story.carto === false) return
    const vb = viewBox(v)
    const span = vb.e - vb.w
    fctx.save()
    // 经纬网：画面里大约 4–6 根
    const step = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10].find((s) => span / s <= 6) || 10
    fctx.strokeStyle = flight ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.12)'
    fctx.lineWidth = 1.2 * u
    fctx.setLineDash([2 * u, 6 * u])
    fctx.font = `700 ${(flight ? 19 : 16) * u}px ${SANS}`
    fctx.fillStyle = 'rgba(255,255,255,0.45)'
    const dec = flight ? (String(step).split('.')[1]?.length || 0) : step < 0.1 ? 2 : step < 1 ? 1 : 0
    for (let lon = Math.ceil(vb.w / step) * step; lon <= vb.e; lon += step) {
      const x = toScreen([lon, 0], v)[0]
      fctx.beginPath()
      fctx.moveTo(x, 0)
      fctx.lineTo(x, H)
      fctx.stroke()
      fctx.fillText(`${Math.abs(lon).toFixed(dec)}°${lon < 0 ? "W" : "E"}`, x + 6 * u, 24 * u)
    }
    for (let lat = Math.ceil(vb.s / step) * step; lat <= vb.n; lat += step) {
      const y = toScreen([vb.w, lat], v)[1]
      fctx.beginPath()
      fctx.moveTo(0, y)
      fctx.lineTo(W, y)
      fctx.stroke()
      fctx.fillText(`${Math.abs(lat).toFixed(dec)}°${lat < 0 ? "S" : "N"}`, W - 92 * u, y - 6 * u)
    }
    fctx.setLineDash([])
    // 比例尺（画面中心纬度）：放在字幕上面那一条的左边
    const lat = unraw([v.x, v.y])[1]
    const mPerPx = (40075016 * Math.cos(lat * DEG)) / (v.s * 2 * Math.PI)
    const len = niceLen(mPerPx * 180 * u)
    const px = len / mPerPx
    const x0 = 54 * u
    const y0 = H * (portrait ? 0.665 : 0.8)
    fctx.fillStyle = 'rgba(9,13,24,0.55)'
    fctx.fillRect(x0 - 12 * u, y0 - 34 * u, px + 24 * u, 50 * u)
    fctx.strokeStyle = '#fff'
    fctx.lineWidth = 3 * u
    fctx.beginPath()
    fctx.moveTo(x0, y0 - 8 * u)
    fctx.lineTo(x0, y0)
    fctx.lineTo(x0 + px, y0)
    fctx.lineTo(x0 + px, y0 - 8 * u)
    fctx.stroke()
    fctx.fillStyle = '#fff'
    fctx.font = `800 ${20 * u}px ${SANS}`
    fctx.fillText(len >= 1000 ? `${len / 1000} km` : `${len} m`, x0, y0 - 14 * u)
    // 指北针
    const cx = W - 70 * u
    const cy = H * (portrait ? 0.665 : 0.8) - 12 * u
    fctx.fillStyle = 'rgba(9,13,24,0.55)'
    fctx.beginPath()
    fctx.arc(cx, cy, 30 * u, 0, Math.PI * 2)
    fctx.fill()
    fctx.fillStyle = accent
    fctx.beginPath()
    fctx.moveTo(cx, cy - 22 * u)
    fctx.lineTo(cx + 9 * u, cy + 4 * u)
    fctx.lineTo(cx - 9 * u, cy + 4 * u)
    fctx.closePath()
    fctx.fill()
    fctx.fillStyle = '#fff'
    fctx.font = `900 ${15 * u}px ${SANS}`
    fctx.textAlign = 'center'
    fctx.fillText('N', cx, cy + 22 * u)
    fctx.restore()
  }

  // ── 平面地图上的元素 ──
  const anchors = [] // { el, inner, ll, t0, t1 }
  const items = [] // { t0, t1, draw(ctx, t, v) }
  const tracks = [] // (t, v) => void
  const anchor = (html, ll, t0, t1) => {
    const a = document.createElement('div')
    a.className = 'gi-a tg-a'
    a.style.display = 'none'
    const inner = document.createElement('div')
    inner.className = 'gi-in tg-in'
    inner.innerHTML = html
    a.appendChild(inner)
    flatRoot.appendChild(a)
    const rec = { el: a, inner, ll, t0, t1, on: false }
    anchors.push(rec)
    return rec
  }
  const posOf = (pos, fb) => {
    if (isLL(pos)) return pos
    const r = pos !== undefined ? regions.get(String(pos)) : null
    if (r) return r.center
    const f = pos !== undefined ? find(pos) : null
    if (f) return G.labelPoint(f)
    return fb || null
  }
  /** 一串经纬度 → 原始坐标的平滑曲线 + 累计长度 */
  const curveOf = (pts, opt = {}) => {
    let P = pts.map(rawLL)
    if (opt.arc && P.length === 2) {
      const [a, b] = P
      const mx = (a[0] + b[0]) / 2
      const my = (a[1] + b[1]) / 2
      const dx = b[0] - a[0]
      const dy = b[1] - a[1]
      const k = opt.arc
      const c = [mx - dy * k, my + dx * k]
      const out = []
      for (let i = 0; i <= 64; i++) {
        const q = i / 64
        out.push([(1 - q) * (1 - q) * a[0] + 2 * (1 - q) * q * c[0] + q * q * b[0], (1 - q) * (1 - q) * a[1] + 2 * (1 - q) * q * c[1] + q * q * b[1]])
      }
      P = out
    } else if (P.length >= 2 && opt.smooth !== false) {
      if (P.length === 2 && opt.bend) {
        const [a, b] = P
        const dx = b[0] - a[0]
        const dy = b[1] - a[1]
        P = [a, [a[0] + dx * 0.33 - dy * opt.bend, a[1] + dy * 0.33 + dx * opt.bend], [a[0] + dx * 0.66 + dy * opt.bend * 0.6, a[1] + dy * 0.66 - dx * opt.bend * 0.6], b]
      }
      const out = []
      for (let i = 0; i < P.length - 1; i++) {
        const p0 = P[Math.max(0, i - 1)]
        const p1 = P[i]
        const p2 = P[i + 1]
        const p3 = P[Math.min(P.length - 1, i + 2)]
        for (let j = 0; j < 14; j++) {
          const q = j / 14
          const q2 = q * q
          const q3 = q2 * q
          out.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * q + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * q2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * q3)))
        }
      }
      out.push(P[P.length - 1])
      P = out
    }
    const cum = [0]
    for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]))
    return { P, cum, len: cum[cum.length - 1] || 1e-9 }
  }
  const pointAt = (cv, k) => {
    const L = cv.len * c01(k)
    let i = 1
    while (i < cv.cum.length - 1 && cv.cum[i] < L) i++
    const a = cv.P[i - 1]
    const b = cv.P[i]
    const seg = cv.cum[i] - cv.cum[i - 1] || 1e-9
    const q = (L - cv.cum[i - 1]) / seg
    return [lerp(a[0], b[0], q), lerp(a[1], b[1], q)]
  }
  const strokePartial = (ctx, cv, k, v) => {
    const L = cv.len * c01(k)
    ctx.beginPath()
    const sx = (p) => W / 2 + (p[0] - v.x) * v.s
    const sy = (p) => H / 2 + (p[1] - v.y) * v.s
    ctx.moveTo(sx(cv.P[0]), sy(cv.P[0]))
    for (let i = 1; i < cv.P.length; i++) {
      if (cv.cum[i] <= L) ctx.lineTo(sx(cv.P[i]), sy(cv.P[i]))
      else {
        const e = pointAt(cv, k)
        ctx.lineTo(sx(e), sy(e))
        break
      }
    }
    ctx.stroke()
  }
  const ringsOf = (feature) => {
    const out = []
    const take = (g) => {
      if (!g) return
      if (g.type === 'Polygon') out.push(g.coordinates[0])
      else if (g.type === 'MultiPolygon') for (const p of g.coordinates) out.push(p[0])
      else if (g.type === 'GeometryCollection') g.geometries.forEach(take)
    }
    take(feature.geometry)
    return out
      .filter((r) => r.length >= 4)
      .sort((a, b) => b.length - a.length)
      .slice(0, 10)
      .map((r) => curveOf(r.filter((_, k) => k % Math.max(1, Math.floor(r.length / 900)) === 0).concat([r[r.length - 1]]), { smooth: false }))
  }
  const fade = (t, t0, t1, a = 0.35, b = 0.3) => c01((t - t0) / a) * c01((t1 - t) / b)
  const LINE_STYLE = {
    river: { w: 9, color: '#63c8ff', glow: 'rgba(99,200,255,0.8)' },
    road: { w: 6, color: '#ffd166', casing: 10 },
    rail: { w: 5, color: '#ffffff', casing: 9, casingColor: '#2b2f3a', dash: [16, 12] },
    trail: { w: 6, color: '#ffffff', dash: [0.1, 14], cap: 'round' },
    border: { w: 3.5, color: '#ffffff', dash: [12, 8] }
  }

  const FACT = {
    pin(a, t0, t1) {
      const ll = posOf(a.pos || a.target)
      if (!ll) throw new Error('pin 要 pos（[经, 纬]）')
      const col = colorOf(a.color || accent)
      const stem = clamp(Number(a.stem) || (a.icon ? 70 : flight ? 82 : 100), 30, 360) * u
      const head = a.icon ? `<div class="tg-ring"></div><div class="tg-badge">${esc(a.icon)}</div>` : '<div class="gi-ring"></div><div class="gi-dot"></div>'
      const lift = a.icon ? 38 * u : 0
      const html = `<div style="--c:${col}">${head}${a.text ? `<div class="gi-stem" style="bottom:${lift}px;height:${stem}px"></div><div class="gi-tag" style="bottom:${stem + lift}px"><b>${esc(a.text)}</b>${a.sub ? `<i>${esc(a.sub)}</i>` : ''}</div>` : ''}</div>`
      const rec = anchor(html, ll, t0, t1)
      const dot = rec.inner.querySelector('.gi-dot, .tg-badge')
      const ring = rec.inner.querySelector('.gi-ring, .tg-ring')
      const st = rec.inner.querySelector('.gi-stem')
      const tag = rec.inner.querySelector('.gi-tag')
      tl.fromTo(dot, { scale: 0 }, { scale: 1, duration: 0.45, ease: 'back.out(3)' }, t0)
      if (st) tl.fromTo(st, { scaleY: 0 }, { scaleY: 1, duration: 0.35, ease: 'power2.out' }, t0 + 0.12)
      if (tag) tl.fromTo(tag, { opacity: 0, y: 20 * u, scale: 0.85 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(1.8)' }, t0 + 0.32)
      tl.to(rec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
      tracks.push((t) => {
        if (!ring || t < t0) return
        const k = ((t - t0) % 1.4) / 1.4
        ring.style.transform = `scale(${(1 + k * (a.icon ? 1.1 : 2.6)).toFixed(3)})`
        ring.style.opacity = String((1 - k) * 0.9)
      })
      sfx('pop', t0, -10)
      if (tag) sfx('ding', t0 + 0.18, -16)
    },
    label(a, t0, t1) {
      const ll = posOf(a.pos || a.target)
      if (!ll) throw new Error('label 要 pos 或 target')
      const st = a.style === 'big' ? 'big' : a.style === 'place' ? 'place' : 'tag'
      const col = colorOf(a.color || accent)
      const html =
        st === 'tag'
          ? `<div style="--c:${col};position:absolute;left:0;top:0"><div class="gi-tag" style="bottom:0;transform:translate(-50%,50%)"><b>${esc(a.text)}</b>${a.sub ? `<i>${esc(a.sub)}</i>` : ''}</div></div>`
          : `<div class="${st === 'big' ? 'gi-big' : 'gi-place'}" style="--c:${col}"><b>${esc(a.text)}</b>${a.sub ? `<i>${esc(a.sub)}</i>` : ''}</div>`
      const rec = anchor(html, ll, t0, t1)
      tl.fromTo(rec.inner, { opacity: 0, y: 18 * u }, { opacity: 1, y: 0, duration: 0.5 }, t0)
      tl.to(rec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
      sfx(st === 'big' ? 'impact' : 'swipe-text', t0, -13)
    },
    highlight(a, t0, t1, border = false) {
      const r = regions.get(String(a.target))
      if (!r) throw new Error(`${border ? 'border' : 'highlight'}：区域「${a.target}」没在 regions 里声明（或数据里没找到）`)
      const col = colorOf(a.color || r.color)
      const rings = ringsOf(r.feature)
      const fill = clamp(Number(a.fill) || 0.3, 0, 0.9)
      const dur = clamp(Number(a.dur) || 1.4, 0.4, 4)
      items.push({
        t0,
        t1,
        draw(ctx, t, v) {
          const al = fade(t, t0, t1, 0.5, 0.4)
          if (al <= 0) return
          ctx.save()
          if (!border) {
            ctx.globalAlpha = al * fill * (t > t0 + 0.6 ? 0.88 + 0.12 * Math.cos((t - t0) * 2.4) : 1)
            ctx.fillStyle = col
            ctx.beginPath()
            path(r.feature)
            ctx.fill()
          }
          const k = easeIO((t - t0) / dur)
          ctx.globalAlpha = al
          ctx.lineJoin = 'round'
          ctx.lineCap = 'round'
          for (const [w, c, blur] of [[11 * u, col, 14 * u], [3.6 * u, '#ffffff', 0]]) {
            ctx.lineWidth = w
            ctx.strokeStyle = c
            ctx.shadowColor = c
            ctx.shadowBlur = blur
            for (const cv of rings) strokePartial(ctx, cv, k, v)
          }
          ctx.restore()
        }
      })
      sfx('light-sweep', t0, -14)
      if (!border && a.title !== false && (a.title || r.label)) {
        const text = typeof a.title === 'string' ? a.title : r.label
        const en = a.en !== undefined ? String(a.en) : r.en
        const rec = anchor(`<div class="gi-place" style="--c:${col}"><b>${esc(text)}</b>${en ? `<i>${esc(en)}</i>` : ''}</div>`, Array.isArray(a.labelAt) ? a.labelAt : r.center, t0 + 0.5, t1)
        tl.fromTo(rec.inner, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.8)' }, t0 + 0.5)
        tl.to(rec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
        sfx('swipe-text', t0 + 0.5, -12)
      }
    },
    border(a, t0, t1) {
      FACT.highlight(a, t0, t1, true)
    },
    route(a, t0, t1) {
      let pts = Array.isArray(a.points) ? a.points.map((p) => posOf(p)).filter(Boolean) : []
      if (pts.length < 2 && a.from !== undefined && a.to !== undefined) pts = [posOf(a.from), ...(Array.isArray(a.via) ? a.via.map((p) => posOf(p)) : []), posOf(a.to)].filter(Boolean)
      if (pts.length < 2) throw new Error('route 要 points（至少两个 [经, 纬]）或 from / to')
      const mode = String(a.mode || 'car')
      const col = colorOf(a.color || accent)
      const plane = mode === 'plane' || mode === 'flight'
      const cv = curveOf(pts, plane ? { arc: 0.22 } : { bend: Number.isFinite(Number(a.bend)) ? Number(a.bend) : pts.length === 2 ? 0.08 : 0 })
      const dur = clamp(Number(a.dur) || 2.2, 0.6, 8)
      const st = {
        car: { w: 7, casing: 12, color: col }, drive: { w: 7, casing: 12, color: col }, taxi: { w: 7, casing: 12, color: col }, bus: { w: 7, casing: 12, color: col },
        walk: { w: 8, color: '#ffffff', dash: [0.1, 15], cap: 'round', outline: col }, hike: { w: 8, color: '#ffffff', dash: [0.1, 15], cap: 'round', outline: col },
        train: { w: 5, casing: 10, casingColor: '#20242e', color: '#ffffff', dash: [16, 12] }, rail: { w: 5, casing: 10, casingColor: '#20242e', color: '#ffffff', dash: [16, 12] }, metro: { w: 6, casing: 10, color: col },
        plane: { w: 5, color: '#ffffff', dash: [14, 12], glow: col }, flight: { w: 5, color: '#ffffff', dash: [14, 12], glow: col },
        boat: { w: 6, color: '#7fe3ff', dash: [12, 10], glow: '#2fd3c9' }, ship: { w: 6, color: '#7fe3ff', dash: [12, 10], glow: '#2fd3c9' }, ferry: { w: 6, color: '#7fe3ff', dash: [12, 10] },
        bike: { w: 6, color: '#7dffa6', dash: [12, 8], casing: 9, casingColor: '#14351f' }, cycle: { w: 6, color: '#7dffa6', dash: [12, 8] }, cable: { w: 4, color: '#ffffff', dash: [6, 6] }
      }[mode] || { w: 7, casing: 12, color: col }
      items.push({
        t0,
        t1,
        draw(ctx, t, v) {
          const al = fade(t, t0, t1, 0.2, 0.35)
          if (al <= 0) return
          const k = easeIO((t - t0) / dur)
          ctx.save()
          ctx.globalAlpha = al
          ctx.lineJoin = 'round'
          ctx.lineCap = st.cap || 'round'
          if (st.casing) {
            ctx.setLineDash([])
            ctx.lineWidth = st.casing * u
            ctx.strokeStyle = st.casingColor || 'rgba(255,255,255,0.92)'
            ctx.shadowColor = 'rgba(0,0,0,0.5)'
            ctx.shadowBlur = 6 * u
            strokePartial(ctx, cv, k, v)
          }
          if (st.outline) {
            ctx.setLineDash(st.dash.map((d) => d * u))
            ctx.lineWidth = (st.w + 5) * u
            ctx.strokeStyle = st.outline
            strokePartial(ctx, cv, k, v)
          }
          ctx.shadowBlur = st.glow ? 14 * u : 0
          ctx.shadowColor = st.glow || 'transparent'
          ctx.setLineDash((st.dash || []).map((d) => d * u))
          ctx.lineWidth = st.w * u
          ctx.strokeStyle = st.color
          strokePartial(ctx, cv, k, v)
          // 起点、终点
          ctx.setLineDash([])
          ctx.shadowBlur = 0
          const ends = [[cv.P[0], 1], ...(k >= 0.999 ? [[cv.P[cv.P.length - 1], smooth(0, 0.35, t - t0 - dur)]] : [])]
          for (const [p, g] of ends) {
            const x = W / 2 + (p[0] - v.x) * v.s
            const y = H / 2 + (p[1] - v.y) * v.s
            ctx.globalAlpha = al * g
            ctx.fillStyle = '#ffffff'
            ctx.beginPath()
            ctx.arc(x, y, 11 * u, 0, Math.PI * 2)
            ctx.fill()
            ctx.fillStyle = col
            ctx.beginPath()
            ctx.arc(x, y, 6.5 * u, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.restore()
        }
      })
      // 进度沿示意路线走，里程只标两端的直线距离。
      if (flight && a.fromName && a.toName) {
        const name = String(a.fromName) + ' → ' + String(a.toName)
        const len = angDist(pts[0], pts[pts.length - 1]) * 6371.0088 * DEG
        const measure = len < 1 ? Math.round(len * 1000) + ' m' : Math.round(len) + ' km'
        const travel = ({ car: '自驾', train: '铁路', plane: '飞行', bus: '巴士', walk: '步行', boat: '乘船', bike: '骑行', cable: '缆车' })[mode] || '路线'
        const x = W * clamp(Number(a.cardX) || (portrait ? 0.08 : 0.046), 0.02, 0.78)
        const y = H * clamp(Number(a.cardY) || (portrait ? 0.12 : 0.14), 0.03, 0.78)
        const span = Math.min(446, (W-x)/u-26)
        items.push({
          t0, t1,
          draw(ctx, t) {
            const al = fade(t, t0, t1, 0.34, 0.32)
            if (al <= 0) return
            const progress = easeIO((t-t0)/dur)
            ctx.save()
            ctx.translate(x, y + 12*(1-al)*u)
            ctx.scale(u, u)
            ctx.globalAlpha = al
            ctx.fillStyle = 'rgba(10,30,43,.88)'
            ctx.strokeStyle = 'rgba(245,247,242,.28)'
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.roundRect(0, 0, span, 151, 18)
            ctx.fill()
            ctx.stroke()
            ctx.fillStyle = col
            ctx.font = '700 25px ' + SANS
            ctx.fillText(travel + '    /    直线 ' + measure, 26, 44, span - 52)
            ctx.fillStyle = '#fffaf2'
            ctx.font = '800 42px ' + SANS
            ctx.fillText(name, 25, 102, span - 50)
            ctx.lineCap = 'round'
            ctx.lineWidth = 6
            for (const [p, color] of [[1, '#ffffff40'], [progress, col]]) {
              ctx.strokeStyle = color
              ctx.beginPath()
              ctx.moveTo(27, 128)
              ctx.lineTo(27 + (span - 54) * p, 128)
              ctx.stroke()
            }
            ctx.restore()
          }
        })
      }
      // 交通工具：沿线走，到终点停住
      const veh = a.icon || VEHICLE[mode] || '🚗'
      const symbol = flight && (!a.icon || a.icon === VEHICLE[mode]) ? travelSign(mode) : esc(veh)
      const size = clamp(Number(a.size) || 86, 48, 170) * u
      const badge = flight ? `left:${-size/2}px;top:${-size/2}px;width:${size}px;height:${size}px;background:#fff8e9;` : ''
      const vrec = anchor(`<div class="tg-veh" style="--c:${col};${badge}">${symbol}</div>`, pts[0], t0, t1)
      tl.fromTo(vrec.inner, { scale: 0 }, { scale: 1, duration: 0.35, ease: 'back.out(2.5)' }, t0)
      if (flight && t0 + dur + 0.56 < t1) tl.to(vrec.inner, { scale: 0, duration: 0.34, ease: 'power2.inOut' }, t0 + dur + 0.25)
      tl.to(vrec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
      vrec.follow = (t) => unraw(pointAt(cv, easeIO((t - t0) / dur)))
      if (a.label) {
        const mid = unraw(pointAt(cv, 0.5))
        const lrec = anchor(`<div class="tg-pill" style="--c:${col}">${esc(a.label)}${a.sub ? `<small>${esc(a.sub)}</small>` : ''}</div>`, mid, t0 + dur * 0.55, t1)
        lrec.dy = -46 * u
        tl.fromTo(lrec.inner, { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'back.out(2)' }, t0 + dur * 0.55)
        tl.to(lrec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
        sfx('swipe-text', t0 + dur * 0.55, -14)
      }
      sfx(plane ? 'whoosh' : 'swipe', t0, -13)
      sfx('ding', t0 + dur, -15)
    },
    line(a, t0, t1) {
      const pts = (Array.isArray(a.points) ? a.points : []).map((p) => posOf(p)).filter(Boolean)
      if (pts.length < 2) throw new Error('line 要 points（至少两个 [经, 纬]）')
      const kind = LINE_STYLE[a.kind] ? a.kind : 'river'
      const st = { ...LINE_STYLE[kind] }
      if (a.color) st.color = colorOf(a.color)
      if (Number(a.width) > 0) st.w = Number(a.width)
      const cv = curveOf(pts, { smooth: a.smooth !== false })
      const dur = clamp(Number(a.dur) || 1.4, 0.3, 6)
      items.push({
        t0,
        t1,
        draw(ctx, t, v) {
          const al = fade(t, t0, t1, 0.2, 0.35)
          if (al <= 0) return
          const k = easeIO((t - t0) / dur)
          ctx.save()
          ctx.globalAlpha = al
          ctx.lineJoin = 'round'
          ctx.lineCap = st.cap || 'round'
          if (st.casing) {
            ctx.lineWidth = st.casing * u
            ctx.strokeStyle = st.casingColor || 'rgba(255,255,255,0.9)'
            strokePartial(ctx, cv, k, v)
          }
          ctx.setLineDash((st.dash || []).map((d) => d * u))
          ctx.lineWidth = st.w * u
          ctx.strokeStyle = st.color
          ctx.shadowColor = st.glow || 'rgba(0,0,0,0.4)'
          ctx.shadowBlur = (st.glow ? 12 : 4) * u
          strokePartial(ctx, cv, k, v)
          ctx.restore()
        }
      })
      if (a.label) {
        const at = posOf(a.labelAt) || unraw(pointAt(cv, 0.5))
        const rec = anchor(`<div class="gi-place" style="--c:${st.color}"><b style="font-size:${30 * u}px;font-style:italic">${esc(a.label)}</b>${a.sub ? `<i>${esc(a.sub)}</i>` : ''}</div>`, at, t0 + dur * 0.6, t1)
        tl.fromTo(rec.inner, { opacity: 0 }, { opacity: 1, duration: 0.4 }, t0 + dur * 0.6)
        tl.to(rec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
      }
      sfx('swipe', t0, -15)
    },
    area(a, t0, t1) {
      const pts = (Array.isArray(a.points) ? a.points : Array.isArray(a.poly) ? a.poly : []).map((p) => posOf(p)).filter(Boolean)
      if (pts.length < 3) throw new Error('area 要 points（至少三个 [经, 纬]）')
      const col = colorOf(a.color || '绿')
      const ring = curveOf([...pts, pts[0]], { smooth: false })
      items.push({
        t0,
        t1,
        draw(ctx, t, v) {
          const al = fade(t, t0, t1, 0.5, 0.35)
          if (al <= 0) return
          ctx.save()
          ctx.beginPath()
          ring.P.forEach((p, i) => {
            const x = W / 2 + (p[0] - v.x) * v.s
            const y = H / 2 + (p[1] - v.y) * v.s
            if (i) ctx.lineTo(x, y)
            else ctx.moveTo(x, y)
          })
          ctx.closePath()
          ctx.globalAlpha = al * 0.28
          ctx.fillStyle = col
          ctx.fill()
          ctx.globalAlpha = al
          ctx.setLineDash([12 * u, 8 * u])
          ctx.lineDashOffset = -(t - t0) * 30 * u
          ctx.lineWidth = 3.5 * u
          ctx.strokeStyle = '#ffffff'
          ctx.shadowColor = col
          ctx.shadowBlur = 10 * u
          ctx.stroke()
          ctx.restore()
        }
      })
      if (a.label) {
        const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0])
        const rec = anchor(`<div class="gi-place" style="--c:${col}"><b style="font-size:${32 * u}px">${esc(a.label)}</b>${a.sub ? `<i>${esc(a.sub)}</i>` : ''}</div>`, posOf(a.labelAt) || c, t0 + 0.4, t1)
        tl.fromTo(rec.inner, { opacity: 0, scale: 0.85 }, { opacity: 1, scale: 1, duration: 0.5 }, t0 + 0.4)
        tl.to(rec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
      }
      sfx('light-sweep', t0, -15)
    },
    dots(a, t0, t1) {
      const list = (Array.isArray(a.points) ? a.points : []).map((p) => (isLL(p) ? { pos: p } : p)).filter((p) => p && posOf(p.pos))
      if (!list.length) throw new Error('dots 要 points')
      const col = colorOf(a.color || accent)
      list.forEach((p, k) => {
        const at = t0 + k * clamp(Number(a.gap) || 0.12, 0, 0.8)
        const html = `<div style="--c:${col}"><div class="gi-ring"></div><div class="gi-dot" style="transform:scale(.7)"></div>${p.text ? `<div class="gi-place" style="top:${-34 * u}px"><b style="font-size:${28 * u}px">${esc(p.text)}</b></div>` : ''}</div>`
        const rec = anchor(html, posOf(p.pos), at, t1)
        tl.fromTo(rec.inner, { opacity: 0, scale: 0 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(3)' }, at)
        tl.to(rec.inner, { opacity: 0, duration: 0.25 }, t1 - 0.25)
      })
      sfx('sparkle', t0, -14)
    },
    icon(a, t0, t1) {
      const ll = posOf(a.pos || a.target)
      if (!ll) throw new Error('icon 要 pos')
      const size = clamp(Number(a.size) || 1, 0.3, 4) * 110 * u
      let svg = ''
      try {
        svg = U.iconSvg ? U.iconSvg(String(a.icon || ''), {}) : ''
      } catch (e) {
        svg = ''
      }
      const inner = svg && !/^[^\x00-\x7f]/.test(String(a.icon || '')) ? `<div style="width:${size}px;height:${size}px">${svg}</div>` : `<div style="font-size:${size * 0.8}px;line-height:1">${esc(a.icon || '★')}</div>`
      const rec = anchor(`<div class="gi-icon">${inner}${a.text ? `<div class="tx">${esc(a.text)}</div>` : ''}</div>`, ll, t0, t1)
      gsap.set(rec.inner.firstChild, { xPercent: -50, yPercent: -50 })
      tl.fromTo(rec.inner.firstChild, { opacity: 0, scale: 0.3 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(2.4)' }, t0)
      tl.to(rec.inner.firstChild, { opacity: 0, duration: 0.25 }, t1 - 0.25)
      sfx('pop', t0, -11)
    },
    photo(a, t0, t1, k) {
      const src = a.image ? (MG.asset && MG.asset(a.image)) || a.image : ''
      if (!src) throw new Error('photo 要 image')
      const ll = posOf(a.pos)
      const col = colorOf(a.color || accent)
      const cw = clamp(Number(a.w) || (portrait ? 0.5 : 0.28), 0.18, 0.9) * W
      const ch = cw * clamp(Number(a.ratio) || 0.68, 0.4, 1.5)
      const box = document.createElement('div')
      box.className = 'tg-a'
      box.style.display = 'none'
      box.innerHTML = `<svg width="${W}" height="${H}" style="position:absolute;left:0;top:0;overflow:visible"><line stroke="#fff" stroke-width="${3 * u}" stroke-dasharray="${8 * u} ${7 * u}" stroke-linecap="round"/><circle r="${9 * u}" fill="${col}" stroke="#fff" stroke-width="${3 * u}"/></svg><div class="tg-photo" style="--c:${col};width:${cw}px"><div class="im" style="height:${ch}px"><img src="${esc(src)}"></div>${a.caption ? `<div class="cap">${esc(a.caption)}${a.sub ? `<small>${esc(a.sub)}</small>` : ''}</div>` : ''}</div>`
      flatRoot.appendChild(box)
      const card = box.querySelector('.tg-photo')
      const line = box.querySelector('line')
      const dot = box.querySelector('circle')
      const img = box.querySelector('img')
      const side = a.side === 'left' ? 0.32 : a.side === 'right' ? 0.68 : 0.5
      const cx = W * side
      const cy = H * 0.105 + (ch + 70 * u) / 2
      gsap.set(card, { left: cx, top: cy, xPercent: -50, yPercent: -50, rotation: Number.isFinite(Number(a.rotate)) ? Number(a.rotate) : k % 2 ? 2 : -2 })
      tl.fromTo(card, { opacity: 0, y: 70 * u, scale: 0.86 }, { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, t0 + 0.1)
      tl.fromTo(img, { scale: 1.12 }, { scale: 1, duration: Math.max(1, t1 - t0), ease: 'none' }, t0)
      tl.to(card, { opacity: 0, y: -30 * u, duration: 0.3, ease: 'power2.in' }, t1 - 0.3)
      tracks.push((t, v) => {
        const on = t >= t0 - 0.02 && t <= t1 + 0.05
        box.style.display = on ? '' : 'none'
        if (!on || !ll) {
          line.style.display = dot.style.display = 'none'
          return
        }
        const q = toScreen(ll, v)
        const kk = c01((t - t0) / 0.5) * c01((t1 - t) / 0.3)
        const by = cy + (ch + 70 * u) / 2
        line.setAttribute('x1', q[0].toFixed(1))
        line.setAttribute('y1', q[1].toFixed(1))
        line.setAttribute('x2', lerp(q[0], cx, kk).toFixed(1))
        line.setAttribute('y2', lerp(q[1], by, kk).toFixed(1))
        dot.setAttribute('cx', q[0].toFixed(1))
        dot.setAttribute('cy', q[1].toFixed(1))
        line.style.display = dot.style.display = ''
        line.style.opacity = dot.style.opacity = String(kk)
      })
      sfx('swipe', t0 + 0.1, -12)
    },
    arc(a, t0, t1) {
      FACT.route({ ...a, points: [a.from, a.to], mode: a.mode || 'plane', label: a.label }, t0, t1)
    }
  }
  /** 平面地图上的东西什么时候退场：下一次换镜头（换层的话等云盖住再收） */
  const flatEnd = (i) => {
    const n = nextMove(i)
    if (!n) return D + 1
    if (n.layer !== 'map' || n.hop) return n.P + 0.05
    return n.T0 + 0.4
  }
  mapActs.forEach(({ a, i }, k) => {
    if (!FACT[a.do]) return
    const r = info[i]
    const t0 = clamp(Number.isFinite(Number(a.at)) ? Number(a.at) : r.enter + 0.3 + k * 0.4, 0, Math.max(0, D - 0.2))
    const t1 = a.keep ? D + 1 : Number.isFinite(Number(a.until)) ? Number(a.until) : Math.max(t0 + 1.3, flatEnd(i))
    try {
      FACT[a.do](a, t0, t1, k)
    } catch (e) {
      warn(`第 ${i + 1} 镜（平面地图）的 ${a.do}：${e.message}`)
    }
  })

  // ── 视频那一层：推进云层后整屏播放 ──
  const videos = []
  for (const r of info) {
    if (r.layer !== 'video' || !r.moving || !r.vid) continue
    const vs = r.prevLayer === 'none' ? r.T0 : r.P
    const nx = info.find((q) => q.i > r.i && q.moving && (q.layer !== 'video' || q.vid))
    const ve = nx ? (nx.prevLayer !== nx.layer || nx.vid ? nx.P : nx.T0) : D + 1
    const src = (MG.asset && MG.asset(String(r.vid.src || ''))) || String(r.vid.src || '')
    if (!src) {
      warn(`第 ${r.i + 1} 镜的视频没有 src`)
      continue
    }
    const box = document.createElement('div')
    box.className = 'tg-vid'
    Object.assign(box.style, { width: W + 'px', height: H + 'px', display: 'none' })
    const inSec = Math.max(0, Number(r.vid.in) || 0)
    const rate = clamp(Number(r.vid.rate) || 1, 0.25, 4)
    const mk = (cls) => `<video class="${cls}" src="${esc(src)}" muted playsinline preload="auto" data-start="${(vs - inSec / rate).toFixed(3)}" data-rate="${rate}"></video>`
    box.innerHTML = r.vid.fit === 'contain' ? mk('bg') + mk('fg') : mk('main')
    vidRoot.appendChild(box)
    videos.push({ box, vs, ve, first: r.prevLayer === 'none', toVideo: Boolean(nx && nx.vid), els: [...box.querySelectorAll('video')], kb: r.vid.kenburns !== false })
  }

  // ── 云层的音效 ──
  for (const e of events) {
    sfx('whoosh', e.peak - 0.32, -10)
  }

  tl.to({}, { duration: 0.01 }, Math.max(0, D - 0.01))
  MG.add(tl)

  // ── 每帧 ──
  MG.onRender((t) => {
    // 各层的不透明度：交叉淡化时上面那层按权重透明，下面那层垫满
    const w = mixAt(t)
    const live = LAYERS.filter((k) => w[k] > 0.001)
    const top = live[live.length - 1]
    const op = (k) => (w[k] <= 0.001 ? 0 : k === top && live.length > 1 ? w[k] : 1)
    glCanvas.style.visibility = op('globe') > 0 ? '' : 'hidden'
    const flatOn = op('map') > 0
    flatCanvas.style.display = flatOn ? '' : 'none'
    flatRoot.style.display = flatOn ? '' : 'none'
    flatCanvas.style.opacity = flatRoot.style.opacity = String(op('map'))
    // 穿越：整个画面放大 + 模糊 + 微微提亮
    const pass = flight && phaseAt(events, t, flight)
    const fx = flight ? null : passFx(events, t)
    if (pass && flight.blur > 0) {
      // 运动由两个地理相机完成。仅留与模糊半径成比例的安全边，切点没有缩放阶跃。
      const weight = (1 - pass.k * pass.k) ** 3
      const radius = weight * flight.blur * u
      worldEl.style.filter = 'blur(' + radius.toFixed(2) + 'px)'
      worldEl.style.transform = 'scale(' + (1 + 5.5 * radius / Math.min(W,H)).toFixed(5) + ')'
    } else if (fx && fx.k > 0.003) {
      worldEl.style.filter = `blur(${(fx.k * 20 * u).toFixed(2)}px) brightness(${(1 + 0.08 * fx.k).toFixed(3)})`
      worldEl.style.transform = `scale(${fx.scale.toFixed(4)})`
    } else {
      worldEl.style.filter = 'none'
      worldEl.style.transform = 'none'
    }
    if (flatOn) {
      const v = flatViewAt(t)
      setView(v)
      drawBase(v)
      drawBorders(v)
      drawCarto(v)
      for (const it of items) if (t >= it.t0 - 0.02 && t <= it.t1 + 0.05) it.draw(fctx, t, v)
      for (const f of tracks) f(t, v)
      for (const a of anchors) {
        const on = t >= a.t0 - 0.02 && t <= a.t1 + 0.05
        if (!on) {
          if (a.on) {
            a.el.style.display = 'none'
            a.on = false
          }
          continue
        }
        const ll = a.follow ? a.follow(t) : a.ll
        const q = toScreen(ll, v)
        if (!a.on) {
          a.el.style.display = ''
          a.on = true
        }
        a.el.style.transform = `translate(${q[0].toFixed(2)}px,${(q[1] + (a.dy || 0)).toFixed(2)}px)`
      }
    } else for (const f of tracks) f(-1, null)
    for (const vd of videos) {
      const on = t >= vd.vs - XF && t < vd.ve + (vd.toVideo ? 0 : XF)
      vd.box.style.display = on ? '' : 'none'
      if (!on) continue
      vd.box.style.opacity = String((vd.first ? 1 : smooth(vd.vs - XF, vd.vs + XF, t)) * (vd.toVideo ? 1 : 1 - smooth(vd.ve - XF, vd.ve + XF, t)))
      // 慢推（穿越时的放大、模糊在 worldEl 上统一做）
      let sc = vd.kb ? 1 + 0.07 * c01((t - vd.vs) / Math.max(1, vd.ve - vd.vs)) : 1
      for (const el of vd.els) if (!el.classList.contains('bg')) el.style.transform = `scale(${sc.toFixed(4)})`
    }
    if (flight) {
      const opacity = pass ? smooth(0.06, 0.52, Math.abs(pass.k)) : 1
      uiRoot.style.opacity = String(opacity)
      flatRoot.style.opacity = String(opacity * op('map'))
    }
    clouds.draw(t)
  })
  return { globe, steps: info, events, switches, layerAt, flatViewAt }
}

if (typeof window !== 'undefined') {
  window.MGKit = window.MGKit || {}
  window.MGKit.travelglobe = { createTravelGlobe }
}
