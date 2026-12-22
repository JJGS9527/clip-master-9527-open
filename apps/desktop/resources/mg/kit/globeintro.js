/**
 * MGKit.globeintro —— 地图演示 风格 2「太空地球」：介绍一个国家 / 地区（地理、历史、政治制度、经济产业、社会结构、文化…）的视频。
 * 画面一开始是太空里一整颗地球（晨昏线、夜面灯光、云层、大气辉光、星空），镜头俯冲推近到要讲的地方，
 * 然后跟着解说一句一句飞：国家高亮 + 描边、城市标点、地名标注、照片卡（素材展示）、资料卡、大数字、飞线、章节标签，
 * 讲经济 / 政治 / 社会时用信息图面板：条形图、环形图、议会席位图、流程图、权力结构图、年代轴。
 *
 * 依赖：
 *   <script src="kb-mg://lib/d3/dist/d3.min.js"></script>
 *   <script src="kb-mg://lib/topojson/dist/topojson-client.min.js"></script>
 *   <script src="kb-mg://lib/topojson-server/dist/topojson-server.min.js"></script>
 *   <script src="kb-mg://lib/gsap/dist/gsap.min.js"></script>
 *   <script src="kb-mg://lib/mg/kit/geo.js"></script>
 *   <script src="kb-mg://lib/mg/kit/mapstory.js"></script>（可选：用它的道具图标 icon）
 *   页面：<canvas id="gl"></canvas><div id="ui"></div>
 *   <script type="module">
 *     import { createGlobeIntro } from 'kb-mg://lib/mg/kit/globeintro.js'
 *     MG.delay(createGlobeIntro({ canvas: '#gl', ui: '#ui', story: MG.params.story }))
 *   </script>
 *
 * story = { accent: '#ffc95c', regions: [...], shots: [...], sfx: true, clouds: true, frameY: 0.44（推近后目标点放在画面多高；太空全景固定在 0.53） }
 *
 * ── regions（要高亮的国家 / 区域，先声明，动作里 target 用 id）──
 *   { id, of: ['印度' | 'IN' | 'India', …]（几个国家合成一块）, poly: [[经, 纬], …]（手写区域）, color, label: '印度' | false, en: 'INDIA' }
 *   中国 / 印度的国界只在装了 china 数据包时能画（中国标准画法），没装时高亮会跳过并提醒。
 *
 * ── shots（一镜一句话；at = 开始秒数）──
 *   { at, cam, trans, acts: [...] }；不写 cam（也没写 trans）= 接着说：镜头接着慢推，上一镜的元素留着
 *   cam：'space'（太空全景）| 板块 id | 国家名 | [经, 纬] |
 *        { to: 上面任一种, space: true, span: 画面横跨多少度, alt: 离地高度（地球半径）, zoom: 1（>1 更近）, tilt: 俯仰（0 = 正俯视，45 = 斜看出地平线）,
 *          heading: 朝向（0 = 北在上）, orbit: 每秒绕目标转几度, spin: 太空全景时地球每秒转几度, drift: 每秒推近多少（0.02）, dur: 飞行秒数 }
 *   trans：'fly'（默认，远距离自动先拉高再俯冲）| 'cut' | 'fade'（压黑再亮起）
 *
 * ── acts（都按 at 秒出现；默认到下一个换镜头的镜开始时退场，keep: true 一直留着，until: 秒）──
 *   highlight { target, color, title: true | '文字', en, fill: 0.32, pulse: true }   区域填色 + 发光描边一笔画出 + 名字
 *   border    { target, color }                                                      只描边（一笔画出）
 *   pin       { pos, text, sub, color, size }                                          城市 / 地点：发光圆点 + 脉冲环 + 名字牌（带引线）
 *   label     { pos | target, text, sub, style: 'tag' | 'place' | 'big' }             地名标注（tag 带底板 / place 白字投影 / big 大字）
 *   photo     { image, pos, caption, sub, side: 'left' | 'right', slot: { x, y }, w: 0.56, ratio: 0.68 }  照片卡：放在画面上方（side 偏左 / 偏右、slot 指定屏幕位置），给了 pos 就从那个地点拉一根引线过来
 *   gallery   { images: [...], captions: [...], layout: 'fan' | 'row' | 'grid' }        一组照片（文化、美食、风景并排展示）
 *   card      { title, rows: [['首都', '新德里'], ['人口', '14.4', '亿']], side, icon }  资料卡（毛玻璃），数字自动滚动
 *   stat      { value, unit, label, pos }                                              大数字（滚动 + 单位）
 *   title     { text, en, kicker, sub }                                                大标题（开场 / 收尾）
 *   chapter   { text, en, index }                                                      章节标签（左上角「01 文化 CULTURE」）
 *   arc       { from: [经, 纬], to: [经, 纬], color, label }                            飞线（大圆弧，光头拖尾）
 *   dots      { points: [[经, 纬], …] | [{ pos, text }], color }                       一片发光点（城市分布）
 *   icon      { icon, pos, size, text }                                                道具图标（和风格 1 同一套：ship coin crown tree …；或 emoji）
 *   clear     { ids: [动作 id…] }
 *   card 另有 source（数据来源脚注）。
 *
 * ── 信息图面板（讲经济、政治、社会结构用；画面上方一块大的深色面板，背后的地球压暗，内容一项一项出来）──
 *   共用字段：title, en（右上角英文眉题）, note（底下一句说明）, source（来源脚注）, color, w（宽占画面比例，竖屏默认 0.9）, y（上沿，默认 0.1）,
 *            side: 'left' | 'right' | 'center', dim（背后压暗 0..1，false 不压暗）, gap（条目之间的间隔秒）
 *   条目写成对象时可以带 at（秒）：这一项在那一刻出来（工具按 word 算好）；不写就依次排开。面板太高会整体缩小，不压字幕。
 *   bars      { rows: [['美国', 32.6], ['中国', 21.5, '红'], { label, value, color, unit, at }], unit, max, hl: '印度' | ['印度'] }   横向条形图（排名、对比）；hl 的那一行用强调色，其余灰蓝
 *   donut     { items: [['服务业', 53], ['工业', 26], ['农业', 21]], unit: '%', total, center, centerSub, hl }                         环形图 + 图例（构成、占比）
 *   seats     { parties: [['执政联盟', 293, '橙'], ['反对派联盟', 234, '蓝']], total: 543, majority: 272, majorityLabel, totalLabel, dur } 议会席位半圆图（每点一席，过半线）
 *   flow      { steps: [{ text, sub, icon }], dir: 'down' | 'right' }                                                                       流程（选举、立法、产业链）
 *   org       { nodes: [{ id, text, sub, parent, rel, color }] }                                                                         权力结构 / 组织架构图（一个根 → 几列 → 列里往下排）
 *   timeline  { items: [['1947', '独立', '说明'], { year, text, sub, at }] }                                                              年代轴
 * 位置 pos：[经, 纬] | 板块 id | { x, y }（屏幕 0..1）
 * 画面下沿 28% 留给字幕（竖屏），资料卡、照片不往那里放。
 *
 * 底图：自带 NASA Blue Marble 4096 像素卫星图 + Black Marble 夜景（公共领域）；云层贴图 Solar System Scope（CC BY 4.0，需署名）。
 * 装了 earth-hd 数据包：推近到国家 / 城市时自动换高清瓦片（NASA GIBS，公共领域），不发糊。
 */
import { flightOptions } from './globe-flight.js'
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'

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
const wrap180 = (l) => ((((l + 180) % 360) + 360) % 360) - 180
/** 数据来源脚注：没写「来源 / 数据 / 资料」前缀的补一个「来源：」 */
const sourceText = (s) => (/^\s*(来源|数据|资料|注|source)/i.test(String(s)) ? String(s) : `来源：${s}`)
/** 「1,234.5」「32.6」→ 数字；认不出返回 NaN */
const numOf = (v) => (typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/,/g, '')))
/** 信息图面板（要压暗地球、占画面上大半的那几种） */
const PANEL_KINDS = new Set(['bars', 'donut', 'seats', 'flow', 'org', 'timeline'])
/** 面板里的条目 / 色块默认配色（第一项用强调色） */
const SERIES = ['#4ea8ff', '#3ddc84', '#ff6fae', '#a77bff', '#2fd3c9', '#ff9f2e', '#8ea3c4', '#ffd84a']
const SANS = "'Noto Sans SC','Source Han Sans SC','Microsoft YaHei','PingFang SC',sans-serif"
const SERIF = "'Noto Serif SC','Source Han Serif SC','Songti SC',Georgia,serif"
const TEX = 'kb-mg://lib/mg/assets/'

/** 经纬度 → 单位球面（和 SphereGeometry 默认贴图方向一致：经度 -180 在 -X，0 在 +X，90 在 -Z） */
export function ll2v(lon, lat, r = 1) {
  const cl = Math.cos(lat * DEG)
  return new THREE.Vector3(r * cl * Math.cos(lon * DEG), r * Math.sin(lat * DEG), -r * cl * Math.sin(lon * DEG))
}
function v2ll(v) {
  const n = v.clone().normalize()
  return [Math.atan2(-n.z, n.x) / DEG, Math.asin(clamp(n.y, -1, 1)) / DEG]
}
/** 当地的东、北方向（单位向量） */
function eastNorth(lon, lat) {
  const lo = lon * DEG
  const la = lat * DEG
  const east = new THREE.Vector3(-Math.sin(lo), 0, -Math.cos(lo))
  const north = new THREE.Vector3(-Math.sin(la) * Math.cos(lo), Math.cos(la), Math.sin(la) * Math.sin(lo))
  return { east, north }
}
/** 两点之间的大圆角距（度） */
function angDist(a, b) {
  return ll2v(a[0], a[1]).angleTo(ll2v(b[0], b[1])) / DEG
}
/** 大圆插值 */
function slerpLL(a, b, k) {
  const va = ll2v(a[0], a[1])
  const vb = ll2v(b[0], b[1])
  const ang = va.angleTo(vb)
  if (ang < 1e-6) return a.slice()
  const s = Math.sin(ang)
  const v = va.multiplyScalar(Math.sin((1 - k) * ang) / s).add(vb.multiplyScalar(Math.sin(k * ang) / s))
  return v2ll(v)
}

// ── 颜色 ─────────────────────────────────────────────────────────────
const NAMED = {
  orange: '#ff9f2e', 橙: '#ff9f2e', saffron: '#ff9933', 藏红: '#ff9933', red: '#ff4d4f', 红: '#ff4d4f', gold: '#ffc95c', 金: '#ffc95c', yellow: '#ffd84a', 黄: '#ffd84a',
  green: '#3ddc84', 绿: '#3ddc84', teal: '#2fd3c9', 青: '#2fd3c9', blue: '#4ea8ff', 蓝: '#4ea8ff', purple: '#a77bff', 紫: '#a77bff', pink: '#ff6fae', 粉: '#ff6fae', white: '#ffffff', 白: '#ffffff'
}
const PALETTE = ['#ffc95c', '#4ea8ff', '#3ddc84', '#ff6fae', '#a77bff', '#2fd3c9', '#ff9f2e']
const colorOf = (c, i) => (c && NAMED[c] ? NAMED[c] : /^#|^rgb/i.test(String(c || '')) ? String(c) : PALETTE[(i || 0) % PALETTE.length])

// ── 着色器 ───────────────────────────────────────────────────────────
const VS = /* glsl */ `
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`
/** 地球：柔和晨昏线 + 夜面灯光 + 海面高光 + 边缘大气 */
const EARTH_FS = /* glsl */ `
uniform sampler2D map; uniform sampler2D nightMap; uniform vec3 sunDir; uniform vec3 atmo; uniform float nightGain; uniform float gain;
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main() {
  vec3 n = normalize(vN);
  float d = dot(n, sunDir);
  float lit = smoothstep(-0.14, 0.38, d);
  vec3 col = texture2D(map, vUv).rgb;
  vec3 c = col * (0.035 + lit * 1.05) * gain;
  vec3 night = texture2D(nightMap, vUv).rgb;
  c += night * night * vec3(1.0, 0.78, 0.48) * 2.2 * nightGain * (1.0 - smoothstep(-0.25, 0.08, d));
  vec3 V = normalize(cameraPosition - vW);
  // 海面一层很淡的大片反光（蓝色多于红色的地方当海）；不做尖锐的高光点——推近以后它会变成海上一个发亮的小点
  float sea = smoothstep(0.02, 0.12, col.b - col.r);
  vec3 H = normalize(sunDir + V);
  c += vec3(0.7, 0.8, 1.0) * pow(max(dot(n, H), 0.0), 8.0) * 0.06 * sea * lit;
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  c += atmo * rim * (0.08 + 0.9 * lit);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
/** 高清局部贴片：和地球同样的光照，边缘羽化，按镜头高度淡入 */
const PATCH_FS = /* glsl */ `
uniform sampler2D map; uniform vec3 sunDir; uniform vec3 atmo; uniform float alpha; uniform float gain; uniform vec2 feather;
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main() {
  vec3 n = normalize(vN);
  float d = dot(n, sunDir);
  float lit = smoothstep(-0.14, 0.38, d);
  vec4 tex = texture2D(map, vUv);
  vec3 c = tex.rgb * (0.035 + lit * 1.05) * gain;
  vec3 V = normalize(cameraPosition - vW);
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  c += atmo * rim * (0.08 + 0.9 * lit);
  float ex = min(smoothstep(0.0, feather.x, vUv.x), smoothstep(0.0, feather.x, 1.0 - vUv.x));
  float ey = min(smoothstep(0.0, feather.y, vUv.y), smoothstep(0.0, feather.y, 1.0 - vUv.y));
  gl_FragColor = vec4(c, alpha * ex * ey * tex.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
/** 区域高亮贴片：颜色不受晨昏影响太多（夜面也看得见），opacity 由动画控制 */
const OVERLAY_FS = /* glsl */ `
uniform sampler2D map; uniform vec3 sunDir; uniform float alpha;
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main() {
  vec4 tex = texture2D(map, vUv);
  float lit = 0.55 + 0.45 * smoothstep(-0.2, 0.3, dot(normalize(vN), sunDir));
  gl_FragColor = vec4(tex.rgb * lit, tex.a * alpha);
  #include <colorspace_fragment>
}`
const CLOUD_FS = /* glsl */ `
uniform sampler2D map; uniform vec3 sunDir; uniform float drift; uniform float alpha;
varying vec3 vN; varying vec3 vW; varying vec2 vUv;
void main() {
  vec3 n = normalize(vN);
  float lit = smoothstep(-0.12, 0.4, dot(n, sunDir));
  float a = texture2D(map, vUv + vec2(drift, 0.0)).r;
  gl_FragColor = vec4(vec3(1.0) * (0.04 + lit), a * 0.8 * (0.2 + 0.8 * lit) * alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`
const HALO_VS = /* glsl */ `
varying vec3 vW; varying vec3 vC;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const HALO_FS = /* glsl */ `
uniform vec3 color; uniform float power; uniform float strength; uniform vec3 sunDir; uniform float inner; uniform float outer;
varying vec3 vW; varying vec3 vC;
void main() {
  vec3 dir = normalize(vW - cameraPosition);
  vec3 oc = vC - cameraPosition;
  vec3 perp = oc - dir * dot(oc, dir);
  float d = length(perp);
  float f = pow(clamp((outer - d) / (outer - inner), 0.0, 1.0), power) * strength;
  float lit = 1.0;
  if (d > 1e-4) lit = 0.12 + 0.88 * smoothstep(-0.4, 0.55, dot(-perp / d, sunDir));
  gl_FragColor = vec4(color * f * lit, f * lit);
}`

// ── 页面样式（u = 短边 / 1080） ───────────────────────────────────────
const CSS = (u, accent) => `
.gi-root{position:absolute;left:0;top:0;overflow:hidden;pointer-events:none;font-family:${SANS};color:#fff}
.gi-a{position:absolute;left:0;top:0;will-change:transform}
.gi-in{position:absolute;left:0;top:0}
.gi-dot{position:absolute;left:${-10 * u}px;top:${-10 * u}px;width:${20 * u}px;height:${20 * u}px;border-radius:50%;background:var(--c,${accent});border:${3.5 * u}px solid #fff;box-sizing:border-box;box-shadow:0 0 ${14 * u}px var(--c,${accent}),0 0 ${4 * u}px rgba(0,0,0,.6)}
.gi-ring{position:absolute;left:${-10 * u}px;top:${-10 * u}px;width:${20 * u}px;height:${20 * u}px;border-radius:50%;border:${3 * u}px solid var(--c,${accent});box-sizing:border-box}
.gi-stem{position:absolute;left:${-1.5 * u}px;width:${3 * u}px;background:linear-gradient(to top,rgba(255,255,255,.95),rgba(255,255,255,.35));transform-origin:50% 100%}
.gi-tag{position:absolute;left:0;bottom:0;transform:translateX(-50%);white-space:nowrap;padding:${10 * u}px ${22 * u}px ${11 * u}px;border-radius:${14 * u}px;background:rgba(9,13,24,.66);border:${1.5 * u}px solid rgba(255,255,255,.22);box-shadow:0 ${10 * u}px ${30 * u}px rgba(0,0,0,.4);backdrop-filter:blur(${8 * u}px);text-align:center}
.gi-tag b{display:block;font-size:${44 * u}px;font-weight:900;line-height:1.1;letter-spacing:.02em}
.gi-tag i{display:block;font-style:normal;font-size:${20 * u}px;font-weight:700;letter-spacing:.24em;opacity:.78;margin-top:${4 * u}px;text-transform:uppercase}
.gi-tag::before{content:'';position:absolute;left:${16 * u}px;right:${16 * u}px;top:0;height:${3 * u}px;border-radius:${3 * u}px;background:var(--c,${accent})}
.gi-place{position:absolute;left:0;top:0;transform:translate(-50%,-50%);white-space:nowrap;text-align:center;text-shadow:0 ${2 * u}px ${8 * u}px rgba(0,0,0,.85),0 0 ${2 * u}px rgba(0,0,0,.9)}
.gi-place b{display:block;font-size:${40 * u}px;font-weight:800;letter-spacing:.06em}
.gi-place i{display:block;font-style:normal;font-size:${19 * u}px;font-weight:700;letter-spacing:.3em;opacity:.85;text-transform:uppercase}
.gi-big{position:absolute;left:0;top:0;transform:translate(-50%,-50%);white-space:nowrap;text-align:center}
.gi-big b{display:block;font-size:${104 * u}px;font-weight:900;letter-spacing:.08em;line-height:1;text-shadow:0 ${6 * u}px ${26 * u}px rgba(0,0,0,.7)}
.gi-big i{display:block;font-style:normal;font-size:${30 * u}px;font-weight:800;letter-spacing:.5em;margin-top:${12 * u}px;color:var(--c,${accent});text-shadow:0 ${2 * u}px ${10 * u}px rgba(0,0,0,.8);padding-left:.5em}
.gi-photo{position:absolute;left:0;top:0;background:#fbfaf7;padding:${10 * u}px ${10 * u}px 0;border-radius:${16 * u}px;box-shadow:0 ${22 * u}px ${50 * u}px rgba(0,0,0,.55),0 0 0 ${1 * u}px rgba(255,255,255,.4)}
.gi-photo .im{overflow:hidden;border-radius:${9 * u}px;background:#222}
.gi-photo img{display:block;width:100%;height:100%;object-fit:cover;transform-origin:50% 50%}
.gi-photo .cap{padding:${12 * u}px ${8 * u}px ${14 * u}px;color:#141414;font-size:${32 * u}px;font-weight:900;line-height:1.15;display:flex;align-items:baseline;gap:${12 * u}px}
.gi-photo .cap small{font-size:${19 * u}px;font-weight:700;color:#7a756b;letter-spacing:.14em;text-transform:uppercase}
.gi-photo .cap::before{content:'';flex:none;width:${8 * u}px;height:${24 * u}px;border-radius:${3 * u}px;background:var(--c,${accent});align-self:center}
.gi-glass{position:absolute;left:0;top:0;padding:${28 * u}px ${34 * u}px ${24 * u}px;border-radius:${26 * u}px;background:linear-gradient(160deg,rgba(24,32,52,.78),rgba(8,11,20,.74));border:${1.5 * u}px solid rgba(255,255,255,.2);box-shadow:0 ${24 * u}px ${60 * u}px rgba(0,0,0,.5);backdrop-filter:blur(${14 * u}px)}
.gi-glass h4{margin:0 0 ${16 * u}px;font-size:${36 * u}px;font-weight:900;letter-spacing:.04em;display:flex;align-items:center;gap:${14 * u}px}
.gi-glass h4::before{content:'';width:${10 * u}px;height:${34 * u}px;border-radius:${4 * u}px;background:var(--c,${accent})}
.gi-row{display:flex;align-items:baseline;justify-content:space-between;gap:${40 * u}px;padding:${11 * u}px 0;border-top:${1 * u}px solid rgba(255,255,255,.12)}
.gi-row span{font-size:${26 * u}px;font-weight:600;opacity:.72;white-space:nowrap}
.gi-row b{font-size:${40 * u}px;font-weight:900;white-space:nowrap}
.gi-row b small{font-size:${24 * u}px;font-weight:700;opacity:.8;margin-left:${6 * u}px}
.gi-stat{position:absolute;left:0;top:0;transform:translate(-50%,-50%);text-align:center;white-space:nowrap}
.gi-stat b{font-size:${150 * u}px;font-weight:900;line-height:1;color:var(--c,${accent});text-shadow:0 ${8 * u}px ${30 * u}px rgba(0,0,0,.65);font-variant-numeric:tabular-nums}
.gi-stat b small{font-size:${54 * u}px;margin-left:${10 * u}px;color:#fff}
.gi-stat i{display:block;font-style:normal;font-size:${34 * u}px;font-weight:800;margin-top:${6 * u}px;text-shadow:0 ${2 * u}px ${10 * u}px rgba(0,0,0,.8)}
.gi-title{position:absolute;left:0;top:0;transform:translate(-50%,-50%);text-align:center;white-space:nowrap}
.gi-title .k{font-size:${26 * u}px;font-weight:800;letter-spacing:.42em;color:var(--c,${accent});padding-left:.42em;text-shadow:0 ${2 * u}px ${10 * u}px rgba(0,0,0,.8)}
.gi-title .t{font-size:${150 * u}px;font-weight:900;line-height:1.05;letter-spacing:.06em;text-shadow:0 ${8 * u}px ${40 * u}px rgba(0,0,0,.75)}
.gi-title .e{font-size:${34 * u}px;font-weight:700;letter-spacing:.62em;opacity:.9;padding-left:.62em;margin-top:${6 * u}px}
.gi-title .s{font-size:${32 * u}px;font-weight:700;opacity:.86;margin-top:${18 * u}px;letter-spacing:.12em}
.gi-title .ln{height:${3 * u}px;margin:${18 * u}px auto 0;background:linear-gradient(90deg,transparent,var(--c,${accent}),transparent);width:${420 * u}px}
.gi-chap{position:absolute;left:${54 * u}px;top:${64 * u}px;display:flex;align-items:center;gap:${18 * u}px;white-space:nowrap}
.gi-chap .n{font-size:${64 * u}px;font-weight:900;color:var(--c,${accent});font-variant-numeric:tabular-nums;text-shadow:0 ${4 * u}px ${16 * u}px rgba(0,0,0,.6)}
.gi-chap .bar{width:${4 * u}px;height:${70 * u}px;background:rgba(255,255,255,.75)}
.gi-chap .tx b{display:block;font-size:${44 * u}px;font-weight:900;text-shadow:0 ${3 * u}px ${12 * u}px rgba(0,0,0,.7)}
.gi-chap .tx i{display:block;font-style:normal;font-size:${20 * u}px;font-weight:700;letter-spacing:.4em;opacity:.8}
.gi-icon{position:absolute;left:0;top:0;text-align:center;filter:drop-shadow(0 ${6 * u}px ${10 * u}px rgba(0,0,0,.5))}
.gi-icon .em{font-size:${90 * u}px;line-height:1}
.gi-icon .sv svg{width:100%;height:100%}
.gi-icon .tx{font-size:${30 * u}px;font-weight:900;margin-top:${4 * u}px;white-space:nowrap;text-shadow:0 ${2 * u}px ${8 * u}px rgba(0,0,0,.85)}
.gi-lead{position:absolute;left:0;top:0;overflow:visible}
.gi-fade{position:absolute;left:0;top:0;background:#000;opacity:0}
.gi-vig{position:absolute;left:0;top:0;background:radial-gradient(ellipse at 50% 42%,rgba(0,0,0,0) 55%,rgba(0,0,0,.42) 100%)}
.gi-sub-shade{position:absolute;left:0;bottom:0;width:100%;background:linear-gradient(to top,rgba(0,0,0,.45),rgba(0,0,0,0))}
.gi-glass .src{margin-top:${12 * u}px;font-size:${18 * u}px;font-weight:600;opacity:.5;letter-spacing:.03em}
.gi-dimbg{position:absolute;left:0;top:0;background:radial-gradient(ellipse at 50% 38%,rgba(2,5,12,.6) 0%,rgba(2,5,12,.88) 78%)}
.gi-panel{position:absolute;left:0;top:0;box-sizing:border-box;padding:${30 * u}px ${36 * u}px ${24 * u}px;border-radius:${28 * u}px;background:linear-gradient(160deg,rgba(24,33,56,.98),rgba(8,11,21,.97));border:${1.5 * u}px solid rgba(255,255,255,.18);box-shadow:0 ${26 * u}px ${70 * u}px rgba(0,0,0,.55)}
.gi-panel .hd{display:flex;align-items:center;gap:${14 * u}px;margin-bottom:${20 * u}px;white-space:nowrap}
.gi-panel .hd::before{content:'';flex:none;width:${10 * u}px;height:${40 * u}px;border-radius:${4 * u}px;background:var(--c,${accent})}
.gi-panel .hd b{flex:none;max-width:78%;font-size:${40 * u}px;font-weight:900;letter-spacing:.03em;overflow:hidden;text-overflow:ellipsis}
.gi-panel .hd i{flex:1;min-width:0;text-align:right;overflow:hidden;text-overflow:ellipsis;font-style:normal;font-size:${19 * u}px;font-weight:700;letter-spacing:.24em;opacity:.55;text-transform:uppercase;padding-left:${16 * u}px}
.gi-panel .nt{margin-top:${16 * u}px;font-size:${24 * u}px;font-weight:700;opacity:.85;line-height:1.4}
.gi-panel .ft{margin-top:${16 * u}px;padding-top:${12 * u}px;border-top:${1 * u}px solid rgba(255,255,255,.1);font-size:${19 * u}px;font-weight:600;opacity:.5;letter-spacing:.03em}
.gi-bars .row{display:flex;align-items:center;gap:${16 * u}px;padding:${8 * u}px 0}
.gi-bars .l{flex:none;font-size:${28 * u}px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.9}
.gi-bars .tr{flex:1;min-width:0;height:${30 * u}px;border-radius:${7 * u}px;background:rgba(255,255,255,.07);overflow:hidden}
.gi-bars .br{height:100%;border-radius:${7 * u}px;background-color:var(--bc);background-image:linear-gradient(180deg,rgba(255,255,255,.3),rgba(255,255,255,0) 65%);transform-origin:0 50%}
.gi-bars .v{flex:none;text-align:right;font-size:${32 * u}px;font-weight:900;white-space:nowrap;font-variant-numeric:tabular-nums}
.gi-bars .v small{font-size:${20 * u}px;font-weight:700;opacity:.7;margin-left:${4 * u}px}
.gi-bars .row.hl .l,.gi-bars .row.hl .v{color:var(--c,${accent});opacity:1}
.gi-bars .row.hl .br{box-shadow:0 0 ${18 * u}px var(--bc)}
.gi-donut .bd{display:flex;align-items:center;gap:${30 * u}px}
.gi-donut .ring{position:relative;flex:none}
.gi-donut .ring svg{display:block;overflow:visible}
.gi-donut .cv{position:absolute;left:0;top:0;width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;white-space:nowrap}
.gi-donut .cv b{font-size:${56 * u}px;font-weight:900;line-height:1;color:var(--c,${accent});font-variant-numeric:tabular-nums}
.gi-donut .cv b small{font-size:${24 * u}px;margin-left:${2 * u}px}
.gi-donut .cv i{font-style:normal;font-size:${22 * u}px;font-weight:700;opacity:.75;margin-top:${6 * u}px}
.gi-donut .lg{flex:1;min-width:0}
.gi-donut .it{display:flex;align-items:center;gap:${12 * u}px;padding:${9 * u}px 0;border-top:${1 * u}px solid rgba(255,255,255,.1)}
.gi-donut .it:first-child{border-top:0}
.gi-donut .sw,.gi-seats .sw{flex:none;width:${18 * u}px;height:${18 * u}px;border-radius:${5 * u}px;background:var(--bc)}
.gi-donut .it span{flex:1;min-width:0;font-size:${27 * u}px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gi-donut .it b{font-size:${32 * u}px;font-weight:900;font-variant-numeric:tabular-nums;white-space:nowrap}
.gi-donut .it b small{font-size:${19 * u}px;opacity:.7;margin-left:${3 * u}px}
.gi-seats .bd{position:relative}
.gi-seats svg{display:block;overflow:visible;margin:0 auto}
.gi-seats .tot{position:absolute;left:50%;transform:translateX(-50%);text-align:center;white-space:nowrap}
.gi-seats .tot b{display:block;font-size:${64 * u}px;font-weight:900;line-height:1;font-variant-numeric:tabular-nums}
.gi-seats .tot i{display:block;font-style:normal;font-size:${21 * u}px;font-weight:700;opacity:.7;margin-top:${4 * u}px}
.gi-seats .mj{position:absolute;left:50%;transform:translateX(-50%);font-size:${21 * u}px;font-weight:800;color:var(--c,${accent});white-space:nowrap}
.gi-seats .lg{display:flex;flex-wrap:wrap;justify-content:center;gap:${10 * u}px ${28 * u}px;margin-top:${16 * u}px}
.gi-seats .it{display:flex;align-items:center;gap:${10 * u}px;white-space:nowrap}
.gi-seats .sw{border-radius:50%}
.gi-seats .it span{font-size:${25 * u}px;font-weight:700;opacity:.9}
.gi-seats .it b{font-size:${30 * u}px;font-weight:900;font-variant-numeric:tabular-nums}
.gi-flow .st{display:flex;align-items:center;gap:${18 * u}px}
.gi-flow .no{flex:none;width:${54 * u}px;height:${54 * u}px;border-radius:50%;background:var(--c,${accent});color:#141414;font-size:${28 * u}px;font-weight:900;display:flex;align-items:center;justify-content:center}
.gi-flow .bx{flex:1;min-width:0;padding:${14 * u}px ${20 * u}px;border-radius:${14 * u}px;background:rgba(255,255,255,.07);border:${1 * u}px solid rgba(255,255,255,.12)}
.gi-flow .bx b{display:block;font-size:${30 * u}px;font-weight:900;line-height:1.25}
.gi-flow .bx i{display:block;font-style:normal;font-size:${22 * u}px;font-weight:600;opacity:.72;margin-top:${4 * u}px;line-height:1.35}
.gi-flow .ar{position:relative;height:${28 * u}px;width:${3 * u}px;margin-left:${25.5 * u}px;background:linear-gradient(to bottom,var(--c,${accent}),rgba(255,255,255,.25));transform-origin:50% 0}
.gi-flow .ar::after{content:'';position:absolute;left:${-7 * u}px;bottom:${-6 * u}px;border-left:${8.5 * u}px solid transparent;border-right:${8.5 * u}px solid transparent;border-top:${10 * u}px solid rgba(255,255,255,.6)}
.gi-flow.h .bd{display:flex;align-items:center}
.gi-flow.h .st{flex:1;min-width:0;flex-direction:column;text-align:center;gap:${12 * u}px}
.gi-flow.h .bx{width:100%;box-sizing:border-box}
.gi-flow.h .ar{flex:none;width:${34 * u}px;height:${3 * u}px;margin:0 ${8 * u}px;transform-origin:0 50%;background:linear-gradient(to right,var(--c,${accent}),rgba(255,255,255,.25))}
.gi-flow.h .ar::after{left:auto;right:${-8 * u}px;bottom:${-7 * u}px;border-left:${10 * u}px solid rgba(255,255,255,.6);border-top:${8.5 * u}px solid transparent;border-bottom:${8.5 * u}px solid transparent;border-right:0}
.gi-org .bd{position:relative}
.gi-org svg{position:absolute;left:0;top:0;overflow:visible}
.gi-org .nd{position:absolute;box-sizing:border-box;border-radius:${12 * u}px;padding:0 ${12 * u}px;display:flex;flex-direction:column;justify-content:center;overflow:hidden;white-space:nowrap}
.gi-org .nd b{font-weight:900;line-height:1.2;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.gi-org .nd i{font-style:normal;font-weight:600;opacity:.75;margin-top:${3 * u}px;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.gi-org .rt{background:var(--nc);color:#121212;align-items:center;text-align:center;box-shadow:0 0 ${24 * u}px var(--nc)}
.gi-org .rt i{opacity:.7}
.gi-org .hn{background:linear-gradient(180deg,rgba(255,255,255,.17),rgba(255,255,255,.06));border:${2 * u}px solid var(--nc);align-items:center;text-align:center}
.gi-org .cn{background:rgba(255,255,255,.06);border:${1 * u}px solid rgba(255,255,255,.14);border-left:${6 * u}px solid var(--nc)}
.gi-org .rel{position:absolute;transform:translate(-50%,-50%);font-size:${17 * u}px;font-weight:800;padding:${2 * u}px ${10 * u}px;border-radius:${20 * u}px;background:#0b1020;border:${1 * u}px solid var(--c,${accent});color:var(--c,${accent});white-space:nowrap}
.gi-tline .bd{position:relative;padding-left:${46 * u}px}
.gi-tline .sp{position:absolute;left:${14 * u}px;top:${14 * u}px;bottom:${14 * u}px;width:${3 * u}px;background:linear-gradient(to bottom,var(--c,${accent}),rgba(255,255,255,.15));transform-origin:50% 0}
.gi-tline .it{position:relative;display:flex;align-items:baseline;gap:${18 * u}px;padding:${10 * u}px 0}
.gi-tline .it::before{content:'';position:absolute;left:${-38.5 * u}px;top:${24 * u}px;width:${16 * u}px;height:${16 * u}px;border-radius:50%;background:var(--c,${accent});box-shadow:0 0 ${12 * u}px var(--c,${accent})}
.gi-tline .y{flex:none;min-width:${104 * u}px;font-size:${38 * u}px;font-weight:900;line-height:1.1;color:var(--c,${accent});font-variant-numeric:tabular-nums;white-space:nowrap}
.gi-tline .tx{flex:1;min-width:0}
.gi-tline .tx b{display:block;font-size:${29 * u}px;font-weight:800;line-height:1.3}
.gi-tline .tx i{display:block;font-style:normal;font-size:${21 * u}px;font-weight:600;opacity:.7;line-height:1.35;margin-top:${2 * u}px}
`

// ── 小工具：发光点贴图 ─────────────────────────────────────────────────
function glowTexture(color, core = 0.18) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(core, color)
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** 区域的外框（经纬度，跨 180° 时 e > 180） */
function boundsOf(feature) {
  const b = window.d3.geoBounds(feature)
  let [w, s] = b[0]
  let [e, n] = b[1]
  if (e < w) e += 360
  return { w, s, e, n }
}

/** 球面贴片（经度 w→e，纬度 s→n）的几何：SphereGeometry 的一块，UV 0..1 铺满这一块 */
function patchGeometry(box, r, seg = 64) {
  const phiStart = (box.w + 180) * DEG
  const phiLength = (box.e - box.w) * DEG
  const thetaStart = (90 - box.n) * DEG
  const thetaLength = (box.n - box.s) * DEG
  const ws = clamp(Math.round(seg * (box.e - box.w) / 30), 12, 160)
  const hs = clamp(Math.round(seg * (box.n - box.s) / 30), 12, 120)
  return new THREE.SphereGeometry(r, ws, hs, phiStart, phiLength, thetaStart, thetaLength)
}

/** 等距圆柱画布（覆盖 box，每度 ppd 像素）+ 对应的 d3 投影 */
function boxCanvas(box, ppd) {
  const w = Math.max(8, Math.round((box.e - box.w) * ppd))
  const h = Math.max(8, Math.round((box.n - box.s) * ppd))
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')
  const cLon = (box.w + box.e) / 2
  const k = ppd / DEG
  const proj = window.d3.geoEquirectangular().rotate([-cLon, 0]).scale(k).translate([(cLon - box.w) * ppd, box.n * ppd]).precision(0.3)
  const path = window.d3.geoPath(proj, ctx)
  return { c, ctx, path, proj, w, h }
}

// ── GIBS 等距圆柱瓦片（earth-hd）：第 z 级每块 288/2^z 度、512 像素，左上角 (-180, 90) ───────────
const gibsSpan = (z) => 288 / 2 ** z
const gibsPPD = (z) => 512 / gibsSpan(z)
async function loadTile(layer, z, y, x, deadline) {
  const signal = AbortSignal.timeout(Math.max(1, Math.ceil(deadline - performance.now())))
  const r = await fetch(`kb-mg://data/earth-hd/${layer}/${z}/${y}/${x}.jpg`, { signal })
  if (!r.ok) throw new Error(String(r.status))
  return createImageBitmap(await r.blob())
}
/** 把 box 范围内第 z 级的瓦片拼成一张画布（缺的块透明 → 贴片那里透出底图） */
async function stitch(layer, box, z, deadline) {
  const span = gibsSpan(z)
  const ppd = gibsPPD(z)
  const cols = Math.ceil(360 / span - 1e-9)
  const rows = Math.ceil(180 / span - 1e-9)
  const w = Math.round((box.e - box.w) * ppd)
  const h = Math.round((box.n - box.s) * ppd)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')
  const i0 = Math.floor((box.w + 180) / span)
  const i1 = Math.floor((box.e + 180 - 1e-9) / span)
  const j0 = clamp(Math.floor((90 - box.n) / span), 0, rows - 1)
  const j1 = clamp(Math.floor((90 - box.s - 1e-9) / span), 0, rows - 1)
  const jobs = []
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) jobs.push([i, j])
  let miss = 0
  let next = 0
  const lane = async () => {
    while (next < jobs.length) {
      const [i, j] = jobs[next++]
      if (performance.now() > deadline) {
        miss += 1
        continue
      }
      const x = ((i % cols) + cols) % cols
      try {
        const bm = await loadTile(layer, z, j, x, deadline)
        const lonW = -180 + i * span
        const latN = 90 - j * span
        g.drawImage(bm, Math.round((lonW - box.w) * ppd), Math.round((box.n - latN) * ppd), Math.ceil(span * ppd) + 1, Math.ceil(span * ppd) + 1)
        bm.close && bm.close()
      } catch (e) {
        miss += 1
      }
    }
  }
  await Promise.all(Array.from({ length: 10 }, lane))
  return { canvas: c, miss, total: jobs.length }
}

// ════════════════════════════════════════════════════════════════════════
export async function createGlobeIntro(opts = {}) {
  const story = opts.story || {}
  const flight = flightOptions(story.flight)
  const W = MG.config.width
  const H = MG.config.height
  const D = MG.config.duration
  const u = Math.min(W, H) / 1080
  const portrait = H > W * 1.05
  const accent = colorOf(story.accent || 'gold')
  // 竖屏：目标点在 44%（上面 11%–32% 是照片卡 / 资料卡那一条，下面 75% 是字幕）
  const frameY = clamp(Number(story.frameY) || (portrait ? 0.44 : 0.46), 0.25, 0.6)
  const G = window.MGKit && window.MGKit.geo
  if (!G) throw new Error('globeintro 要先引入 geo.js')
  if (!window.d3) throw new Error('globeintro 要先引入 d3')
  const rnd = MG.random ? MG.random(Number(story.seed) || 11) : Math.random
  const sfxOn = story.sfx !== false
  const sfxGain = Number(story.sfxGain) || 0
  const sfxList = []
  const sfx = (id, at, gain) => {
    if (sfxOn && Number.isFinite(at) && at >= 0 && at < D) sfxList.push({ id, at, gain: (gain ?? -12) + sfxGain })
  }
  const hasHD = ((MG.config && MG.config.data) || []).includes('earth-hd')

  // ── 画布 / 渲染器 ──
  const canvas = typeof opts.canvas === 'string' ? document.querySelector(opts.canvas) : opts.canvas
  const ui = typeof opts.ui === 'string' ? document.querySelector(opts.ui) : opts.ui
  if (!canvas || !ui) throw new Error('globeintro：找不到 canvas / ui 元素')
  Object.assign(canvas.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px' })
  Object.assign(ui.style, { position: 'absolute', left: '0', top: '0', width: W + 'px', height: H + 'px', overflow: 'hidden' })
  const style = document.createElement('style')
  style.textContent = CSS(u, accent)
  document.head.appendChild(style)
  const root = document.createElement('div')
  root.className = 'gi-root'
  root.style.width = W + 'px'
  root.style.height = H + 'px'
  ui.appendChild(root)
  if (document.fonts && document.fonts.ready) await document.fonts.ready

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.0
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#010208')
  const vfov = portrait ? 46 : 34
  const camera = new THREE.PerspectiveCamera(vfov, W / H, 0.0005, 400)
  const hHalf = Math.atan(Math.tan((vfov * DEG) / 2) * (W / H))
  const vHalf = (vfov * DEG) / 2
  /** 画面短的那个方向的半视角（取景按它算，竖屏是横向） */
  const fitHalf = Math.min(hHalf, vHalf)

  // ── 贴图 ──
  const loader = new THREE.TextureLoader()
  const tex = async (url, srgb = true) => {
    const t = await loader.loadAsync(url)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const [dayMap, nightMap] = await Promise.all([tex(TEX + 'earth/earth-day.jpg'), tex(TEX + 'earth/earth-night.jpg')])
  const cloudMap = story.clouds === false ? null : await tex(TEX + 'planets/earth-clouds.jpg', false).catch(() => null)
  const sunDir = new THREE.Vector3(1, 0.3, 0.4).normalize()
  const atmoColor = new THREE.Color('#5aa8ff')

  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 256, 192),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: dayMap }, nightMap: { value: nightMap }, sunDir: { value: sunDir }, atmo: { value: atmoColor.clone().multiplyScalar(0.6) }, nightGain: { value: 1 }, gain: { value: 1.04 } },
      vertexShader: VS,
      fragmentShader: EARTH_FS
    })
  )
  scene.add(earth)
  let clouds = null
  if (cloudMap) {
    cloudMap.wrapS = THREE.RepeatWrapping
    clouds = new THREE.Mesh(
      new THREE.SphereGeometry(1.0065, 192, 128),
      new THREE.ShaderMaterial({ uniforms: { map: { value: cloudMap }, sunDir: { value: sunDir }, drift: { value: 0 }, alpha: { value: 1 } }, vertexShader: VS, fragmentShader: CLOUD_FS, transparent: true, depthWrite: false })
    )
    clouds.renderOrder = 6
    scene.add(clouds)
  }
  const halo = (r, color, power, strength) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(r, 96, 64),
      new THREE.ShaderMaterial({
        uniforms: { color: { value: new THREE.Color(color) }, power: { value: power }, strength: { value: strength }, sunDir: { value: sunDir }, inner: { value: 1 }, outer: { value: r } },
        vertexShader: HALO_VS,
        fragmentShader: HALO_FS,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    scene.add(m)
    return m
  }
  const halos = flight
    ? [halo(1.065, '#81c7ff', 2.0, 0.82 * flight.halo), halo(1.19, '#407fff', 3.3, 0.34 * flight.halo)]
    : [halo(1.075, '#6fb8ff', 1.7, 0.85), halo(1.22, '#2f6fff', 3.2, 0.35)]
  // 星空：两层（细密暗星 + 稀疏亮星），离得很远，镜头怎么动都在背景里
  {
    const mk = (n, size, opacity, r0) => {
      const pos = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) {
        const z = rnd() * 2 - 1
        const a = rnd() * Math.PI * 2
        const s = Math.sqrt(1 - z * z)
        const r = r0 + rnd() * 40
        pos.set([Math.cos(a) * s * r, z * r, Math.sin(a) * s * r], i * 3)
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: size * u, sizeAttenuation: false, map: glowTexture('#dfe8ff', 0.3), color: 0xffffff, transparent: true, opacity, depthWrite: false })))
    }
    mk(5200, flight ? 3.6 : 2.4, 0.55, 150)
    mk(420, flight ? 6.8 : 5.5, 0.9, 150)
  }

  // ── 世界数据 / 区域 ──
  const world = await G.world('50m')
  const NEEDS_STANDARD = new Set(['156', '158', '344', '446', '356'])
  // 国家 → 省（标准画法里 G.country 会退到省级）→ 地级市（装了 china-city 才有）
  let citiesReady = false
  const findCountry = (q) => {
    try {
      const f = G.country(q)
      if (f) return f
    } catch (e) {
      // 没加载
    }
    if (!citiesReady) return null
    try {
      return G.city(q)
    } catch (e) {
      return null
    }
  }
  if (G.has && G.has('china-city') && (Array.isArray(story.regions) ? story.regions : []).some((d) => d && (Array.isArray(d.of) ? d.of : d.of ? [d.of] : []).some((q) => !findCountry(q)))) {
    try {
      await G.chinaCities()
      citiesReady = true
    } catch (e) {
      warn(`地级市数据没读出来：${e.message}`)
    }
  }
  const regions = new Map()
    ; (Array.isArray(story.regions) ? story.regions : []).forEach((d, i) => {
      if (!d) return
      const id = String(d.id || d.name || `r${i}`)
      let feats = []
      if (Array.isArray(d.poly) && d.poly.length >= 3) {
        const ring = d.poly.map((p) => [Number(p[0]), Number(p[1])])
        ring.push(ring[0])
        feats.push({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring.slice().reverse()] } })
      }
      for (const q of Array.isArray(d.of) ? d.of : d.of ? [d.of] : []) {
        const f = findCountry(q)
        if (!f) {
          warn(`区域「${id}」：没找到国家「${q}」`)
          continue
        }
        if (!world.standard && NEEDS_STANDARD.has(String(f.id))) {
          warn(`区域「${id}」：「${q}」的国界要用中国标准画法——没装 china 数据包，跳过（先征得用户同意，用 mg_data 装 china）`)
          continue
        }
        feats.push(d.main === false ? f : G.mainPart(f))
      }
      if (!feats.length) return
      const feature = feats.length === 1 ? feats[0] : { type: 'Feature', properties: {}, geometry: { type: 'GeometryCollection', geometries: feats.map((f) => f.geometry) } }
      const first = feats.find((f) => f.properties && f.properties.zh)
      const box = boundsOf(feature)
      const center = Array.isArray(d.labelAt) ? d.labelAt : feats.length === 1 && feats[0].properties && feats[0].properties.zh ? G.labelPoint(feats[0]) : [(box.w + box.e) / 2, (box.s + box.n) / 2]
      regions.set(id, {
        id,
        feature,
        feats,
        box,
        center: [wrap180(center[0]), center[1]],
        color: colorOf(d.color, i),
        label: d.label === false ? '' : String(d.label || (first && first.properties.zh) || id),
        en: d.en !== undefined ? String(d.en) : first && first.properties.name && /^[\x20-\x7e]+$/.test(first.properties.name) ? String(first.properties.name).toUpperCase() : ''
      })
    })

  /** 镜头 / 位置目标 → { ll, radius（度） } */
  const resolve = (q) => {
    if (isLL(q)) return { ll: [Number(q[0]), Number(q[1])], radius: 3 }
    if (q && typeof q === 'object' && isLL(q.pos)) return { ll: q.pos, radius: 3 }
    const s = String(q || '')
    const r = regions.get(s)
    if (r) return { ll: r.center, radius: Math.max((r.box.e - r.box.w) * Math.cos((r.center[1] * DEG)), r.box.n - r.box.s) / 2, region: r }
    const f = findCountry(s)
    if (f) {
      const m = G.mainPart(f)
      const b = boundsOf(m)
      const c = G.labelPoint(f)
      return { ll: [wrap180(c[0]), c[1]], radius: Math.max((b.e - b.w) * Math.cos(c[1] * DEG), b.n - b.s) / 2 }
    }
    return null
  }

  // ── 镜头 ──
  // 姿态 = { ll: 看的地面点, alt: 离地高度（地球半径）, tilt: 俯仰（度）, heading: 朝向（度） }
  const SPACE_ALT = 1 / Math.sin(Math.atan(0.8 * Math.tan(fitHalf))) - 1
  const altFor = (radius) => clamp(((radius * DEG) / (0.82 * Math.tan(fitHalf))) * 1.04, 0.012, SPACE_ALT)
  const tiltFor = (alt) => (alt > 2 ? 0 : alt > 1 ? lerp(14, 0, (alt - 1) / 1) : alt > 0.25 ? lerp(30, 14, (alt - 0.25) / 0.75) : lerp(42, 30, alt / 0.25))
  const shots = (Array.isArray(story.shots) ? story.shots : []).map((s, i) => Object.assign({ at: i * 4 }, s)).sort((a, b) => a.at - b.at)
  if (!shots.length) shots.push({ at: 0, cam: 'space' })
  /** 每一镜的镜头：自己写了 cam / trans 就是新镜头（plan），否则接着上一个镜头 */
  const plan = []
  let lastPose = { ll: [80, 20], alt: SPACE_ALT * 1.15, tilt: 0, heading: 0 }
  let prevPlan = null
  shots.forEach((sh, i) => {
    const moves = i === 0 || (sh.cam !== undefined && sh.cam !== null && sh.cam !== '') || Boolean(sh.trans)
    if (!moves) {
      plan.push(plan[plan.length - 1])
      return
    }
    // 上一个镜头在这一镜开始那一刻的姿态（没写的字段沿用它，飞行时长也按它和新目标的距离算）
    // 提前切进下一镜时，从当前可见姿态继续，不能瞬移到上一镜原定的终点。
    if (prevPlan) lastPose = flight ? samplePose(prevPlan, Number(sh.at) || 0) : poseOfPlan(prevPlan, (Number(sh.at) || 0) - prevPlan.at)
    const c = typeof sh.cam === 'string' || Array.isArray(sh.cam) ? { to: sh.cam } : sh.cam || {}
    const space = c.space === true || c.to === 'space' || sh.cam === 'space'
    let ll = lastPose.ll
    let alt = lastPose.alt
    if (space) {
      const tg = c.to && c.to !== 'space' ? resolve(c.to) : isLL(c.ll) ? { ll: c.ll } : null
      if (tg) ll = tg.ll
      else if (i === 0) {
        const first = shots.map((x) => (x.cam && x.cam !== 'space' ? resolve(typeof x.cam === 'object' && !Array.isArray(x.cam) ? x.cam.to : x.cam) : null)).find(Boolean)
        if (first) ll = [first.ll[0] + 38, clamp(first.ll[1] * 0.6, -30, 30)]
      }
      alt = SPACE_ALT * (Number(c.zoom) > 0 ? 1 / Number(c.zoom) : 1)
    } else if (c.to !== undefined || c.ll !== undefined) {
      const tg = resolve(c.to !== undefined ? c.to : c.ll)
      if (tg) {
        ll = tg.ll
        alt = altFor(Number(c.span) > 0 ? Number(c.span) / 2 : tg.radius)
      } else warn(`第 ${i + 1} 镜：镜头目标「${JSON.stringify(c.to)}」没找到（写区域 id、国家名或 [经, 纬]）`)
    }
    if (flight && c.matchMap && Number(c.span) > 0) {
      // 墨卡托图横跨 span 度。当地一度经线间距随纬度缩短，需用水平视角折算高度。
      alt = Math.max(0.012, (c.span * DEG * Math.cos(ll[1] * DEG)) / (2 * Math.tan(hHalf)))
    }
    if (Number(c.alt) > 0) alt = Number(c.alt)
    if (Number(c.zoom) > 0 && !space) alt /= Number(c.zoom)
    // fy：目标放在画面多高。太空全景整颗地球放在正中偏下（上面留给大标题），推近后放在 frameY（下面留给卡片和字幕）
    const fy = Number(c.y) > 0 ? clamp(Number(c.y), 0.2, 0.7) : space ? (portrait ? 0.53 : 0.52) : frameY
    const pose = { ll: [wrap180(ll[0]), clamp(ll[1], -80, 80)], alt, tilt: Number.isFinite(Number(c.tilt)) ? clamp(Number(c.tilt), 0, 65) : space ? 0 : tiltFor(alt), heading: Number(c.heading) || 0, fy }
    const split = flight && space && W / H >= 1.42 && sh.acts?.some((a) => a.do === 'title' && a.y == null)
    pose.fx = split ? 0.68 : 0.5
    const trans = sh.trans === 'cut' || c.ease === 'cut' ? 'cut' : sh.trans === 'fade' ? 'fade' : 'fly'
    const dist = angDist(lastPose.ll, pose.ll)
    const zoomRatio = Math.abs(Math.log(pose.alt / lastPose.alt))
    const flyDur = trans === 'cut' ? 0 : trans === 'fade' ? 0.55 : Number(c.dur) > 0 ? Number(c.dur) : clamp(1.1 + dist / 55 + zoomRatio * 0.32, 1.1, 3.4)
    const p = {
      i,
      split,
      matchMap: Boolean(c.matchMap),
      at: Number(sh.at) || 0,
      pose,
      space,
      trans,
      flyDur: i === 0 ? 0 : flyDur,
      hop: trans === 'fly' && i > 0
        ? flight ? (space || prevPlan?.space || c.matchMap ? 0 : flight.arc * clamp((dist - 5) / 68, 0, 1))
          : clamp((dist - 18) / 70, 0, 1.1)
        : 0,
      drift: Number.isFinite(Number(c.drift)) ? Number(c.drift) : space ? 0.012 : 0.02,
      orbit: Number.isFinite(Number(c.orbit)) ? Number(c.orbit) : space ? 0 : 0.6,
      spin: space ? (Number.isFinite(Number(c.spin)) ? Number(c.spin) : 3.2) : 0,
      from: flight && prevPlan ? lastPose : null
    }
    plan.push(p)
    prevPlan = p
  })
  /** 某个镜头开始后 lt 秒的姿态（不含飞行）：太空全景地球慢慢转，其余慢推 + 绕目标慢转 */
  function poseOfPlan(p, lt) {
    const k = Math.max(0, lt)
    const pose = p.pose
    return {
      ll: [pose.ll[0] - p.spin * k, pose.ll[1]],
      alt: pose.alt * Math.exp(-p.drift * k),
      tilt: pose.tilt,
      heading: pose.heading + p.orbit * k,
      fy: pose.fy,
      fx: pose.fx
    }
  }
  // 飞行起点 = 上一个镜头在这一镜开始那一刻的姿态
  {
    let prev = null
    for (const p of plan) {
      if (!p || p === prev) continue
      if (prev && !flight) p.from = poseOfPlan(prev, p.at - prev.at, false)
      prev = p
    }
  }
  const owners = []
  for (const p of plan) if (p && !owners.includes(p)) owners.push(p)
  /** t 秒的镜头姿态 */
  function poseAt(t) {
    let p = owners[0]
    for (const q of owners) if (q.at <= t + 1e-9) p = q
    return samplePose(p, t)
  }
  function samplePose(p, t) {
    const lt = t - p.at
    const cur = poseOfPlan(p, lt, false)
    if (!p.from || lt >= p.flyDur || p.trans === 'cut') return cur
    if (p.trans === 'fade') return lt < p.flyDur / 2 ? (flight ? p.from : poseOfPlan(owners[owners.indexOf(p) - 1], t - owners[owners.indexOf(p) - 1].at, false)) : cur
    const k = c01(lt / p.flyDur)
    const e = flight ? k * k * (3 - 2 * k) : easeIO(k)
    const a = p.from
    let dh = cur.heading - a.heading
    dh = ((((dh + 180) % 360) + 360) % 360) - 180
    // 下潜时先找准方位，再靠近。拉升时反过来，避免在低空横扫地面。
    const lead = flight ? clamp(Math.log(a.alt / cur.alt) * 0.24, -0.94, 0.94) : 0
    const aim = e + lead * e * (1 - e)
    const altitudeT = flight && p.matchMap ? k * k * (1.42 - 0.42 * k) : e
    const alt = Math.exp(lerp(Math.log(a.alt), Math.log(cur.alt), altitudeT)) * (1 + p.hop * 1.6 * Math.sin(Math.PI * e))
    return {
      ll: slerpLL(a.ll, cur.ll, aim),
      fx: lerp(a.fx ?? 0.5, cur.fx ?? 0.5, e),
      alt,
      tilt: lerp(a.tilt, cur.tilt, e) * (1 - 0.7 * p.hop * Math.sin(Math.PI * e)),
      heading: a.heading + dh * e,
      fy: lerp(a.fy ?? frameY, cur.fy ?? frameY, e)
    }
  }
  const fadeAt = (t) => {
    let v = 0
    for (const p of owners) {
      if (p.trans !== 'fade' || !p.from) continue
      const lt = t - p.at
      if (lt >= 0 && lt <= p.flyDur) v = Math.max(v, 1 - Math.abs(lt / p.flyDur - 0.5) * 2)
    }
    return v
  }
  const tmpV = new THREE.Vector3()
  /** 把姿态放到相机上；目标点放在画面 frameY 高度 */
  function applyPose(pose) {
    const P = ll2v(pose.ll[0], pose.ll[1])
    const { east, north } = eastNorth(pose.ll[0], pose.ll[1])
    const h = pose.heading * DEG
    const fwd = north.clone().multiplyScalar(Math.cos(h)).add(east.clone().multiplyScalar(Math.sin(h)))
    const ti = pose.tilt * DEG
    const off = P.clone().multiplyScalar(Math.cos(ti)).add(fwd.clone().multiplyScalar(-Math.sin(ti)))
    camera.position.copy(P).addScaledVector(off, pose.alt)
    camera.up.copy(fwd.clone().multiplyScalar(Math.cos(ti)).add(P.clone().multiplyScalar(Math.sin(ti))))
    camera.lookAt(P)
    // 目标点放到 fy 高度：相机往下（或往上）低一点头
    const dy = Math.atan(Math.tan(vHalf) * (0.5 - (pose.fy ?? frameY)) * 2)
    camera.rotateX(-dy)
    camera.near = clamp(pose.alt * 0.05, 0.0004, 0.05)
    camera.far = 400
    if (flight) camera.setViewOffset(W, H, (0.5 - (pose.fx ?? 0.5)) * W, 0, W, H)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }

  // ── 高清局部贴片（earth-hd）：推得比自带 4096 底图清楚的镜头，按镜头范围拼一块高清瓦片贴上去 ──
  const patches = []
  if (hasHD) {
    // 时限 45 秒：场景就绪总共只等 90 秒；没读到的块透明（透出自带底图），下次渲染时已经在缓存里
    const deadline = performance.now() + (flight ? 14000 : 45000)
    const basePPD = 4096 / 360
    const wants = []
    for (const p of owners) {
      if (p.space) continue
      // 这个镜头最近的时候（慢推到头）
      const nxt = owners[owners.indexOf(p) + 1]
      const end = poseOfPlan(p, (nxt ? nxt.at : D) - p.at, false)
      const alt = Math.min(p.pose.alt, end.alt)
      const visV = (alt * Math.tan(vHalf)) / DEG
      const visH = (alt * Math.tan(hHalf)) / DEG
      const needPPD = H / (2 * visV)
      if (needPPD < basePPD * 1.25) continue
      const half = Math.max(visV, visH) * (1.25 + p.pose.tilt / 40)
      const lat = p.pose.ll[1]
      const box = { w: p.pose.ll[0] - half / Math.max(0.2, Math.cos(lat * DEG)), e: p.pose.ll[0] + half / Math.max(0.2, Math.cos(lat * DEG)), s: clamp(lat - half, -85, 85), n: clamp(lat + half * 1.25, -85, 85) }
      let z = clamp(Math.ceil(Math.log2((needPPD * 0.9) / gibsPPD(0))), 3, 7)
      while (z > 3 && Math.max((box.e - box.w) * gibsPPD(z), (box.n - box.s) * gibsPPD(z)) > 3600) z -= 1
      wants.push({ box, z, alt })
    }
    // 范围差不多的合并（同一个地方连着几个镜头）
    const merged = []
    for (const w of wants) {
      const hit = merged.find((m) => m.z === w.z && Math.abs((m.box.w + m.box.e) / 2 - (w.box.w + w.box.e) / 2) < (m.box.e - m.box.w) * 0.25 && Math.abs((m.box.s + m.box.n) / 2 - (w.box.s + w.box.n) / 2) < (m.box.n - m.box.s) * 0.25)
      if (hit) {
        hit.box = { w: Math.min(hit.box.w, w.box.w), e: Math.max(hit.box.e, w.box.e), s: Math.min(hit.box.s, w.box.s), n: Math.max(hit.box.n, w.box.n) }
        hit.alt = Math.max(hit.alt, w.alt)
      } else merged.push({ ...w })
    }
    let miss = 0
    for (const m of merged.slice(0, 8)) {
      if (performance.now() > deadline) break
      const r = await stitch('relief', m.box, m.z, deadline)
      miss += r.miss
      if (r.miss >= r.total) continue
      const t = new THREE.CanvasTexture(r.canvas)
      t.colorSpace = THREE.SRGBColorSpace
      t.anisotropy = 8
      const mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: t }, sunDir: { value: sunDir }, atmo: { value: atmoColor.clone().multiplyScalar(0.6) }, alpha: { value: 0 }, gain: { value: 1.0 }, feather: { value: new THREE.Vector2(0.08, 0.08) } },
        vertexShader: VS,
        fragmentShader: PATCH_FS,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2
      })
      const mesh = new THREE.Mesh(patchGeometry(m.box, 1.0, 80), mat)
      mesh.renderOrder = 2
      scene.add(mesh)
      patches.push({ mesh, mat, alt: m.alt })
    }
    if (miss) warn(`高清卫星瓦片有 ${miss} 块没读到（网络不通或超时），那些位置用自带的卫星图`)
  }

  // ── 时间轴 / 元素 ──
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'power3.out' } })
  const anchors = [] // { el, get: () => [lon, lat] | {x,y}, t0, t1, alt, face }
  const pulses = [] // { el, t0, period }
  const tracks = [] // 每帧按时间算的东西：(t) => void
  const items = new Map() // 动作 id → { t1 setter }
  const endOf = (i) => {
    for (let j = i + 1; j < shots.length; j++) if (plan[j] !== plan[i]) return Number(shots[j].at) || D
    return D
  }
  const placeOf = (pos, fbRegion) => {
    if (isScreen(pos)) return { screen: [pos.x * W, pos.y * H] }
    if (isLL(pos)) return { ll: pos }
    const r = pos !== undefined ? resolve(pos) : null
    if (r) return { ll: r.ll }
    if (fbRegion) return { ll: fbRegion.center }
    return null
  }
  /** 定位壳：每帧改壳的 transform，里面的元素给 GSAP 做进出场 */
  const anchor = (html, place, t0, t1, opt = {}) => {
    const a = document.createElement('div')
    a.className = 'gi-a'
    a.style.display = 'none'
    const inner = document.createElement('div')
    inner.className = 'gi-in'
    inner.innerHTML = html
    a.appendChild(inner)
    // 层次：压暗层 1、信息图面板 2、章节标签 3（压暗时章节标签还亮着）；其余 auto，按创建顺序叠
    if (opt.z) a.style.zIndex = String(opt.z)
    root.appendChild(a)
    const rec = { el: a, inner, place, t0, t1, lift: opt.lift || 0, on: false, keepVisible: Boolean(opt.keepVisible) }
    anchors.push(rec)
    return rec
  }
  const ACT_LIST = []
  let regionHL = 0

  /** 区域高亮：贴片画布（填色 + 描边发光），一笔画出的边界线（Line2） */
  const overlays = []
  const linesAll = []
  function regionOverlay(r, a, t0, t1) {
    const col = colorOf(a.color || r.color)
    const box = { w: r.box.w - 1.5, e: r.box.e + 1.5, s: clamp(r.box.s - 1.5, -89, 89), n: clamp(r.box.n + 1.5, -89, 89) }
    const span = Math.max(box.e - box.w, box.n - box.s)
    const ppd = clamp(2400 / span, 8, 260)
    const bc = boxCanvas(box, ppd)
    const fill = clamp(Number(a.fill) || 0.32, 0, 0.9)
    bc.ctx.fillStyle = col
    bc.ctx.globalAlpha = fill
    bc.ctx.beginPath()
    bc.path(r.feature)
    bc.ctx.fill()
    bc.ctx.globalAlpha = 1
    // 内发光：沿边界往里一圈渐隐（先描粗线再裁到区域里）
    bc.ctx.save()
    bc.ctx.beginPath()
    bc.path(r.feature)
    bc.ctx.clip()
    bc.ctx.strokeStyle = col
    bc.ctx.globalAlpha = 0.55
    bc.ctx.lineWidth = Math.max(4, ppd * 0.9)
    bc.ctx.filter = `blur(${Math.max(2, ppd * 0.35).toFixed(1)}px)`
    bc.ctx.beginPath()
    bc.path(r.feature)
    bc.ctx.stroke()
    bc.ctx.restore()
    const t = new THREE.CanvasTexture(bc.c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    regionHL += 1
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: t }, sunDir: { value: sunDir }, alpha: { value: 0 } },
      vertexShader: VS,
      fragmentShader: OVERLAY_FS,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4 - regionHL,
      polygonOffsetUnits: -4 - regionHL
    })
    const mesh = new THREE.Mesh(patchGeometry(box, 1.0, 72), mat)
    mesh.renderOrder = 3 + regionHL
    scene.add(mesh)
    const pulse = a.pulse !== false
    overlays.push({ mat, t0, t1, pulse })
    return col
  }
  /** 边界线：每个多边形的外环拉成 Line2，按总长度比例逐段画出 */
  function borderLines(r, col, t0, t1, dur) {
    const rings = []
    const take = (g) => {
      if (!g) return
      if (g.type === 'Polygon') rings.push(g.coordinates[0])
      else if (g.type === 'MultiPolygon') for (const p of g.coordinates) rings.push(p[0])
      else if (g.type === 'GeometryCollection') g.geometries.forEach(take)
    }
    take(r.feature.geometry)
    const big = rings.map((ring) => ({ ring, n: ring.length })).sort((a, b) => b.n - a.n)
    const keep = big.filter((x, k) => k < 12 && x.n >= 8)
    const mats = []
    let total = 0
    const parts = []
    for (const { ring } of keep) {
      const step = Math.max(1, Math.floor(ring.length / 1400))
      const pts = []
      for (let k = 0; k < ring.length; k += step) {
        const v = ll2v(ring[k][0], ring[k][1], 1.0016)
        pts.push(v.x, v.y, v.z)
      }
      const last = ring[ring.length - 1]
      const lv = ll2v(last[0], last[1], 1.0016)
      pts.push(lv.x, lv.y, lv.z)
      const segs = pts.length / 3 - 1
      if (segs < 2) continue
      for (const [lw, op, add] of [[11 * u, 0.32, true], [3.6 * u, 1, false]]) {
        const geo = new LineGeometry()
        geo.setPositions(pts)
        const mat = new LineMaterial({ color: new THREE.Color(add ? col : '#ffffff').getHex(), linewidth: lw, transparent: true, opacity: 0, depthWrite: false, worldUnits: false })
        if (add) mat.blending = THREE.AdditiveBlending
        mat.resolution.set(W, H)
        const line = new Line2(geo, mat)
        line.computeLineDistances()
        line.renderOrder = 20
        geo.instanceCount = 0
        scene.add(line)
        mats.push(mat)
        parts.push({ geo, segs, op, start: total, mat })
      }
      total += segs
    }
    linesAll.push({ parts, total, t0, t1, dur })
  }

  /**
   * 信息图面板的壳：画面上方一块大的深色面板（标题 + 英文眉题 + 内容 + 说明 + 来源），背后的地球压暗。
   * 面板太高（底边会压到字幕那一行）就整体缩小。返回 { el, col, inner（内容区宽）, itemAt(条目, 序号, 首个延迟, 间隔) }。
   */
  function panel(kind, a, t0, t1, body, opt = {}) {
    const col = colorOf(a.color || accent)
    const w = clamp(Number(a.w) || (portrait ? 0.9 : 0.5), 0.3, 0.96) * W
    const inner = w - 72 * u
    const side = a.side === 'left' ? 'left' : a.side === 'right' ? 'right' : 'center'
    const x = side === 'left' ? W * 0.04 : side === 'right' ? W * 0.96 - w : (W - w) / 2
    const yTop = H * clamp(Number(a.y) || 0.1, 0.03, 0.6)
    const bottom = H * (portrait ? 0.7 : 0.8)
    const dim = a.dim === false ? 0 : clamp(Number.isFinite(Number(a.dim)) ? Number(a.dim) : opt.dim ?? 0.6, 0, 1)
    if (dim > 0) {
      const d = anchor(`<div class="gi-dimbg" style="width:${W}px;height:${H}px"></div>`, { screen: [0, 0] }, t0, t1, { z: 1 })
      tl.fromTo(d.inner, { opacity: 0 }, { opacity: dim, duration: 0.5, ease: 'power1.out' }, t0)
      tl.to(d.inner, { opacity: 0, duration: 0.35 }, t1 - 0.35)
    }
    const head = a.title || a.en ? `<div class="hd"><b>${esc(a.title || '')}</b>${a.en ? `<i>${esc(a.en)}</i>` : ''}</div>` : ''
    const foot = (a.note ? `<div class="nt">${esc(a.note)}</div>` : '') + (a.source ? `<div class="ft">${esc(sourceText(a.source))}</div>` : '')
    const html = `<div class="gi-panel gi-${kind}${opt.cls ? ' ' + opt.cls : ''}" style="--c:${col};width:${w}px">${head}<div class="bd">${body(inner, col)}</div>${foot}</div>`
    const rec = anchor(html, { screen: [x, yTop] }, t0, t1, { z: 2 })
    const el = rec.inner.firstChild
    // 量一下高度（字体已经就绪）：底边过了字幕上沿就整体缩小
    rec.el.style.visibility = 'hidden'
    rec.el.style.display = ''
    const h = el.offsetHeight
    rec.el.style.display = 'none'
    rec.el.style.visibility = ''
    if (h > 0 && yTop + h > bottom) {
      const k = Math.max(0.5, (bottom - yTop) / h)
      gsap.set(rec.inner, { scale: k, transformOrigin: `${(w / 2).toFixed(1)}px 0px` })
      if (k < 0.72) warn(`${kind}「${a.title || ''}」内容太多，缩到了 ${Math.round(k * 100)}%（字会偏小，少放几项或拆成两张）`)
    }
    tl.fromTo(el, { opacity: 0, y: 46 * u }, { opacity: 1, y: 0, duration: 0.55, ease: 'power3.out' }, t0)
    tl.to(el, { opacity: 0, y: -24 * u, duration: 0.32, ease: 'power2.in' }, t1 - 0.32)
    sfx('swipe', t0, -12)
    /** 第 k 项出现的时刻：条目写了 at（工具按 word 算好的）用它，否则从 t0 + first 起每 gap 秒一项 */
    const itemAt = (it, k, first = 0.35, gap = 0.3) => {
      const v = it && typeof it === 'object' && Number.isFinite(Number(it.at)) ? Number(it.at) : t0 + first + k * gap
      return clamp(v, t0 + 0.15, Math.max(t0 + 0.15, t1 - 0.6))
    }
    return { el, col, inner, itemAt }
  }
  /** 条目统一成对象：数组按 keys 的顺序取（['美国', 32.6] → { label, value }），对象原样（别名在 alias 里） */
  const listOf = (list, keys, alias = {}) =>
    (Array.isArray(list) ? list : [])
      .map((x) => {
        if (Array.isArray(x)) return Object.fromEntries(keys.map((k, i) => [k, x[i]]))
        if (x && typeof x === 'object') {
          const o = { ...x }
          for (const [k, names] of Object.entries(alias)) if (o[k] === undefined) for (const n of names) if (o[n] !== undefined) { o[k] = o[n]; break }
          return o
        }
        if (typeof x === 'string' || typeof x === 'number') return { [keys[0]]: x }
        return null
      })
      .filter(Boolean)

  const ACTS = {
    highlight(a, t0, t1, sh) {
      const r = regions.get(String(a.target))
      if (!r) throw new Error(`highlight：区域「${a.target}」没在 regions 里声明`)
      const col = regionOverlay(r, a, t0, t1)
      borderLines(r, col, t0, t1, clamp(Number(a.dur) || 1.4, 0.4, 4))
      sfx('light-sweep', t0, -14)
      if (a.title !== false) {
        const text = typeof a.title === 'string' ? a.title : r.label
        const en = a.en !== undefined ? String(a.en) : r.en
        if (text) {
          const rec = anchor(`<div class="gi-place" style="--c:${col}"><b>${esc(text)}</b>${en ? `<i>${esc(en)}</i>` : ''}</div>`, { ll: Array.isArray(a.labelAt) ? a.labelAt : r.center }, t0 + 0.5, t1)
          tl.fromTo(rec.inner, { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.8)' }, t0 + 0.5)
          tl.to(rec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
          sfx('swipe-text', t0 + 0.5, -12)
        }
      }
    },
    border(a, t0, t1) {
      const r = regions.get(String(a.target))
      if (!r) throw new Error(`border：区域「${a.target}」没在 regions 里声明`)
      borderLines(r, colorOf(a.color || r.color), t0, t1, clamp(Number(a.dur) || 1.4, 0.4, 4))
      sfx('swipe', t0, -14)
    },
    pin(a, t0, t1) {
      const P = placeOf(a.pos || a.target)
      if (!P || !P.ll) throw new Error('pin 要 pos（[经, 纬]）')
      const col = colorOf(a.color || accent)
      const stem = clamp(Number(a.stem) || 100, 40, 400) * u
      const html = `<div style="--c:${col}"><div class="gi-ring"></div><div class="gi-dot"></div>${a.text ? `<div class="gi-stem" style="bottom:0;height:${stem}px"></div><div class="gi-tag" style="bottom:${stem}px"><b>${esc(a.text)}</b>${a.sub ? `<i>${esc(a.sub)}</i>` : ''}</div>` : ''}</div>`
      const rec = anchor(html, P, t0, t1)
      const dot = rec.inner.querySelector('.gi-dot')
      const ring = rec.inner.querySelector('.gi-ring')
      const st = rec.inner.querySelector('.gi-stem')
      const tag = rec.inner.querySelector('.gi-tag')
      tl.fromTo(dot, { scale: 0 }, { scale: 1, duration: 0.45, ease: 'back.out(3)' }, t0)
      if (st) tl.fromTo(st, { scaleY: 0 }, { scaleY: 1, duration: 0.35, ease: 'power2.out' }, t0 + 0.12)
      if (tag) tl.fromTo(tag, { opacity: 0, y: 20 * u, scale: 0.85 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'back.out(1.8)' }, t0 + 0.32)
      tl.to(rec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
      pulses.push({ el: ring, t0, period: 1.4 })
      sfx('pop', t0, -10)
      if (tag) sfx('ding', t0 + 0.18, -16)
    },
    label(a, t0, t1) {
      const P = placeOf(a.pos || a.target, regions.get(String(a.target)))
      if (!P) throw new Error('label 要 pos 或 target')
      const style = a.style === 'big' ? 'big' : a.style === 'place' ? 'place' : 'tag'
      const col = colorOf(a.color || accent)
      const html =
        style === 'tag'
          ? `<div style="--c:${col};position:absolute;left:0;top:0"><div class="gi-tag" style="bottom:0;transform:translate(-50%,50%)"><b>${esc(a.text)}</b>${a.sub ? `<i>${esc(a.sub)}</i>` : ''}</div></div>`
          : style === 'big'
            ? `<div class="gi-big" style="--c:${col}"><b>${esc(a.text)}</b>${a.sub ? `<i>${esc(a.sub)}</i>` : ''}</div>`
            : `<div class="gi-place" style="--c:${col}"><b>${esc(a.text)}</b>${a.sub ? `<i>${esc(a.sub)}</i>` : ''}</div>`
      const rec = anchor(html, P, t0, t1)
      tl.fromTo(rec.inner, { opacity: 0, y: 18 * u }, { opacity: 1, y: 0, duration: 0.5 }, t0)
      tl.to(rec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
      sfx(style === 'big' ? 'impact' : 'swipe-text', t0, style === 'big' ? -12 : -13)
    },
    photo(a, t0, t1, sh, k) {
      const src = a.image ? (MG.asset && MG.asset(a.image)) || a.image : ''
      if (!src) throw new Error('photo 要 image（素材名）')
      const P = a.pos !== undefined ? placeOf(a.pos) : null
      const cw = clamp(Number(a.w) || (portrait ? 0.48 : 0.28), 0.18, 0.9) * W
      const ch = cw * clamp(Number(a.ratio) || 0.68, 0.4, 1.5)
      const col = colorOf(a.color || accent)
      const side = a.side === 'left' || a.side === 'right' || a.side === 'top' ? a.side : null
      const rot = Number.isFinite(Number(a.rotate)) ? Number(a.rotate) : (k % 2 ? 2.2 : -2.2)
      const card = `<div class="gi-photo" style="--c:${col};width:${cw}px"><div class="im" style="height:${ch}px"><img src="${esc(src)}"></div>${a.caption ? `<div class="cap">${esc(a.caption)}${a.sub ? `<small>${esc(a.sub)}</small>` : ''}</div>` : ''}</div>`
      // 卡片放哪：屏幕位置（写了 at 屏幕坐标 / 没给地点）或者从地点拉出来（上 / 左 / 右）
      // 竖屏默认挂在最上面（下沿在 30% 左右，不压目标点和它的名字牌）
      let cx = W / 2
      let cy = portrait ? H * 0.105 + (ch + 70 * u) / 2 : H * 0.3
      if (isScreen(a.slot)) {
        cx = a.slot.x * W
        cy = a.slot.y * H
      } else if (side === 'left') cx = W * (portrait ? 0.34 : 0.27)
      else if (side === 'right') cx = W * (portrait ? 0.66 : 0.73)
      const rec = anchor(card, { screen: [cx, cy] }, t0, t1)
      if (P && P.ll) {
        // 引线：地点 → 卡片底边中点（每帧重画）
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        svg.setAttribute('class', 'gi-lead')
        svg.setAttribute('width', String(W))
        svg.setAttribute('height', String(H))
        svg.style.cssText = 'position:absolute;left:0;top:0;display:none'
        svg.innerHTML = `<line stroke="#fff" stroke-width="${3 * u}" stroke-linecap="round" stroke-dasharray="${8 * u} ${7 * u}" opacity=".9"/><circle r="${9 * u}" fill="${col}" stroke="#fff" stroke-width="${3 * u}"/>`
        root.insertBefore(svg, root.firstChild)
        const line = svg.querySelector('line')
        const dotc = svg.querySelector('circle')
        const lk = { v: 0 }
        tl.fromTo(lk, { v: 0 }, { v: 1, duration: 0.5, ease: 'power2.out' }, t0)
        tl.to(lk, { v: 0, duration: 0.25 }, t1 - 0.3)
        tracks.push((t, proj) => {
          const on = t >= t0 && t <= t1 + 0.05
          svg.style.display = on ? '' : 'none'
          if (!on) return
          const q = proj(P.ll)
          if (!q.vis) {
            svg.style.display = 'none'
            return
          }
          const bx = cx
          const by = cy + (ch + 70 * u) / 2
          line.setAttribute('x1', q.x.toFixed(1))
          line.setAttribute('y1', q.y.toFixed(1))
          line.setAttribute('x2', lerp(q.x, bx, lk.v).toFixed(1))
          line.setAttribute('y2', lerp(q.y, by, lk.v).toFixed(1))
          dotc.setAttribute('cx', q.x.toFixed(1))
          dotc.setAttribute('cy', q.y.toFixed(1))
          svg.style.opacity = String(lk.v)
        })
      }
      const el = rec.inner.firstChild
      const img = rec.inner.querySelector('img')
      // 居中用 GSAP 的 xPercent / yPercent：写在 CSS transform 里的 translate(-50%,-50%) 会被下面动画的 y 覆盖掉，卡片就往下掉半张
      gsap.set(el, { xPercent: -50, yPercent: -50, rotation: rot })
      tl.fromTo(el, { opacity: 0, y: 70 * u, scale: 0.86 }, { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, t0 + 0.12)
      tl.fromTo(img, { scale: 1.12 }, { scale: 1.0, duration: Math.max(1, t1 - t0), ease: 'none' }, t0)
      tl.to(el, { opacity: 0, y: -30 * u, duration: 0.32, ease: 'power2.in' }, t1 - 0.32)
      sfx('swipe', t0 + 0.12, -12)
    },
    gallery(a, t0, t1) {
      const imgs = (Array.isArray(a.images) ? a.images : []).map((x) => (MG.asset && MG.asset(x)) || x).filter(Boolean).slice(0, 6)
      if (!imgs.length) throw new Error('gallery 要 images（素材名数组）')
      const caps = Array.isArray(a.captions) ? a.captions : []
      const n = imgs.length
      const layout = a.layout === 'row' || a.layout === 'grid' ? a.layout : 'fan'
      const cols = layout === 'grid' ? Math.min(n, n > 4 ? 3 : 2) : n
      const rows = layout === 'grid' ? Math.ceil(n / cols) : 1
      const area = { x0: W * 0.05, x1: W * 0.95, y0: H * (portrait ? 0.08 : 0.1), y1: H * (portrait ? 0.56 : 0.66) }
      const cw = Math.min(((area.x1 - area.x0) / cols) * (layout === 'fan' ? 1.18 : 0.94), W * (portrait ? 0.62 : 0.34))
      const chh = cw * 0.72
      imgs.forEach((src, k) => {
        const col = k % cols
        const row = Math.floor(k / cols)
        let x = area.x0 + ((col + 0.5) * (area.x1 - area.x0)) / cols
        let y = area.y0 + ((row + 0.5) * (area.y1 - area.y0)) / rows
        let rot = 0
        if (layout === 'fan') {
          const m = (k - (n - 1) / 2) / Math.max(1, (n - 1) / 2)
          rot = m * 7
          y = (area.y0 + area.y1) / 2 + Math.abs(m) * 30 * u + (portrait ? -40 * u : 0)
          if (portrait && n > 2) {
            // 竖屏：上下两排错开
            x = W * (0.3 + 0.4 * (k % 2)) + (rnd() - 0.5) * 20 * u
            y = area.y0 + ((Math.floor(k / 2) + 0.5) * (area.y1 - area.y0)) / Math.ceil(n / 2)
            rot = k % 2 ? 4 : -4
          }
        }
        const w = portrait && layout === 'fan' && n > 2 ? W * 0.5 : cw
        const h = portrait && layout === 'fan' && n > 2 ? Math.min(w * 0.72, ((area.y1 - area.y0) / Math.ceil(n / 2)) * 0.74) : chh
        const html = `<div class="gi-photo" style="--c:${accent};width:${w}px"><div class="im" style="height:${h}px"><img src="${esc(src)}"></div>${caps[k] ? `<div class="cap">${esc(caps[k])}</div>` : ''}</div>`
        const rec = anchor(html, { screen: [x, y] }, t0, t1)
        const el = rec.inner.firstChild
        gsap.set(el, { xPercent: -50, yPercent: -50, rotation: rot })
        const at = t0 + k * clamp(Number(a.gap) || 0.32, 0.1, 1.2)
        tl.fromTo(el, { opacity: 0, y: 90 * u, scale: 0.8 }, { opacity: 1, y: 0, scale: 1, duration: 0.55, ease: 'back.out(1.7)' }, at)
        tl.fromTo(rec.inner.querySelector('img'), { scale: 1.1 }, { scale: 1, duration: Math.max(1, t1 - at), ease: 'none' }, at)
        tl.to(el, { opacity: 0, scale: 0.92, duration: 0.3 }, t1 - 0.3)
        sfx('swipe', at, -13)
      })
    },
    card(a, t0, t1) {
      const rows = (Array.isArray(a.rows) ? a.rows : []).slice(0, 7)
      const col = colorOf(a.color || accent)
      const w = clamp(Number(a.w) || (portrait ? 0.58 : 0.32), 0.3, 0.9) * W
      const side = a.side === 'left' ? 'left' : a.side === 'center' ? 'center' : 'right'
      const x = side === 'left' ? W * 0.05 : side === 'center' ? (W - w) / 2 : W * 0.95 - w
      // 竖屏放在最上面一条（目标点在 40%，它的名字牌在 30% 左右，卡片别压上去）
      const y = H * clamp(Number(a.y) || (portrait ? 0.105 : 0.12), 0.03, 0.6)
      const html = `<div class="gi-glass" style="--c:${col};width:${w}px;box-sizing:border-box">${a.title ? `<h4>${esc(a.title)}</h4>` : ''}${rows
        .map((r) => {
          const [k, v, unit] = Array.isArray(r) ? r : [r.k || r.label, r.v || r.value, r.unit]
          return `<div class="gi-row"><span>${esc(k)}</span><b><em class="n" data-v="${esc(v)}" style="font-style:normal">${esc(v)}</em>${unit ? `<small>${esc(unit)}</small>` : ''}</b></div>`
        })
        .join('')}${a.source ? `<div class="src">${esc(sourceText(a.source))}</div>` : ''}</div>`
      const rec = anchor(html, { screen: [x, y] }, t0, t1)
      const el = rec.inner.firstChild
      tl.fromTo(el, { opacity: 0, x: side === 'left' ? -60 * u : 60 * u }, { opacity: 1, x: 0, duration: 0.55 }, t0)
      rec.inner.querySelectorAll('.gi-row').forEach((row, k) => {
        tl.fromTo(row, { opacity: 0, y: 16 * u }, { opacity: 1, y: 0, duration: 0.35 }, t0 + 0.25 + k * 0.16)
        const n = row.querySelector('.n')
        countUp(n, n.getAttribute('data-v'), t0 + 0.25 + k * 0.16, 0.9)
      })
      tl.to(el, { opacity: 0, duration: 0.3 }, t1 - 0.3)
      sfx('swipe', t0, -12)
      sfx('type', t0 + 0.35, -18)
    },
    stat(a, t0, t1) {
      const P = a.pos !== undefined ? placeOf(a.pos) : { screen: [W / 2, H * (portrait ? 0.24 : 0.28)] }
      const col = colorOf(a.color || accent)
      const html = `<div class="gi-stat" style="--c:${col}"><b><span class="n">${esc(a.value)}</span>${a.unit ? `<small>${esc(a.unit)}</small>` : ''}</b>${a.label ? `<i>${esc(a.label)}</i>` : ''}</div>`
      const rec = anchor(html, P || { screen: [W / 2, H * 0.25] }, t0, t1)
      tl.fromTo(rec.inner.firstChild, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.5, ease: 'back.out(2)' }, t0)
      countUp(rec.inner.querySelector('.n'), String(a.value), t0, 1.0)
      tl.to(rec.inner.firstChild, { opacity: 0, duration: 0.3 }, t1 - 0.3)
      sfx('number-roll', t0, -14)
    },
    title(a, t0, t1) {
      const col = colorOf(a.color || accent)
      // 太空全景时地球在画面中间偏下，标题放在它上面；字多就缩小（整行不超过画面宽的 86%）
      const split = a.y == null && poseAt(t0).fx > 0.56
      const y = H * clamp(Number(a.y) || (split ? 0.455 : portrait ? 0.145 : 0.2), 0.06, 0.8)
      const len = [...String(a.text || '')].length || 1
      const fs = Math.min((split ? 133 : 150) * u, (W * (split ? 0.36 : 0.86)) / (len * 1.08))
      const html = `<div class="gi-title" style="--c:${col}">${a.kicker ? `<div class="k">${esc(a.kicker)}</div>` : ''}<div class="t" style="font-size:${fs.toFixed(1)}px">${esc(a.text)}</div>${a.en ? `<div class="e">${esc(a.en)}</div>` : ''}<div class="ln"></div>${a.sub ? `<div class="s">${esc(a.sub)}</div>` : ''}</div>`
      const rec = anchor(html, { screen: [W * (split ? 0.238 : 0.5), y] }, t0, t1)
      const el = rec.inner.firstChild
      if (split) {
        for (const row of el.querySelectorAll('.k,.e,.s')) {
          const box = row.classList.contains('k') ? 26 : 34
          row.style.fontSize = Math.min(box * u, W * 0.34 / Math.max(1, row.textContent.length * 1.2)) + 'px'
        }
      }
      const kk = el.querySelector('.k')
      const tt = el.querySelector('.t')
      const ee = el.querySelector('.e')
      const ln = el.querySelector('.ln')
      const ss = el.querySelector('.s')
      if (kk) tl.fromTo(kk, { opacity: 0, letterSpacing: '0.9em' }, { opacity: 1, letterSpacing: '0.42em', duration: 0.8 }, t0)
      tl.fromTo(tt, { opacity: 0, scale: 1.25, filter: 'blur(12px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 0.75, ease: 'power3.out' }, t0 + 0.15)
      if (ee) tl.fromTo(ee, { opacity: 0, letterSpacing: '1.2em' }, { opacity: 0.9, letterSpacing: '0.62em', duration: 0.9 }, t0 + 0.35)
      tl.fromTo(ln, { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: 'power2.inOut' }, t0 + 0.45)
      if (ss) tl.fromTo(ss, { opacity: 0, y: 14 * u }, { opacity: 0.86, y: 0, duration: 0.5 }, t0 + 0.7)
      tl.to(el, { opacity: 0, scale: 0.94, duration: 0.4, ease: 'power2.in' }, t1 - 0.4)
      sfx('title-hit', t0 + 0.45, -10)
    },
    chapter(a, t0, t1) {
      const col = colorOf(a.color || accent)
      const idx = a.index !== undefined ? String(a.index).padStart(2, '0') : ''
      const html = `<div class="gi-chap" style="--c:${col}">${idx ? `<div class="n">${esc(idx)}</div><div class="bar"></div>` : ''}<div class="tx"><b>${esc(a.text)}</b>${a.en ? `<i>${esc(a.en)}</i>` : ''}</div></div>`
      const rec = anchor(html, { screen: [0, 0] }, t0, t1, { keepVisible: true, z: 3 })
      const el = rec.inner.firstChild
      tl.fromTo(el, { opacity: 0, x: -50 * u }, { opacity: 1, x: 0, duration: 0.55 }, t0)
      tl.to(el, { opacity: 0, x: -30 * u, duration: 0.3 }, t1 - 0.3)
      sfx('whoosh-soft', t0, -14)
    },
    arc(a, t0, t1) {
      if (!isLL(a.from) || !isLL(a.to)) throw new Error('arc 要 from / to（[经, 纬]）')
      const col = colorOf(a.color || accent)
      const va = ll2v(a.from[0], a.from[1])
      const vb = ll2v(a.to[0], a.to[1])
      const ang = va.angleTo(vb)
      const hgt = Number(a.height) || clamp(ang * 0.22, 0.01, 0.35)
      const pts = []
      for (let k = 0; k <= 120; k++) {
        const q = k / 120
        const v = ang > 1e-6 ? va.clone().multiplyScalar(Math.sin((1 - q) * ang) / Math.sin(ang)).add(vb.clone().multiplyScalar(Math.sin(q * ang) / Math.sin(ang))) : va.clone()
        v.multiplyScalar(1.002 + hgt * Math.sin(Math.PI * q))
        pts.push(v.x, v.y, v.z)
      }
      const geo = new LineGeometry()
      geo.setPositions(pts)
      const mat = new LineMaterial({ color: new THREE.Color(col).getHex(), linewidth: 5 * u, transparent: true, opacity: 0.95, depthWrite: false })
      mat.resolution.set(W, H)
      const line = new Line2(geo, mat)
      line.renderOrder = 22
      geo.instanceCount = 0
      scene.add(line)
      const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(col), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
      head.scale.setScalar(0.02 + hgt * 0.15)
      head.visible = false
      head.renderOrder = 23
      scene.add(head)
      const dur = clamp(Number(a.dur) || 1.6, 0.4, 6)
      tracks.push((t) => {
        const k = c01((t - t0) / dur)
        const on = t >= t0 && t <= t1
        line.visible = on
        geo.instanceCount = on ? Math.floor(easeIO(k) * 120) : 0
        mat.opacity = 0.95 * c01((t1 - t) / 0.3)
        head.visible = on && k > 0 && k < 1
        if (head.visible) {
          const i3 = Math.min(120, Math.floor(easeIO(k) * 120)) * 3
          head.position.set(pts[i3], pts[i3 + 1], pts[i3 + 2])
        }
      })
      if (a.label) {
        const rec = anchor(`<div class="gi-place" style="--c:${col}"><b style="font-size:${30 * u}px">${esc(a.label)}</b></div>`, { ll: slerpLL(a.from, a.to, 0.5) }, t0 + dur * 0.6, t1, { lift: hgt })
        tl.fromTo(rec.inner, { opacity: 0 }, { opacity: 1, duration: 0.4 }, t0 + dur * 0.6)
        tl.to(rec.inner, { opacity: 0, duration: 0.3 }, t1 - 0.3)
      }
      sfx('whoosh', t0, -13)
    },
    dots(a, t0, t1) {
      const list = (Array.isArray(a.points) ? a.points : []).map((p) => (isLL(p) ? { pos: p } : p)).filter((p) => p && isLL(p.pos))
      if (!list.length) throw new Error('dots 要 points（[[经, 纬], …]）')
      const col = colorOf(a.color || accent)
      list.forEach((p, k) => {
        const at = t0 + k * clamp(Number(a.gap) || 0.08, 0, 0.6)
        const html = `<div style="--c:${col}"><div class="gi-ring"></div><div class="gi-dot" style="transform:scale(.7)"></div>${p.text ? `<div class="gi-place" style="top:${-34 * u}px"><b style="font-size:${28 * u}px">${esc(p.text)}</b></div>` : ''}</div>`
        const rec = anchor(html, { ll: p.pos }, at, t1)
        tl.fromTo(rec.inner, { opacity: 0, scale: 0 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'back.out(3)' }, at)
        tl.to(rec.inner, { opacity: 0, duration: 0.25 }, t1 - 0.25)
        pulses.push({ el: rec.inner.querySelector('.gi-ring'), t0: at, period: 1.6 })
      })
      sfx('sparkle', t0, -14)
    },
    icon(a, t0, t1) {
      const P = placeOf(a.pos || a.target, regions.get(String(a.target)))
      if (!P) throw new Error('icon 要 pos')
      const MS = window.MGKit && window.MGKit.mapstory && window.MGKit.mapstory._u
      const size = clamp(Number(a.size) || 1, 0.3, 4) * 120 * u
      const svg = MS && MS.iconSvg ? (() => { try { return MS.iconSvg(String(a.icon || ''), {}) } catch (e) { return '' } })() : ''
      const inner = svg ? `<div class="sv" style="width:${size}px;height:${size}px">${svg}</div>` : `<div class="em" style="font-size:${size * 0.8}px">${esc(a.icon || '★')}</div>`
      const rec = anchor(`<div class="gi-icon">${inner}${a.text ? `<div class="tx">${esc(a.text)}</div>` : ''}</div>`, P, t0, t1)
      gsap.set(rec.inner.firstChild, { xPercent: -50, yPercent: -50 })
      tl.fromTo(rec.inner.firstChild, { opacity: 0, scale: 0.3, y: -40 * u }, { opacity: 1, scale: 1, y: 0, duration: 0.5, ease: 'back.out(2.4)' }, t0)
      tl.to(rec.inner.firstChild, { opacity: 0, duration: 0.25 }, t1 - 0.25)
      sfx('pop', t0, -11)
    },

    // ── 信息图面板 ──
    /** 横向条形图：排名、对比、构成（GDP 排名、三大产业、各宗教人口…） */
    bars(a, t0, t1) {
      const rows = listOf(a.rows || a.items, ['label', 'value', 'color'], { label: ['name', 'k', 'text'], value: ['v', 'num'] }).filter((r) => Number.isFinite(numOf(r.value))).slice(0, 9)
      if (!rows.length) throw new Error('bars 要 rows：[["美国", 32.6], ["中国", 21.5], …]（第二个是数字）')
      const nums = rows.map((r) => numOf(r.value))
      const max = Number(a.max) > 0 ? Number(a.max) : Math.max(...nums.map(Math.abs)) || 1
      const hl = new Set((Array.isArray(a.hl) ? a.hl : a.hl !== undefined ? [a.hl] : []).map(String))
      const unit = a.unit ? String(a.unit) : ''
      const lw = clamp(Math.max(...rows.map((r) => [...String(r.label ?? '')].length)) * 29 * u + 6 * u, 84 * u, 380 * u)
      const P = panel(
        'bars',
        a,
        t0,
        t1,
        (inner, col) =>
          rows
            .map((r, k) => {
              const on = hl.has(String(r.label))
              const bc = r.color ? colorOf(r.color) : hl.size ? (on ? col : '#8ea3c4') : col
              const pct = clamp(Math.abs(nums[k]) / max, 0.004, 1) * 100
              return `<div class="row${on ? ' hl' : ''}" style="--bc:${bc}"><span class="l" style="width:${lw.toFixed(1)}px">${esc(r.label)}</span><div class="tr"><div class="br" style="width:${pct.toFixed(2)}%"></div></div><b class="v"><em class="n" style="font-style:normal">${esc(r.value)}</em>${r.unit || unit ? `<small>${esc(r.unit || unit)}</small>` : ''}</b></div>`
            })
            .join(''),
        { dim: 0.5 }
      )
      P.el.querySelectorAll('.row').forEach((row, k) => {
        const at = P.itemAt(rows[k], k, 0.35, Number(a.gap) > 0 ? Number(a.gap) : 0.16)
        tl.fromTo(row, { opacity: 0, x: -24 * u }, { opacity: 1, x: 0, duration: 0.35 }, at)
        tl.fromTo(row.querySelector('.br'), { scaleX: 0 }, { scaleX: 1, duration: 0.9, ease: 'power3.out' }, at + 0.05)
        countUp(row.querySelector('.n'), String(rows[k].value), at + 0.05, 0.9)
        if (rows[k].at !== undefined) sfx('pop', at, -17)
      })
      sfx('number-roll', t0 + 0.4, -17)
    },
    /** 环形图：比例构成（三大产业占比、宗教构成、能源结构…），右边是图例 */
    donut(a, t0, t1) {
      const list = listOf(a.items || a.rows, ['label', 'value', 'color'], { label: ['name', 'k', 'text'], value: ['v', 'num'] }).filter((r) => Number.isFinite(numOf(r.value)) && numOf(r.value) >= 0).slice(0, 8)
      if (!list.length) throw new Error('donut 要 items：[["服务业", 53], ["工业", 26], ["农业", 21]]')
      const vals = list.map((r) => numOf(r.value))
      const sum = vals.reduce((s, v) => s + v, 0) || 1
      // 写了 total（比如 100）而加起来不够：缺的那一段留空
      const total = Number(a.total) > 0 ? Math.max(Number(a.total), sum) : sum
      const unit = a.unit !== undefined ? String(a.unit) : '%'
      const S = (portrait ? 340 : 280) * u
      const R = S * 0.38
      const sw = S * 0.17
      const C = 2 * Math.PI * R
      const gapPx = list.length > 1 ? 3 * u : 0
      let acc = 0
      const segs = vals.map((v) => {
        const len = (C * v) / total
        const s = { len, start: acc, dash: Math.max(0.1, len - gapPx) }
        acc += len
        return s
      })
      const hiK = Math.max(0, list.findIndex((r) => a.hl !== undefined && String(r.label) === String(a.hl)))
      const centerV = a.center !== undefined ? String(a.center) : String(list[hiK].value)
      const centerSub = a.centerSub !== undefined ? String(a.centerSub) : String(list[hiK].label ?? '')
      const centerNum = a.center === undefined || Number.isFinite(numOf(a.center))
      const colors = list.map((r, k) => (r.color ? colorOf(r.color) : k === 0 ? null : SERIES[(k - 1) % SERIES.length]))
      const P = panel(
        'donut',
        a,
        t0,
        t1,
        (inner, col) => {
          colors[0] = colors[0] || col
          const ring = `<div class="ring" style="width:${S}px;height:${S}px"><svg width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><circle cx="${S / 2}" cy="${S / 2}" r="${R}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${sw}"/>${segs
            .map(
              (s, k) =>
                `<circle class="sg" cx="${S / 2}" cy="${S / 2}" r="${R}" fill="none" stroke="${colors[k]}" stroke-width="${sw}" stroke-dasharray="${s.dash.toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${s.dash.toFixed(2)}" transform="rotate(${(-90 + (s.start / C) * 360).toFixed(3)} ${S / 2} ${S / 2})"/>`
            )
            .join('')}</svg><div class="cv"><b><span class="n">${esc(centerV)}</span>${centerNum && unit ? `<small>${esc(unit)}</small>` : ''}</b>${centerSub ? `<i>${esc(centerSub)}</i>` : ''}</div></div>`
          const lg = `<div class="lg">${list
            .map((r, k) => `<div class="it" style="--bc:${colors[k]}"><div class="sw"></div><span>${esc(r.label)}</span><b><em class="n" style="font-style:normal">${esc(r.value)}</em>${unit ? `<small>${esc(unit)}</small>` : ''}</b></div>`)
            .join('')}</div>`
          return ring + lg
        },
        { dim: 0.5 }
      )
      const sgs = P.el.querySelectorAll('.sg')
      const its = P.el.querySelectorAll('.lg .it')
      list.forEach((r, k) => {
        const at = P.itemAt(r, k, 0.35, Number(a.gap) > 0 ? Number(a.gap) : 0.32)
        tl.fromTo(sgs[k], { strokeDashoffset: segs[k].dash }, { strokeDashoffset: 0, duration: 0.7, ease: 'power2.out' }, at)
        tl.fromTo(its[k], { opacity: 0, x: 26 * u }, { opacity: 1, x: 0, duration: 0.35 }, at)
        countUp(its[k].querySelector('.n'), String(r.value), at, 0.8)
        sfx('pop', at, -17)
      })
      if (centerNum) countUp(P.el.querySelector('.cv .n'), centerV, P.itemAt(list[hiK], hiK, 0.35, 0.32), 0.9)
      tl.fromTo(P.el.querySelector('.cv'), { opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(2)' }, t0 + 0.45)
    },
    /** 议会席位半圆图：每个点一个席位，按党派 / 阵营从左到右填满，标出过半线 */
    seats(a, t0, t1) {
      const parties = listOf(a.parties || a.items || a.rows, ['name', 'seats', 'color'], { name: ['label', 'text'], seats: ['value', 'v'] }).filter((p) => Number(p.seats) > 0).slice(0, 8)
      const sum = parties.reduce((s, p) => s + Math.round(Number(p.seats)), 0)
      const N = Math.max(sum, Math.round(Number(a.total) || 0))
      if (!sum || N > 1500) throw new Error('seats 要 parties：[["执政联盟", 293, "橙"], ["反对派联盟", 234, "蓝"], …]（总数不超过 1500）')
      let seatDr = 6 * u
      if (N > sum) parties.push({ name: a.restLabel || '其他 / 空缺', seats: N - sum, color: '#5b667a', rest: true })
      const P = panel(
        'seats',
        a,
        t0,
        t1,
        (inner, col) => {
          parties.forEach((p, k) => (p.c = p.color ? colorOf(p.color) : k === 0 ? col : SERIES[(k - 1) % SERIES.length]))
          const Rout = Math.min(inner / 2 - 12 * u, (portrait ? 430 : 300) * u)
          const r0 = 0.36
          const rowsN = clamp(Math.round(Math.sqrt(N) * 0.55), 2, 16)
          const radii = Array.from({ length: rowsN }, (_, i) => r0 + ((1 - r0) * i) / Math.max(1, rowsN - 1))
          const rs = radii.reduce((s, r) => s + r, 0)
          const raw = radii.map((r) => (N * r) / rs)
          const cnt = raw.map(Math.floor)
          let left = N - cnt.reduce((s, c) => s + c, 0)
          raw.map((v, i) => [v - Math.floor(v), i]).sort((x, y) => y[0] - x[0]).forEach(([, i]) => {
            if (left > 0) {
              cnt[i] += 1
              left -= 1
            }
          })
          const rowGap = (Rout * (1 - r0)) / Math.max(1, rowsN - 1)
          const dr = Math.min(rowGap * 0.4, 14 * u)
          const top = 40 * u
          const cx = inner / 2
          const cy = top + Rout + dr
          const pts = []
          radii.forEach((r, i) => {
            const n = cnt[i]
            for (let k = 0; k < n; k++) {
              const th = n === 1 ? Math.PI / 2 : Math.PI - (Math.PI * k) / (n - 1)
              pts.push({ th, r, x: cx + Math.cos(th) * r * Rout, y: cy - Math.sin(th) * r * Rout })
            }
          })
          pts.sort((p, q) => q.th - p.th || p.r - q.r)
          let idx = 0
          parties.forEach((p) => {
            p.from = idx
            p.dots = pts.slice(idx, idx + Math.round(Number(p.seats)))
            idx += p.dots.length
          })
          const hgt = cy + dr + 4 * u
          const maj = Number(a.majority) > 0 ? Math.round(Number(a.majority)) : 0
          seatDr = dr
          const dots = parties.map((p, k) => p.dots.map((d) => `<circle class="s${k}" cx="${d.x.toFixed(1)}" cy="${d.y.toFixed(1)}" r="${dr.toFixed(2)}" fill="${p.c}"/>`).join('')).join('')
          const mj = maj
            ? `<line class="mjl" x1="${cx}" y1="${(cy - Rout - dr - 6 * u).toFixed(1)}" x2="${cx}" y2="${(cy - r0 * Rout + dr + 4 * u).toFixed(1)}" stroke="#fff" stroke-width="${2.5 * u}" stroke-dasharray="${7 * u} ${6 * u}"/>`
            : ''
          return `<svg width="${inner}" height="${hgt.toFixed(1)}" viewBox="0 0 ${inner} ${hgt.toFixed(1)}">${dots}${mj}</svg>${maj ? `<div class="mj" style="top:${(cy - Rout - dr - 38 * u).toFixed(1)}px">${esc(a.majorityLabel || `过半 ${maj} 席`)}</div>` : ''}<div class="tot" style="top:${(cy - r0 * Rout * 0.92).toFixed(1)}px"><b><span class="n">${N}</span></b><i>${esc(a.totalLabel || '总席位')}</i></div><div class="lg">${parties
            .map((p, k) => `<div class="it" style="--bc:${p.c}" data-k="${k}"><div class="sw"></div><span>${esc(p.name)}</span><b class="n">${Math.round(Number(p.seats))}</b></div>`)
            .join('')}</div>`
        },
        { dim: 0.6 }
      )
      const fill = clamp(Number(a.dur) || 1.8, 0.6, 5)
      let last = t0
      parties.forEach((p, k) => {
        const timed = p.at !== undefined && Number.isFinite(Number(p.at))
        const at = timed ? P.itemAt(p, k) : t0 + 0.45 + (fill * p.from) / N
        const dur = timed ? 0.8 : Math.max(0.2, (fill * p.dots.length) / N)
        const els = P.el.querySelectorAll(`circle.s${k}`)
        if (els.length) tl.fromTo(els, { opacity: 0, attr: { r: 0 } }, { opacity: 1, attr: { r: seatDr }, duration: 0.25, ease: 'back.out(2)', stagger: { each: dur / els.length } }, at)
        const it = P.el.querySelector(`.lg .it[data-k="${k}"]`)
        tl.fromTo(it, { opacity: 0, y: 12 * u }, { opacity: 1, y: 0, duration: 0.35 }, at)
        countUp(it.querySelector('.n'), String(Math.round(Number(p.seats))), at, Math.max(0.5, dur))
        last = Math.max(last, at + dur)
        sfx('sparkle', at, -16)
      })
      countUp(P.el.querySelector('.tot .n'), String(N), t0 + 0.45, fill)
      tl.fromTo(P.el.querySelector('.tot'), { opacity: 0 }, { opacity: 1, duration: 0.4 }, t0 + 0.45)
      const ml = P.el.querySelector('.mjl')
      if (ml) {
        const mt = Math.min(last + 0.1, t1 - 0.8)
        tl.fromTo(ml, { opacity: 0 }, { opacity: 0.9, duration: 0.3 }, mt)
        tl.fromTo(P.el.querySelector('.mj'), { opacity: 0, y: 10 * u }, { opacity: 1, y: 0, duration: 0.35 }, mt)
        sfx('ding', mt, -15)
      }
    },
    /** 流程：选举怎么选、法案怎么通过、产业链（竖屏从上到下，横屏从左到右） */
    flow(a, t0, t1) {
      const steps = listOf(a.steps || a.items, ['text', 'sub'], { text: ['title', 'label', 'name'], sub: ['desc', 'detail'] }).filter((s) => s.text !== undefined && s.text !== '').slice(0, 7)
      if (steps.length < 2) throw new Error('flow 要 steps：[{ text, sub }, …]（至少两步）')
      const hz = a.dir === 'right' || (a.dir !== 'down' && !portrait && steps.length <= 5)
      const P = panel(
        'flow',
        a,
        t0,
        t1,
        () =>
          steps
            .map((s, k) => `${k ? '<div class="ar"></div>' : ''}<div class="st"><div class="no">${esc(s.icon || k + 1)}</div><div class="bx"><b>${esc(s.text)}</b>${s.sub ? `<i>${esc(s.sub)}</i>` : ''}</div></div>`)
            .join(''),
        { dim: 0.6, cls: hz ? 'h' : '' }
      )
      const sts = P.el.querySelectorAll('.st')
      const ars = P.el.querySelectorAll('.ar')
      const gap = Number(a.gap) > 0 ? Number(a.gap) : 0.55
      steps.forEach((s, k) => {
        const at = P.itemAt(s, k, 0.35, gap)
        if (k) tl.fromTo(ars[k - 1], hz ? { scaleX: 0 } : { scaleY: 0 }, hz ? { scaleX: 1, duration: 0.25, ease: 'power2.out' } : { scaleY: 1, duration: 0.25, ease: 'power2.out' }, Math.max(t0 + 0.2, at - 0.22))
        tl.fromTo(sts[k], hz ? { opacity: 0, y: 24 * u } : { opacity: 0, x: -30 * u }, { opacity: 1, x: 0, y: 0, duration: 0.4 }, at)
        sfx('pop', at, -16)
      })
    },
    /**
     * 权力结构 / 组织架构图：nodes 是平铺的 [{ id, text, sub, parent, rel, color }]。
     * 只有一个顶层节点 → 它在最上面（比如「宪法」），它的子节点排成几列（立法 / 行政 / 司法）；更下层的节点在各自那一列里往下排，左边一根竖线连着。
     * rel 写在连线上（「任命」「对……负责」「选举」）。
     */
    org(a, t0, t1) {
      const list = listOf(a.nodes || a.items, ['text', 'sub', 'parent'], { text: ['title', 'label', 'name'] })
        .map((n, k) => ({ ...n, id: String(n.id ?? `n${k}`), text: String(n.text ?? ''), sub: n.sub ? String(n.sub) : '', parent: n.parent !== undefined && n.parent !== null && n.parent !== '' ? String(n.parent) : '', rel: n.rel ? String(n.rel) : '', k }))
        .filter((n) => n.text)
        .slice(0, 24)
      if (list.length < 2) throw new Error('org 要 nodes：[{ id:"c", text:"宪法" }, { id:"l", text:"立法", parent:"c" }, …]')
      const byId = new Map(list.map((n) => [n.id, n]))
      for (const n of list)
        if (n.parent && (!byId.has(n.parent) || n.parent === n.id)) {
          warn(`org：节点「${n.text}」的 parent「${n.parent}」不存在，当顶层`)
          n.parent = ''
        }
      const kidsOf = (id) => list.filter((n) => n.parent === id)
      const tops = list.filter((n) => !n.parent)
      const root = tops.length === 1 && kidsOf(tops[0].id).length ? tops[0] : null
      let cols = root ? kidsOf(root.id) : tops
      if (cols.length > 5) {
        warn(`org：一层最多 5 列，「${cols.slice(5).map((n) => n.text).join('、')}」没画`)
        cols = cols.slice(0, 5)
      }
      const order = []
      const P = panel(
        'org',
        a,
        t0,
        t1,
        (inner, col) => {
          const colGap = 18 * u
          const colW = (inner - colGap * (cols.length - 1)) / cols.length
          const fit = (text, boxW, base) => Math.max(15 * u, Math.min(base, (boxW - 26 * u) / Math.max(1, [...text].length * 1.02)))
          const nodes = []
          const paths = []
          const rels = []
          let y = 0
          const pal = [col, ...SERIES]
          if (root) {
            const rw = Math.min(inner * 0.8, Math.max(colW, ([...root.text].length + 4) * 36 * u, ([...root.sub].length + 3) * 20 * u))
            const rh = (root.sub ? 92 : 64) * u
            nodes.push({ n: root, cls: 'rt', x: (inner - rw) / 2, y: 0, w: rw, h: rh, c: root.color ? colorOf(root.color) : col, fs: fit(root.text, rw, 36 * u), ss: 20 * u })
            order.push(root)
            y = rh
          }
          const busY = y + 26 * u
          const headTop = root ? busY + (cols.some((c) => c.rel) ? 46 * u : 32 * u) : 0
          let maxY = headTop
          cols.forEach((c, ci) => {
            const x0 = ci * (colW + colGap)
            const cc = c.color ? colorOf(c.color) : root ? pal[ci % pal.length] : pal[ci % pal.length]
            const hh = (c.sub ? 88 : 60) * u
            nodes.push({ n: c, cls: 'hn', x: x0, y: headTop, w: colW, h: hh, c: cc, fs: fit(c.text, colW, 31 * u), ss: 19 * u })
            order.push(c)
            if (root) {
              const rx = inner / 2
              const ry = nodes[0].y + nodes[0].h
              const hx = x0 + colW / 2
              paths.push({ to: c, d: `M${rx.toFixed(1)} ${ry.toFixed(1)}V${busY.toFixed(1)}H${hx.toFixed(1)}V${headTop.toFixed(1)}`, len: busY - ry + Math.abs(hx - rx) + (headTop - busY) })
              if (c.rel) rels.push({ to: c, x: hx, y: (busY + headTop) / 2 })
            }
            let yy = headTop + hh
            const walk = (parent, depth, pBottom, pBox) => {
              for (const n of kidsOf(parent.id)) {
                const spine = x0 + 16 * u + 20 * u * (depth - 1)
                const bx = spine + 18 * u
                const bw = x0 + colW - bx
                const gapY = n.rel ? 46 * u : 18 * u
                const top = yy + gapY
                const h = (n.sub ? 82 : 54) * u
                const nc = n.color ? colorOf(n.color) : cc
                nodes.push({ n, cls: 'cn', x: bx, y: top, w: bw, h, c: nc, fs: fit(n.text, bw, 27 * u), ss: 18 * u })
                order.push(n)
                const sy = pBottom
                const my = top + h / 2
                paths.push({ to: n, d: `M${spine.toFixed(1)} ${sy.toFixed(1)}V${my.toFixed(1)}H${bx.toFixed(1)}`, len: my - sy + (bx - spine) })
                if (n.rel) rels.push({ to: n, x: spine + 4 * u, y: yy + gapY / 2, left: true })
                yy = top + h
                walk(n, depth + 1, top + h, { x: bx, w: bw })
              }
            }
            walk(c, 1, headTop + hh)
            maxY = Math.max(maxY, yy)
          })
          // 没画进来的节点（超过 5 列那几个的子孙）提醒一下
          const drawn = new Set(nodes.map((d) => d.n.id))
          const miss = list.filter((n) => !drawn.has(n.id))
          if (miss.length) warn(`org：「${miss.map((n) => n.text).join('、')}」没画进图里（祖先不在前 5 列）`)
          const H0 = maxY + 4 * u
          return `<div style="position:relative;width:${inner}px;height:${H0.toFixed(1)}px"><svg width="${inner}" height="${H0.toFixed(1)}">${paths
            .map((p) => `<path data-to="${esc(p.to.id)}" d="${p.d}" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="${2.5 * u}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${p.len.toFixed(1)}" stroke-dashoffset="${p.len.toFixed(1)}"/>`)
            .join('')}</svg>${nodes
              .map(
                (d) =>
                  `<div class="nd ${d.cls}" data-id="${esc(d.n.id)}" style="--nc:${d.c};left:${d.x.toFixed(1)}px;top:${d.y.toFixed(1)}px;width:${d.w.toFixed(1)}px;height:${d.h.toFixed(1)}px"><b style="font-size:${d.fs.toFixed(1)}px">${esc(d.n.text)}</b>${d.n.sub ? `<i style="font-size:${d.ss.toFixed(1)}px">${esc(d.n.sub)}</i>` : ''}</div>`
              )
              .join('')}${rels.map((r) => `<div class="rel" data-to="${esc(r.to.id)}" style="left:${r.x.toFixed(1)}px;top:${r.y.toFixed(1)}px${r.left ? ';transform:translate(0,-50%)' : ''}">${esc(r.to.rel)}</div>`).join('')}</div>`
        },
        { dim: 0.65 }
      )
      const gap = Number(a.gap) > 0 ? Number(a.gap) : 0.38
      const q = (sel, id) => [...P.el.querySelectorAll(sel)].find((e) => e.getAttribute(sel === '.nd' ? 'data-id' : 'data-to') === id)
      order.forEach((n, k) => {
        const at = P.itemAt(n, k, 0.35, gap)
        const path = q('path', n.id)
        if (path) tl.fromTo(path, { strokeDashoffset: Number(path.getAttribute('stroke-dasharray')) }, { strokeDashoffset: 0, duration: 0.35, ease: 'power1.inOut' }, Math.max(t0 + 0.2, at - 0.25))
        const rel = q('.rel', n.id)
        if (rel) tl.fromTo(rel, { opacity: 0 }, { opacity: 1, duration: 0.3 }, Math.max(t0 + 0.2, at - 0.1))
        tl.fromTo(q('.nd', n.id), { opacity: 0, y: 14 * u, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.38, ease: 'back.out(1.6)' }, at)
        sfx('pop', at, n.at !== undefined ? -15 : -19)
      })
    },
    /** 年代轴：几个关键年份（独立、宪法生效、改革开放、加入某组织…），竖排 */
    timeline(a, t0, t1) {
      const list = listOf(a.items || a.rows, ['year', 'text', 'sub'], { year: ['date', 'y', 'when'], text: ['title', 'label', 'event'] }).filter((x) => x.year !== undefined || x.text).slice(0, 8)
      if (list.length < 2) throw new Error('timeline 要 items：[["1947", "独立"], ["1950", "宪法生效"], …]')
      const P = panel(
        'timeline',
        a,
        t0,
        t1,
        () => `<div class="sp"></div>${list.map((x) => `<div class="it"><div class="y">${esc(x.year ?? '')}</div><div class="tx"><b>${esc(x.text ?? '')}</b>${x.sub ? `<i>${esc(x.sub)}</i>` : ''}</div></div>`).join('')}`,
        { dim: 0.55, cls: 'gi-tline' }
      )
      const its = P.el.querySelectorAll('.it')
      const gap = Number(a.gap) > 0 ? Number(a.gap) : 0.45
      let last = t0 + 0.4
      list.forEach((x, k) => {
        const at = P.itemAt(x, k, 0.4, gap)
        tl.fromTo(its[k], { opacity: 0, x: -24 * u }, { opacity: 1, x: 0, duration: 0.4 }, at)
        last = Math.max(last, at)
        sfx('pop', at, -16)
      })
      tl.fromTo(P.el.querySelector('.sp'), { scaleY: 0 }, { scaleY: 1, duration: Math.max(0.6, last - t0), ease: 'none' }, t0 + 0.3)
    },
    clear() { }
  }
  const countUp = (el, value, at, dur) => {
    const m = /^(-?)([\d,]*\d(?:\.\d+)?)$/.exec(String(value || '').trim())
    if (!el || !m) return
    const raw = m[2].replace(/,/g, '')
    const target = parseFloat(raw)
    const dec = (raw.split('.')[1] || '').length
    const comma = m[2].includes(',')
    const fmt = (v) => {
      const s = v.toFixed(dec)
      return m[1] + (comma ? Number(s).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : s)
    }
    const o = { v: 0 }
    el.textContent = fmt(0)
    tl.to(o, { v: target, duration: dur, ease: 'power2.out', onUpdate: () => (el.textContent = fmt(o.v)) }, at)
  }

  // 动作按时间排开
  const clears = []
  shots.forEach((sh, i) => {
    const s0 = Number(sh.at) || 0
    const send = endOf(i)
      ; (Array.isArray(sh.acts) ? sh.acts : []).forEach((a, k) => {
        if (!a || !ACTS[a.do]) {
          if (a) warn(`第 ${i + 1} 镜：没有「${a.do}」这个动作`)
          return
        }
        const t0 = clamp(Number.isFinite(Number(a.at)) ? Number(a.at) : s0 + 0.4 + k * 0.6, 0, Math.max(0, D - 0.2))
        const t1 = a.keep ? D + 1 : Number.isFinite(Number(a.until)) ? Number(a.until) : Math.max(t0 + 1.3, send)
        if (a.do === 'clear') clears.push({ at: t0, ids: (Array.isArray(a.ids) ? a.ids : []).map(String) })
        ACT_LIST.push({ a, t0, t1: Math.min(t1, D + 1), sh, i, k })
      })
  })
  // clear：把 keep 的东西提前收掉（按 id）
  for (const c of clears) for (const it of ACT_LIST) if (it.a.id && c.ids.includes(String(it.a.id)) && it.t1 > c.at) it.t1 = c.at + 0.3
  /**
   * 太空全景的标题：镜头从地面飞回太空时，等它飞得差不多了再出（不然大字压在还很大的地球上）。
   */
  for (const it of ACT_LIST) {
    const p = plan[it.i]
    if (it.a.do !== 'title' || !p || !p.space || !p.from || p.i !== it.i || p.trans !== 'fly') continue
    const ready = p.at + p.flyDur * 0.8
    if (it.t0 < ready) {
      it.t0 = Math.min(ready, Math.max(it.t0, D - 1.5))
      if (it.t1 < it.t0 + 1.3) it.t1 = Math.min(D + 1, it.t0 + 1.3)
    }
  }
  /**
   * 画面上方那一条（资料卡、照片、一组照片、大数字、大标题、信息图面板）同一时间只放一样：
   * 「接着说」的镜头里上一镜的东西还留着，新的一来就重叠（大数字压在资料卡下面）。新的出来时旧的收掉；
   * 同时（0.3 秒内）出来的几样是有意并排的，不管。
   */
  {
    const topOf = (a) => {
      if (a.keep) return false
      if (a.do === 'card' || a.do === 'title') return a.y === undefined || Number(a.y) < 0.42
      if (a.do === 'gallery' || PANEL_KINDS.has(a.do)) return true
      if (a.do === 'photo') return !isScreen(a.slot) || a.slot.y < 0.42
      if (a.do === 'stat') return a.pos === undefined || (isScreen(a.pos) && a.pos.y < 0.42)
      return false
    }
    const tops = ACT_LIST.filter((it) => topOf(it.a)).sort((x, y) => x.t0 - y.t0)
    for (let k = 0; k < tops.length; k++) {
      const it = tops[k]
      const next = tops.slice(k + 1).find((n) => n.t0 - it.t0 >= 0.3)
      if (next && it.t1 > next.t0) it.t1 = Math.max(it.t0 + 0.9, next.t0 + 0.25)
    }
  }
  for (const it of ACT_LIST) {
    try {
      ACTS[it.a.do](it.a, it.t0, it.t1, it.sh, it.k)
    } catch (e) {
      warn(`第 ${it.i + 1} 镜的 ${it.a.do}：${e.message}`)
    }
  }
  // 镜头飞行的音效
  for (const p of owners) {
    if (!p.from) continue
    if (p.trans === 'fly') sfx(p.hop > 0.3 || Math.log(p.from.alt / p.pose.alt) > 0.9 ? 'whoosh' : 'whoosh-soft', Math.max(0, p.at + 0.05), p.hop > 0.3 ? -11 : -14)
    if (p.trans === 'fade') sfx('whoosh-soft', p.at, -16)
  }
  if (owners[0] && owners[0].space) sfx('riser', 0.1, -16)
  // 声音：同一种音效 0.12 秒内只留一个
  {
    const by = {}
    let last = -1
    sfxList.sort((x, y) => x.at - y.at)
    for (const s of sfxList) {
      if (by[s.id] !== undefined && s.at - by[s.id] < 0.12) continue
      if (s.at - last < 0.05) continue
      MG.sfx(s.id, { at: Math.round(s.at * 1000) / 1000, gain: clamp(s.gain, -30, 0) })
      by[s.id] = s.at
      last = s.at
    }
  }
  tl.to({}, { duration: 0.01 }, Math.max(0, D - 0.01))
  MG.add(tl)

  // 压黑层 / 暗角 / 字幕区压暗
  const fadeEl = document.createElement('div')
  fadeEl.className = 'gi-fade'
  fadeEl.style.width = W + 'px'
  fadeEl.style.height = H + 'px'
  const vig = document.createElement('div')
  vig.className = 'gi-vig'
  vig.style.width = W + 'px'
  vig.style.height = H + 'px'
  root.insertBefore(vig, root.firstChild)
  if (story.subShade !== false) {
    const sh = document.createElement('div')
    sh.className = 'gi-sub-shade'
    sh.style.height = H * 0.34 + 'px'
    root.insertBefore(sh, vig.nextSibling)
  }
  root.appendChild(fadeEl)

  // ── 后期：辉光 ──
  const composer = new EffectComposer(renderer)
  composer.setPixelRatio(1)
  composer.setSize(W, H)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), flight ? 0.245 : 0.42, 0.55, 0.86)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  // ── 每帧 ──
  const camDir = new THREE.Vector3()
  const proj = (ll, lift = 0) => {
    const v = ll2v(ll[0], ll[1], 1.002 + lift)
    const n = v.clone().normalize()
    camDir.copy(camera.position).sub(v).normalize()
    const facing = n.dot(camDir)
    v.project(camera)
    return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, vis: facing > 0.04 && v.z < 1, facing }
  }
  MG.onRender((t) => {
    const pose = poseAt(t)
    applyPose(pose)
    // 太阳：从镜头左上方照过来；越远越偏（太空全景能看到晨昏线和夜面灯光），推近了正面全亮
    const sunYaw = lerp(26, flight ? 89 - 36 * flight.daylight : 78, smooth(0.9, SPACE_ALT * 0.9, pose.alt)) * DEG
    const camN = camera.position.clone().normalize()
    const up = new THREE.Vector3(0, 1, 0)
    const side = new THREE.Vector3().crossVectors(up, camN).normalize()
    sunDir.copy(camN).multiplyScalar(Math.cos(sunYaw)).addScaledVector(side, -Math.sin(sunYaw)).addScaledVector(up, 0.28).normalize()
    earth.material.uniforms.nightGain.value = smooth(0.6, 2.4, pose.alt)
    if (clouds) {
      clouds.material.uniforms.drift.value = t * 0.0009
      // 推近时云层淡出（不挡住要讲的地方）
      clouds.material.uniforms.alpha.value = flight
        ? flight.cloudOpacity * smooth(0.35, SPACE_ALT * 0.78, pose.alt)
        : smooth(1.2, SPACE_ALT * 0.8, pose.alt)
    }
    for (const p of patches) p.mat.uniforms.alpha.value = 1 - smooth(p.alt * 1.6, p.alt * 3.2, pose.alt)
    for (const o of overlays) {
      const k = c01((t - o.t0) / 0.6) * c01((o.t1 - t) / 0.4)
      const pul = o.pulse && t > o.t0 + 0.6 ? 0.85 + 0.15 * Math.cos((t - o.t0 - 0.6) * 2.6) : 1
      o.mat.uniforms.alpha.value = k * pul
    }
    for (const L of linesAll) {
      const on = t >= L.t0 && t <= L.t1
      const k = easeIO((t - L.t0) / L.dur)
      const fade = c01((L.t1 - t) / 0.4)
      for (const part of L.parts) {
        part.mat.opacity = on ? part.op * fade * c01((t - L.t0) / 0.15) : 0
        const drawn = clamp(k * L.total - part.start, 0, part.segs)
        part.geo.instanceCount = on ? Math.floor(drawn) : 0
      }
    }
    for (const f of tracks) f(t, proj)
    // 跟着 3D 点走的元素
    for (const a of anchors) {
      const on = t >= a.t0 - 0.02 && t <= a.t1 + 0.05
      if (!on) {
        if (a.on) {
          a.el.style.display = 'none'
          a.on = false
        }
        continue
      }
      let x
      let y
      let vis = true
      if (a.place.screen) {
        x = a.place.screen[0]
        y = a.place.screen[1]
      } else {
        const q = proj(a.place.ll, a.lift)
        x = q.x
        y = q.y
        vis = q.vis
      }
      if (!vis || x < -W || x > 2 * W || y < -H || y > 2 * H) {
        a.el.style.visibility = 'hidden'
      } else a.el.style.visibility = ''
      if (!a.on) {
        a.el.style.display = ''
        a.on = true
      }
      a.el.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`
    }
    for (const p of pulses) {
      if (!p.el) continue
      const k = t < p.t0 ? 0 : ((t - p.t0) % p.period) / p.period
      p.el.style.transform = `scale(${(1 + k * 2.6).toFixed(3)})`
      p.el.style.opacity = t < p.t0 ? '0' : String((1 - k) * 0.9)
    }
    fadeEl.style.opacity = String(fadeAt(t))
    // 旅游地球（travelglobe.js）里地球被平面地图 / 视频盖住的时段不画三维（opts.active(t) 返回 false）
    if (!opts.active || opts.active(t)) composer.render()
  })
  return { camera, scene, regions, plan: owners, poseAt }
}

if (typeof window !== 'undefined') {
  window.MGKit = window.MGKit || {}
  window.MGKit.globeintro = { createGlobeIntro, ll2v }
}
