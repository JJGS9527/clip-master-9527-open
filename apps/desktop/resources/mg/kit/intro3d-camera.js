/**
 * intro3d-camera.js —— 取景胶片：老相机机身 + 取景器 + 传送带一样的胶片。
 *
 * 世界单位：机身正面在 z = 0，画面高 2（y ∈ [−1, 1]），宽 2A。镜头 fov 30°、距离 D 时正好看满一屏。
 *
 * - 机身：圆角矩形挤出（带倒角）、开两种窗（取景器、胶片），正面是程序生成的真材质（颜色 + 法线 + 粗糙度），窗壁 / 倒角是饰条金属；
 *   取景器外面一圈凸起的金属框，胶片窗上下两条金属导轨（中间一对白色小三角 = 片门）；空白处放铭牌（刻着标题）、快门转盘、计数窗、螺丝、红标。
 * - 取景器：机身后面一块屏（着色器：两张素材按 cover 裁、换画面的过渡、向内的阴影），前面一层取景标记（旁轴亮框 / 裂像 / REC 时码…，
 *   画布逐帧重画），窗里一片玻璃（环境反射 + 慢慢走的反光条）。
 * - 胶片：一条只有可见那段的带子：中间平直、两头绕着滚轴弯进机身（θ 0 → π），贴图（片基 + 齿孔透明 + 片边字 + 每格一张素材）
 *   按 UV 平铺、改 offset 就是在走。胶片背后有一块挡板（灯箱款是亮的），齿孔里透出它。
 * - 镜头：正面 / 斜侧 / 仰拍 / 环绕，带一点手持微动；结尾推进取景器到屏幕正好铺满（最后几帧换成素材原样整屏），或者从取景器里拉出整机。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'

const LIGHTS = {
  warm: { key: '#ffe0bf', ki: 2.5, sky: '#fff1e2', ground: '#2a1c12', ai: 0.5, back: '#17110d', env: 0.5, sweep: 10 },
  cool: { key: '#e6eeff', ki: 2.5, sky: '#e8f0ff', ground: '#121820', ai: 0.5, back: '#0e1116', env: 0.55, sweep: 10 },
  studio: { key: '#ffffff', ki: 2.7, sky: '#f4f4f4', ground: '#1e1e20', ai: 0.55, back: '#141416', env: 0.6, sweep: 9 },
  night: { key: '#ffe8d0', ki: 0.75, sky: '#30343c', ground: '#060607', ai: 0.3, back: '#060607', env: 0.22, sweep: 70 }
}

/** 胶片规格（按片宽 = 1 的比例）：画面占片宽多少、画幅比、格间距、齿孔（ks 两边 / single 单边 / none）、片基色、片边字色。取景传送带（intro3d-finder.js）也用 */
export const STOCKS = {
  slide: { across: 0.686, ratio: 1.5, gap: 0.057, perf: 'ks', base: '#0d0c0b', ink: '#e7b14c', label: 'KB CHROME 100', look: 'pos' },
  negative: { across: 0.686, ratio: 1.5, gap: 0.057, perf: 'ks', base: '#c06a2e', ink: '#f7c98f', label: 'KB COLOR 400', look: 'neg' },
  bw: { across: 0.686, ratio: 1.5, gap: 0.057, perf: 'ks', base: '#151515', ink: '#d9d9d9', label: 'KB PAN 400', look: 'bw' },
  sepia: { across: 0.686, ratio: 1.5, gap: 0.057, perf: 'ks', base: '#2a1a10', ink: '#d9b07a', label: 'KB SAFETY FILM', look: 'sepia' },
  cine35: { across: 0.63, ratio: 1.375, gap: 0.085, perf: 'ks', base: '#0a0a0a', ink: '#bfbfbf', label: 'KB 2383 PRINT', look: 'pos', sound: true },
  medium: { across: 0.91, ratio: 1, gap: 0.065, perf: 'none', base: '#14100c', ink: '#e2b46a', label: 'KB 120 PRO', look: 'pos' },
  super8: { across: 0.72, ratio: 1.33, gap: 0.03, perf: 'single', base: '#0e0d0c', ink: '#c8c8c8', label: '', look: 'pos' }
}
/** 铭牌上的型号（没给标题时刻这个） */
const MODEL = { rangefinder: 'RANGEFINDER 35', slr: 'SLR · ONE', digital: 'DIGICAM 4K', cine: 'CINE 35', tlr: 'REFLEX 6×6', super8: 'SUPER 8', vintage: 'No. 3 FOLDING', clean: 'CAMERA 35' }

function rect(x0, y0, x1, y1) {
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }
}

/** 版式 → 取景器、胶片窗、空白（放装饰）的矩形 */
function layoutOf(layout, A, portrait, dir0) {
  const m = portrait ? 0.05 : 0.07
  const body = rect(-A + m, -1 + m, A - m, 1 - m)
  const p = portrait ? 0.06 : 0.075
  const g = portrait ? 0.06 : 0.07
  const inner = rect(body.x0 + p, body.y0 + p, body.x1 - p, body.y1 - p)
  const FW = portrait ? 0.38 : 0.48
  const films = []
  let reg
  let align = 'left'
  let reserve = 0
  const horiz = (r, dir, stock) => films.push({ rect: r, vertical: false, dir, stock })
  const vert = (r, dir, stock) => films.push({ rect: r, vertical: true, dir, stock })
  const hdir = dir0 === 'ltr' ? 'ltr' : 'rtl'
  const vdir = dir0 === 'ttb' ? 'ttb' : 'btt'
  if (layout === 'bottom') {
    horiz(rect(inner.x0, inner.y1 - FW, inner.x1, inner.y1), hdir)
    reg = rect(inner.x0, inner.y0, inner.x1, inner.y1 - FW - g)
  } else if (layout === 'left' || layout === 'right') {
    const fr = layout === 'left' ? rect(inner.x1 - FW, inner.y0, inner.x1, inner.y1) : rect(inner.x0, inner.y0, inner.x0 + FW, inner.y1)
    vert(fr, vdir)
    reg = layout === 'left' ? rect(inner.x0, inner.y0, inner.x1 - FW - g, inner.y1) : rect(inner.x0 + FW + g, inner.y0, inner.x1, inner.y1)
    align = 'top'
    reserve = 0.32
  } else if (layout === 'center-h') {
    const f2 = FW * 0.8
    horiz(rect(inner.x0, inner.y1 - f2, inner.x1, inner.y1), hdir)
    horiz(rect(inner.x0, inner.y0, inner.x1, inner.y0 + f2), hdir === 'rtl' ? 'ltr' : 'rtl')
    reg = rect(inner.x0, inner.y0 + f2 + g, inner.x1, inner.y1 - f2 - g)
    align = 'center'
  } else if (layout === 'center-v') {
    const f2 = FW * 0.85
    vert(rect(inner.x0, inner.y0, inner.x0 + f2, inner.y1), vdir)
    vert(rect(inner.x1 - f2, inner.y0, inner.x1, inner.y1), vdir === 'btt' ? 'ttb' : 'btt')
    reg = rect(inner.x0 + f2 + g, inner.y0, inner.x1 - f2 - g, inner.y1)
    align = 'top'
    reserve = 0.3
  } else if (layout === 'tri') {
    const f2 = FW * 0.62
    horiz(rect(inner.x0, inner.y0 + f2 + 0.035, inner.x1, inner.y0 + f2 * 2 + 0.035), hdir)
    horiz(rect(inner.x0, inner.y0, inner.x1, inner.y0 + f2), hdir === 'rtl' ? 'ltr' : 'rtl', 'super8')
    reg = rect(inner.x0, inner.y0 + f2 * 2 + 0.035 + g, inner.x1, inner.y1)
  } else {
    horiz(rect(inner.x0, inner.y0, inner.x1, inner.y0 + FW), hdir)
    reg = rect(inner.x0, inner.y0 + FW + g, inner.x1, inner.y1)
  }
  // 竖屏：左右没地方放铭牌，取景器靠上、底下留一条放铭牌（标题刻在上面，不压画面）
  if (portrait && align !== 'top') {
    align = 'top'
    reserve = 0.3
  }
  // 取景器 = 画幅比，放进 reg（top 对齐的版式在底下留一条放铭牌）
  const availH = Math.max(0.3, reg.h - (reserve && reg.w / A > reg.h - reserve ? reserve : 0))
  const w = Math.min(reg.w, availH * A)
  const h = w / A
  let vf
  if (align === 'center') vf = rect(reg.cx - w / 2, reg.cy - h / 2, reg.cx + w / 2, reg.cy + h / 2)
  else if (align === 'top') vf = rect(reg.cx - w / 2, reg.y1 - h, reg.cx + w / 2, reg.y1)
  else vf = rect(reg.x0, reg.cy - h / 2, reg.x0 + w, reg.cy + h / 2)
  const decor = []
  if (align === 'left' && reg.x1 - vf.x1 - g > 0.18) decor.push(rect(vf.x1 + g, reg.y0, reg.x1, reg.y1))
  if (align === 'center') {
    if (vf.x0 - reg.x0 - g > 0.18) decor.push(rect(reg.x0, reg.y0, vf.x0 - g, reg.y1))
    if (reg.x1 - vf.x1 - g > 0.18) decor.push(rect(vf.x1 + g, reg.y0, reg.x1, reg.y1))
  }
  if (align === 'top') {
    if (vf.y0 - reg.y0 - g > 0.14) decor.push(rect(reg.x0, reg.y0, reg.x1, vf.y0 - g))
    if (reg.x1 - vf.x1 - g > 0.18) decor.push(rect(vf.x1 + g, vf.y0, reg.x1, reg.y1))
  }
  if ((align === 'left' || align === 'center') && reg.h - h - g > 0.14) decor.push(rect(vf.x0, reg.y0, vf.x1, vf.y0 - g))
  decor.sort((a, b) => b.w * b.h - a.w * a.h)
  return { body, vf, films, decor }
}

// ── 胶片贴图 ───────────────────────────────────────────────────────

/**
 * 一整条胶片的贴图：nL 格首尾相接（UV 平铺循环），第 j 格放 media[j % M]。
 * 片宽方向 cross 像素、每格 pitchPx 像素。vertical = 竖着走（每格的画面转 90° 画进去，世界里看是正的）；mirror = 往右走（整条左右镜像，UV 反着取）。
 */
export function filmAtlas(ctx, f, st, nL, cross, pitchPx, rot, mirror, sideways) {
  const { media, seed } = ctx
  const W = nL * pitchPx
  const c = K.mkCanvas(W, cross)
  const g = K.ctx2d(c)
  g.fillStyle = st.base
  g.fillRect(0, 0, W, cross)
  // 片基上一点不均匀（乳剂 / 片基的颜色起伏）
  for (let i = 0; i < 160; i += 1) {
    g.fillStyle = `rgba(255,255,255,${0.012 + K.hash(i, seed, 41) * 0.02})`
    g.fillRect(K.hash(i, seed, 42) * W, K.hash(i, seed, 43) * cross, 2 + K.hash(i, seed, 44) * 60, 1)
  }
  const perfA = cross * 0.08
  const perfC = cross * 0.057
  const edge = cross * 0.057
  // 图像格
  const imgC = cross * st.across * (sideways ? 0.97 : 1)
  for (let j = 0; j < nL; j += 1) {
    // 镜像的整条最后左右翻过来：先按翻过来以后的顺序放素材
    const m = media[(mirror ? nL - 1 - j : j) % media.length]
    const x0 = j * pitchPx
    const along = pitchPx - cross * st.gap
    // 竖着走：画面的宽 = 片宽方向（imgC），画面的高 = 沿片方向（imgC / ratio）
    const iw = sideways ? Math.min(along, imgC / st.ratio) : along
    const ih = sideways ? imgC : Math.min(imgC, along / st.ratio)
    const ix = x0 + (pitchPx - iw) / 2
    const iy = (cross - ih) / 2 + (st.sound ? cross * 0.05 : 0)
    g.save()
    g.beginPath()
    const r = Math.min(iw, ih) * 0.03
    g.roundRect ? g.roundRect(ix, iy, iw, ih, r) : g.rect(ix, iy, iw, ih)
    g.clip()
    g.translate(ix + iw / 2, iy + ih / 2)
    if (rot) g.rotate(rot)
    const dw = rot ? ih : iw
    const dh = rot ? iw : ih
    if (st.look === 'bw') g.filter = 'grayscale(1) contrast(1.12)'
    else if (st.look === 'sepia') g.filter = 'sepia(0.85) contrast(1.05) brightness(0.95)'
    K.drawCover(g, m.still, -dw / 2, -dh / 2, dw, dh, m.focus)
    g.filter = 'none'
    if (st.look === 'neg') {
      // 真负片：反色 + 橙色片基罩
      g.globalCompositeOperation = 'difference'
      g.fillStyle = '#ffffff'
      g.fillRect(-dw / 2, -dh / 2, dw, dh)
      g.globalCompositeOperation = 'multiply'
      g.fillStyle = '#f2a466'
      g.fillRect(-dw / 2, -dh / 2, dw, dh)
      g.globalCompositeOperation = 'source-over'
    }
    if (st.look === 'sepia') {
      g.strokeStyle = 'rgba(255,240,210,0.35)'
      g.lineWidth = 1
      for (let s = 0; s < 3; s += 1) {
        const sx = (K.hash(j, s, seed + 51) - 0.5) * dw
        g.beginPath()
        g.moveTo(sx, -dh / 2)
        g.lineTo(sx + (K.hash(j, s, 52) - 0.5) * 6, dh / 2)
        g.stroke()
      }
    }
    g.restore()
    // 画框边一圈暗线（片门的边）
    g.strokeStyle = st.look === 'neg' ? 'rgba(90,30,0,0.5)' : 'rgba(0,0,0,0.6)'
    g.lineWidth = Math.max(1, cross * 0.006)
    g.strokeRect(ix, iy, iw, ih)
  }
  // 声轨（电影拷贝）：图像一侧一条可变面积波形
  if (st.sound) {
    const sy = cross * 0.17
    const sh = cross * 0.07
    g.fillStyle = '#050505'
    g.fillRect(0, sy, W, sh)
    g.fillStyle = 'rgba(235,235,225,0.92)'
    for (let x = 0; x < W; x += 2) {
      const a = (0.25 + 0.75 * Math.abs(Math.sin(x * 0.031) * Math.sin(x * 0.0071 + 1.3))) * (0.6 + 0.4 * K.noise1(x * 0.05, seed))
      const hh = sh * 0.45 * K.clamp01(a)
      g.fillRect(x, sy + sh / 2 - hh, 2, hh * 2)
    }
  }
  // 片边字 + 格号（齿孔外侧那条边）
  if (st.label || st.perf !== 'none') {
    const fz = Math.max(7, cross * 0.04)
    g.font = `700 ${fz}px "JetBrains Mono","Consolas",monospace`
    g.fillStyle = st.ink
    g.textBaseline = 'middle'
    for (let j = 0; j < nL; j += 1) {
      const x0 = j * pitchPx
      const no = ((j + 3) % 36) + 1
      g.fillText(`${st.label ? st.label + '   ' : ''}${no}`, x0 + pitchPx * 0.06, edge * 0.5)
      g.fillText(`▸${no}A`, x0 + pitchPx * 0.62, cross - edge * 0.5)
      if (st.look === 'neg') {
        // DX 条码那一串小方块
        for (let k = 0; k < 10; k += 1) if (K.hash(j, k, seed + 61) > 0.45) g.fillRect(x0 + pitchPx * 0.3 + k * fz * 0.5, cross - edge * 0.85, fz * 0.32, edge * 0.6)
      }
    }
  }
  // 齿孔：挖空（alphaTest 透出背后挡板）
  g.globalCompositeOperation = 'destination-out'
  g.fillStyle = '#000'
  const holes = (y, h, wA, pitchA) => {
    for (let x = pitchA / 2; x < W; x += pitchA) {
      g.beginPath()
      g.roundRect ? g.roundRect(x - wA / 2, y, wA, h, Math.min(wA, h) * 0.22) : g.rect(x - wA / 2, y, wA, h)
      g.fill()
    }
  }
  if (st.perf === 'ks') {
    // 每格整数个齿孔（35mm：画幅 38mm ↔ 8 孔），按格距平分
    const n = Math.max(2, Math.round(pitchPx / (cross * 0.1357)))
    const pa = pitchPx / n
    holes(edge * 1.0, perfC, perfA, pa)
    holes(cross - edge * 1.0 - perfC, perfC, perfA, pa)
  } else if (st.perf === 'single') {
    holes(cross * 0.06, cross * 0.14, cross * 0.11, pitchPx)
  }
  g.globalCompositeOperation = 'source-over'
  if (!mirror) return c
  // 镜像：往右走的胶片 UV 是反着取的，整条左右翻过来（格里的画和字在画面里看着才是正的）
  const out = K.mkCanvas(W, cross)
  const og = out.getContext('2d')
  og.translate(W, 0)
  og.scale(-1, 1)
  og.drawImage(c, 0, 0)
  return out
}

/** 带子几何体：只做看得见的那段 —— 左边从机身里绕出来（θ π → 0）、中间平直、右边绕回机身（0 → π），两头各多一小段往里藏 */
function filmGeometry(F, R, sh, zf, pitch, mirror) {
  const tail = 0.12
  const lenCurve = Math.PI * R
  const pts = []
  const segsCurve = 48
  const segsFlat = 120
  // s 从左往右：左尾巴 → 左弯 → 平直 → 右弯 → 右尾巴；s = 0 在正中（片门）
  const push = (x, z, nx, nz, s) => pts.push({ x, z, nx, nz, s })
  // 左尾巴（在滚轴后面往右藏）
  for (let i = 0; i <= 6; i += 1) {
    const k = i / 6
    push(-F + tail * (1 - k), zf - 2 * R, 0, -1, -(F + lenCurve + tail * (1 - k)))
  }
  for (let i = 1; i <= segsCurve; i += 1) {
    const th = Math.PI * (1 - i / segsCurve)
    push(-F - R * Math.sin(th), zf - R * (1 - Math.cos(th)), -Math.sin(th), Math.cos(th), -(F + R * th))
  }
  for (let i = 1; i <= segsFlat; i += 1) {
    const x = -F + (2 * F * i) / segsFlat
    push(x, zf, 0, 1, x)
  }
  for (let i = 1; i <= segsCurve; i += 1) {
    const th = (Math.PI * i) / segsCurve
    push(F + R * Math.sin(th), zf - R * (1 - Math.cos(th)), Math.sin(th), Math.cos(th), F + R * th)
  }
  for (let i = 1; i <= 6; i += 1) {
    const k = i / 6
    push(F - tail * k, zf - 2 * R, 0, -1, F + lenCurve + tail * k)
  }
  const P = []
  const N = []
  const U = []
  const idx = []
  pts.forEach((p, i) => {
    const u = (mirror ? -p.s : p.s) / pitch
    P.push(p.x, -sh / 2, p.z, p.x, sh / 2, p.z)
    N.push(p.nx, 0, p.nz, p.nx, 0, p.nz)
    U.push(u, 0, u, 1)
    if (i > 0) {
      const a = (i - 1) * 2
      const b = i * 2
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2))
  geo.setIndex(idx)
  return geo
}

// ── 取景器的屏 ─────────────────────────────────────────────────────

const ScreenShader = {
  uniforms: {
    tA: { value: null },
    tB: { value: null },
    cA: { value: new THREE.Vector4(1, 1, 0, 0) },
    cB: { value: new THREE.Vector4(1, 1, 0, 0) },
    uK: { value: 0 },
    uMode: { value: 0 },
    uSize: { value: new THREE.Vector2(1, 1) },
    uMargin: { value: 0 },
    uAspect: { value: 1.78 },
    uInner: { value: 1 },
    uBright: { value: 1 },
    uDir: { value: new THREE.Vector2(1, 0) }
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tA, tB;
    uniform vec4 cA, cB;
    uniform float uK, uMargin, uAspect, uInner, uBright;
    uniform int uMode;
    uniform vec2 uSize, uDir;
    varying vec2 vUv;
    vec3 sampA(vec2 q) { return texture2D(tA, cA.zw + clamp(q, 0.0, 1.0) * cA.xy).rgb; }
    vec3 sampB(vec2 q) { return texture2D(tB, cB.zw + clamp(q, 0.0, 1.0) * cB.xy).rgb; }
    void main() {
      vec2 q = (vUv * uSize - vec2(uMargin)) / (uSize - vec2(2.0 * uMargin));
      vec3 col = sampA(q);
      float k = uK;
      if (uMode == 1) {
        col = mix(col, sampB(q), smoothstep(0.0, 1.0, k));
      } else if (uMode == 2) {
        vec2 qb = q + uDir * (k - 1.0);
        vec2 qa = q + uDir * k;
        bool inB = k > 0.0 && qb.x >= 0.0 && qb.x <= 1.0 && qb.y >= 0.0 && qb.y <= 1.0;
        col = inB ? sampB(qb) : sampA(qa);
      } else if (uMode == 3) {
        float r = k < 0.5 ? 1.0 - k * 2.0 : (k - 0.5) * 2.0;
        vec2 d = (q - 0.5) * vec2(uAspect, 1.0);
        float ang = atan(d.y, d.x);
        // 六片光圈：六边形口径
        float hex = cos(3.14159 / 6.0) / cos(mod(ang + 0.3, 3.14159 / 3.0) - 3.14159 / 6.0);
        float R = length(vec2(uAspect, 1.0)) * 0.52 * r * hex;
        vec3 src = k < 0.5 ? col : sampB(q);
        float inside = 1.0 - smoothstep(R - 0.006, R + 0.006, length(d));
        col = mix(vec3(0.015, 0.014, 0.013), src, inside);
      } else if (uMode == 4) {
        float c = k < 0.5 ? k * 2.0 : (1.0 - k) * 2.0;
        vec3 src = k < 0.5 ? col : sampB(q);
        float cov = max(step(1.0 - c * 0.5, q.y), step(q.y, c * 0.5));
        col = mix(src, vec3(0.02), cov);
      } else if (uMode == 5) {
        col = k >= 0.5 ? sampB(q) : col;
      }
      float dl = q.x * uAspect;
      float dr = (1.0 - q.x) * uAspect;
      float db = q.y;
      float dt = 1.0 - q.y;
      float sh = (1.0 - smoothstep(0.0, 0.1, dt)) * 0.9 + (1.0 - smoothstep(0.0, 0.08, dl)) * 0.65
               + (1.0 - smoothstep(0.0, 0.045, db)) * 0.35 + (1.0 - smoothstep(0.0, 0.045, dr)) * 0.3;
      col *= 1.0 - clamp(sh, 0.0, 0.93) * uInner;
      gl_FragColor = vec4(col * uBright, 1.0);
      #include <colorspace_fragment>
    }
  `
}

// ── 取景标记（画布）─────────────────────────────────────────────────

export function drawHud(g, w, h, kind, t, st) {
  g.clearRect(0, 0, w, h)
  // st.scale：字和线按多大画（取景传送带竖屏整屏取景时按短边给；不给 = 按高度，机身取景器一直是这样）
  const s = st && st.scale > 0 ? st.scale : h / 540
  const white = 'rgba(255,255,255,0.88)'
  const mono = (px, wt = 600) => `${wt} ${px * s}px "JetBrains Mono","Consolas",monospace`
  g.lineCap = 'square'
  if (kind === 'rangefinder') {
    const inset = 0.07
    const x0 = w * inset
    const y0 = h * inset
    const x1 = w * (1 - inset)
    const y1 = h * (1 - inset)
    const L = h * 0.09
    g.strokeStyle = 'rgba(255,248,225,0.9)'
    g.lineWidth = 3 * s
    for (const [x, y, dx, dy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
      g.beginPath()
      g.moveTo(x + dx * L, y)
      g.lineTo(x, y)
      g.lineTo(x, y + dy * L)
      g.stroke()
    }
    // 测距双影块
    const pw = w * 0.15
    const ph = h * 0.13
    g.fillStyle = 'rgba(255,214,120,0.16)'
    g.fillRect(w / 2 - pw / 2, h / 2 - ph / 2, pw, ph)
    g.strokeStyle = 'rgba(255,224,150,0.55)'
    g.lineWidth = 1.5 * s
    g.strokeRect(w / 2 - pw / 2, h / 2 - ph / 2, pw, ph)
    // 小一档的框线（另一支镜头的视野）
    g.setLineDash([8 * s, 6 * s])
    g.strokeStyle = 'rgba(255,248,225,0.4)'
    g.strokeRect(w * 0.2, h * 0.2, w * 0.6, h * 0.6)
    g.setLineDash([])
  } else if (kind === 'slr') {
    const r = h * 0.09
    g.strokeStyle = 'rgba(255,255,255,0.55)'
    g.lineWidth = 2 * s
    g.beginPath()
    g.arc(w / 2, h / 2, r, 0, K.TAU)
    g.stroke()
    g.beginPath()
    g.moveTo(w / 2 - r, h / 2)
    g.lineTo(w / 2 + r, h / 2)
    g.stroke()
    // 微棱环
    g.fillStyle = 'rgba(255,255,255,0.14)'
    for (let a = 0; a < 140; a += 1) {
      const ang = (a / 140) * K.TAU
      const rr = r * 1.45 + (a % 2) * 2 * s
      g.fillRect(w / 2 + Math.cos(ang) * rr - s, h / 2 + Math.sin(ang) * rr - s, 2 * s, 2 * s)
    }
    g.beginPath()
    g.arc(w / 2, h / 2, r * 1.75, 0, K.TAU)
    g.stroke()
    // 底下一条测光读数
    g.fillStyle = 'rgba(0,0,0,0.78)'
    g.fillRect(0, h * 0.9, w, h * 0.1)
    g.fillStyle = '#86ff74'
    g.font = mono(26, 700)
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.fillText(`125   F5.6   ${st.frame}`, w * 0.06, h * 0.95)
    g.textAlign = 'right'
    const bars = '▮▮▮▮▮▯▯▯'.slice(0, 8)
    g.fillText(`−··|··+  ${bars}`, w * 0.94, h * 0.95)
  } else if (kind === 'digital') {
    g.strokeStyle = 'rgba(255,255,255,0.28)'
    g.lineWidth = 1.5 * s
    for (const k of [1, 2]) {
      g.beginPath()
      g.moveTo((w * k) / 3, 0)
      g.lineTo((w * k) / 3, h)
      g.moveTo(0, (h * k) / 3)
      g.lineTo(w, (h * k) / 3)
      g.stroke()
    }
    // 对焦框
    const fw = w * 0.12
    const fh = h * 0.16
    const L = fh * 0.3
    g.strokeStyle = '#7dffa0'
    g.lineWidth = 3 * s
    for (const [x, y, dx, dy] of [[w / 2 - fw / 2, h / 2 - fh / 2, 1, 1], [w / 2 + fw / 2, h / 2 - fh / 2, -1, 1], [w / 2 - fw / 2, h / 2 + fh / 2, 1, -1], [w / 2 + fw / 2, h / 2 + fh / 2, -1, -1]]) {
      g.beginPath()
      g.moveTo(x + dx * L, y)
      g.lineTo(x, y)
      g.lineTo(x, y + dy * L)
      g.stroke()
    }
    g.font = mono(26, 700)
    g.textBaseline = 'top'
    g.shadowColor = 'rgba(0,0,0,0.6)'
    g.shadowBlur = 4 * s
    if (Math.floor(t * 2) % 2 === 0) {
      g.fillStyle = '#ff3b30'
      g.beginPath()
      g.arc(w * 0.05, h * 0.075, 9 * s, 0, K.TAU)
      g.fill()
    }
    g.fillStyle = white
    g.textAlign = 'left'
    g.fillText('REC', w * 0.075, h * 0.05)
    g.textAlign = 'center'
    g.fillText('4K  25P', w / 2, h * 0.05)
    g.textAlign = 'right'
    const f = Math.floor(t * 25)
    const p2 = (v) => String(v).padStart(2, '0')
    g.fillText(`00:00:${p2(Math.floor(f / 25))}:${p2(f % 25)}`, w * 0.95, h * 0.05)
    g.textBaseline = 'bottom'
    g.textAlign = 'left'
    g.fillText('ISO 400   1/50   F2.8', w * 0.05, h * 0.95)
    // 电量
    const bx = w * 0.88
    const by = h * 0.9
    g.strokeStyle = white
    g.lineWidth = 2 * s
    g.strokeRect(bx, by, 44 * s, 20 * s)
    g.fillStyle = white
    g.fillRect(bx + 44 * s, by + 6 * s, 4 * s, 8 * s)
    g.fillRect(bx + 4 * s, by + 4 * s, 28 * s, 12 * s)
    g.shadowBlur = 0
  } else if (kind === 'cine') {
    // 2.39 遮幅：上下压暗
    const band = (h - w / 2.39) / 2
    if (band > 0) {
      g.fillStyle = 'rgba(0,0,0,0.5)'
      g.fillRect(0, 0, w, band)
      g.fillRect(0, h - band, w, band)
      g.strokeStyle = 'rgba(255,255,255,0.7)'
      g.lineWidth = 2 * s
      g.beginPath()
      g.moveTo(0, band)
      g.lineTo(w, band)
      g.moveTo(0, h - band)
      g.lineTo(w, h - band)
      g.stroke()
    }
    g.strokeStyle = 'rgba(255,255,255,0.75)'
    g.lineWidth = 2 * s
    g.beginPath()
    g.moveTo(w / 2 - 18 * s, h / 2)
    g.lineTo(w / 2 + 18 * s, h / 2)
    g.moveTo(w / 2, h / 2 - 18 * s)
    g.lineTo(w / 2, h / 2 + 18 * s)
    g.stroke()
    g.setLineDash([10 * s, 8 * s])
    g.strokeStyle = 'rgba(255,255,255,0.35)'
    g.strokeRect(w * 0.1, h * 0.1 + Math.max(0, band) * 0.6, w * 0.8, h * 0.8 - Math.max(0, band) * 1.2)
    g.setLineDash([])
    g.font = mono(22, 600)
    g.fillStyle = white
    g.textBaseline = 'middle'
    g.textAlign = 'left'
    g.fillText(`A001C0${String(st.frame).padStart(2, '0')}`, w * 0.03, Math.max(band, 30 * s) * 0.5)
    g.textAlign = 'right'
    const f = Math.floor(t * 24)
    g.fillText(`TC 01:00:${String(Math.floor(f / 24)).padStart(2, '0')}:${String(f % 24).padStart(2, '0')}`, w * 0.97, Math.max(band, 30 * s) * 0.5)
    g.textAlign = 'center'
    g.fillText('ISO 800   180°   5600K   2.39:1', w / 2, h - Math.max(band, 30 * s) * 0.5)
  } else if (kind === 'tlr') {
    // 方形磨砂屏：左右压暗、九宫格、菲涅尔环
    const sq = Math.min(w, h) * 0.98
    const sx = (w - sq) / 2
    g.fillStyle = 'rgba(8,8,8,0.72)'
    g.fillRect(0, 0, sx, h)
    g.fillRect(w - sx, 0, sx, h)
    g.strokeStyle = 'rgba(30,30,30,0.5)'
    g.lineWidth = 1.5 * s
    for (const k of [1, 2]) {
      g.beginPath()
      g.moveTo(sx + (sq * k) / 3, (h - sq) / 2)
      g.lineTo(sx + (sq * k) / 3, (h + sq) / 2)
      g.moveTo(sx, (h - sq) / 2 + (sq * k) / 3)
      g.lineTo(sx + sq, (h - sq) / 2 + (sq * k) / 3)
      g.stroke()
    }
    g.strokeStyle = 'rgba(255,255,255,0.06)'
    for (let k = 1; k < 14; k += 1) {
      g.beginPath()
      g.arc(w / 2, h / 2, (sq * k) / 26, 0, K.TAU)
      g.stroke()
    }
  } else if (kind === 'super8') {
    const r = h * 0.12
    g.fillStyle = 'rgba(6,6,6,0.85)'
    g.beginPath()
    g.rect(0, 0, w, h)
    g.roundRect ? g.roundRect(w * 0.05, h * 0.06, w * 0.84, h * 0.88, r) : g.rect(w * 0.05, h * 0.06, w * 0.84, h * 0.88)
    g.fill('evenodd')
    // 曝光指针
    const x = w * 0.94
    g.strokeStyle = white
    g.lineWidth = 2 * s
    g.beginPath()
    g.moveTo(x, h * 0.25)
    g.lineTo(x, h * 0.75)
    g.stroke()
    for (let k = 0; k <= 6; k += 1) {
      g.beginPath()
      g.moveTo(x - 8 * s, h * (0.25 + k * 0.0833))
      g.lineTo(x, h * (0.25 + k * 0.0833))
      g.stroke()
    }
    const ny = h * (0.5 + 0.06 * K.noise1(t * 1.3, 7))
    g.fillStyle = '#ff5a3c'
    g.beginPath()
    g.moveTo(x + 4 * s, ny)
    g.lineTo(x + 22 * s, ny - 8 * s)
    g.lineTo(x + 22 * s, ny + 8 * s)
    g.fill()
    g.fillStyle = white
    g.font = mono(20, 700)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('FILM', x, h * 0.16)
    g.fillText(`▶ 18`, x, h * 0.86)
  } else if (kind === 'vintage') {
    const rg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.55)
    rg.addColorStop(0, 'rgba(0,0,0,0)')
    rg.addColorStop(1, 'rgba(10,6,2,0.75)')
    g.fillStyle = rg
    g.fillRect(0, 0, w, h)
    g.strokeStyle = 'rgba(255,240,210,0.45)'
    g.lineWidth = 1.5 * s
    g.beginPath()
    g.moveTo(w / 2 - 30 * s, h / 2)
    g.lineTo(w / 2 + 30 * s, h / 2)
    g.moveTo(w / 2, h / 2 - 30 * s)
    g.lineTo(w / 2, h / 2 + 30 * s)
    g.stroke()
    g.beginPath()
    g.arc(w / 2, h / 2, h * 0.16, 0, K.TAU)
    g.stroke()
    g.fillStyle = 'rgba(20,14,8,0.5)'
    for (let i = 0; i < 40; i += 1) {
      g.beginPath()
      g.arc(K.hash(i, 3, 71) * w, K.hash(i, 4, 71) * h, (0.6 + K.hash(i, 5, 71) * 2.2) * s, 0, K.TAU)
      g.fill()
    }
  }
}

// ── 铭牌 / 转盘 / 计数窗的画布 ────────────────────────────────────

const PLATE_TONES = {
  chrome: { bg: ['#e4e6ea', '#b9bcc2'], ink: '#24262a', hi: 'rgba(255,255,255,0.8)', metal: 1, rough: 0.25 },
  black: { bg: ['#1e1e21', '#0e0e10'], ink: '#d9dbe0', hi: 'rgba(0,0,0,0.9)', metal: 0.5, rough: 0.35 },
  brass: { bg: ['#d6ad62', '#9e7634'], ink: '#2a1c08', hi: 'rgba(255,240,200,0.7)', metal: 1, rough: 0.3 },
  gold: { bg: ['#e8cb8e', '#b38f52'], ink: '#2a1e0c', hi: 'rgba(255,245,220,0.7)', metal: 1, rough: 0.26 },
  gunmetal: { bg: ['#6a6e75', '#3e4146'], ink: '#e6e8ec', hi: 'rgba(0,0,0,0.8)', metal: 1, rough: 0.34 },
  rose: { bg: ['#f0bba6', '#c7826c'], ink: '#3a1a10', hi: 'rgba(255,240,230,0.7)', metal: 1, rough: 0.26 }
}

function plateCanvas(ctx, wU, hU, trim, title, brand, model) {
  const tone = PLATE_TONES[trim] || PLATE_TONES.chrome
  const pxU = 900
  const w = Math.round(Math.min(2048, wU * pxU))
  const h = Math.round(Math.min(1024, hU * pxU))
  const c = K.mkCanvas(w, h)
  const g = K.ctx2d(c)
  const lg = g.createLinearGradient(0, 0, 0, h)
  lg.addColorStop(0, tone.bg[0])
  lg.addColorStop(1, tone.bg[1])
  g.fillStyle = lg
  g.fillRect(0, 0, w, h)
  // 拉丝
  for (let y = 0; y < h; y += 1) {
    g.fillStyle = `rgba(255,255,255,${0.02 + K.hash(y, 9, 81) * 0.05})`
    g.fillRect(0, y, w, 1)
  }
  const engrave = (text, px, y, font, spacing) => {
    g.font = K.fontCss(font, px)
    if ('letterSpacing' in g) g.letterSpacing = `${spacing || 0}px`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = tone.hi
    g.fillText(text, w / 2, y + Math.max(1, px * 0.04))
    g.fillStyle = tone.ink
    g.fillText(text, w / 2, y)
  }
  const main = title || model
  const lines = K.splitLines(main, 10)
  const big = Math.min(h * (lines.length > 1 ? 0.27 : 0.38), w * 0.16)
  g.font = K.fontCss(title ? 'bold' : 'plate', big)
  let px = big
  for (const ln of lines) px = Math.min(px, K.fitFont(g, ln, title ? 'bold' : 'plate', w * 0.86, big, h * 0.12))
  engrave(brand, Math.min(h * 0.13, w * 0.06), h * 0.17, 'plate', Math.round(h * 0.04))
  lines.forEach((ln, i) => engrave(ln, px, h * 0.52 + (i - (lines.length - 1) / 2) * px * 1.12, title ? 'bold' : 'plate', title ? 0 : Math.round(px * 0.06)))
  if (title) engrave(model, Math.min(h * 0.1, w * 0.045), h * 0.86, 'mono', Math.round(h * 0.02))
  else engrave('35 mm  ·  1 : 2.0', Math.min(h * 0.1, w * 0.045), h * 0.86, 'mono', Math.round(h * 0.02))
  // 四角铆钉
  g.fillStyle = tone.ink
  for (const [x, y] of [[0.04, 0.12], [0.96, 0.12], [0.04, 0.88], [0.96, 0.88]]) {
    g.beginPath()
    g.arc(x * w, y * h, Math.min(w, h) * 0.025, 0, K.TAU)
    g.fill()
  }
  return { c, tone }
}

function dialTopCanvas(trim) {
  const S = 512
  const c = K.mkCanvas(S, S)
  const g = K.ctx2d(c)
  const dark = trim === 'black' || trim === 'gunmetal'
  const rg = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  rg.addColorStop(0, dark ? '#2a2b2e' : '#d9dce1')
  rg.addColorStop(0.8, dark ? '#1a1b1d' : '#b9bdc4')
  rg.addColorStop(1, dark ? '#0d0d0e' : '#8d9198')
  g.fillStyle = rg
  g.fillRect(0, 0, S, S)
  // 同心细纹（车削纹）
  for (let r = 6; r < S / 2; r += 3) {
    g.strokeStyle = `rgba(${dark ? '255,255,255' : '0,0,0'},${0.03 + K.hash(r, 1, 91) * 0.04})`
    g.beginPath()
    g.arc(S / 2, S / 2, r, 0, K.TAU)
    g.stroke()
  }
  const nums = ['B', '1', '2', '4', '8', '15', '30', '60', '125', '250', '500', '1000']
  g.fillStyle = dark ? '#f0f0f0' : '#141414'
  g.font = '700 30px "JetBrains Mono","Consolas",monospace'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  nums.forEach((n, i) => {
    const a = (i / nums.length) * K.TAU - Math.PI / 2
    g.save()
    g.translate(S / 2 + Math.cos(a) * S * 0.36, S / 2 + Math.sin(a) * S * 0.36)
    g.rotate(a + Math.PI / 2)
    g.fillStyle = n === '60' ? '#e24a2a' : dark ? '#f0f0f0' : '#141414'
    g.fillText(n, 0, 0)
    g.restore()
  })
  g.beginPath()
  g.arc(S / 2, S / 2, S * 0.2, 0, K.TAU)
  g.fillStyle = dark ? '#111' : '#9ea2a8'
  g.fill()
  return c
}

function knurlNormal() {
  const c = K.mkCanvas(512, 16)
  const g = c.getContext('2d')
  for (let x = 0; x < 512; x += 1) {
    const s = Math.sin((x / 512) * K.TAU * 96)
    const nx = s * 0.7
    const v = Math.hypot(nx, 1)
    g.fillStyle = `rgb(${((nx / v) * 0.5 + 0.5) * 255},128,${((1 / v) * 0.5 + 0.5) * 255})`
    g.fillRect(x, 0, 1, 16)
  }
  return c
}

function counterCanvas(n) {
  const c = K.mkCanvas(128, 128)
  const g = K.ctx2d(c)
  g.fillStyle = '#0c0c0c'
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = '#f2f2f2'
  g.font = '700 64px "JetBrains Mono","Consolas",monospace'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(String(n), 64, 68)
  g.fillStyle = '#e8402c'
  g.beginPath()
  g.moveTo(64, 10)
  g.lineTo(56, 22)
  g.lineTo(72, 22)
  g.fill()
  return c
}

// ── 主体 ───────────────────────────────────────────────────────────

export async function buildCamera(ctx) {
  const { A, W, H, plan, media, seed, env, fov, D } = ctx
  const cfg = ctx.cfg
  const portrait = A < 1
  let layoutKey = String(cfg.layout || 'top')
  let dir = String(cfg.dir || 'rtl')
  if (portrait) {
    if (layoutKey === 'left' || layoutKey === 'center-v') layoutKey = layoutKey === 'center-v' ? 'center-h' : 'top'
    else if (layoutKey === 'right') layoutKey = 'bottom'
    if (dir === 'btt') dir = 'rtl'
    else if (dir === 'ttb') dir = 'ltr'
  }
  const L = layoutOf(layoutKey, A, portrait, dir)
  const LT = LIGHTS[cfg.light] || LIGHTS.warm
  const vfKind = String(cfg.vf || 'rangefinder')
  const trimKey = String(cfg.trim || 'chrome')
  const pull = cfg.outro === 'pull'
  ctx.titleMode = pull ? 'rise' : 'none'
  ctx.titlePos = 'lower'

  const scene = new THREE.Scene()
  scene.background = new THREE.Color(LT.back)
  scene.environment = env
  scene.environmentIntensity = LT.env
  const camera = new THREE.PerspectiveCamera(fov, A, 0.02, 60)
  scene.add(camera)

  // 光：主光（投影）+ 天光 + 一盏慢慢扫过的聚光（皮纹、饰条一路反光）
  const key = new THREE.DirectionalLight(LT.key, LT.ki)
  key.position.set(-2.4, 2.9, 4.4)
  key.target.position.set(0, 0, 0)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  const sc = key.shadow.camera
  sc.left = -A - 0.6
  sc.right = A + 0.6
  sc.top = 1.6
  sc.bottom = -1.6
  sc.near = 0.5
  sc.far = 14
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.015
  scene.add(key, key.target)
  scene.add(new THREE.HemisphereLight(LT.sky, LT.ground, LT.ai))
  const sweep = new THREE.SpotLight('#fff4e6', LT.sweep, 0, 0.42, 0.85, 2)
  sweep.position.set(-A - 1, 1.4, 2.4)
  scene.add(sweep, sweep.target)

  // 背景板（接机身的影子）
  const backTex = (() => {
    const c = K.mkCanvas(512, 512)
    const g = c.getContext('2d')
    const rg = g.createRadialGradient(256, 230, 30, 256, 256, 360)
    const base = new THREE.Color(LT.back)
    const lift = base.clone().lerp(new THREE.Color('#ffffff'), 0.06)
    rg.addColorStop(0, `#${lift.getHexString()}`)
    rg.addColorStop(1, `#${base.getHexString()}`)
    g.fillStyle = rg
    g.fillRect(0, 0, 512, 512)
    return K.canvasTex(c)
  })()
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(A * 5, 7), new THREE.MeshStandardMaterial({ map: backTex, roughness: 1, metalness: 0 }))
  backdrop.position.z = -0.75
  backdrop.receiveShadow = true
  scene.add(backdrop)

  // ── 机身 ──
  const depth = 0.08
  const bev = 0.014
  const shape = K.roundRectShape(L.body.x0, L.body.y0, L.body.x1, L.body.y1, portrait ? 0.07 : 0.09)
  shape.holes.push(K.roundRectHole(L.vf.x0, L.vf.y0, L.vf.x1, L.vf.y1, 0.022))
  for (const f of L.films) shape.holes.push(K.roundRectHole(f.rect.x0, f.rect.y0, f.rect.x1, f.rect.y1, 0.018))
  const bodyGeo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 3, curveSegments: 10 })
  const skin = K.surfaceMaterial(String(cfg.skin || 'leather-black'), seed % 97)
  const trim = K.trimMaterial(trimKey)
  const wall = K.trimMaterial(trimKey === 'chrome' || trimKey === 'gold' || trimKey === 'rose' ? 'black' : trimKey)
  const body = new THREE.Mesh(bodyGeo, [skin, wall])
  body.position.z = -(depth + bev)
  body.castShadow = true
  body.receiveShadow = true
  scene.add(body)
  const backZ = -(depth + 2 * bev)

  // 取景器外框（凸起的金属框）
  const ringOut = 0.045
  const ringShape = K.roundRectShape(L.vf.x0 - ringOut, L.vf.y0 - ringOut, L.vf.x1 + ringOut, L.vf.y1 + ringOut, 0.05)
  ringShape.holes.push(K.roundRectHole(L.vf.x0 - 0.004, L.vf.y0 - 0.004, L.vf.x1 + 0.004, L.vf.y1 + 0.004, 0.024))
  const ring = new THREE.Mesh(new THREE.ExtrudeGeometry(ringShape, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: 10 }), trim)
  ring.position.z = 0.004
  ring.castShadow = true
  ring.receiveShadow = true
  scene.add(ring)

  // ── 取景器的屏 + 标记 + 玻璃 ──
  const margin = 0.03
  const sw = L.vf.w + margin * 2
  const shh = L.vf.h + margin * 2
  const screenMat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(ScreenShader.uniforms), vertexShader: ScreenShader.vertexShader, fragmentShader: ScreenShader.fragmentShader, toneMapped: false })
  screenMat.uniforms.uSize.value.set(sw, shh)
  screenMat.uniforms.uMargin.value = margin
  screenMat.uniforms.uAspect.value = L.vf.w / L.vf.h
  const screenZ = backZ - 0.012
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(sw, shh), screenMat)
  screen.position.set(L.vf.cx, L.vf.cy, screenZ)
  scene.add(screen)
  const vfAspect = L.vf.w / L.vf.h
  const covers = media.map((m) => K.coverVec(m.aspect, vfAspect, m.focus))
  const swMode = { cut: 5, fade: 1, slide: 2, iris: 3, shutter: 4 }[String(cfg.sw || 'fade')] ?? 1
  const swDur = { cut: 0.04, fade: 0.36, slide: 0.32, iris: 0.42, shutter: 0.2 }[String(cfg.sw || 'fade')] ?? 0.36
  const slideDir = dir === 'ltr' ? [-1, 0] : dir === 'btt' ? [0, -1] : dir === 'ttb' ? [0, 1] : [1, 0]
  screenMat.uniforms.uDir.value.set(slideDir[0], slideDir[1])

  const hudW = Math.round(Math.min(2048, Math.max(640, (W * L.vf.w) / (2 * A) * 1.15)))
  const hudH = Math.round(hudW / vfAspect)
  const hudCanvas = K.mkCanvas(hudW, hudH)
  const hudG = K.ctx2d(hudCanvas)
  const hudTex = K.canvasTex(hudCanvas, { mip: false })
  const hudMat = new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthWrite: false, toneMapped: false })
  const hud = new THREE.Mesh(new THREE.PlaneGeometry(L.vf.w, L.vf.h), hudMat)
  hud.position.set(L.vf.cx, L.vf.cy, screenZ + 0.003)
  hud.renderOrder = 2
  scene.add(hud)
  const animatedHud = vfKind === 'digital' || vfKind === 'cine' || vfKind === 'super8' || vfKind === 'slr'

  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.035, envMapIntensity: 0.9, depthWrite: false })
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(L.vf.w, L.vf.h), glassMat)
  glass.position.set(L.vf.cx, L.vf.cy, -0.03)
  glass.renderOrder = 3
  scene.add(glass)
  const glareTex = (() => {
    const c = K.mkCanvas(512, 64)
    const g = c.getContext('2d')
    const lg = g.createLinearGradient(0, 0, 512, 0)
    lg.addColorStop(0, 'rgba(255,255,255,0)')
    lg.addColorStop(0.45, 'rgba(255,255,255,0)')
    lg.addColorStop(0.5, 'rgba(255,255,255,0.9)')
    lg.addColorStop(0.53, 'rgba(255,255,255,0.25)')
    lg.addColorStop(0.6, 'rgba(255,255,255,0)')
    lg.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = lg
    g.fillRect(0, 0, 512, 64)
    const t = K.canvasTex(c, { mip: false })
    t.wrapS = THREE.ClampToEdgeWrapping
    return t
  })()
  const glareMat = new THREE.MeshBasicMaterial({ map: glareTex, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
  const glareGeo = new THREE.PlaneGeometry(L.vf.w, L.vf.h)
  // 反光条斜一点：UV 按 x + 0.35y 取
  {
    const uv = glareGeo.attributes.uv
    const pos = glareGeo.attributes.position
    for (let i = 0; i < uv.count; i += 1) uv.setX(i, (pos.getX(i) + pos.getY(i) * 0.35) / (L.vf.w * 1.4) + 0.5)
    uv.needsUpdate = true
  }
  const glare = new THREE.Mesh(glareGeo, glareMat)
  glare.position.set(L.vf.cx, L.vf.cy, -0.028)
  glare.renderOrder = 4
  scene.add(glare)

  // ── 胶片 ──
  const marks = Array.isArray(plan.marks) ? plan.marks : []
  const run = plan.beats.run || { at: 0.3, end: plan.total - 1.5 }
  const outro = plan.beats.outro || { at: run.end, end: plan.total }
  const slot = marks.length > 1 ? marks[1].at - marks[0].at : Math.max(0.3, (marks[0]?.at ?? run.end) - run.at)
  const step = cfg.motion === 'step'
  const adv = Math.min(0.3, slot * 0.45)
  /** 片门那一格走了几格（第 k 次换画面时正好是 k） */
  function filmPos(t) {
    if (!marks.length) return 0
    if (step) {
      let p = 0
      for (let k = 0; k < marks.length; k += 1) {
        const m = marks[k]
        if (t >= m.at) p = k + 1
        else if (t > m.at - adv) {
          p = k + K.easeInOut((t - (m.at - adv)) / adv)
          break
        } else break
      }
      return p
    }
    const t0 = run.at
    const S = marks.length
    if (t <= t0) return 0
    const lin = (t - t0) / slot
    const endLin = (run.end - t0) / slot
    if (t <= run.end) return Math.min(lin, S + 0.5)
    // 停下来：0.5 秒减速
    const k = K.seg(t, run.end, run.end + 0.5)
    return Math.min(endLin, S + 0.5) + (0.5 / slot) * 0.5 * (1 - (1 - k) * (1 - k))
  }

  const films = []
  for (const f of L.films) {
    const st = STOCKS[f.stock || String(cfg.stock || 'slide')] || STOCKS.slide
    const along = f.vertical ? f.rect.h : f.rect.w
    const across = f.vertical ? f.rect.w : f.rect.h
    const sh = across * 0.84
    // 弯的那段要在窗里看得见：平直段比窗短一截，两头各绕着滚轴弯进机身
    const R = sh * 0.5
    const F = along / 2 - R * 1.15
    const zf = backZ - 0.02
    // 竖着走的胶片：每格画面横着放（世界里看是正的），格距按画面高
    const sideways = f.vertical
    const imgAcross = sh * st.across * (sideways ? 0.97 : 1)
    const pitch = sideways ? imgAcross / st.ratio + sh * st.gap : imgAcross * st.ratio + sh * st.gap
    const visible = Math.ceil((2 * F + 2 * Math.PI * R) / pitch) + 3
    const M = media.length
    const nL = Math.max(M, Math.ceil(visible / M) * M)
    const crossPx = Math.round(K.clamp((H * sh) / 2 * 1.25, 160, 420))
    let pitchPx = Math.round((crossPx * pitch) / sh)
    if (pitchPx * nL > 16000) pitchPx = Math.floor(16000 / nL)
    const mirror = !f.vertical && f.dir === 'ltr'
    const rotDir = f.vertical ? (f.dir === 'ttb' ? 1 : -1) : 0
    const atlas = filmAtlas(ctx, f, st, nL, crossPx, pitchPx, rotDir * (Math.PI / 2), mirror, sideways)
    const tex = K.canvasTex(atlas, { repeat: [1 / nL, 1] })
    tex.wrapT = THREE.ClampToEdgeWrapping
    let blurTex = null
    if (cfg.blur) {
      const bc = K.mkCanvas(atlas.width, atlas.height)
      const bg = bc.getContext('2d')
      for (let k = -6; k <= 6; k += 1) {
        bg.globalAlpha = 1 / 9
        bg.drawImage(atlas, k * pitchPx * 0.06, 0)
      }
      bg.globalAlpha = 1
      blurTex = K.canvasTex(bc, { repeat: [1 / nL, 1] })
      blurTex.wrapT = THREE.ClampToEdgeWrapping
    }
    const filmMat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.32,
      metalness: 0,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: tex,
      emissiveIntensity: cfg.lightbox ? 0.95 : 0.34,
      envMapIntensity: 0.5
    })
    const group = new THREE.Group()
    group.position.set(f.rect.cx, f.rect.cy, 0)
    if (f.vertical) group.rotation.z = f.dir === 'ttb' ? Math.PI / 2 : -Math.PI / 2
    const strip = new THREE.Mesh(filmGeometry(F, R, sh, zf, pitch, mirror), filmMat)
    strip.receiveShadow = true
    group.add(strip)
    // 挡板（灯箱款是亮的）
    const plateMat = cfg.lightbox
      ? new THREE.MeshBasicMaterial({ color: new THREE.Color('#f6f1e6').multiplyScalar(1.15), toneMapped: false })
      : new THREE.MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.9, metalness: 0 })
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(2 * F, across + 0.1), plateMat)
    plate.position.z = zf - 0.035
    plate.receiveShadow = true
    group.add(plate)
    // 滚轴 + 挡边
    const rollMat = new THREE.MeshStandardMaterial({ color: '#2a2b2e', metalness: 0.9, roughness: 0.35 })
    for (const sx of [-1, 1]) {
      const roller = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.96, R * 0.96, sh + 0.05, 40), rollMat)
      roller.position.set(sx * F, 0, zf - R)
      group.add(roller)
      for (const sy of [-1, 1]) {
        const flange = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.14, R * 1.14, 0.012, 40), trim)
        flange.position.set(sx * F, sy * (sh / 2 + 0.018), zf - R)
        group.add(flange)
      }
    }
    // 导轨 + 片门的小三角
    const railLen = along + 0.02
    for (const sy of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.022, 0.016), trim)
      rail.position.set(0, sy * (across / 2 - 0.004), 0.008)
      rail.castShadow = true
      rail.receiveShadow = true
      group.add(rail)
      const tri = new THREE.Shape()
      tri.moveTo(-0.018, 0)
      tri.lineTo(0.018, 0)
      tri.lineTo(0, -0.026 * sy)
      tri.lineTo(-0.018, 0)
      const mark = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshBasicMaterial({ color: '#f4f0e6', toneMapped: false }))
      mark.position.set(0, sy * (across / 2 - 0.017), 0.0175)
      group.add(mark)
    }
    scene.add(group)
    films.push({ tex, blurTex, mat: filmMat, nL, f })
  }

  // ── 装饰：铭牌（刻标题）、转盘、计数窗、红标、螺丝 ──
  const titleText = String(ctx.P.title || '').trim()
  const brand = String(ctx.P.brand || '').trim() || 'KB · 9527'
  const model = MODEL[vfKind] || MODEL.clean
  let dial = null
  let counter = null
  const decor = L.decor.slice()
  const usedPlate = decor.length ? decor.shift() : null
  // 没地方放铭牌（竖屏、取景器占满）：标题改成屏幕上的一行字
  if (!usedPlate) ctx.titleMode = 'rise'
  if (usedPlate) {
    const r = usedPlate
    const wide = r.w / r.h
    let pw = Math.min(r.w * 0.88, r.h * 2.6)
    let ph = pw / 2.6
    if (ph > r.h * 0.5 && wide < 1.3) {
      ph = r.h * 0.42
      pw = Math.min(r.w * 0.88, ph * 2.6)
    }
    // 铭牌放上半，下半给转盘（空间够的话）
    const roomForDial = r.h - ph > 0.42 && r.w > 0.36
    const cy = roomForDial ? r.y1 - ph / 2 - r.h * 0.06 : r.cy
    const { c, tone } = plateCanvas(ctx, pw, ph, trimKey, titleText, brand, model)
    const plateTex = K.canvasTex(c)
    const ps = K.roundRectShape(-pw / 2, -ph / 2, pw / 2, ph / 2, ph * 0.1)
    const pg = K.splitCaps(new THREE.ExtrudeGeometry(ps, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 2, curveSegments: 8 }), (x, y) => [(x + pw / 2) / pw, (y + ph / 2) / ph])
    const front = new THREE.MeshPhysicalMaterial({ map: plateTex, metalness: tone.metal, roughness: tone.rough, envMapIntensity: 1.1, clearcoat: 0.2 })
    const plateMesh = new THREE.Mesh(pg, [front, trim, trim])
    plateMesh.position.set(r.cx, cy, 0.006)
    plateMesh.castShadow = true
    plateMesh.receiveShadow = true
    scene.add(plateMesh)
    // 红标
    const dotR = Math.min(0.032, ph * 0.16)
    const dot = new THREE.Mesh(new THREE.CylinderGeometry(dotR, dotR, 0.01, 32), new THREE.MeshPhysicalMaterial({ color: '#c8161d', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }))
    dot.rotation.x = Math.PI / 2
    dot.position.set(r.cx - pw / 2 + dotR, cy - ph / 2 - dotR * 2.1, 0.005)
    if (dot.position.y - dotR > r.y0) scene.add(dot)
    if (roomForDial) {
      const room = rect(r.x0, r.y0, r.x1, cy - ph / 2 - 0.05)
      const dr = Math.min(0.2, room.h * 0.36, room.w * 0.3)
      if (dr > 0.06) {
        const top = K.canvasTex(dialTopCanvas(trimKey))
        const kn = K.canvasTex(knurlNormal(), { color: false })
        kn.wrapS = THREE.RepeatWrapping
        const sideMat = trim.clone()
        sideMat.normalMap = kn
        sideMat.normalScale.set(1.2, 1.2)
        const topMat = new THREE.MeshPhysicalMaterial({ map: top, metalness: 0.85, roughness: 0.3, envMapIntensity: 1 })
        const dg = new THREE.CylinderGeometry(dr, dr * 1.02, 0.07, 72)
        dial = new THREE.Mesh(dg, [sideMat, topMat, sideMat])
        dial.rotation.x = Math.PI / 2
        const dx = room.x0 + room.w * (room.w > 0.8 ? 0.32 : 0.5)
        dial.position.set(dx, room.cy, 0.035)
        dial.castShadow = true
        dial.receiveShadow = true
        const base = new THREE.Mesh(new THREE.CylinderGeometry(dr * 1.18, dr * 1.22, 0.014, 72), trim)
        base.rotation.x = Math.PI / 2
        base.position.set(dx, room.cy, 0.007)
        base.castShadow = true
        scene.add(base, dial)
        // 计数窗
        const cr = Math.min(0.06, dr * 0.42)
        if (room.w > 0.8 || room.x1 - (dx + dr * 1.3) > cr * 3) {
          const cx = Math.min(room.x1 - cr * 2, dx + dr * 1.25 + cr * 2.2)
          const cTex = K.canvasTex(counterCanvas(1), { mip: false })
          const disk = new THREE.Mesh(new THREE.CircleGeometry(cr, 40), new THREE.MeshBasicMaterial({ map: cTex, toneMapped: false }))
          disk.position.set(cx, room.cy, -0.004)
          const bezel = new THREE.Mesh(new THREE.TorusGeometry(cr * 1.08, cr * 0.16, 16, 48), trim)
          bezel.position.set(cx, room.cy, 0.004)
          bezel.castShadow = true
          // 机身上开个小洞让计数盘露出来：用一块同色小盖（机身正面是平的，这里直接叠在前面）
          scene.add(disk, bezel)
          disk.position.z = 0.002
          counter = { tex: cTex, n: 1 }
        }
      }
    }
  }
  // 螺丝
  const screwTex = (() => {
    const c = K.mkCanvas(64, 64)
    const g = c.getContext('2d')
    const rg = g.createRadialGradient(28, 26, 2, 32, 32, 32)
    rg.addColorStop(0, '#f4f4f4')
    rg.addColorStop(1, '#8a8c90')
    g.fillStyle = rg
    g.fillRect(0, 0, 64, 64)
    g.strokeStyle = '#2a2a2a'
    g.lineWidth = 7
    g.beginPath()
    g.moveTo(14, 50)
    g.lineTo(50, 14)
    g.stroke()
    return K.canvasTex(c)
  })()
  const screwMat = new THREE.MeshPhysicalMaterial({ map: screwTex, metalness: 1, roughness: 0.3 })
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 24), [trim, screwMat, trim])
    s.rotation.x = Math.PI / 2
    s.position.set(sx > 0 ? L.body.x1 - 0.045 : L.body.x0 + 0.045, sy > 0 ? L.body.y1 - 0.045 : L.body.y0 + 0.045, 0.004)
    s.castShadow = true
    scene.add(s)
  }

  // ── 交接层：最后几帧是素材原样整屏（贴在镜头前） ──
  const lastMedia = media[(marks.length ? marks[marks.length - 1].media : 0) % media.length]
  const hH = 2 * Math.tan((fov * Math.PI) / 360)
  const hand = K.fullscreenPlane(hH * A, hH, K.mediaTex(lastMedia, A))
  hand.position.set(0, 0, -1)
  hand.material.depthTest = false
  camera.add(hand)

  // ── 镜头 ──
  const view = String(cfg.view || 'front')
  const look = new THREE.Vector3()
  const center = new THREE.Vector3(0, 0, 0)
  const vfCenter = new THREE.Vector3(L.vf.cx, L.vf.cy, screenZ)
  const dFill = L.vf.h / 2 / Math.tan((fov * Math.PI) / 360)
  const divePos = new THREE.Vector3(L.vf.cx, L.vf.cy, screenZ + dFill)
  function orbitPose(t) {
    const tr = K.seg(t, 0, run.at + (run.end - run.at) * 0.72)
    const e = K.easeInOut(tr)
    let yaw = 0
    let pitch = 0
    if (view === 'tilt') {
      yaw = K.lerp(30, 4, e) * K.DEG
      pitch = K.lerp(9, 2, e) * K.DEG
    } else if (view === 'low') pitch = K.lerp(-17, -3, e) * K.DEG
    else if (view === 'orbit') {
      yaw = K.lerp(-58, 0, K.easeInOut(K.seg(t, 0, run.at + (run.end - run.at) * 0.8))) * K.DEG
      pitch = K.lerp(6, 0, e) * K.DEG
    }
    const push = K.lerp(1.1, 1.0, K.easeOut(K.seg(t, 0, run.end)))
    const R = D * push
    // 手持微动
    yaw += K.noise1(t * 0.6, seed) * 0.35 * K.DEG
    pitch += K.noise1(t * 0.5, seed + 3) * 0.25 * K.DEG
    const p = new THREE.Vector3(R * Math.sin(yaw) * Math.cos(pitch), R * Math.sin(pitch), R * Math.cos(yaw) * Math.cos(pitch))
    return { p, l: center.clone() }
  }

  let lastCount = -1
  let lastHudKey = ''
  function update(t) {
    // 镜头
    let pos
    let tgt
    if (pull) {
      const pullEnd = run.at + Math.min(1.5, (run.end - run.at) * 0.4)
      const k = K.easeInOut5(K.seg(t, 0.05, pullEnd))
      const o = orbitPose(t)
      pos = divePos.clone().lerp(o.p, k)
      tgt = vfCenter.clone().lerp(o.l, k)
      const push = K.seg(t, outro.at, plan.total)
      pos.multiplyScalar(1 - 0.04 * K.easeOut(push))
    } else {
      const o = orbitPose(Math.min(t, outro.at))
      const k = K.easeInOut5(K.seg(t, outro.at, outro.end))
      pos = o.p.clone().lerp(divePos, k)
      tgt = o.l.clone().lerp(vfCenter, k)
    }
    camera.position.copy(pos)
    look.copy(tgt)
    camera.lookAt(look)
    camera.updateMatrixWorld()

    // 扫光
    const sk = K.seg(t, 0, plan.total)
    sweep.position.set(K.lerp(-A - 1.2, A + 1.2, sk), 1.3 + Math.sin(sk * Math.PI) * 0.2, 2.3)
    sweep.target.position.set(K.lerp(-A * 0.7, A * 0.7, sk), -0.1, 0)
    sweep.target.updateMatrixWorld()

    // 胶片
    const fp = filmPos(t)
    for (const fl of films) {
      const shift = fp + 0.5
      fl.tex.offset.x = shift / fl.nL
      if (fl.blurTex) {
        fl.blurTex.offset.x = shift / fl.nL
        const moving = t > run.at + 0.15 && t < run.end
        const want = moving ? fl.blurTex : fl.tex
        if (fl.mat.map !== want) {
          fl.mat.map = want
          fl.mat.emissiveMap = want
          fl.mat.needsUpdate = true
        }
      }
    }

    // 取景器：现在放哪张、是不是在换
    let cur = 0
    let from = 0
    let k = 1
    let switching = false
    for (let i = 0; i < marks.length; i += 1) {
      const m = marks[i]
      const a = m.at - swDur / 2
      const b = m.at + swDur / 2
      if (t >= b) cur = m.media
      else if (t >= a) {
        from = i > 0 ? marks[i - 1].media : 0
        cur = m.media
        k = (t - a) / (b - a)
        switching = true
        break
      } else break
    }
    const U = screenMat.uniforms
    const mA = media[(switching ? from : cur) % media.length]
    const mB = media[cur % media.length]
    U.tA.value = mA.tex
    U.cA.value = covers[mA.i]
    U.tB.value = mB.tex
    U.cB.value = covers[mB.i]
    U.uK.value = switching ? k : 0
    U.uMode.value = switching ? swMode : 0
    if (!switching) {
      U.tA.value = mB.tex
      U.cA.value = covers[mB.i]
    }
    // 推进的后半段：标记、玻璃、内阴影淡掉（最后是干净的画面）
    const clean = pull ? 1 - K.seg(t, 0.05, 0.6) : K.seg(t, outro.at + (outro.end - outro.at) * 0.35, outro.at + (outro.end - outro.at) * 0.85)
    const keep = pull ? 1 - clean : 1 - clean
    U.uInner.value = keep
    hudMat.opacity = keep
    hud.visible = keep > 0.002
    glassMat.opacity = 0.035 * keep
    glareMat.opacity = 0.12 * keep
    glareTex.offset.x = K.lerp(0.55, -0.55, K.seg(t, 0, plan.total))
    hand.material.opacity = pull ? 0 : K.seg(t, outro.end - 0.2, outro.end)
    hand.visible = hand.material.opacity > 0.001

    // 计数 / 转盘 / 取景标记
    let count = 0
    for (const m of marks) if (t >= m.at) count += 1
    if (dial) {
      let rot = 0
      for (const m of marks) rot += K.easeOut(K.seg(t, m.at - 0.2, m.at - 0.05))
      dial.rotation.y = -rot * (K.TAU / 12)
    }
    if (counter && count !== lastCount) {
      const c = counterCanvas(((count + 1 - 1) % 36) + 1)
      counter.tex.image = c
      counter.tex.needsUpdate = true
    }
    const hudKey = animatedHud ? `${Math.floor(t * 25)}|${count}` : `${count}`
    if (hudKey !== lastHudKey && hud.visible) {
      drawHud(hudG, hudW, hudH, vfKind, t, { frame: count + 1 })
      hudTex.needsUpdate = true
      lastHudKey = hudKey
    }
    lastCount = count

    const end = pull ? 0 : K.seg(t, outro.end - 0.25, outro.end)
    return {
      vignette: 0.42 * (1 - end),
      grain: (String(cfg.stock) === 'sepia' || vfKind === 'vintage' ? 0.05 : 0.025) * (1 - end)
    }
  }
  return { scene, camera, update }
}
