/**
 * MGKit aitut3d —— 宣传展示 风格46「AI 教程」的开场效果展示：logo 方块爆炸成一球 AI 公司的玻璃 logo 片（three.js，ES 模块）。
 *
 *   <canvas id="gl"></canvas>
 *   <script type="module">
 *     import { createLogoBurst } from 'kb-mg://lib/mg/kit/aitut3d.js'
 *     await createLogoBurst({ canvas: '#gl', ...MG.params.show })
 *   </script>
 *
 * 一镜到底（默认 17.2 秒，时间点见 BEATS）：
 *   ① 四周全黑，一盏聚光灯打亮乳白瓷砖地面；带圆角的 logo 方块（每一面都是主 logo）从暗处斜着滑进光圈停下。
 *      镜头俯拍、机位不高，和方块滑来的方向错开一个角度，方块在画面偏左；停稳后镜头开始向右慢慢环绕。
 *   ② 方块开始抖（越抖越凶、logo 发光），然后一下缩小到没有，镜头同时往前推。
 *   ③ 炸开：几十块带圆角的薄玻璃片从方块的位置射出去，排成一个悬在地面上方的球（最低的一片也在地面以上，不穿模），
 *      每片两面都是 AI 公司的 logo；炸开那一下很快、镜头往后拉，随后时间变慢（子弹时间），镜头绕着这个球拍半圈。
 *   ④ 玻璃片原路飞回去，主 logo 方块从中间重新长出来、弹起来落地、在地面上弹两下停住；方块前方的地面上亮出一行字（默认「AI时代」）。
 * 画面每一帧只由时间决定（MG.onRender(t)），能随便抽帧、分段渲染。横屏竖屏都行（竖屏镜头退远一点、构图居中）。
 *
 * 参数：
 *   logo    主 logo 图（方块每一面居中印一个；默认软件图标去掉底板的图形 kb-mg://lib/mg/assets/brand/clipmaster-glyph.svg）
 *   logos   玻璃片上的 logo：[{ src, name? }]（默认 resources/mg/assets/ailogos 里的 46 家 AI 公司，单色的用白色版）
 *   count   玻璃片数量（默认 72，24–120；logo 不够就轮着用）
 *   text    最后印在地上的字（默认「AI时代」，≤ 8 个字），sub 下面一行小字（可空）
 *   accent  字的辉光颜色（默认 #ff3b6b，和软件图标同色）
 *   sfx     false = 不登记音效
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import * as K from './intro3d-kit.js'

const V3 = THREE.Vector3
const { clamp, clamp01, lerp, seg, smooth, easeIn, easeOut, easeInOut, easeOutBack, hash, DEG, TAU } = K

const ASSET = 'kb-mg://lib/mg/assets/'
/** 默认的 AI 公司 logo（ailogos/index.json 里的那份；mono = 单色，用白色版） */
const AI_LOGOS = [
  ['openai', 'OpenAI', 1], ['claude-color', 'Claude'], ['gemini-color', 'Gemini'], ['grok', 'Grok', 1], ['deepseek-color', 'DeepSeek'],
  ['nvidia-color', 'NVIDIA'], ['xiaomimimo', 'Xiaomi MiMo', 1], ['kimi-color', 'Kimi'], ['qwen-color', 'Qwen'], ['zhipu-color', '智谱 GLM'],
  ['anthropic', 'Anthropic', 1], ['google-color', 'Google'], ['meta-color', 'Meta'], ['mistral-color', 'Mistral'], ['huggingface-color', 'Hugging Face'],
  ['doubao-color', '豆包'], ['hunyuan-color', '腾讯混元'], ['wenxin-color', '文心'], ['minimax-color', 'MiniMax'], ['stepfun-color', '阶跃星辰'],
  ['xai', 'xAI', 1], ['microsoft-color', 'Microsoft'], ['copilot-color', 'Copilot'], ['cursor', 'Cursor', 1], ['perplexity-color', 'Perplexity'],
  ['ollama', 'Ollama', 1], ['spark-color', '讯飞星火'], ['baichuan-color', '百川'], ['yi-color', '零一万物'], ['cohere-color', 'Cohere'],
  ['stability-color', 'Stability AI'], ['midjourney', 'Midjourney', 1], ['runway', 'Runway', 1], ['kling-color', '可灵'], ['suno', 'Suno', 1],
  ['groq', 'Groq', 1], ['aws-color', 'AWS'], ['azure-color', 'Azure'], ['alibabacloud-color', '阿里云'], ['apple', 'Apple', 1],
  ['github', 'GitHub', 1], ['codex-color', 'Codex'], ['trae-color', 'Trae'], ['langchain-color', 'LangChain'], ['sensenova-color', '商汤日日新'],
  ['bytedance-color', '字节跳动']
].map(([id, name, mono]) => ({ src: `${ASSET}ailogos/${id}${mono ? '-white' : ''}.svg`, name }))

/** 时间表（秒）。改这里要和 shared/aiTutorial.ts 的 SHOWCASE_BEATS 一起改 */
export const BEATS = {
  lightOn: [0, 1.1],
  slide: [0.35, 2.75],
  shake: [4.25, 5.65],
  shrink: [5.65, 6.15],
  boom: 6.15,
  /** 炸开后全速飞多久，然后进慢动作 */
  fast: 0.34,
  /** 慢动作的速度（1 = 正常） */
  slow: 0.07,
  back: [12.25, 13.2],
  regrow: [13.12, 13.55],
  drop: [13.55, 14.6],
  text: [14.55, 16.1],
  end: 17.2
}

const CUBE = 1
const HALF = CUBE / 2
/** 方块停下的位置 */
const REST = new V3(0, HALF, 0)
/** 方块从哪滑过来（左后方的黑暗里） */
const SLIDE_FROM = new V3(-5.2, HALF, -3.4)
/** 玻璃片排成的球 */
const SPHERE_C = new V3(0, 3.2, 0)
const SPHERE_R = 2.72
const TILE = 0.56
const TILE_D = 0.05

// ── 小工具 ───────────────────────────────────────────────────────────
function loadImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null)
    const im = new Image()
    im.decoding = 'sync'
    im.onload = () => (im.decode ? im.decode().catch(() => undefined) : Promise.resolve()).then(() => resolve(im))
    im.onerror = () => {
      if (window.MG && MG.warn) MG.warn(`aitut3d：图片加载失败 ${String(url).slice(0, 120)}`)
      resolve(null)
    }
    im.src = url
  })
}
async function loadFonts() {
  if (!window.FontFace || !document.fonts) return
  const dir = 'kb-mg://lib/mg/styles/_shared/fonts/'
  const list = [
    ['AT3Sans', 'noto-sans-sc-900.woff2', '900'],
    ['AT3Sans', 'noto-sans-sc-500.woff2', '500'],
    ['AT3Inter', 'inter-900.woff2', '900'],
    ['AT3Inter', 'inter-600.woff2', '600']
  ]
  await Promise.all(
    list.map(([fam, file, w]) =>
      new FontFace(fam, `url(${dir}${file})`, { weight: w })
        .load()
        .then((f) => document.fonts.add(f))
        .catch(() => undefined)
    )
  )
}
const FONT = "'AT3Inter','AT3Sans','Noto Sans SC','Microsoft YaHei',sans-serif"
/** 两个 #rrggbb 按 k 混合 */
const mixHex = (a, b, k) => {
  const x = parseInt(String(a).slice(1), 16)
  const y = parseInt(String(b).slice(1), 16)
  const ch = (s) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k)
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`
}
/** '#ff3b6b' + 透明度 → 'rgba(…)' */
const hexA = (hex, a) => {
  const n = parseInt(String(hex).slice(1), 16)
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

/** Catmull-Rom（不等间距时间）：keys = [{ t, v: number[] }]，返回 t 时刻的 v */
function spline(keys, t) {
  if (t <= keys[0].t) return keys[0].v.slice()
  const n = keys.length
  if (t >= keys[n - 1].t) return keys[n - 1].v.slice()
  let i = 0
  while (i < n - 2 && t > keys[i + 1].t) i += 1
  const k0 = keys[Math.max(0, i - 1)]
  const k1 = keys[i]
  const k2 = keys[i + 1]
  const k3 = keys[Math.min(n - 1, i + 2)]
  const h = k2.t - k1.t
  const u = (t - k1.t) / h
  const u2 = u * u
  const u3 = u2 * u
  return k1.v.map((p1, j) => {
    const p0 = k0.v[j]
    const p2 = k2.v[j]
    const p3 = k3.v[j]
    // 端点的切线：两端各自的斜率（边界上为 0，起停柔和）
    const m1 = k1 === k0 ? 0 : ((p2 - p0) / (k2.t - k0.t)) * h
    const m2 = k3 === k2 ? 0 : ((p3 - p1) / (k3.t - k1.t)) * h
    return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2
  })
}

/** 画一张 logo 贴图（透明底，logo 居中占 frac） */
function logoTexture(img, size = 512, frac = 0.74) {
  const c = K.mkCanvas(size, size)
  const g = K.ctx2d(c)
  if (img) {
    const k = Math.min((size * frac) / img.width, (size * frac) / img.height)
    const w = img.width * k
    const h = img.height * k
    g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
  }
  const t = K.canvasTex(c, { aniso: 8 })
  return t
}
/** 方块的底色（六个面、圆角都是这一个颜色） */
const BODY = '#131318'
/**
 * 方块每一面：纯底色 + 中间的 logo 图形。
 * 不能整张贴图标：图标自己有圆角底板（渐变 + 一圈细描边），贴上去每一面都看得到一块方形的分界，
 * 相邻两面的渐变在圆角处也接不上。默认用去掉底板的图形（brand/clipmaster-glyph.svg）；
 * 自己给的 logo 按原样居中（四边留出底色）。四条边都是同一个底色，圆角处两面接得上。
 */
function faceTexture(img, glyph) {
  const S = 1024
  const c = K.mkCanvas(S, S)
  const g = K.ctx2d(c)
  g.fillStyle = BODY
  g.fillRect(0, 0, S, S)
  // 中间一点点品牌色的光，到四边之前就淡没了
  const rg = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.42)
  rg.addColorStop(0, 'rgba(254,44,85,0.10)')
  rg.addColorStop(1, 'rgba(254,44,85,0)')
  g.fillStyle = rg
  g.fillRect(0, 0, S, S)
  if (img) {
    const frac = glyph ? 0.86 : 0.72
    const k = Math.min((S * frac) / img.width, (S * frac) / img.height)
    const w = img.width * k
    const h = img.height * k
    g.drawImage(img, (S - w) / 2, (S - h) / 2 + (glyph ? S * 0.012 : 0), w, h)
  }
  return K.canvasTex(c, { aniso: 8 })
}

/** 接触阴影的 alpha 图：中间（方块底面那块）最深，往外柔和地淡出 */
function contactTexture() {
  const S = 256
  const c = K.mkCanvas(S, S)
  const g = K.ctx2d(c)
  g.fillStyle = '#000'
  g.fillRect(0, 0, S, S)
  const box = (size, blur, alpha) => {
    g.save()
    g.filter = `blur(${blur}px)`
    g.globalAlpha = alpha
    g.fillStyle = '#fff'
    g.beginPath()
    g.roundRect((S - size) / 2, (S - size) / 2, size, size, size * 0.17)
    g.fill()
    g.restore()
  }
  box(S * 0.68, 22, 0.55)
  // 内圈比方块底面大一圈、边缘收得紧：圆角底边下面那条地面一定压得住
  box(S * 0.6, 4, 1)
  return K.canvasTex(c, { color: false })
}

/**
 * 反射用的环境：黑屋子 + 顶上一块大柔光箱 + 两条窄灯条（左前、右后）。
 * 不用 RoomEnvironment：它的地面和墙是亮的，方块底边的圆角会映出一条白线（像有光从方块底下透过来），
 * 玻璃片的整面也会被它的大灯板映成一片白。
 */
function studioEnvScene() {
  const s = new THREE.Scene()
  const room = new THREE.Mesh(new THREE.BoxGeometry(40, 20, 40), new THREE.MeshBasicMaterial({ color: 0x060607, side: THREE.BackSide }))
  room.position.y = 6
  s.add(room)
  const panel = (w, h, power, pos, look) => {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    m.color.setScalar(power)
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m)
    p.position.set(...pos)
    p.lookAt(new V3(...look))
    s.add(p)
  }
  // 顶灯：正上方一大块（方块顶面在高机位时映出来）
  panel(9, 9, 1.6, [0, 14, 2], [0, 0, 0])
  // 两块斜上方的柔光箱，方位相对（镜头从 28° 绕到 260°，顶面和上沿始终能映到其中一块：一道柔和的高光，方块不是一团黑）
  const box = (azDeg, elDeg, dist, w, h, power) => {
    const az = azDeg * DEG
    const el = elDeg * DEG
    panel(w, h, power, [Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist], [0, 0.5, 0])
  }
  box(232, 30, 15, 11, 5, 2.1)
  box(52, 30, 15, 11, 5, 1.5)
  // 一圈很暗的地平线光带：低机位看玻璃片时正反面映到它，是一层淡淡的灰亮（不然玻璃片在黑背景上像黑塑料）
  const band = new THREE.Mesh(new THREE.CylinderGeometry(17, 17, 7, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }))
  band.material.color.setScalar(0.09)
  band.position.y = 2.5
  s.add(band)
  // 两条竖灯条（侧面边缘的细高光）
  panel(1.2, 7, 1.2, [-11, 5, 7], [0, 1, 0])
  panel(1.2, 7, 0.9, [12, 5, -8], [0, 1, 0])
  return s
}

/** 乳白瓷砖：颜色 / 粗糙度 / 法线（砖缝凹下去，釉面有一点起伏），可平铺；一张 = rep×rep 块砖 */
function tileMaps(seed = 7) {
  const S = 1024
  const rep = 4
  const cell = S / rep
  const grout = 5
  const col = K.mkCanvas(S, S)
  const cg = K.ctx2d(col)
  const rough = K.mkCanvas(S, S)
  const rg = K.ctx2d(rough)
  const height = new Float32Array(S * S)
  for (let j = 0; j < rep; j += 1) {
    for (let i = 0; i < rep; i += 1) {
      const v = hash(i, j, seed)
      const l = 244 + Math.round((v - 0.5) * 6)
      cg.fillStyle = `rgb(${l},${l - 2},${l - 5})`
      cg.fillRect(i * cell, j * cell, cell, cell)
      // 釉面上很淡的云纹
      for (let k = 0; k < 6; k += 1) {
        const x = i * cell + hash(i, j, k + 11) * cell
        const y = j * cell + hash(i, j, k + 31) * cell
        const r = cell * (0.25 + hash(i, j, k + 51) * 0.45)
        const gr = cg.createRadialGradient(x, y, 0, x, y, r)
        const a = 0.025 + hash(i, j, k + 71) * 0.03
        gr.addColorStop(0, `rgba(205,196,182,${a})`)
        gr.addColorStop(1, 'rgba(205,196,182,0)')
        cg.fillStyle = gr
        cg.fillRect(i * cell, j * cell, cell, cell)
      }
      rg.fillStyle = `rgb(${34 + Math.round(v * 10)},0,0)`
      rg.fillRect(i * cell, j * cell, cell, cell)
    }
  }
  // 砖缝
  cg.fillStyle = 'rgb(206,202,194)'
  rg.fillStyle = 'rgb(150,0,0)'
  for (let k = 0; k <= rep; k += 1) {
    const p = k * cell - grout / 2
    cg.fillRect(p, 0, grout, S)
    cg.fillRect(0, p, S, grout)
    rg.fillRect(p, 0, grout, S)
    rg.fillRect(0, p, S, grout)
  }
  // 高度：砖面 1，砖缝 0，边上一圈倒角，再加一点釉面起伏
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const dx = Math.min(x % cell, cell - (x % cell))
      const dy = Math.min(y % cell, cell - (y % cell))
      const d = Math.min(dx, dy)
      const edge = clamp01((d - grout * 0.5) / 7)
      const glaze = Math.sin(x * 0.021 + Math.sin(y * 0.013) * 2) * Math.sin(y * 0.017 + x * 0.004) * 0.015
      height[y * S + x] = edge * edge * (3 - 2 * edge) + glaze
    }
  }
  const nor = K.mkCanvas(S, S)
  const ng = nor.getContext('2d')
  const id = ng.createImageData(S, S)
  const strength = 2.2
  for (let y = 0; y < S; y += 1) {
    for (let x = 0; x < S; x += 1) {
      const xl = height[y * S + ((x - 1 + S) % S)]
      const xr = height[y * S + ((x + 1) % S)]
      const yu = height[((y - 1 + S) % S) * S + x]
      const yd = height[((y + 1) % S) * S + x]
      let nx = (xl - xr) * strength
      let ny = (yu - yd) * strength
      let nz = 1
      const len = Math.hypot(nx, ny, nz)
      nx /= len
      ny /= len
      nz /= len
      const o = (y * S + x) * 4
      id.data[o] = Math.round((nx * 0.5 + 0.5) * 255)
      id.data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255)
      id.data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255)
      id.data[o + 3] = 255
    }
  }
  ng.putImageData(id, 0, 0)
  // 粗糙度放在绿通道（three 读 G）
  const rr = K.mkCanvas(S, S)
  const rrg = rr.getContext('2d')
  const src = rg.getImageData(0, 0, S, S)
  const out = rrg.createImageData(S, S)
  for (let k = 0; k < S * S; k += 1) {
    out.data[k * 4 + 1] = src.data[k * 4]
    out.data[k * 4 + 3] = 255
  }
  rrg.putImageData(out, 0, 0)
  return { col, nor, rough: rr, rep }
}

/** 斐波那契球面：n 个点在单位球上均匀分布 */
function fibonacci(n) {
  const out = []
  const ga = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < n; i += 1) {
    const y = 1 - ((i + 0.5) / n) * 2
    const r = Math.sqrt(1 - y * y)
    const a = ga * i
    out.push(new V3(Math.cos(a) * r, y, Math.sin(a) * r))
  }
  return out
}

/** 后期：淡入、闪白、暗角、颗粒、一点色散 */
const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(1920, 1080) },
    uFade: { value: 1 },
    uFlash: { value: 0 },
    uChroma: { value: 0 },
    uVignette: { value: 0.42 },
    uGrain: { value: 0.028 },
    uSeed: { value: 0 }
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uFade, uFlash, uChroma, uVignette, uGrain, uSeed;
    varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      vec2 off = d * uChroma * 0.012;
      vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      float v = 1.0 - uVignette * smoothstep(0.25, 0.85, length(d * vec2(uRes.x / uRes.y, 1.0)) * 0.9);
      c *= v;
      c += (rnd(vUv * uRes) - 0.5) * uGrain;
      c = mix(c, vec3(1.0, 0.97, 0.94), clamp(uFlash, 0.0, 1.0));
      c *= uFade;
      gl_FragColor = vec4(c, 1.0);
    }`
}

/** 聚光灯在空气里的光柱（加色、上淡下浓、边缘软） */
function beamMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(color) }, uK: { value: 0.05 } },
    vertexShader: `varying float vH; varying vec3 vN; varying vec3 vV;
      void main(){ vH = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uK; varying float vH; varying vec3 vN; varying vec3 vV;
      void main(){ float edge = pow(abs(dot(vN, vV)), 2.2); float d = 1.0 - vH; float a = uK * edge * mix(1.0, 0.45, d) * smoothstep(0.0, 0.06, d) * (1.0 - smoothstep(0.8, 1.0, d));
        gl_FragColor = vec4(uColor * a, a); }`
  })
}

/** 地面倒影：Reflector 的着色器改成半透明叠在瓷砖上（离光圈越远越淡、越斜看越亮） */
function reflectorShader() {
  return {
    name: 'AT3Reflector',
    uniforms: {
      color: { value: null },
      tDiffuse: { value: null },
      textureMatrix: { value: null },
      uStrength: { value: 0.34 },
      uCenter: { value: new THREE.Vector2(0, 0) },
      uRadius: { value: 5.5 }
    },
    vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
      void main(){ vUv = textureMatrix * vec4(position, 1.0); vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform float uStrength; uniform vec2 uCenter; uniform float uRadius;
      varying vec4 vUv; varying vec3 vWorld;
      void main(){
        vec4 base = texture2DProj(tDiffuse, vUv);
        float fall = 1.0 - smoothstep(uRadius * 0.35, uRadius, length(vWorld.xz - uCenter));
        float a = uStrength * fall;
        gl_FragColor = vec4(base.rgb * color, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }
}

/** 一行字印在地上：亮字 + 一圈辉光，reveal 从左往右扫出来 */
function floorTextMaterial(tex) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { tMap: { value: tex }, uReveal: { value: 0 }, uGlow: { value: 1 }, uOpacity: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tMap; uniform float uReveal, uGlow, uOpacity; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tMap, vUv);
        float edge = uReveal * 1.25 - 0.12;
        float m = smoothstep(edge + 0.1, edge - 0.02, vUv.x);
        float band = smoothstep(0.12, 0.0, abs(vUv.x - edge)) * (1.0 - smoothstep(0.98, 1.1, uReveal));
        // 压在泛光门限（0.93）以下：字本身不泛光，扫光那一道亮一点
        vec3 col = c.rgb * (0.95 + band * 0.6) * uGlow;
        gl_FragColor = vec4(col, c.a * m * uOpacity);
        #include <colorspace_fragment>
      }`
  })
}

// ── 主体 ─────────────────────────────────────────────────────────────
export async function createLogoBurst(opts = {}) {
  const ready = build(opts)
  if (window.MG && MG.delay) MG.delay(ready)
  return ready
}

async function build(opts) {
  const { width: W, height: H } = MG.config
  const land = W >= H
  const sfxOn = opts.sfx !== false
  const accent = /^#[0-9a-f]{6}$/i.test(String(opts.accent || '')) ? opts.accent : '#ff3b6b'
  const text = String(opts.text == null ? 'AI时代' : opts.text).trim().slice(0, 8)
  const sub = String(opts.sub || '').trim().slice(0, 24)
  const count = clamp(Math.round(Number(opts.count) || 72), 24, 120)
  const logos = Array.isArray(opts.logos) && opts.logos.length ? opts.logos.map((x) => (typeof x === 'string' ? { src: x } : x)).filter((x) => x && x.src) : AI_LOGOS

  await loadFonts()
  const [heroImg, ...logoImgs] = await Promise.all([loadImage(opts.logo || `${ASSET}brand/clipmaster-glyph.svg`), ...logos.map((x) => loadImage(x.src))])
  const okLogos = logoImgs.map((im, i) => ({ im, name: logos[i].name || '' })).filter((x) => x.im)
  if (!okLogos.length && MG.warn) MG.warn('aitut3d：一个 logo 都没加载出来，玻璃片是空的')

  const canvas = typeof opts.canvas === 'string' ? document.querySelector(opts.canvas) : opts.canvas
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0x000000)
  const pmrem = new THREE.PMREMGenerator(renderer)
  // 环境反射只挂在方块和玻璃上（不用 scene.environment：那样 envMapIntensity 不起作用，整片地面都会被环境光照亮）
  const envTex = pmrem.fromScene(studioEnvScene(), 0.04).texture

  const camera = new THREE.PerspectiveCamera(land ? 38 : 50, W / H, 0.05, 200)

  // ── 灯 ──
  const key = new THREE.SpotLight(0xfffaf4, 0, 0, 0.36, 0.72, 2)
  key.position.set(0.9, 9.2, 1.9)
  key.target.position.copy(REST).setY(0)
  key.castShadow = true
  // 阴影贴图要细、柔化半径要小：方块底边是圆角，底下那一条地面离方块只有几厘米，糊开的话会透出一条亮线
  key.shadow.mapSize.set(4096, 4096)
  key.shadow.bias = -0.0004
  // normalBias 大了影子会离开方块底边（底下透出一条光），小一点贴住
  key.shadow.normalBias = 0.005
  key.shadow.radius = 1.5
  key.shadow.camera.near = 3
  key.shadow.camera.far = 16
  key.shadow.intensity = 1
  scene.add(key, key.target)
  // 炸开以后：一盏更高、更宽的灯把整个球照亮
  const fill = new THREE.SpotLight(0xf2f5ff, 0, 0, 0.36, 0.9, 2)
  fill.position.set(-1.2, 14, 3.5)
  fill.target.position.copy(SPHERE_C).setY(1.6)
  fill.castShadow = true
  fill.shadow.mapSize.set(1536, 1536)
  fill.shadow.bias = -0.0002
  fill.shadow.normalBias = 0.02
  fill.shadow.radius = 5
  // 玻璃的影子没有那么黑
  fill.shadow.intensity = 0.5
  scene.add(fill, fill.target)
  // 不加方向光 / 环境光：它们会把光圈外面的地面也照亮（四周要全黑）。方块和玻璃的边缘高光靠环境反射（scene.environment）

  // ── 地面：瓷砖（不透明，接影子）+ 一层半透明倒影 ──
  const maps = tileMaps(11)
  const tileWorld = 0.62
  const floorSize = 160
  const rep = floorSize / (tileWorld * maps.rep)
  const floorMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: K.canvasTex(maps.col, { repeat: [rep, rep] }),
    normalMap: K.canvasTex(maps.nor, { color: false, repeat: [rep, rep] }),
    roughnessMap: K.canvasTex(maps.rough, { color: false, repeat: [rep, rep] }),
    roughness: 1,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.09,
    normalScale: new THREE.Vector2(0.7, 0.7)
  })
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(floorSize, floorSize), floorMat)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  const mirror = new Reflector(new THREE.PlaneGeometry(floorSize, floorSize), {
    textureWidth: Math.round(W * 0.5),
    textureHeight: Math.round(H * 0.5),
    color: 0x8a8a8a,
    clipBias: 0.002,
    shader: reflectorShader()
  })
  mirror.material.transparent = true
  mirror.material.depthWrite = false
  mirror.rotation.x = -Math.PI / 2
  mirror.position.y = 0.0015
  mirror.renderOrder = 1
  scene.add(mirror)

  // 光柱
  const beamH = 9.2
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.05, Math.tan(0.36) * beamH * 0.95, beamH, 48, 1, true), beamMaterial(0xfff1dd))
  {
    // 让圆柱的轴从灯指向地面
    const top = key.position.clone()
    const bot = key.target.position.clone()
    beam.position.copy(top).add(bot).multiplyScalar(0.5)
    beam.quaternion.setFromUnitVectors(new V3(0, 1, 0), top.clone().sub(bot).normalize())
    beam.scale.y = top.distanceTo(bot) / beamH
  }
  beam.renderOrder = 3
  scene.add(beam)

  // ── 主 logo 方块 ──
  // 六个面同一个材质、同一张贴图（四边都是底色，圆角处看不出接缝）
  const faceTex = faceTexture(heroImg, !opts.logo)
  const heroMat = new THREE.MeshPhysicalMaterial({
    map: faceTex,
    emissive: 0xffffff,
    emissiveMap: faceTex,
    emissiveIntensity: 0.06,
    roughness: 0.32,
    metalness: 0.05,
    clearcoat: 0.8,
    clearcoatRoughness: 0.12,
    envMap: envTex,
    envMapIntensity: 0.55
  })
  const heroMats = [heroMat]
  const hero = new THREE.Mesh(new RoundedBoxGeometry(CUBE, CUBE, CUBE, 10, 0.15), heroMat)
  hero.castShadow = true
  hero.receiveShadow = true
  scene.add(hero)
  // 接触阴影：方块贴地那一圈压暗（聚光灯几乎在头顶，影子大半藏在方块底下；不加的话底边像浮在地上、透着光）
  const contactMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0, depthWrite: false, alphaMap: contactTexture() })
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(CUBE * 1.8, CUBE * 1.8), contactMat)
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.0025
  contact.renderOrder = 2
  scene.add(contact)
  // 方块缩没时中间那一点光
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffd8e2, transparent: true, opacity: 0 }))
  core.renderOrder = 4
  scene.add(core)

  // ── 玻璃 logo 片 ──
  const glassGeo = (() => {
    const s = TILE / 2 - 0.012
    const shape = K.roundRectShape(-s, -s, s, s, 0.11)
    const g = new THREE.ExtrudeGeometry(shape, { depth: TILE_D - 0.024, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 3, curveSegments: 10 })
    g.translate(0, 0, -(TILE_D - 0.024) / 2)
    g.computeVertexNormals()
    // 分组：0 正面、1 背面、2 侧面 / 倒角（侧面用更亮的玻璃边）
    return K.splitCaps(g)
  })()
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.035,
    transmission: 1,
    thickness: 0.35,
    ior: 1.5,
    // 反光压低：清漆、高光、环境反射都收一点（太亮的话整片玻璃映成白的，几十片一起泛光把画面糊灰）
    clearcoat: 0.2,
    clearcoatRoughness: 0.08,
    attenuationColor: new THREE.Color(0xe2f6ff),
    attenuationDistance: 0.9,
    dispersion: 0.2,
    iridescence: 0.12,
    iridescenceIOR: 1.3,
    // 聚光灯正好映在某一片上时那个高光点别炸成一团白（高光弱一点、散一点）
    specularIntensity: 0.42,
    envMap: envTex,
    envMapIntensity: 1.05,
    transparent: false
  })
  // 玻璃的侧边：厚玻璃的边是透亮的青色（光在里面多走了一段），黑背景上一圈细亮边，一眼看出是玻璃（不发光，只靠反射）
  const edgeMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8fbff,
    metalness: 0,
    roughness: 0.1,
    transmission: 0.55,
    thickness: 0.4,
    ior: 1.5,
    emissive: new THREE.Color(0x7cd9e8),
    emissiveIntensity: 0.05,
    specularIntensity: 0.7,
    envMap: envTex,
    envMapIntensity: 1.15
  })
  const glassMats = [glassMat, glassMat, edgeMat]
  // 玻璃两面贴一层很淡的磨砂（透射的玻璃会写深度，放在玻璃里面会被挡住，所以贴在表面上），logo 在深色背景上读得清
  const frostMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, depthWrite: false })
  const frostGeo = (() => {
    const s = TILE / 2 - 0.05
    return new THREE.ShapeGeometry(K.roundRectShape(-s, -s, s, s, 0.08), 8)
  })()
  const decalGeo = new THREE.PlaneGeometry(TILE * 0.72, TILE * 0.72)
  const logoTex = okLogos.map((x) => logoTexture(x.im))
  const logoMats = logoTex.map(
    (t) => new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(1, 1, 1).multiplyScalar(0.92) })
  )
  const dirs = fibonacci(count)
  // 打乱一下顺序：相邻的片不要是同一个 logo，也不要整齐的螺旋顺序
  const order = dirs.map((d, i) => ({ d, k: hash(i, 77, 5) })).sort((a, b) => a.k - b.k).map((x) => x.d)
  const tiles = order.map((dir, i) => {
    const g = new THREE.Group()
    const body = new THREE.Mesh(glassGeo, glassMats)
    body.castShadow = true
    g.add(body)
    const zf = TILE_D / 2 + 0.0012
    const frostF = new THREE.Mesh(frostGeo, frostMat)
    frostF.position.z = zf
    frostF.renderOrder = 5
    const frostB = new THREE.Mesh(frostGeo, frostMat)
    frostB.position.z = -zf
    frostB.rotation.y = Math.PI
    frostB.renderOrder = 5
    g.add(frostF, frostB)
    const z = TILE_D / 2 + 0.003
    const mat = logoMats.length ? logoMats[i % logoMats.length] : null
    if (mat) {
      const front = new THREE.Mesh(decalGeo, mat)
      front.position.z = z
      front.renderOrder = 6
      const back = new THREE.Mesh(decalGeo, mat)
      back.position.z = -z
      back.rotation.y = Math.PI
      back.renderOrder = 6
      g.add(front, back)
    }
    g.visible = false
    scene.add(g)
    const target = SPHERE_C.clone().addScaledVector(dir, SPHERE_R)
    // 初始朝向：大致朝外（logo 面向球外），再随机歪一点；转速每片不一样
    const q0 = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), dir)
    const tw = new THREE.Quaternion().setFromAxisAngle(dir, hash(i, 3, 9) * TAU)
    q0.premultiply(tw)
    const axis = new V3(hash(i, 1, 1) - 0.5, hash(i, 2, 2) - 0.5, hash(i, 3, 3) - 0.5).normalize()
    const spin = (hash(i, 4, 4) > 0.5 ? 1 : -1) * (3.5 + hash(i, 5, 5) * 5.5)
    return { g, dir, target, q0, axis, spin, delay: hash(i, 6, 6) * 0.04 }
  })

  // 爆炸的火花（加色小点）和地面冲击环
  const SPARKS = 220
  const sparkGeo = new THREE.BufferGeometry()
  const sparkPos = new Float32Array(SPARKS * 3)
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3))
  const sparkDir = []
  for (let i = 0; i < SPARKS; i += 1) {
    const u = hash(i, 91, 1) * 2 - 1
    const a = hash(i, 92, 2) * TAU
    const r = Math.sqrt(1 - u * u)
    sparkDir.push({ d: new V3(Math.cos(a) * r, Math.abs(u) * 0.9 + 0.1, Math.sin(a) * r).normalize(), v: 4 + hash(i, 93, 3) * 7 })
  }
  const sparkMat = new THREE.PointsMaterial({ color: 0xffe3ea, size: 0.05, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
  const sparks = new THREE.Points(sparkGeo, sparkMat)
  sparks.renderOrder = 7
  scene.add(sparks)
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xfff2f4, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide })
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 128), ringMat)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.004
  ring.renderOrder = 2
  scene.add(ring)

  // ── 地上的字 ──
  const txtCanvas = K.mkCanvas(2048, 768)
  {
    const g = K.ctx2d(txtCanvas)
    g.clearRect(0, 0, 2048, 768)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    let px = 420
    g.font = `900 ${px}px ${FONT}`
    const maxW = 1880
    const w0 = g.measureText(text).width
    if (w0 > maxW) px = Math.floor((px * maxW) / w0)
    g.font = `900 ${px}px ${FONT}`
    const cy = sub ? 330 : 384
    // 字：品牌色（上浅下深），外圈一层淡淡的光。以前是纯白 + 两层浓辉光，印在亮瓷砖上过曝成一团、也看不清
    const fill = g.createLinearGradient(0, cy - px * 0.5, 0, cy + px * 0.5)
    fill.addColorStop(0, mixHex(accent, '#ffffff', 0.35))
    fill.addColorStop(1, mixHex(accent, '#000000', 0.12))
    g.shadowColor = hexA(accent, 0.5)
    g.shadowBlur = 30
    g.fillStyle = fill
    g.fillText(text, 1024, cy)
    g.shadowBlur = 0
    g.fillText(text, 1024, cy)
    if (sub) {
      g.font = `600 ${Math.round(px * 0.22)}px ${FONT}`
      g.fillStyle = 'rgba(255,255,255,0.82)'
      g.fillText(sub, 1024, cy + px * 0.62)
    }
  }
  const txtTex = K.canvasTex(txtCanvas, { aniso: 16 })
  const txtMat = floorTextMaterial(txtTex)
  const txtW = 3.4
  const txt = new THREE.Mesh(new THREE.PlaneGeometry(txtW, (txtW * 768) / 2048), txtMat)
  txt.rotation.x = -Math.PI / 2
  txt.renderOrder = 5
  scene.add(txt)
  // 字的地面光（字亮起来时把附近瓷砖照亮一点）
  const txtLight = new THREE.PointLight(new THREE.Color(accent), 0, 3.2, 1.6)
  scene.add(txtLight)

  // ── 后期 ──
  const composer = new EffectComposer(renderer)
  composer.setPixelRatio(1)
  composer.setSize(W, H)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.22, 0.5, 0.96)
  composer.addPass(bloom)
  const finish = new ShaderPass(FinishShader)
  finish.uniforms.uRes.value.set(W, H)
  composer.addPass(finish)
  composer.addPass(new OutputPass())

  // ── 镜头 ──
  // 参数：方位角（度，0 = 从 +z 往回看）、仰角（度）、距离、注视点 y、构图偏移（注视点往镜头右边挪多少，方块就在画面偏左）
  const far = land ? 1 : 1.55
  const CAM = [
    { t: 0, v: [28, 27, 6.9, 0.45, 1.25] },
    { t: 2.6, v: [30, 26.5, 6.5, 0.45, 1.2] },
    { t: 5.6, v: [45, 25.5, 6.0, 0.48, 1.0] },
    { t: 6.12, v: [48, 23, 3.9, 0.6, 0.3] },
    // 炸开：往后拉、机位压低，玻璃球衬在黑背景上
    { t: 6.8, v: [58, 14, 10.4, 2.75, 0] },
    { t: 9.4, v: [146, 12.5, 10.8, 2.95, 0] },
    { t: 12.2, v: [236, 14, 10.5, 2.8, 0] },
    // 收回、落地：抬高一点往前推，最后俯拍方块和地上的字
    { t: 13.35, v: [249, 22, 7.8, 1.1, 0] },
    { t: 15.1, v: [257, 30, 6.8, 0.3, 0] },
    { t: BEATS.end, v: [260, 31, 6.5, 0.24, 0] }
  ]
  const finalAz = CAM[CAM.length - 1].v[0] * DEG
  // 字在方块前方（朝最后的镜头那一边）
  const fwd = new V3(Math.sin(finalAz), 0, Math.cos(finalAz))
  txt.position.copy(REST).setY(0.003).addScaledVector(fwd, 1.42)
  txt.rotation.z = finalAz
  txtLight.position.copy(txt.position).setY(0.5)
  const shakeAt = (t) => {
    let s = 0
    const b = t - BEATS.boom
    if (b > 0) s += Math.exp(-b * 6) * 0.07
    for (const c of contacts) {
      const d = t - c.t
      if (d > 0) s += Math.exp(-d * 9) * 0.02 * c.k
    }
    return s
  }
  function camAt(t) {
    const [azD, elD, dist0, lookY, side] = spline(CAM, t)
    const az = azD * DEG
    const el = elD * DEG
    const dist = dist0 * far
    const look = new V3(0, lookY, 0)
    const pos = new V3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(look)
    // 构图偏移：注视点往镜头右边挪（方块偏左）
    const right = new V3(Math.cos(az), 0, -Math.sin(az))
    const sideK = land ? side : side * 0.25
    look.addScaledVector(right, sideK)
    pos.addScaledVector(right, sideK)
    const s = shakeAt(t)
    if (s > 0.0005) {
      pos.x += Math.sin(t * 71) * s
      pos.y += Math.sin(t * 53 + 1.3) * s * 0.7
      look.x += Math.sin(t * 61 + 0.4) * s * 0.5
    }
    return { pos, look }
  }

  // ── 时间重映射：炸开后先全速，再进慢动作，回收时再快回来 ──
  const tauCache = new Map()
  function tauAt(t) {
    const u = t - BEATS.boom
    if (u <= 0) return 0
    const key0 = Math.round(u * 1000)
    if (tauCache.has(key0)) return tauCache.get(key0)
    // 数值积分速度曲线：0..fast 全速，fast..fast+0.32 降到 slow
    const steps = 160
    const du = u / steps
    let tau = 0
    for (let k = 0; k < steps; k += 1) {
      const x = (k + 0.5) * du
      const sp = x < BEATS.fast ? 1 : lerp(1, BEATS.slow, smooth((x - BEATS.fast) / 0.32))
      tau += sp * du
    }
    tauCache.set(key0, tau)
    return tau
  }
  const tauBack = tauAt(BEATS.back[0])
  /** 玻璃片在路径上走到哪（0 = 方块中心，1 = 球面上的位置） */
  const reach = (tau) => 1 - Math.exp(-5.2 * tau)

  // 落地弹跳：高度曲线 + 每次着地的时刻（压扁、音效、镜头小抖）
  const DROP_H = 1.05
  const contacts = []
  {
    // 三次落地：1 → 0.28 → 0.08 的弹起高度
    const hops = [1, 0.26, 0.07]
    // 第一下是从最高点落下（0.34 秒），之后每一跳的滞空时间按弹起高度的平方根缩短
    const fall = 0.34
    let t = BEATS.drop[0] + fall
    contacts.push({ t, k: 1 })
    for (let i = 1; i < hops.length; i += 1) {
      const up = fall * Math.sqrt(hops[i])
      t += up * 2
      contacts.push({ t, k: hops[i] * 2.2 })
    }
  }
  function dropY(t) {
    const t0 = BEATS.drop[0]
    if (t < t0) return DROP_H
    const c = contacts
    if (t < c[0].t) {
      const u = (t - t0) / (c[0].t - t0)
      return DROP_H * (1 - u * u)
    }
    for (let i = 1; i < c.length; i += 1) {
      if (t < c[i].t) {
        const u = (t - c[i - 1].t) / (c[i].t - c[i - 1].t)
        const hgt = DROP_H * [1, 0.26, 0.07][i]
        return hgt * 4 * u * (1 - u)
      }
    }
    return 0
  }
  function squashAt(t) {
    let s = 0
    for (const c of contacts) {
      const d = t - c.t
      if (d >= 0 && d < 0.3) s += Math.sin((d / 0.3) * Math.PI) * Math.exp(-d * 9) * 0.16 * Math.min(1, c.k)
    }
    return s
  }

  // ── 音效 ──
  if (sfxOn && MG.sfx) {
    MG.sfx('drone', { at: 0.05, gain: -24 })
    MG.sfx('switch-on', { at: 0.12, gain: -14 })
    MG.sfx('whoosh-soft', { at: BEATS.slide[0] + 0.2, gain: -15 })
    MG.sfx('thud', { at: BEATS.slide[1] - 0.35, gain: -16 })
    MG.sfx('tension', { at: BEATS.shake[0], gain: -15 })
    MG.sfx('wobble', { at: BEATS.shake[0] + 0.5, gain: -18 })
    MG.sfx('reverse', { at: BEATS.shrink[0] - 0.12, gain: -11 })
    MG.sfx('explosion-big', { at: BEATS.boom, gain: -9 })
    MG.sfx('braam', { at: BEATS.boom + 0.02, gain: -12 })
    MG.sfx('sparkle', { at: BEATS.boom + 0.12, gain: -14 })
    MG.sfx('whoosh-heavy', { at: BEATS.boom + 0.3, gain: -17 })
    MG.sfx('dream', { at: BEATS.boom + 0.6, gain: -20 })
    MG.sfx('rewind', { at: BEATS.back[0] - 0.05, gain: -13 })
    MG.sfx('pop', { at: BEATS.regrow[0] + 0.12, gain: -10 })
    contacts.forEach((c, i) => MG.sfx('thud', { at: c.t, gain: [-9, -15, -21][i] ?? -22 }))
    MG.sfx('light-sweep', { at: BEATS.text[0] + 0.05, gain: -13 })
    MG.sfx('reveal', { at: BEATS.text[0] + 0.3, gain: -17 })
  }

  const tmpQ = new THREE.Quaternion()
  const tmpV = new V3()

  MG.onRender((t) => {
    // 灯
    const on = smooth(seg(t, BEATS.lightOn[0], BEATS.lightOn[1]))
    const flicker = t > BEATS.shake[0] && t < BEATS.shrink[1] ? 1 + Math.sin(t * 43) * 0.04 * seg(t, BEATS.shake[0], BEATS.shrink[0]) : 1
    // 物理单位（坎德拉，衰减 2）：灯高 9 米，光圈中心的照度约 2.5，乳白砖面刚好是亮白不过曝
    key.intensity = 300 * on * flicker
    const boomK = seg(t, BEATS.boom - 0.05, BEATS.boom + 0.7)
    const backK = seg(t, BEATS.back[0] + 0.4, BEATS.drop[1])
    fill.intensity = 190 * smooth(boomK) * (1 - smooth(backK) * 0.78)
    // 光柱：炸开时熄掉（低机位会看穿光柱，在球中间亮成一团），落地后再亮回来
    beam.material.uniforms.uK.value = 0.045 * on * (1 - smooth(boomK)) + 0.04 * smooth(seg(t, BEATS.drop[0], BEATS.text[1]))
    // 玻璃片的影子淡一点（真玻璃的影子是透光的）
    key.shadow.intensity = lerp(1, 0.32, smooth(boomK) * (1 - smooth(seg(t, BEATS.back[1], BEATS.drop[0]))))

    // 主 logo 方块
    let heroPos = REST.clone()
    let heroScale = 1
    let heroRot = new THREE.Euler(0, 0, 0)
    let glow = 0.06
    let heroVisible = true
    if (t < BEATS.slide[1]) {
      // 滑进来：摩擦减速，最后一点点前后晃
      const u = seg(t, BEATS.slide[0], BEATS.slide[1])
      const e = 1 - Math.pow(1 - u, 2.6)
      heroPos = SLIDE_FROM.clone().lerp(REST, e)
      const dir = REST.clone().sub(SLIDE_FROM).normalize()
      const speed = (1 - u) * (1 - u)
      // 滑动方向前倾一点
      const ax = new V3(dir.z, 0, -dir.x)
      heroRot = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromAxisAngle(ax, speed * 0.06 - Math.sin(u * 9) * (u > 0.75 ? (1 - u) * 0.12 : 0)))
      heroRot.y = (1 - e) * 0.55
    }
    if (t >= BEATS.shake[0] && t < BEATS.shrink[1]) {
      const k = Math.pow(seg(t, BEATS.shake[0], BEATS.shrink[0]), 1.6)
      const amp = 0.006 + k * 0.035
      heroPos.x += (Math.sin(t * 97) + Math.sin(t * 61.3) * 0.6) * amp
      heroPos.z += (Math.sin(t * 83 + 1) + Math.sin(t * 57.7) * 0.6) * amp
      heroPos.y += Math.abs(Math.sin(t * 71)) * amp * 0.9
      heroRot.x += Math.sin(t * 89) * k * 0.05
      heroRot.z += Math.sin(t * 77 + 2) * k * 0.05
      glow = 0.06 + k * 1.1
    }
    if (t >= BEATS.shrink[0]) {
      const u = seg(t, BEATS.shrink[0], BEATS.shrink[1])
      heroScale = Math.max(0, 1 - Math.pow(u, 2.2))
      glow = 1.2 + u * 1.5
      heroRot.y += easeIn(u) * 2.2
      if (u >= 1) heroVisible = false
    }
    if (t >= BEATS.boom && t < BEATS.regrow[0]) heroVisible = false
    if (t >= BEATS.regrow[0]) {
      heroVisible = true
      const u = seg(t, BEATS.regrow[0], BEATS.regrow[1])
      heroScale = Math.max(0.0001, easeOutBack(u, 2.2))
      glow = lerp(1.6, 0.06, smooth(seg(t, BEATS.regrow[0], BEATS.drop[1])))
      const y = t < BEATS.drop[0] ? lerp(HALF, HALF + DROP_H, easeOut(u)) : HALF + dropY(t)
      heroPos = new V3(0, y, 0)
      heroRot = new THREE.Euler(0, (1 - easeOut(u)) * -2.4 + Math.sin(seg(t, BEATS.drop[0], BEATS.drop[1]) * Math.PI) * 0.18, 0)
      const sq = squashAt(t)
      hero.scale.set(heroScale * (1 + sq * 0.5), heroScale * (1 - sq), heroScale * (1 + sq * 0.5))
    } else hero.scale.setScalar(heroScale)
    // 不穿地：最低点在地面以上
    const halfY = HALF * hero.scale.y
    heroPos.y = Math.max(heroPos.y, halfY + 0.001)
    hero.position.copy(heroPos)
    hero.rotation.copy(heroRot)
    hero.visible = heroVisible && heroScale > 0.002
    // 在光圈外面（滑进来之前）环境反射也压暗，方块是从黑暗里出来的
    const lit = 1 - smooth((hero.position.distanceTo(REST) - 1.2) / 3)
    for (const m of heroMats) {
      m.emissiveIntensity = glow
      m.envMapIntensity = 0.06 + 0.75 * lit
    }
    // 接触阴影跟着方块：离地越高越淡，缩没 / 炸开时没有
    const bottom = heroPos.y - halfY
    const near = clamp01(1 - bottom / 0.55)
    contact.visible = hero.visible
    contact.position.set(heroPos.x, 0.0025, heroPos.z)
    contact.rotation.z = heroRot.y
    const cs = hero.scale.x * (1 + bottom * 0.35)
    contact.scale.set(cs, cs, 1)
    contactMat.opacity = 0.9 * near * near * on * lit * clamp01(heroScale * 1.2)
    if (opts.debug) {
      const dbg = String(opts.debug)
      if (dbg.includes('mirror0')) mirror.visible = false
      if (dbg.includes('env0')) heroMat.envMapIntensity = 0
      if (dbg.includes('clear0')) heroMat.clearcoat = 0
      if (dbg.includes('key0')) key.intensity = 0
    }
    // 缩没那一下的光点
    const coreK = t >= BEATS.shrink[0] && t < BEATS.boom + 0.18 ? Math.sin(seg(t, BEATS.shrink[0] + 0.2, BEATS.boom + 0.18) * Math.PI) : 0
    core.material.opacity = coreK
    core.scale.setScalar(0.4 + coreK * 1.4)
    core.position.copy(REST)

    // 玻璃片
    const exploding = t >= BEATS.boom && t < BEATS.regrow[1]
    let tau = tauAt(t)
    if (t >= BEATS.back[0]) {
      // 原路倒回去：越来越快
      const u = seg(t, BEATS.back[0], BEATS.back[1])
      tau = tauBack * (1 - easeIn(u))
    }
    for (let i = 0; i < tiles.length; i += 1) {
      const T = tiles[i]
      if (!exploding) {
        T.g.visible = false
        continue
      }
      const ti = Math.max(0, tau - T.delay * (t < BEATS.back[0] ? 1 : 0))
      const p = reach(ti)
      const s = smooth(clamp01(ti / 0.07)) * (t >= BEATS.back[0] ? smooth(clamp01(tau / 0.05)) : 1)
      T.g.visible = s > 0.003
      tmpV.copy(REST).lerp(T.target, p)
      T.g.position.copy(tmpV)
      tmpQ.setFromAxisAngle(T.axis, T.spin * ti)
      T.g.quaternion.copy(T.q0).multiply(tmpQ)
      T.g.scale.setScalar(Math.max(0.0001, s))
    }
    // 火花 / 冲击环
    const sb = t - BEATS.boom
    if (sb > 0 && sb < 1.6) {
      const tauS = tauAt(t)
      for (let i = 0; i < SPARKS; i += 1) {
        const d = sparkDir[i]
        const r = d.v * (1 - Math.exp(-3.2 * tauS)) / 3.2
        sparkPos[i * 3] = REST.x + d.d.x * r
        sparkPos[i * 3 + 1] = Math.max(0.02, REST.y + d.d.y * r - tauS * tauS * 1.2)
        sparkPos[i * 3 + 2] = REST.z + d.d.z * r
      }
      sparkGeo.attributes.position.needsUpdate = true
      sparkMat.opacity = Math.max(0, 1 - sb / 1.4) * (sb < 0.05 ? sb / 0.05 : 1)
      sparkMat.size = 0.035 + (1 - Math.min(1, sb)) * 0.04
    } else sparkMat.opacity = 0
    if (sb > 0 && sb < 1.2) {
      const r = 0.3 + easeOut(sb / 1.2) * 6.5
      ring.scale.setScalar(r)
      ring.position.x = REST.x
      ring.position.z = REST.z
      ringMat.opacity = Math.pow(1 - sb / 1.2, 2) * 0.32
    } else ringMat.opacity = 0

    // 地上的字
    const tu = seg(t, BEATS.text[0], BEATS.text[1])
    txtMat.uniforms.uReveal.value = easeInOut(tu)
    txtMat.uniforms.uOpacity.value = smooth(clamp01(tu * 4))
    txtMat.uniforms.uGlow.value = 1 + Math.sin(Math.max(0, t - BEATS.text[1]) * 2.2) * 0.04
    txt.visible = tu > 0
    txtLight.intensity = 0

    // 倒影跟着光圈走
    mirror.material.uniforms.uCenter.value.set(0, 0)

    // 镜头
    const pose = camAt(t)
    camera.position.copy(pose.pos)
    camera.lookAt(pose.look)
    camera.updateProjectionMatrix()

    // 后期
    finish.uniforms.uFade.value = smooth(seg(t, 0, 0.6)) * (1 - smooth(seg(t, BEATS.end - 0.45, BEATS.end)) * 0)
    finish.uniforms.uFlash.value = sb > 0 ? Math.exp(-sb * 12) * 0.85 : 0
    finish.uniforms.uChroma.value = sb > 0 ? Math.exp(-sb * 4) * 1.2 : 0
    finish.uniforms.uSeed.value = (Math.floor(t * 30) % 97) * 0.61
    // 炸开那一下的泛光只闪一下（几十片玻璃亮边一起泛光会把黑背景糊成一层灰雾）
    bloom.strength = 0.12 + (sb > 0 ? Math.exp(-sb * 7) * 0.4 : 0) + coreK * 0.5

    composer.render()
  })
}
