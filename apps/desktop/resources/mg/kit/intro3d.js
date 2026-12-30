/**
 * MG 三维片头引擎（three.js，ES 模块）—— 取景胶片（老相机机身）/ 取景传送带（取景器画面 + 传送带胶片）/ 拼图 / 扑克牌 / 快切 / 地面大字六组，一百多种风格。
 * 横屏竖屏都画（跟着场景画幅）。
 *
 *   <script type="module">
 *     import { mountIntro } from 'kb-mg://lib/mg/kit/intro3d.js'
 *     await mountIntro(MG.params.intro)
 *   </script>
 *
 * params.intro = { family, style, cfg, plan, media:[{ key, kind:'image'|'video', aspect, focus, from }], title, subtitle, brand,
 *                  font, colors:{ title, accent }, seed, music, sfx }
 * - cfg / plan 由工具层算好（shared/introType.ts 的 INTRO_STYLES + planIntro）：cfg = 这种风格的参数，plan = 各段时间、换画面 / 每一刀、标题、音效、抽帧点；
 * - 素材走 MG.asset(key)（图片 / 视频都行，视频按场景时间逐帧对齐，from = 从素材第几秒开始）。
 *
 * 全部是真三维：PBR 材质（程序生成的颜色 / 法线 / 粗糙度贴图）、环境反射、方向光阴影、透视相机；
 * 后期一道着色器（暗角、颗粒、闪白、色散、方向 / 径向模糊、故障撕裂、烧片、调色、高光肩部）。
 * 画面每一帧都只由时间决定（MG.onRender(t)），可以随便抽帧、分段并行渲染。
 *
 * 结尾交接：取景胶片推进取景器、取景传送带胶片退场取景器铺满、拼图接缝消失、扑克抽牌推满、快切定格、地面大字俯冲进字里（finale:"fill"）——
 * 最后几帧是素材原样整屏（不受光、不调色），接正片不跳。地面大字的标题印在地上（titleMode 'none'，不画屏幕上那层）。
 */
import * as THREE from 'three'
import { timelineObjects, disposeScene } from './intro3d-objects.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import * as K from './intro3d-kit.js'
import { buildCamera } from './intro3d-camera.js'
// 取景传送带：取景器画面 + 传送带胶片（不画机身），胶片贴图 / 取景标记和 camera 共用
import { buildFinder } from './intro3d-finder.js'
import { buildPuzzle } from './intro3d-puzzle.js'
import { buildCards } from './intro3d-cards.js'
import { buildCuts } from './intro3d-cuts.js'
import { buildWalk } from './intro3d-walk.js'
// 麻将（make_mahjong_scene，shared/mahjongType.ts）：同一套后期 / 标题 / 素材加载，场景在 intro3d-mahjong*.js
import { buildMahjong } from './intro3d-mahjong.js'
// 玻璃球（make_glass_scene，shared/glassType.ts）：逐像素真折射，场景在 intro3d-glass*.js
import { buildGlass } from './intro3d-glass.js'
// 瓷器与金属展台（make_porcelain_scene，shared/porcelainType.ts）：和地面齐平的圆台翻转 / 旋转 / 升降换东西，场景在 intro3d-porcelain*.js
import { buildPorcelain } from './intro3d-porcelain.js'
// 时钟剪辑（make_clock_scene，shared/clockType.ts）：扫盘外环 / 数字换图 / 表盘换画 / 拨轮，场景在 intro3d-clock*.js
import { buildClock } from './intro3d-clock.js'

const FAMILIES = { camera: buildCamera, finder: buildFinder, puzzle: buildPuzzle, cards: buildCards, cuts: buildCuts, walk: buildWalk, mahjong: buildMahjong, glass: buildGlass, porcelain: buildPorcelain, clock: buildClock }

const warn = (m) => {
  if (window.MG && typeof MG.warn === 'function') MG.warn(`片头：${m}`)
}

// ── 后期 ───────────────────────────────────────────────────────────

const FinishShader = {
  uniforms: {
    tDiffuse: { value: null },
    uRes: { value: new THREE.Vector2(1920, 1080) },
    uSeed: { value: 0 },
    uVignette: { value: 0.35 },
    uGrain: { value: 0.03 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
    uFade: { value: 0 },
    uChroma: { value: 0 },
    uBlur: { value: new THREE.Vector2(0, 0) },
    uRadial: { value: 0 },
    uGlitch: { value: 0 },
    uBurn: { value: 0 },
    uBurnPhase: { value: 0 },
    uSat: { value: 1 },
    uContrast: { value: 1 },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uMono: { value: 0 }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uRes;
    uniform float uSeed, uVignette, uGrain, uFlash, uFade, uChroma, uRadial, uGlitch, uBurn, uBurnPhase, uSat, uContrast, uMono;
    uniform vec3 uFlashColor, uTint;
    uniform vec2 uBlur;
    varying vec2 vUv;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float fbm(vec2 p) { float s = 0.0; float a = 0.5; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p *= 2.03; a *= 0.5; } return s; }
    vec3 tap(vec2 uv) {
      if (uChroma > 0.0001) {
        vec2 d = (uv - 0.5) * uChroma + vec2(uChroma * 0.35, 0.0);
        return vec3(texture2D(tDiffuse, uv + d).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - d).b);
      }
      return texture2D(tDiffuse, uv).rgb;
    }
    vec3 shoulder(vec3 c) {
      const float k = 0.92;
      vec3 over = max(c - k, 0.0);
      return min(c, vec3(k)) + (1.0 - k) * (1.0 - exp(-over / (1.0 - k)));
    }
    void main() {
      vec2 uv = vUv;
      if (uGlitch > 0.0001) {
        float band = floor(uv.y * 26.0 + floor(uSeed * 13.0));
        float h = hash(vec2(band, floor(uSeed * 37.0)));
        float h2 = hash(vec2(band * 1.7, floor(uSeed * 19.0)));
        if (h > 0.6) uv.x += (h2 - 0.5) * 0.22 * uGlitch;
        uv.y += (hash(vec2(floor(uSeed * 7.0), 3.0)) - 0.5) * 0.02 * uGlitch;
      }
      vec3 col;
      if (length(uBlur) > 0.0001 || uRadial > 0.0001) {
        vec3 acc = vec3(0.0); float ws = 0.0;
        for (int i = 0; i < 24; i++) {
          float k = float(i) / 23.0 - 0.5;
          vec2 off = uBlur * k + (uv - 0.5) * uRadial * (k + 0.5) * -1.0;
          float w = 1.0 - abs(k);
          acc += tap(clamp(uv + off, 0.001, 0.999)) * w; ws += w;
        }
        col = acc / ws;
      } else col = tap(uv);
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(col, vec3(l), uMono);
      col = mix(vec3(l), col, uSat);
      col = max((col - 0.18) * uContrast + 0.18, 0.0);
      col *= uTint;
      if (uBurn > 0.0001) {
        vec2 p = vec2(vUv.x * 1.6 + uBurnPhase * 0.9, vUv.y * 1.1 - uBurnPhase * 0.25);
        float n = fbm(p * 2.2 + vec2(uSeed * 0.13, 0.0));
        float edge = smoothstep(0.0, 1.0, 1.0 - abs(vUv.x - (1.1 - uBurnPhase * 1.4)) * 1.3);
        float b = smoothstep(0.42, 0.85, n * 0.7 + edge * 0.55) * uBurn;
        vec3 fire = mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.9, 0.7), smoothstep(0.55, 1.0, b));
        col = col * (1.0 - b * 0.3) + fire * b * 1.35;
      }
      vec2 d = vUv - 0.5; d.x *= uRes.x / uRes.y;
      float vig = smoothstep(0.42, 1.15, length(d) * 1.05);
      col *= 1.0 - uVignette * vig;
      col = mix(col, uFlashColor, clamp(uFlash, 0.0, 1.0));
      col *= 1.0 - clamp(uFade, 0.0, 1.0);
      float g = hash(vUv * uRes + uSeed * 91.7) - 0.5;
      col += g * uGrain * (0.35 + 0.65 * sqrt(max(l, 0.0)));
      gl_FragColor = vec4(shoulder(max(col, 0.0)), 1.0);
    }
  `
}

const POST_DEFAULTS = {
  vignette: 0.35,
  grain: 0.025,
  flash: 0,
  flashColor: null,
  fade: 0,
  chroma: 0,
  blurX: 0,
  blurY: 0,
  radial: 0,
  glitch: 0,
  burn: 0,
  burnPhase: 0,
  sat: 1,
  contrast: 1,
  tint: null,
  mono: 0
}

// ── 素材 ───────────────────────────────────────────────────────────

function loadImage(url) {
  return new Promise((resolve) => {
    const im = new Image()
    im.crossOrigin = 'anonymous'
    im.decoding = 'async'
    im.onload = () => resolve(im)
    im.onerror = () => resolve(null)
    im.src = url
  })
}

function loadVideo(url, from, holder) {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    v.crossOrigin = 'anonymous'
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    v.loop = true
    // 运行时按 (T − data-start) 对齐 currentTime：start = −from 就是「场景第 0 秒放素材第 from 秒」
    v.dataset.start = String(-Math.max(0, Number(from) || 0))
    let done = false
    const finish = (ok) => {
      if (done) return
      done = true
      resolve(ok ? v : null)
    }
    v.addEventListener('loadeddata', () => {
      const t = Math.max(0, Number(from) || 0) + 0.05
      const seeked = () => finish(true)
      v.addEventListener('seeked', seeked, { once: true })
      try {
        v.currentTime = Math.min(t, Math.max(0, (v.duration || 1) - 0.05))
      } catch (err) {
        finish(true)
      }
      setTimeout(() => finish(true), 4000)
    }, { once: true })
    v.addEventListener('error', () => finish(false), { once: true })
    setTimeout(() => finish(v.readyState >= 2), 12000)
    v.src = url
    holder.appendChild(v)
  })
}

async function loadMedia(list, inputs) {
  const holder = document.createElement('div')
  holder.style.cssText = 'position:absolute;left:0;top:0;width:4px;height:4px;overflow:hidden;opacity:0;pointer-events:none'
  if (!inputs) document.body.appendChild(holder)
  const items = Array.isArray(list) ? list.slice(0, 16) : []
  const out = await Promise.all(
    items.map(async (m0, i) => {
      const m = m0 && typeof m0 === 'object' ? m0 : { key: String(m0) }
      const url = window.MG && typeof MG.asset === 'function' && m.key ? MG.asset(String(m.key)) : ''
      let kind = m.kind === 'video' ? 'video' : 'image'
      let el = inputs?.[i] ?? null
      if (el) kind='image'
      else if (url) el = kind === 'video' ? await loadVideo(url, m.from, holder) : await loadImage(url)
      if (!el) {
        if (m.key) warn(`素材「${m.key}」没加载出来，画了一张占位图`)
        el = K.placeholderCanvas(i)
        kind = 'image'
      }
      const w = el.videoWidth || el.naturalWidth || el.width || 16
      const h = el.videoHeight || el.naturalHeight || el.height || 9
      // 视频不直接当贴图：离屏渲染时 Chromium 把 <video> 传进 WebGL 是黑的（画进 2D 画布没问题），
      // 所以每帧先画进一块画布（frame），贴图用画布
      let frame = null
      let frameCtx = null
      if (kind === 'video') {
        const k = Math.min(1, 1920 / Math.max(w, h))
        frame = K.mkCanvas(w * k, h * k)
        frameCtx = K.ctx2d(frame)
        try {
          frameCtx.drawImage(el, 0, 0, frame.width, frame.height)
        } catch (err) {
          warn(`视频「${m.key}」的画面取不出来`)
        }
      }
      const tex = new THREE.Texture(frame || el)
      const copies=new Set()
      tex.colorSpace = THREE.SRGBColorSpace
      if (kind === 'video') {
        tex.generateMipmaps = false
        tex.minFilter = THREE.LinearFilter
      } else tex.anisotropy = 8
      tex.needsUpdate = true
      // 静帧：拼进胶片 / 牌面画布用（视频取 from 那一帧）
      let still = el
      if (kind === 'video') {
        const k = Math.min(1, 1280 / Math.max(w, h))
        still = K.mkCanvas(w * k, h * k)
        try {
          K.ctx2d(still).drawImage(el, 0, 0, still.width, still.height)
        } catch (err) {
          still = K.placeholderCanvas(i)
        }
      }
      const focus = Array.isArray(m.focus) && m.focus.length === 2 ? [K.clamp01(Number(m.focus[0]) || 0.5), K.clamp01(Number(m.focus[1]) || 0.45)] : [0.5, 0.45]
      return { i, copies, embedded:!!inputs, key: String(m.key || ''), kind, el, tex, w, h, aspect: w / h, still, focus, video: kind === 'video' ? el : null, frame, frameCtx, failed: !inputs?.[i] && (!url || el instanceof HTMLCanvasElement) }
    })
  )
  if (!out.length) out.push({ i: 0, key: '', kind: 'image', el: K.placeholderCanvas(0), tex: new THREE.CanvasTexture(K.placeholderCanvas(0)), w: 960, h: 540, aspect: 16 / 9, still: K.placeholderCanvas(0), focus: [0.5, 0.45], video: null })
  for (const m of out) if (!m.tex.colorSpace || m.tex.colorSpace === THREE.NoColorSpace) m.tex.colorSpace = THREE.SRGBColorSpace
  return out
}

// ── 标题（屏幕上的一层，跟着后期一起出颗粒）──────────────────────────

function buildTitle(ctx, part) {
  const text = String(ctx.P.title || '').trim()
  if (!text || !ctx.plan.title || ctx.titleMode === 'none') return null
  const sub = String(ctx.P.subtitle || '').trim()
  const { W, H } = ctx
  const short = Math.min(W, H)
  const portrait = W < H
  const font = K.FONT_STACKS[ctx.P.font] ? ctx.P.font : ctx.titleFont || 'bold'
  const color = ctx.colors.title
  const accent = ctx.colors.accent
  const lines = K.splitLines(text, portrait ? 8 : 12)
  const big = ctx.titleMode === 'slam' ? short * (portrait ? 0.15 : 0.17) : short * (portrait ? 0.11 : 0.12)
  const maxW = W * (portrait ? 0.86 : 0.8)
  const cw = Math.round(W)
  const lineH = big * 1.18
  const subPx = big * 0.34
  const ch = Math.round(lineH * lines.length + (sub ? subPx * 2.2 : 0) + big * 0.9)
  const c = K.mkCanvas(cw, ch)
  const g = K.ctx2d(c)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  let px = big
  for (const ln of lines) px = Math.min(px, K.fitFont(g, ln, font, maxW, big, short * 0.05))
  const top = big * 0.45
  if(part!=='subtitle')lines.forEach((ln, i) => {
    const y = top + lineH * (i + 0.5)
    g.font = K.fontCss(font, px)
    g.shadowColor = 'rgba(0,0,0,0.55)'
    g.shadowBlur = px * 0.22
    g.shadowOffsetY = px * 0.05
    if (ctx.titleMode === 'slam') {
      g.lineJoin = 'round'
      g.lineWidth = px * 0.1
      g.strokeStyle = 'rgba(0,0,0,0.85)'
      g.strokeText(ln, cw / 2, y)
    }
    g.fillStyle = color
    g.fillText(ln, cw / 2, y)
  })
  if (sub&&part!=='title') {
    g.shadowBlur = subPx * 0.4
    g.font = K.fontCss('sans', subPx, 500)
    const sy = top + lineH * lines.length + subPx * 1.0
    g.fillStyle = accent
    const sw = Math.min(maxW * 0.9, g.measureText(sub).width)
    g.fillRect(cw / 2 - sw / 2 - subPx * 0.9, sy - 1, subPx * 0.5, 2)
    g.fillRect(cw / 2 + sw / 2 + subPx * 0.4, sy - 1, subPx * 0.5, 2)
    g.fillStyle = color
    g.fillText(sub, cw / 2, sy)
  }
  const tex = K.canvasTex(c, { mip: false })
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), mat)
  const scene = new THREE.Scene()
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, -10, 10)
  scene.add(mesh)
  const yC = ctx.titlePos === 'lower' ? -H * (portrait ? 0.2 : 0.24) : ctx.titlePos === 'upper' ? H * 0.22 : 0
  const T = ctx.plan.title
  return {
    scene,
    cam,
    update(t) {
      const inT = K.seg(t, T.at, T.at + (ctx.titleMode === 'slam' ? 0.16 : 0.55))
      const outT = T.end >= ctx.plan.total - 0.01 ? 0 : K.seg(t, T.end - 0.3, T.end)
      let op = (t >= T.at ? 1 : 0) * Math.min(1, ctx.titleMode === 'slam' ? 1 : K.easeOut(inT) * 1.2) * (1 - outT)
      let s = 1
      let dy = 0
      if (ctx.titleMode === 'slam') {
        s = t < T.at ? 1.8 : K.lerp(1.8, 1, K.easeIn(inT))
        // 砸到位以后慢慢放大一点（不死）
        s *= 1 + 0.03 * K.seg(t, T.at + 0.16, ctx.plan.total)
      } else {
        dy = (1 - K.easeOut(inT)) * -H * 0.03
        s = 1 + 0.02 * K.seg(t, T.at, ctx.plan.total)
      }
      mat.opacity = K.clamp01(op)
      mesh.visible = op > 0.001
      mesh.scale.set(s, s, 1)
      mesh.position.set(0, yC + dy, 0)
    }
  }
}

// ── 入口 ───────────────────────────────────────────────────────────

export async function mountIntro(params, embedded) {
  const P = params && typeof params === 'object' ? params : {}
  const cfgMG = embedded || (window.MG && MG.config) || {}
  const W = Number(cfgMG.width) || 1920
  const H = Number(cfgMG.height) || 1080
  const fps = Number(cfgMG.fps) || 30
  const family = FAMILIES[P.family] ? P.family : 'camera'
  const plan = P.plan && typeof P.plan === 'object' ? P.plan : null
  if (!plan) throw new Error('片头：缺 plan（要用 make_intro_scene 生成）')
  const seed = (Number(P.seed) || 9527) >>> 0

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  canvas.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block'
  if (!embedded) document.body.appendChild(canvas)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance', alpha: false })
  renderer.setPixelRatio(1)
  renderer.setSize(W, H, false)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.NoToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const envTarget = pmrem.fromScene(room, 0.04)
  const env = envTarget.texture
  room.dispose?.()
  pmrem.dispose()

  // 字体：随包字体要等加载完再画字
  const fontsReady = (async () => {
    if (!document.fonts || typeof document.fonts.load !== 'function') return
    const fams = ['bold', 'display', 'serif', 'mono', 'hand', 'marker', 'sans', 'plate']
    await Promise.all(fams.flatMap((f) => ['Aa', '片头'].map((s) => document.fonts.load(K.fontCss(f, 64), s).catch(() => null))))
    await document.fonts.ready
  })()
  const mediaReady = loadMedia(P.media, embedded?.inputs)
  if (window.MG && typeof MG.delay === 'function') MG.delay(Promise.all([fontsReady, mediaReady]).catch(() => null))
  await fontsReady.catch(() => null)
  const media = await mediaReady

  const colors = {
    title: typeof P.colors?.title === 'string' && /^#[0-9a-f]{6}$/i.test(P.colors.title) ? P.colors.title : '#fbf7ef',
    accent: typeof P.colors?.accent === 'string' && /^#[0-9a-f]{6}$/i.test(P.colors.accent) ? P.colors.accent : '#ffcf5a'
  }
  const ctx = {
    THREE,
    K,
    W,
    H,
    A: W / H,
    fps,
    P,
    cfg: P.cfg && typeof P.cfg === 'object' ? P.cfg : {},
    plan,
    media,
    seed,
    env,
    renderer,
    warn,
    colors,
    fov: 30,
    D: 1 / Math.tan((15 * Math.PI) / 180),
    titleMode: 'rise',
    titlePos: 'lower',
    titleFont: 'bold'
  }
  const fam = await FAMILIES[family](ctx)
  const title = buildTitle(ctx, embedded?'title':undefined)
  const subtitle=embedded && title && P.subtitle ? buildTitle(ctx,'subtitle') : null
  if(subtitle)title.scene.add(subtitle.scene.children[0])
  let lastTitleKey
  function replaceText(edits) {
    if(!title||!edits)return
    const text=edits.items.find(e=>e.key==='title')?.text??P.title
    const sub=edits.items.find(e=>e.key==='subtitle')?.text??P.subtitle
    const key=JSON.stringify([text,sub])
    if(lastTitleKey===key)return
    if(!lastTitleKey&&text===P.title&&sub===P.subtitle){lastTitleKey=key;return}
    lastTitleKey=key
    const fresh={...ctx,P:{...P,title:text||'　.',subtitle:sub}}
    for(const [i,mesh] of title.scene.children.entries()){
      const layout=buildTitle(fresh,i?'subtitle':'title')
      if(!layout)continue
      const other=layout.scene.children[0]
      mesh.geometry.dispose()
      mesh.material.map?.dispose()
      mesh.geometry=other.geometry
      mesh.material.map=other.material.map
      mesh.material.needsUpdate=true
      other.material.dispose()
    }
  }

  // 合成：主场景（4× MSAA 的半浮点缓冲）→ 标题层 → 后期 → 输出（sRGB）
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, rt)
  composer.setPixelRatio(1)
  composer.setSize(W, H)
  const main = new RenderPass(fam.scene, fam.camera)
  composer.addPass(main)
  if (title) {
    const tp = new RenderPass(title.scene, title.cam)
    tp.clear = false
    tp.clearDepth = true
    composer.addPass(tp)
  }
  const finish = new ShaderPass(FinishShader)
  finish.uniforms.uRes.value.set(W, H)
  composer.addPass(finish)
  composer.addPass(new OutputPass())

  const U = finish.uniforms
  const white = new THREE.Color(1, 1, 1)
  const one = new THREE.Color(1, 1, 1)
  const total = Number(plan.total) || Number(cfgMG.duration) || 6
  const layers = embedded ? timelineObjects(fam, title, finish, ctx, main) : null
  let disposed = false, warmed=false
  function render(t, edits) {
    if (disposed) throw Error('场景已释放')
    if (embedded) for (const m of media) if (m.tex.image && embedded.inputs[m.i]) {
      m.tex.needsUpdate = true
      for(const copy of m.copies)copy.needsUpdate=true
    }
    // 视频：运行时已经把 currentTime 对齐到这一帧，画进画布、贴图标脏（克隆出来的贴图也要标）
    for (const m of media) {
      if (!m.video || m.video.readyState < 2) continue
      try {
        // 先清掉：带透明通道的视频（抠像出来的人）透明的地方不会盖住上一帧，不清会留下残影
        m.frameCtx.clearRect(0, 0, m.frame.width, m.frame.height)
        m.frameCtx.drawImage(m.video, 0, 0, m.frame.width, m.frame.height)
      } catch (err) {
        continue
      }
      m.tex.needsUpdate = true
    }
    for (const tx of K.liveTextures) if (tx.userData.video && tx.userData.video.readyState >= 2) tx.needsUpdate = true
    const fx = Object.assign({}, POST_DEFAULTS, fam.update(t) || {})
    // 开场从黑里淡入（快切硬进）
    if (fam.fadeIn !== false) fx.fade = Math.max(fx.fade, 1 - K.seg(t, 0, 0.28))
    U.uSeed.value = Math.floor(t * fps) * 0.618 + seed * 0.001
    U.uVignette.value = fx.vignette
    U.uGrain.value = fx.grain
    U.uFlash.value = fx.flash
    U.uFlashColor.value = fx.flashColor || white
    U.uFade.value = fx.fade
    U.uChroma.value = fx.chroma
    U.uBlur.value.set(fx.blurX, fx.blurY)
    U.uRadial.value = fx.radial
    U.uGlitch.value = fx.glitch
    U.uBurn.value = fx.burn
    U.uBurnPhase.value = fx.burnPhase
    U.uSat.value = fx.sat
    U.uContrast.value = fx.contrast
    U.uTint.value = fx.tint || one
    U.uMono.value = fx.mono
    if(title){title.update(t);subtitle?.update(t);replaceText(edits)}
    // The first shadow/environment pass can populate textures for a later pass.
    // Complete it before exposing the first seek to preview or offscreen export.
    if(embedded&&!warmed){warmed=true;composer.render();render(t,edits);return}
    if (!edits || !layers) composer.render()
    else layers.paint(t, edits, () => composer.render())
  }

  if (embedded) return {
    render, canvas, bands:ctx.timelineBands, objects: layers.objects, scene:fam.scene, camera:fam.camera, renderer,
    dispose() {
      if (disposed) return
      disposed=true
      fam.dispose?.()
      disposeScene([fam.scene, title?.scene], media)
      for (const pass of composer.passes) pass.dispose?.()
      composer.dispose()
      envTarget.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.width=canvas.height=1
    }
  }

  // 声音：plan 里排好的音效点 + 可选配乐
  if (window.MG && typeof MG.sfx === 'function' && Array.isArray(plan.cues)) {
    for (const c of plan.cues) if (c && c.at <= total + 1e-6) MG.sfx(c.id, Object.assign({ at: c.at, gain: c.gain }, c.dur ? { dur: c.dur } : {}))
  }
  const music = P.music && P.music !== 'none' && P.music !== 'off' ? String(P.music) : ''
  if (music && window.MG && typeof MG.music === 'function') MG.music({ style: music, fadeIn: 0.2, fadeOut: 1.2, ending: 'fade' })

  const samples = Array.isArray(plan.samples) ? plan.samples : []
  window.__mgExtra = Object.assign({}, window.__mgExtra, {
    intro: { family, style: P.style || '', media: media.map((m) => ({ key: m.key, kind: m.kind, w: m.w, h: m.h })), failed: media.filter((m) => m.failed).map((m) => m.key) },
    sampleTimes: samples.map((s) => s.t).slice(0, 24),
    sampleSets: samples.map((s, i) => ({ shot: i, kind: 'intro', times: [s.t], calm: s.t, labels: [s.label] }))
  })

  render(0)
  if (window.MG && typeof MG.onRender === 'function') MG.onRender((t) => render(t))
  return { render, scene: fam.scene, camera: fam.camera, renderer }
}
