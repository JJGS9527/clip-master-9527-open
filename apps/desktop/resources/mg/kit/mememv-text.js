/**
 * 音乐场景 表情包 MV（mememv.js）的歌词字：一行字画进一张画布（3D 挤出、色差、做旧、哥特金属、马克笔、衬线发光、霓虹…），
 * 按字切成一片片贴片（每个字一片，UV 拼起来就是整行），这样能逐字打出、逐词加、整行砸下来。
 * 字在三维场景里（有透视、会被角色挡住、镜头推近时变大），位置和大小以「这个深度上画面的高度 = 1」来排。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'
import * as T from './mememv-tex.js'

/** 程序自带、但没有全局注册的西文字（场景页里自己注册） */
export const EXTRA_FONTS = [
  ['MV Bebas', 'bebas-neue-400.woff2', '400', 'normal'],
  ['MV Poppins', 'poppins-900.woff2', '900', 'normal'],
  ['MV Archivo', 'archivo-italic-vf.woff2', '100 900', 'italic'],
  ['MV Luckiest', 'luckiest-guy-400.woff2', '400', 'normal'],
  ['MV Fraunces', 'fraunces-liquid.woff2', '100 900', 'normal']
]
export function injectFonts() {
  if (document.getElementById('mv-fonts')) return
  const css = EXTRA_FONTS.map(([fam, file, w, st]) => `@font-face{font-family:'${fam}';src:url('kb-mg://lib/mg/styles/_shared/fonts/${file}') format('woff2');font-weight:${w};font-style:${st};font-display:block}`).join('\n')
  const el = document.createElement('style')
  el.id = 'mv-fonts'
  el.textContent = css
  document.head.appendChild(el)
}

const SANS_CJK = '"Douyin Sans","Noto Sans SC","Microsoft YaHei",sans-serif'
const SERIF_CJK = '"Noto Serif SC","SimSun",serif'
const F = {
  anton: `"Anton",${SANS_CJK}`,
  bebas: `"MV Bebas","Anton",${SANS_CJK}`,
  poppins: `"MV Poppins","Unbounded",${SANS_CJK}`,
  archivo: `"MV Archivo","Anton",${SANS_CJK}`,
  serif: `"Cormorant Garamond",${SERIF_CJK}`,
  marker: '"LXGW Marker Gothic","Douyin Sans",sans-serif',
  pixel: '"Fusion Pixel 12px Proportional SC",monospace',
  cartoon: '"MV Luckiest","ZCOOL KuaiLe",sans-serif',
  gothic: `"Cormorant Garamond",${SERIF_CJK}`
}

// ── 画法 ───────────────────────────────────────────────────────────

const each = (g, gl, y, fn) => {
  for (const it of gl) if (it.ch.trim()) fn(it, y)
}
const fillAll = (g, gl, y, style, dx = 0, dy = 0) => {
  g.fillStyle = style
  each(g, gl, y, (it) => g.fillText(it.ch, it.x + dx, y + dy))
}
const strokeAll = (g, gl, y, style, w) => {
  g.strokeStyle = style
  g.lineWidth = w
  g.lineJoin = 'round'
  each(g, gl, y, (it) => g.strokeText(it.ch, it.x, y))
}
function vgrad(g, y, px, stops) {
  const gr = g.createLinearGradient(0, y - px * 0.5, 0, y + px * 0.5)
  stops.forEach(([k, c]) => gr.addColorStop(k, c))
  return gr
}
function glowFill(g, gl, y, color, glowColor, blur) {
  g.save()
  g.shadowColor = glowColor
  g.shadowBlur = blur
  fillAll(g, gl, y, color)
  fillAll(g, gl, y, color)
  g.restore()
  fillAll(g, gl, y, color)
}
function scratches(g, W, H, seed, n = 60) {
  const r = K.rng(seed)
  g.save()
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < n; i++) {
    g.strokeStyle = `rgba(0,0,0,${0.5 + r() * 0.5})`
    g.lineWidth = 0.6 + r() * 2.2
    const x = r() * W
    const y = r() * H
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 18)
    g.stroke()
  }
  for (let i = 0; i < n * 6; i++) {
    g.fillStyle = `rgba(0,0,0,${0.4 + r() * 0.6})`
    g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3)
  }
  g.restore()
}

/**
 * 字体样式：font 字体栈、w 字重、italic、upper 转大写、track 字距（em）、pad 留边（em）、
 * cycle 色相随时间转（霓虹）、opacity、paint(g, glyphs, y, px, W, H, seed)
 */
export const TEXT_STYLES = {
  red3d: {
    zh: '红色立体字',
    font: F.anton, w: 400, upper: true, track: 0.03, pad: 0.24,
    paint(g, gl, y, px) {
      const d = Math.max(4, Math.round(px * 0.075))
      for (let k = d; k > 0; k--) fillAll(g, gl, y, T.mixHex('#7a0c0c', '#3a0404', k / d), k * 0.55, k * 0.8)
      fillAll(g, gl, y, vgrad(g, y, px, [[0, '#ff5a44'], [0.55, '#e5221c'], [1, '#b0101a']]))
      g.save()
      g.globalAlpha = 0.5
      strokeAll(g, gl, y, '#ffb0a0', Math.max(1, px * 0.008))
      g.restore()
    }
  },
  white: {
    zh: '白色粗体',
    font: F.anton, w: 400, upper: true, track: 0.03, pad: 0.2,
    paint(g, gl, y, px) {
      fillAll(g, gl, y, 'rgba(70,70,70,0.85)', 0, px * 0.06)
      fillAll(g, gl, y, '#f8f6f0')
    }
  },
  rgb: {
    zh: '白字 RGB 错位',
    font: F.anton, w: 400, upper: true, track: 0.03, pad: 0.22,
    paint(g, gl, y, px) {
      const o = px * 0.04
      g.save()
      g.globalAlpha = 0.9
      fillAll(g, gl, y, '#ff1e8c', -o, -o * 0.15)
      g.globalCompositeOperation = 'lighter'
      fillAll(g, gl, y, '#1ee6ff', o, o * 0.2)
      g.restore()
      fillAll(g, gl, y, '#ffffff')
    }
  },
  grunge: {
    zh: '白色做旧',
    font: F.anton, w: 400, upper: true, track: 0.03, pad: 0.2,
    paint(g, gl, y, px, W, H, seed) {
      fillAll(g, gl, y, 'rgba(40,40,40,0.6)', px * 0.02, px * 0.05)
      fillAll(g, gl, y, '#f3f1ea')
      scratches(g, W, H, seed, 70)
    }
  },
  metal: {
    zh: '红色哥特金属',
    font: F.gothic, w: 500, upper: true, track: 0.06, pad: 0.26,
    paint(g, gl, y, px) {
      strokeAll(g, gl, y, '#2a0204', px * 0.09)
      strokeAll(g, gl, y, '#8a0a10', px * 0.05)
      fillAll(g, gl, y, vgrad(g, y, px, [[0, '#ff6a50'], [0.45, '#e01818'], [0.5, '#7a0408'], [1, '#c0121a']]))
      g.save()
      g.globalAlpha = 0.6
      strokeAll(g, gl, y, '#ffd0c0', Math.max(1, px * 0.01))
      g.restore()
    }
  },
  brush: {
    zh: '红色马克笔',
    font: F.marker, w: 400, upper: true, track: 0.02, pad: 0.22,
    paint(g, gl, y, px, W, H, seed) {
      const r = K.rng(seed)
      g.fillStyle = '#e3221a'
      each(g, gl, y, (it) => {
        g.save()
        g.translate(it.x + it.w / 2, y)
        g.rotate((r() - 0.5) * 0.12)
        g.globalAlpha = 0.55
        g.fillText(it.ch, -it.w / 2 + px * 0.012, px * 0.01)
        g.globalAlpha = 1
        g.fillText(it.ch, -it.w / 2, 0)
        g.restore()
      })
      scratches(g, W, H, seed + 1, 25)
    }
  },
  pixel: {
    zh: '像素字色差',
    font: F.pixel, w: 400, upper: true, track: 0.04, pad: 0.22,
    paint(g, gl, y, px) {
      const o = px * 0.035
      fillAll(g, gl, y, 'rgba(60,90,255,0.9)', -o, 0)
      fillAll(g, gl, y, 'rgba(255,40,160,0.9)', o, 0)
      fillAll(g, gl, y, '#ffffff')
    }
  },
  glowRed: {
    zh: '红色发光',
    font: F.anton, w: 400, upper: true, track: 0.04, pad: 0.4,
    paint(g, gl, y, px) {
      glowFill(g, gl, y, '#ff3a30', 'rgba(255,40,30,0.95)', px * 0.35)
    }
  },
  serifGlow: {
    zh: '黄色斜体衬线发光',
    font: F.serif, w: 500, italic: true, track: 0.01, pad: 0.36,
    paint(g, gl, y, px) {
      glowFill(g, gl, y, '#ffe88a', 'rgba(255,200,60,0.9)', px * 0.28)
    }
  },
  serifRed: {
    zh: '红色斜体衬线',
    font: F.serif, w: 500, italic: true, track: 0.01, pad: 0.3,
    paint(g, gl, y, px) {
      glowFill(g, gl, y, '#ea3328', 'rgba(255,60,40,0.55)', px * 0.18)
    }
  },
  serifWhite: {
    zh: '白色斜体大写',
    font: F.serif, w: 500, italic: true, upper: true, track: 0.08, pad: 0.3,
    paint(g, gl, y, px) {
      glowFill(g, gl, y, '#fbf8f0', 'rgba(255,255,255,0.6)', px * 0.16)
    }
  },
  serifPink: {
    zh: '粉色斜体',
    font: F.serif, w: 500, italic: true, track: 0.01, pad: 0.3,
    paint(g, gl, y, px) {
      glowFill(g, gl, y, '#ff9ac4', 'rgba(255,120,180,0.6)', px * 0.18)
    }
  },
  lavender: {
    zh: '淡紫半透明粗体',
    font: F.poppins, w: 900, upper: true, track: 0.0, pad: 0.2, opacity: 0.86,
    paint(g, gl, y, px) {
      // 亮天空上也要读得出：底下垫一层淡淡的深紫投影
      fillAll(g, gl, y, 'rgba(50,40,90,0.3)', px * 0.015, px * 0.045)
      fillAll(g, gl, y, vgrad(g, y, px, [[0, '#cfc8ee'], [1, '#9a92c8']]))
    }
  },
  gradientTeal: {
    zh: '蓝绿渐变粗体',
    font: F.poppins, w: 900, upper: true, track: 0.0, pad: 0.22,
    paint(g, gl, y, px) {
      fillAll(g, gl, y, 'rgba(0,30,60,0.35)', 0, px * 0.05)
      fillAll(g, gl, y, vgrad(g, y, px, [[0, '#46f0d0'], [1, '#2a5cff']]))
    }
  },
  italic: {
    zh: '白色粗斜体做旧',
    font: F.archivo, w: 900, italic: true, upper: true, track: 0.0, pad: 0.22,
    paint(g, gl, y, px, W, H, seed) {
      fillAll(g, gl, y, 'rgba(0,0,0,0.35)', px * 0.03, px * 0.05)
      fillAll(g, gl, y, '#f6f4ee')
      scratches(g, W, H, seed, 30)
    }
  },
  ghost: {
    zh: '粉色半透明大字',
    font: F.poppins, w: 900, upper: true, track: 0.0, pad: 0.2, opacity: 0.62,
    paint(g, gl, y, px) {
      fillAll(g, gl, y, '#ff6fb2')
      strokeAll(g, gl, y, 'rgba(255,220,240,0.8)', px * 0.015)
    }
  },
  neon: {
    zh: '霓虹变色',
    font: F.bebas, w: 400, upper: true, track: 0.04, pad: 0.42, cycle: 1.6,
    paint(g, gl, y, px) {
      glowFill(g, gl, y, '#ffffff', 'rgba(255,255,255,0.95)', px * 0.32)
    }
  },
  gradientHot: {
    zh: '红橙绿渐变发光',
    font: F.bebas, w: 400, upper: true, track: 0.04, pad: 0.4, cycle: 0.35,
    paint(g, gl, y, px) {
      g.save()
      g.shadowColor = 'rgba(255,120,40,0.9)'
      g.shadowBlur = px * 0.3
      fillAll(g, gl, y, vgrad(g, y, px, [[0, '#ff2a40'], [0.5, '#ff9a20'], [1, '#60ff50']]))
      g.restore()
      fillAll(g, gl, y, vgrad(g, y, px, [[0, '#ff4a50'], [0.5, '#ffb040'], [1, '#80ff70']]))
    }
  },
  rainbow: {
    zh: '逐字彩虹霓虹',
    font: F.poppins, w: 900, upper: true, track: 0.02, pad: 0.4, cycle: 0.5,
    paint(g, gl, y, px) {
      gl.forEach((it, i) => {
        if (!it.ch.trim()) return
        const c = T.hsl(i * 0.14, 1, 0.6).getStyle()
        g.save()
        g.shadowColor = c
        g.shadowBlur = px * 0.3
        g.fillStyle = c
        g.fillText(it.ch, it.x, y)
        g.restore()
        g.fillStyle = T.hsl(i * 0.14, 1, 0.75).getStyle()
        g.fillText(it.ch, it.x, y)
      })
    }
  },
  redBold: {
    zh: '红色粗体',
    font: F.poppins, w: 900, upper: true, track: 0.0, pad: 0.2,
    paint(g, gl, y, px) {
      fillAll(g, gl, y, 'rgba(60,0,0,0.45)', px * 0.02, px * 0.05)
      fillAll(g, gl, y, '#e8241c')
    }
  },
  glowYellow: {
    zh: '黄橙发光',
    font: F.poppins, w: 900, upper: true, track: 0.02, pad: 0.4,
    paint(g, gl, y, px) {
      g.save()
      g.shadowColor = 'rgba(255,150,30,0.95)'
      g.shadowBlur = px * 0.32
      fillAll(g, gl, y, vgrad(g, y, px, [[0, '#ffe23a'], [1, '#ff8a1a']]))
      g.restore()
      fillAll(g, gl, y, vgrad(g, y, px, [[0, '#fff06a'], [1, '#ffa42a']]))
    }
  },
  glowPink: {
    zh: '粉色发光',
    font: F.poppins, w: 900, upper: true, track: 0.02, pad: 0.4,
    paint(g, gl, y, px) {
      glowFill(g, gl, y, '#ff8ad0', 'rgba(255,90,190,0.95)', px * 0.32)
      g.save()
      g.globalAlpha = 0.5
      fillAll(g, gl, y, '#fff0fa', 0, -px * 0.01)
      g.restore()
    }
  },
  cartoon: {
    zh: '卡通描边',
    font: F.cartoon, w: 400, upper: true, track: 0.02, pad: 0.24,
    paint(g, gl, y, px) {
      fillAll(g, gl, y, '#141414', px * 0.03, px * 0.07)
      strokeAll(g, gl, y, '#141414', px * 0.12)
      fillAll(g, gl, y, '#ffffff')
    }
  }
}
export const TEXT_STYLE_KEYS = Object.keys(TEXT_STYLES)
/** 自己会发光的字（画布里带光晕，再吃一点辉光） */
const GLOW = new Set(['glowRed', 'serifGlow', 'neon', 'gradientHot', 'rainbow', 'glowYellow', 'glowPink'])

// ── 一行字 → 画布 + 逐字的 UV 切分 ─────────────────────────────────

const PX = 140
const fontCss = (st, px) => `${st.italic ? 'italic ' : ''}${st.w} ${px}px ${st.font}`
export const isCJK = (ch) => /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/.test(ch)
/** 字体加载用：每种样式的 css font 串 */
export function styleFonts(keys) {
  return [...new Set(keys.map((k) => fontCss(TEXT_STYLES[k] || TEXT_STYLES.white, 64)))]
}

const lineCache = new Map()
function lineCanvas(text, key, seed) {
  const ck = `${key}|${seed}|${text}`
  const hit = lineCache.get(ck)
  if (hit) return hit
  const st = TEXT_STYLES[key] || TEXT_STYLES.white
  const chars = [...text]
  const probe = T.mk(8, 8).getContext('2d')
  probe.font = fontCss(st, PX)
  const track = (st.track || 0) * PX
  const widths = chars.map((ch) => probe.measureText(ch).width || PX * 0.3)
  const inkW = widths.reduce((a, b) => a + b, 0) + track * Math.max(0, chars.length - 1)
  const pad = (st.pad || 0.2) * PX
  const over = st.italic ? PX * 0.18 : PX * 0.04
  const W = Math.min(4096, Math.ceil(inkW + pad * 2 + over))
  const H = Math.ceil(PX * 1.32 + pad * 2)
  const c = T.mk(W, H)
  const g = c.getContext('2d')
  g.font = fontCss(st, PX)
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  let x = pad
  const glyphs = chars.map((ch, i) => {
    const it = { ch, x, w: widths[i] }
    x += widths[i] + track
    return it
  })
  const y = H / 2 + PX * 0.03
  st.paint(g, glyphs, y, PX, W, H, seed)
  // 字和字之间的分界（UV 切分用）：两个字中间的空隙一半一半
  const bounds = [0]
  for (let i = 0; i + 1 < glyphs.length; i++) bounds.push(glyphs[i].x + glyphs[i].w + track / 2)
  bounds.push(W)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.anisotropy = 8
  const out = { tex, W, H, pad, inkW, glyphs, bounds, center: pad + inkW / 2 - W / 2 }
  if (lineCache.size > 160) {
    for (const [k, v] of lineCache) {
      v.tex.dispose()
      lineCache.delete(k)
      if (lineCache.size < 100) break
    }
  }
  lineCache.set(ck, out)
  return out
}

const TEXT_VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const TEXT_FRAG = `
uniform sampler2D map; uniform float opacity; uniform vec2 blur; uniform vec3 tint; uniform float hue; uniform float cut; uniform float feather;
varying vec2 vUv;
vec3 hueShift(vec3 c, float h) {
  const vec3 k = vec3(0.57735);
  float a = h * 6.2831853; float ca = cos(a); float sa = sin(a);
  return c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca);
}
void main() {
  vec4 s;
  if (abs(blur.x) + abs(blur.y) > 0.0001) {
    vec4 acc = vec4(0.0);
    for (int i = 0; i < 12; i++) {
      float k = float(i) / 11.0 - 0.5;
      vec4 c = texture2D(map, clamp(vUv + blur * k, 0.0, 1.0));
      acc += vec4(c.rgb * c.a, c.a);
    }
    acc /= 12.0;
    s = vec4(acc.a > 0.0001 ? acc.rgb / acc.a : vec3(0.0), acc.a);
  } else s = texture2D(map, vUv);
  vec3 col = hue != 0.0 ? max(hueShift(s.rgb, hue), 0.0) : s.rgb;
  // 逐字打出：已经出来的字右边柔和地截掉（光晕不会被字的格子切成方块）
  float k = 1.0 - smoothstep(cut - feather, cut + feather, vUv.x);
  gl_FragColor = vec4(col * tint, s.a * opacity * k);
}`

function textMaterial(tex) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, opacity: { value: 1 }, blur: { value: new THREE.Vector2() }, tint: { value: new THREE.Color(1, 1, 1) }, hue: { value: 0 }, cut: { value: 2 }, feather: { value: 0.001 } },
    vertexShader: TEXT_VERT,
    fragmentShader: TEXT_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  })
}
/** 一个字的贴片：以这个字的中心为原点（逐字放大时绕自己的中心） */
function glyphGeometry(x0, x1, H, W) {
  const g = new THREE.BufferGeometry()
  const l = -(x1 - x0) / 2
  const r = (x1 - x0) / 2
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([l, -H / 2, 0, r, -H / 2, 0, l, H / 2, 0, r, H / 2, 0]), 3))
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([x0 / W, 0, x1 / W, 0, x0 / W, 1, x1 / W, 1]), 2))
  g.setIndex([0, 1, 2, 2, 1, 3])
  return g
}

// ── 一屏（几行字）的版式 ────────────────────────────────────────────
// 单位：这个深度上画面高 = 1、宽 = A；x / maxW 按宽度的比例

export const LAYOUTS = {
  top: { y: 0.3, align: 'center', maxW: 0.84, em: 0.19 },
  center: { y: 0.02, align: 'center', maxW: 0.86, em: 0.22 },
  bottom: { y: -0.29, align: 'center', maxW: 0.84, em: 0.17 },
  low: { y: -0.2, align: 'center', maxW: 0.8, em: 0.16 },
  left: { y: 0.05, align: 'left', x: -0.43, maxW: 0.46, em: 0.15 },
  right: { y: 0.05, align: 'right', x: 0.43, maxW: 0.46, em: 0.15 },
  behind: { y: 0.1, align: 'center', maxW: 0.92, em: 0.3 },
  diag: { y: 0.16, align: 'center', maxW: 0.8, em: 0.16, rot: -0.15 },
  stair: { y: 0.08, align: 'left', x: -0.42, maxW: 0.55, em: 0.14, step: 0.11 }
}

function joinWords(words) {
  let s = ''
  const owner = []
  words.forEach((w, i) => {
    const txt = String(w.text || '')
    if (i > 0 && s && !isCJK(s[s.length - 1]) && txt && !isCJK(txt[0])) {
      s += ' '
      owner.push(i)
    }
    for (const ch of txt) {
      s += ch
      owner.push(i)
    }
  })
  return { text: s, owner }
}

/**
 * scr = { t, end, lines:[{ words:[{ t, text }], style? }] }；reveal = whole 整行 / word 逐词 / letter 逐字母
 * 返回 { group, lines }，lines[i].glyphs[k] = { mesh, t }
 */
export function buildScreen(scr, styleKey, layoutKey, A, reveal, seed, fit = 1) {
  const L = LAYOUTS[layoutKey] || LAYOUTS.top
  const group = new THREE.Group()
  const lines = []
  const ems = []
    ; (scr.lines || []).forEach((ln, li) => {
      const words = (ln.words || []).filter((w) => String(w.text || '').trim())
      if (!words.length) return
      const key = TEXT_STYLES[ln.style] ? ln.style : TEXT_STYLES[styleKey] ? styleKey : 'white'
      const st = TEXT_STYLES[key]
      const { text, owner } = joinWords(words.map((w) => ({ text: st.upper ? String(w.text).toUpperCase() : String(w.text) })))
      const LC = lineCanvas(text, key, seed + li * 7)
      const mat = textMaterial(LC.tex)
      // 不发光的字压到 0.85：低于辉光阈值，白字不会糊成一团光
      mat.uniforms.tint.value.setScalar(GLOW.has(key) ? 1 : 0.85)
      const lg = new THREE.Group()
      group.add(lg)
      const glyphs = []
      const count = new Map()
      LC.glyphs.forEach((gph, k) => {
        const wi = owner[k] ?? 0
        const w = words[wi]
        const ord = count.get(wi) ?? 0
        count.set(wi, ord + 1)
        const mesh = new THREE.Mesh(glyphGeometry(LC.bounds[k], LC.bounds[k + 1], LC.H, LC.W), mat)
        const cx = (LC.bounds[k] + LC.bounds[k + 1]) / 2 - LC.W / 2 - LC.center
        mesh.position.x = cx
        mesh.renderOrder = 6
        lg.add(mesh)
        glyphs.push({ mesh, wi, ord, x: cx, wt: Number(w.t) || 0, u1: LC.bounds[k + 1] / LC.W })
      })
      // 每个字出现的时间
      glyphs.forEach((gph) => {
        const w = words[gph.wi]
        const next = words[gph.wi + 1]
        const len = count.get(gph.wi) || 1
        const wt = Number(w.t) || 0
        if (reveal === 'letter') {
          const dur = Math.max(0.15, Math.min(len * 0.11, ((next ? Number(next.t) : wt + 0.6) - wt) * 0.85))
          gph.t = wt + (gph.ord / len) * dur
        } else if (reveal === 'word') gph.t = wt
        else gph.t = Number(words[0].t) || 0
      })
      const em = Math.min(L.em, (L.maxW * A) / Math.max(0.3, LC.inkW / PX))
      ems.push(em)
      lines.push({ g: lg, mat, st, key, glyphs, t: Math.min(...glyphs.map((x) => x.t)), em, inkW: (LC.inkW / PX) * em, H: LC.H, padU: LC.pad / LC.W })
    })
  // 竖着排：行距 = 字号
  const blockH = ems.reduce((a, b) => a + b, 0)
  let y = L.y + blockH / 2
  lines.forEach((ln, i) => {
    y -= ln.em / 2
    let x = 0
    if (L.align === 'left') x = L.x * A + ln.inkW / 2 + (L.step ? i * L.step * A : 0)
    else if (L.align === 'right') x = L.x * A - ln.inkW / 2
    ln.base = new THREE.Vector3(x, y, 0)
    ln.g.position.copy(ln.base)
    ln.g.scale.setScalar(ln.em / PX)
    y -= ln.em / 2
  })
  if (L.rot) group.rotation.z = L.rot
  return { group, lines, layout: L, fit }
}

/**
 * 每帧：o = { t0 这一屏开始, t1 结束, enter: drop|cut|pop|fly|rise, exit: cut|fly|spin, A }
 */
export function updateScreen(S, t, o) {
  const A = o.A
  const life = t - o.t0
  // 落定之后整块慢慢往下漂、缩一点（像字在镜头前一点点的地方）
  // fit < 1：镜头会推近的一镜，整块先缩一点（推到最后也不出框）
  const fit = S.fit || 1
  S.group.position.set(0, -0.012 * Math.max(0, life), 0)
  S.group.scale.setScalar((1 - 0.012 * Math.max(0, life)) * fit)
  let exitK = 0
  if (o.exit === 'fly' || o.exit === 'spin') exitK = K.seg(t, o.t1 - 0.16, o.t1)
  for (const ln of S.lines) {
    const st = ln.st
    const vis = t >= ln.t - 1e-4
    ln.g.visible = vis
    if (!vis) continue
    const e = t - ln.t
    let dx = 0
    let dy = 0
    let rot = 0
    let sc = 1
    let op = st.opacity ?? 1
    const blur = ln.mat.uniforms.blur.value.set(0, 0)
    if (o.enter === 'drop') {
      const k = K.easeOut(K.seg(e, 0, 0.24))
      dy = (1 - k) * 0.7
      blur.y = (1 - k) * 0.35
    } else if (o.enter === 'pop') {
      sc = 1 + 0.3 * (1 - K.easeOut(K.seg(e, 0, 0.14)))
      op *= K.seg(e, 0, 0.05)
    } else if (o.enter === 'fly') {
      const k = K.easeOut(K.seg(e, 0, 0.32))
      dx = (1 - k) * -0.55 * A
      dy = (1 - k) * 0.12
      rot = (1 - k) * 0.5
      blur.x = (1 - k) * 0.12
    }
    if (exitK > 0) {
      const k = K.easeIn(exitK)
      if (o.exit === 'fly') {
        dx += k * 0.7 * A
        dy += k * 0.45
        blur.set(blur.x + k * 0.1, blur.y + k * 0.06)
      } else {
        rot += k * 1.4
        sc *= 1 + k * 1.2
      }
      op *= 1 - K.seg(exitK, 0.5, 1)
    }
    ln.g.position.set(ln.base.x + dx, ln.base.y + dy, 0)
    ln.g.rotation.z = rot
    ln.g.scale.setScalar((ln.em / PX) * sc)
    const u = ln.mat.uniforms
    u.opacity.value = op
    if (st.cycle && ln.key === 'neon') {
      u.tint.value.copy(T.hsl(((t / st.cycle) % 1) * 1 + 0.3, 1, 0.62))
      u.hue.value = 0
    } else if (st.cycle) u.hue.value = (t / st.cycle) % 1
    // 逐字 / 逐词：所有字的贴片都在，按最后一个已出现的字截断（右边留半个光晕的宽度、柔边）
    const partial = o.reveal === 'letter' || o.reveal === 'word'
    if (partial) {
      let last = null
      for (const gph of ln.glyphs) if (t >= gph.t - 1e-4) last = gph
      const isEnd = last === ln.glyphs[ln.glyphs.length - 1]
      u.cut.value = !last ? -1 : isEnd ? 2 : last.u1 + ln.padU * 0.35
      u.feather.value = Math.max(0.002, ln.padU * 0.35)
    } else u.cut.value = 2
    for (const gph of ln.glyphs) {
      const gv = partial || t >= gph.t - 1e-4
      gph.mesh.visible = gv
      if (!gv) continue
      if (o.reveal === 'letter' && t >= gph.t - 1e-4) {
        const k = K.easeOut(K.seg(t, gph.t, gph.t + 0.1))
        gph.mesh.scale.setScalar(0.5 + 0.5 * k)
        gph.mesh.position.set(gph.x, -(1 - k) * PX * 0.25, 0)
      } else {
        gph.mesh.scale.setScalar(1)
        gph.mesh.position.set(gph.x, 0, 0)
      }
    }
  }
}

export function disposeScreen(S) {
  for (const ln of S.lines) {
    ln.mat.dispose()
    for (const g of ln.glyphs) g.mesh.geometry.dispose()
  }
}
