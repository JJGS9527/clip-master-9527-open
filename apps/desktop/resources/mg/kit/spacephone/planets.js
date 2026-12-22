/**
 * 太空手机（三维动效 风格14 / 15）—— 星球零件：写实地球、吃地球的星球（月面质感 + 眼窝 + 一嘴尖牙）、新家园「9527 星」。
 * 都只依赖传进来的 THREE。光照只有一个方向光（太阳），全部自己写着色器（颜色在线性空间算，最后由 film.js 统一出图）。
 */
import { TAU, clamp, c01, lerp, smooth, hash, FONTS } from '../dicelife/common.js'

export const TEX = 'kb-mg://lib/mg/assets/'

export function loadTex(THREE, url, srgb = true, wrap = true) {
  return new Promise((resolve) => {
    new THREE.TextureLoader().load(
      url,
      (t) => {
        if (srgb) t.colorSpace = THREE.SRGBColorSpace
        t.anisotropy = 8
        // 经度方向绕一圈（云层漂移 uv + drift 越过 1 时不能夹边）
        if (wrap) t.wrapS = THREE.RepeatWrapping
        resolve(t)
      },
      undefined,
      () => {
        if (typeof MG !== 'undefined') MG.warn(`贴图没载入：${url}`)
        const d = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1)
        d.needsUpdate = true
        resolve(d)
      }
    )
  })
}

/** 星空：银河天空球（压暗）+ 一层近处的星点（有一点视差、轻微闪烁） */
export function createSky(THREE, starsTex, { seed = 3 } = {}) {
  const group = new THREE.Group()
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(3000, 64, 32),
    new THREE.ShaderMaterial({
      uniforms: { map: { value: starsTex }, gain: { value: 0.5 } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D map; uniform float gain; varying vec3 vDir;
        void main(){ vec3 d = normalize(vDir); vec2 uv = vec2(atan(d.x, d.z) / 6.2831853 + .5, asin(clamp(d.y,-1.,1.)) / 3.1415926 + .5);
          vec3 c = texture2D(map, uv).rgb; c = max(c - .012, 0.) * gain; gl_FragColor = vec4(c, 1.); }`,
      side: THREE.BackSide,
      depthWrite: false
    })
  )
  sky.renderOrder = -10
  group.add(sky)
  const N = 2600
  const pos = new Float32Array(N * 3)
  const col = new Float32Array(N * 3)
  const sz = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    const u = hash(i * 1.7 + seed) * 2 - 1
    const th = hash(i * 3.3 + seed * 2) * TAU
    const r = 1800
    pos.set([Math.sqrt(1 - u * u) * Math.cos(th) * r, u * r, Math.sqrt(1 - u * u) * Math.sin(th) * r], i * 3)
    const k = hash(i * 9.1 + seed)
    const warm = hash(i * 5.3)
    col.set([0.85 + warm * 0.15, 0.88 + (1 - Math.abs(warm - 0.5)) * 0.1, 1.0 - warm * 0.25], i * 3)
    sz[i] = 0.6 + Math.pow(k, 7) * 3.4
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('size', new THREE.BufferAttribute(sz, 1))
  const pts = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, scale: { value: 1 } },
      vertexShader: `attribute float size; attribute vec3 color; varying vec3 vCol; varying float vTw; uniform float time; uniform float scale;
        void main(){ vCol = color; vTw = .75 + .25 * sin(time * (1.3 + fract(size * 7.1) * 2.) + position.x * .01);
          vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * scale; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vCol; varying float vTw; void main(){ vec2 p = gl_PointCoord - .5; float d = length(p); float a = smoothstep(.5, 0., d); gl_FragColor = vec4(vCol * a * vTw * 1.4, 1.); }`,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true
    })
  )
  pts.renderOrder = -9
  group.add(pts)
  return { group, update(t, cam, H) { pts.material.uniforms.time.value = t; pts.material.uniforms.scale.value = clamp(H / 1080, 0.6, 2.2) * clamp(40 / (cam.fov || 40), 1, 3) }, sky }
}

// ── 地球 ─────────────────────────────────────────────────────────────

const EARTH_VS = `varying vec3 vN; varying vec3 vP; varying vec2 vUv;
  void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`

export async function createEarth(THREE, { R = 1 } = {}) {
  const [day, night, clouds] = await Promise.all([
    loadTex(THREE, TEX + 'earth/earth-day.jpg'),
    loadTex(THREE, TEX + 'earth/earth-night.jpg'),
    loadTex(THREE, TEX + 'planets/earth-clouds.jpg', false)
  ])
  const sunDir = new THREE.Vector3(1, 0, 0)
  const group = new THREE.Group()
  const spin = new THREE.Group()
  group.add(spin)
  const surf = new THREE.Mesh(
    new THREE.SphereGeometry(R, 160, 80),
    new THREE.ShaderMaterial({
      uniforms: { day: { value: day }, night: { value: night }, clouds: { value: clouds }, sunDir: { value: sunDir }, drift: { value: 0 }, dark: { value: 0 } },
      vertexShader: EARTH_VS,
      fragmentShader: `uniform sampler2D day; uniform sampler2D night; uniform sampler2D clouds; uniform vec3 sunDir; uniform float drift; uniform float dark;
        varying vec3 vN; varying vec3 vP; varying vec2 vUv;
        void main(){
          vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vP); vec3 L = normalize(sunDir);
          float ndl = dot(N, L);
          float dayK = smoothstep(-.08, .22, ndl);
          vec3 albedo = texture2D(day, vUv).rgb;
          float ocean = smoothstep(.02, .10, albedo.b - max(albedo.r, albedo.g) * .9);
          float cl = texture2D(clouds, vUv + vec2(drift, 0.)).r;
          float clShadow = texture2D(clouds, vUv + vec2(drift - .004, .002)).r;
          vec3 col = albedo * max(ndl * 1.05 + .02, 0.) * 1.7 * (1. - clShadow * .5);
          vec3 H = normalize(L + V);
          col += vec3(1., .93, .82) * pow(max(dot(N, H), 0.), 70.) * ocean * 1.6 * step(0., ndl) * (1. - cl);
          col += vec3(.06, .09, .14) * pow(max(dot(N, H), 0.), 6.) * ocean * step(0., ndl);
          vec3 lights = texture2D(night, vUv).rgb;
          col += pow(lights, vec3(1.6)) * vec3(1.6, 1.15, .7) * (1. - dayK) * (1. - cl * .8) * 2.2;
          float fr = pow(1. - max(dot(N, V), 0.), 3.2);
          col += vec3(.28, .52, 1.) * fr * smoothstep(-.2, .5, ndl) * .55;
          col *= 1. - dark;
          gl_FragColor = vec4(col, 1.);
        }`
    })
  )
  spin.add(surf)
  const cloudMesh = new THREE.Mesh(
    new THREE.SphereGeometry(R * 1.008, 160, 80),
    new THREE.ShaderMaterial({
      uniforms: { clouds: { value: clouds }, sunDir: { value: sunDir }, drift: { value: 0 }, dark: { value: 0 } },
      vertexShader: EARTH_VS,
      fragmentShader: `uniform sampler2D clouds; uniform vec3 sunDir; uniform float drift; uniform float dark; varying vec3 vN; varying vec3 vP; varying vec2 vUv;
        void main(){ vec3 N = normalize(vN); float ndl = dot(N, normalize(sunDir)); float a = texture2D(clouds, vUv + vec2(drift, 0.)).r;
          vec3 c = vec3(1.) * (max(ndl, 0.) * 1.45 + .01); a *= (smoothstep(-.35, .1, ndl) * .95 + .05) * .9;
          gl_FragColor = vec4(c * (1. - dark), a * (1. - dark * .7)); }`,
      transparent: true,
      depthWrite: false
    })
  )
  spin.add(cloudMesh)
  const atmo = createHalo(THREE, R, R * 1.1, new THREE.Color(0.3, 0.56, 1.0), sunDir, 0.035 * R, 1.1)
  group.add(atmo.mesh)
  return {
    group,
    sunDir,
    R,
    update(t, { dark = 0 } = {}) {
      spin.rotation.y = 1.4 + t * 0.035
      surf.material.uniforms.drift.value = cloudMesh.material.uniforms.drift.value = t * 0.0012
      surf.material.uniforms.dark.value = cloudMesh.material.uniforms.dark.value = dark
      atmo.set(group, dark)
    }
  }
}

/** 大气辉光：视线到星球中心的最近距离 b > R 时按指数衰减（只在星球边缘一圈亮，背光那面暗） */
export function createHalo(THREE, R, Ra, color, sunDir, Hs, gain) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { center: { value: new THREE.Vector3() }, R: { value: R }, Hs: { value: Hs }, color: { value: color }, sunDir: { value: sunDir }, gain: { value: gain }, dark: { value: 0 } },
    vertexShader: `varying vec3 vP; void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform vec3 center; uniform float R; uniform float Hs; uniform vec3 color; uniform vec3 sunDir; uniform float gain; uniform float dark; varying vec3 vP;
      void main(){ vec3 rd = normalize(vP - cameraPosition); vec3 oc = center - cameraPosition; float tc = dot(oc, rd); vec3 cp = cameraPosition + rd * tc;
        float b = length(cp - center); float k = exp(-max(b - R, 0.) / Hs) * smoothstep(R * .985, R * 1.002, b);
        float lit = smoothstep(-.45, .35, dot(normalize(cp - center), normalize(sunDir)));
        gl_FragColor = vec4(color * k * lit * gain * (1. - dark), 1.); }`,
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(Ra, 96, 48), mat)
  const tmp = new THREE.Vector3()
  return {
    mesh,
    set(holder, dark = 0) {
      holder.updateMatrixWorld(true)
      holder.getWorldPosition(tmp)
      const s = holder.getWorldScale(new THREE.Vector3()).x
      mat.uniforms.center.value.copy(tmp)
      mat.uniforms.R.value = R * s
      mat.uniforms.Hs.value = Hs * s
      mat.uniforms.dark.value = dark
    }
  }
}

// ── 吃地球的星球 ─────────────────────────────────────────────────────

/**
 * 脸朝本地 +z。形变按方向算（经度 x = atan2(dx, dz)，纬度 y = asin(dy)）：
 *   两个眼窝（圆碗）+ 一张咧开的嘴（中线两头往上翘 = 笑），嘴里往里挖一个深腔（腔里压黑）、嘴唇一圈微微鼓起；
 *   上下两排尖牙沿嘴的上沿 / 下沿排开，牙尖朝嘴里。
 * open：0 = 嘴闭成一道笑纹，1 = 张到最大（能吞下一个地球）。
 */
const FACE = { eyeLon: 0.33, eyeLat: 0.3, eyeR: 0.19, eyeDepth: 0.2, mouthY: -0.17, halfW: 0.66, curve: 0.2, minH: 0.012, maxH: 0.5, depth: 0.72, lip: 0.03 }

function mouthShape(open) {
  const hh0 = FACE.minH + (FACE.maxH - FACE.minH) * open
  // 张大时嘴角往下拉一点（笑得不那么弯），嘴也更宽
  const halfW = FACE.halfW * (1 + open * 0.12)
  const curve = FACE.curve * (1 - open * 0.45)
  const yc = (x) => FACE.mouthY + curve * (x * x) / (halfW * halfW) - open * 0.05
  const hh = (x) => hh0 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / halfW, 2)), 0.65) + FACE.minH * 0.5
  return { hh0, halfW, curve, yc, hh }
}

export async function createEater(THREE, { R = 3.2 } = {}) {
  const map = await loadTex(THREE, TEX + 'planets/moon.jpg')
  const SEG_W = 360
  const SEG_H = 200
  const geo = new THREE.SphereGeometry(1, SEG_W, SEG_H)
  const base = geo.attributes.position.array.slice()
  const cav = new Float32Array(geo.attributes.position.count)
  geo.setAttribute('cav', new THREE.BufferAttribute(cav, 1))
  const sunDir = new THREE.Vector3(1, 0, 0)
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map },
      sunDir: { value: sunDir },
      shadeN: { value: new THREE.Vector3(1, 0, 0) },
      shadeD: { value: -1e6 },
      shadeW: { value: 1 },
      texel: { value: new THREE.Vector2(1 / 2048, 1 / 1024) }
    },
    vertexShader: `attribute float cav; varying vec3 vN; varying vec3 vP; varying vec2 vUv; varying float vCav; varying vec3 vLocal;
      void main(){ vUv = uv; vCav = cav; vLocal = position; vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 sunDir; uniform vec3 shadeN; uniform float shadeD; uniform float shadeW; uniform vec2 texel;
      varying vec3 vN; varying vec3 vP; varying vec2 vUv; varying float vCav; varying vec3 vLocal;
      float lum(vec3 c){ return dot(c, vec3(.299,.587,.114)); }
      void main(){
        vec3 albedo = texture2D(map, vUv).rgb;
        // 月面贴图本身带着陨石坑的明暗；法线只用几何的（屏幕空间求贴图梯度在远处会满屏噪点）
        vec3 N0 = normalize(vN);
        vec3 N = N0;
        vec3 L = normalize(sunDir); vec3 V = normalize(cameraPosition - vP);
        float ndl = max(dot(N, L), 0.); float ndv = max(dot(N0, V), 0.);
        // 月面：朗伯 + Lommel-Seeliger 混一点（边缘不那么暗，像真的月亮）
        float ls = ndl / (ndl + ndv + 1e-3);
        float diff = mix(ndl, ls * 1.6, .3);
        // 从黑暗里出来：太阳那一侧的「影子边界」扫过来
        float shade = smoothstep(shadeD - shadeW, shadeD + shadeW, dot(vP, normalize(shadeN)));
        vec3 base = pow(mix(albedo, vec3(lum(albedo)), .6), vec3(1.35)) * vec3(1.03, 1., .95);
        vec3 col = base * diff * 1.5 * shade;
        col += base * .006;
        // 嘴里 / 眼窝压黑
        // 逐像素按「陷进去多深」再压一次（腔壁的三角很长，只按顶点插值会出一条条灰纹）
        float cavF = max(vCav, smoothstep(.002, .025, 1. - length(vLocal)));
        col *= 1. - clamp(cavF, 0., 1.) * .99;
        // 背光边缘一点冷色轮廓（暗面才看得出球形）
        float rim = pow(1. - ndv, 4.) * (1. - ndl) * .05;
        col += vec3(.35, .45, .6) * rim * (1. - cavF);
        gl_FragColor = vec4(col, 1.);
      }`
  })
  const mesh = new THREE.Mesh(geo, mat)
  const group = new THREE.Group()
  const body = new THREE.Group()
  body.scale.setScalar(R)
  body.add(mesh)
  group.add(body)

  // 牙：一根锥子，实例化；颜色骨白偏灰，跟着同一个影子边界
  const toothGeo = new THREE.ConeGeometry(1, 1, 7, 1)
  toothGeo.translate(0, 0.5, 0)
  const toothMat = new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: sunDir }, shadeN: mat.uniforms.shadeN, shadeD: mat.uniforms.shadeD, shadeW: mat.uniforms.shadeW },
    vertexShader: `varying vec3 vN; varying vec3 vP; varying float vY;
      void main(){ vY = position.y; mat4 m = modelMatrix * instanceMatrix; vN = normalize(mat3(m) * normal); vec4 wp = m * vec4(position, 1.); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform vec3 sunDir; uniform vec3 shadeN; uniform float shadeD; uniform float shadeW; varying vec3 vN; varying vec3 vP; varying float vY;
      void main(){ vec3 N = normalize(vN); vec3 L = normalize(sunDir); float ndl = max(dot(N, L), 0.);
        float shade = smoothstep(shadeD - shadeW, shadeD + shadeW, dot(vP, normalize(shadeN)));
        vec3 c = vec3(.62, .6, .55) * (ndl * 1.6 + .03) * shade; c *= mix(.25, 1., smoothstep(0., .5, vY));
        gl_FragColor = vec4(c, 1.); }`
  })
  const NT = 26
  const NB = 22
  const teeth = new THREE.InstancedMesh(toothGeo, toothMat, NT + NB)
  teeth.frustumCulled = false
  body.add(teeth)
  const toothSize = Array.from({ length: NT + NB }, (_, i) => 0.75 + hash(i * 4.7 + 2) * 0.5)

  const dirOf = (x, y) => new THREE.Vector3(Math.sin(x) * Math.cos(y), Math.sin(y), Math.cos(x) * Math.cos(y))
  let lastKey = ''
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)

  function shape(open) {
    const key = open.toFixed(3)
    if (key === lastKey) return
    lastKey = key
    const M = mouthShape(open)
    const pos = geo.attributes.position.array
    const eyeA = dirOf(-FACE.eyeLon, FACE.eyeLat)
    const eyeB = dirOf(FACE.eyeLon, FACE.eyeLat)
    const v = new THREE.Vector3()
    const n = base.length / 3
    for (let i = 0; i < n; i++) {
      v.set(base[i * 3], base[i * 3 + 1], base[i * 3 + 2])
      let r = 1
      let c = 0
      // 眼窝（只算朝前那半球）
      if (v.z > 0.3) {
        for (const e of [eyeA, eyeB]) {
          const ang = Math.acos(clamp(v.dot(e), -1, 1))
          if (ang < FACE.eyeR * 1.35) {
            const k = 1 - Math.pow(ang / (FACE.eyeR * 1.35), 2)
            r -= FACE.eyeDepth * Math.pow(k, 1.6)
            c = Math.max(c, smooth((k - 0.22) / 0.42) * 0.97)
            // 眼眶一圈微微隆起
            r += 0.012 * Math.exp(-Math.pow((ang - FACE.eyeR * 1.25) / 0.05, 2))
          }
        }
        const x = Math.atan2(v.x, v.z)
        const y = Math.asin(clamp(v.y, -1, 1))
        if (Math.abs(x) < M.halfW * 1.25) {
          const hh = M.hh(x)
          const dy = (y - M.yc(x)) / hh
          const dx = x / M.halfW
          const qv = Math.pow(Math.pow(Math.abs(dy), 4) + Math.pow(Math.abs(dx), 6), 0.25)
          const inside = smooth((1.02 - qv) / 0.18)
          const deep = FACE.depth * (0.08 + 0.92 * c01(M.hh0 / 0.12)) * inside
          r -= deep
          r += FACE.lip * 0.6 * Math.exp(-Math.pow((qv - 1.08) / 0.09, 2)) * (0.4 + open * 0.6)
          // 嘴唇以里全黑（腔壁是拉长的细三角，被太阳照到会出一片条纹）
          c = Math.max(c, smooth((1.02 - qv) / 0.035))
        }
      }
      pos[i * 3] = v.x * r
      pos[i * 3 + 1] = v.y * r
      pos[i * 3 + 2] = v.z * r
      cav[i] = c
    }
    geo.attributes.position.needsUpdate = true
    geo.attributes.cav.needsUpdate = true
    geo.computeVertexNormals()
    // 牙：长在嘴唇里面一点，牙尖朝着嘴的中线（上下两排在中间对上），稍微往嘴里斜
    const Lmax = 0.075
    const place = (k, x, top) => {
      const hh = M.hh(x)
      const yc = M.yc(x)
      const b = dirOf(x, yc + (top ? 1 : -1) * hh * 0.97).multiplyScalar(0.982)
      const opp = dirOf(x, yc).multiplyScalar(0.95)
      const d = opp.clone().sub(b)
      const gap = d.length()
      d.normalize().addScaledVector(b.clone().normalize(), -0.35).normalize()
      const edge = 0.55 + 0.45 * Math.cos((x / M.halfW) * 1.35)
      const len = Math.min(Lmax * toothSize[k] * edge, gap * 0.5)
      q.setFromUnitVectors(up, d)
      const w = Math.max(0.006, len * 0.5)
      m4.compose(b, q, new THREE.Vector3(w, len, w))
      teeth.setMatrixAt(k, m4)
    }
    for (let i = 0; i < NT; i++) place(i, (((i + 0.5) / NT) * 2 - 1) * M.halfW * 0.9, true)
    for (let i = 0; i < NB; i++) place(NT + i, (((i + 0.5) / NB) * 2 - 1) * M.halfW * 0.84, false)
    teeth.instanceMatrix.needsUpdate = true
    teeth.visible = open > 0.05
  }
  shape(0)
  return {
    group,
    body,
    R,
    sunDir,
    /** 嘴里（本地坐标，按半径 1）：吞地球时地球往这里去 */
    mouthLocal(open, depth = 0.4) {
      const M = mouthShape(open)
      return dirOf(0, M.yc(0)).multiplyScalar(1 - depth)
    },
    setShadow(n, d, w) {
      mat.uniforms.shadeN.value.copy(n)
      mat.uniforms.shadeD.value = d
      mat.uniforms.shadeW.value = w
    },
    update(open) {
      shape(clamp(open, 0, 1))
    }
  }
}

// ── 新家园「9527 星」 ─────────────────────────────────────────────────

/**
 * 按「剪辑高手9527」的图标画一张星球贴图（等距圆柱，经度 0 = 正面）：
 *   深青色海洋上两块粉红到玫红渐变的三角形大陆（播放键劈成两半），中间一道发光的长峡谷（那把刀，带护手和刀环），
 *   两块大陆上各有一个巨大的地貌字「高」「手」，两极冰盖，夜面城市灯光沿峡谷两岸。
 */
function newPlanetTexture(THREE, W = 2048, Hh = 1024) {
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = Hh
  const g = cv.getContext('2d')
  // 经纬 → 像素（经度 -180..180，纬度 90..-90）
  const px = (lon) => ((lon + 180) / 360) * W
  const py = (lat) => ((90 - lat) / 180) * Hh
  const og = g.createLinearGradient(0, 0, 0, Hh)
  og.addColorStop(0, '#123a4c')
  og.addColorStop(0.5, '#0d4b63')
  og.addColorStop(1, '#0f3446')
  g.fillStyle = og
  g.fillRect(0, 0, W, Hh)
  // 海洋深浅
  for (let i = 0; i < 900; i++) {
    const x = hash(i * 1.3) * W
    const y = hash(i * 2.9) * Hh
    const r = 8 + hash(i * 7.1) * 60
    g.fillStyle = `rgba(${hash(i) > 0.5 ? '40,120,140' : '8,30,48'},${0.05 + hash(i * 3.7) * 0.07})`
    g.beginPath()
    g.ellipse(x, y, r * 2, r, 0, 0, TAU)
    g.fill()
  }
  // 一块大陆：多边形（经纬度），边缘加噪声
  const land = (pts, c0, c1, seed) => {
    const path = []
    for (let i = 0; i < pts.length; i++) {
      const [a0, b0] = pts[i]
      const [a1, b1] = pts[(i + 1) % pts.length]
      const n = 60
      for (let k = 0; k < n; k++) {
        const t = k / n
        const lon = lerp(a0, a1, t)
        const lat = lerp(b0, b1, t)
        const j = (hash(seed + i * 31 + k * 1.7) - 0.5) * 2.2 + Math.sin(t * 40 + seed) * 0.9
        // 法线方向抖一点（岸线）
        const dx = a1 - a0
        const dy = b1 - b0
        const l = Math.hypot(dx, dy) || 1
        path.push([px(lon + (-dy / l) * j), py(lat + (dx / l) * j)])
      }
    }
    const grd = g.createLinearGradient(px(pts[0][0]), py(pts[0][1]), px(pts[2][0]), py(pts[2][1]))
    grd.addColorStop(0, c0)
    grd.addColorStop(1, c1)
    // 浅滩
    g.save()
    g.beginPath()
    path.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.closePath()
    g.strokeStyle = 'rgba(90,190,200,.35)'
    g.lineWidth = 22
    g.stroke()
    g.fillStyle = grd
    g.fill()
    g.clip()
    // 地貌：山脉暗纹 + 高原亮斑
    for (let i = 0; i < 1400; i++) {
      const x = hash(seed + i * 1.91) * W
      const y = hash(seed + i * 3.17) * Hh
      const r = 2 + hash(seed + i * 5.3) * 18
      g.fillStyle = hash(seed + i) > 0.55 ? `rgba(255,220,225,${0.05 + hash(i) * 0.08})` : `rgba(90,10,35,${0.06 + hash(i * 2) * 0.1})`
      g.beginPath()
      g.ellipse(x, y, r * 1.6, r, hash(i * 9) * 3, 0, TAU)
      g.fill()
    }
    g.restore()
  }
  // 左边大三角（被刀劈掉右下角）、右边小三角
  land([[-62, 42], [-62, -40], [-12, -14], [6, 6], [-30, 28]], '#ff8aa2', '#e3335f', 11)
  land([[2, 18], [44, 0], [-6, -38]], '#f2506f', '#c81b45', 29)
  // 刀：一道发光峡谷从右上斜到左下（刀身）、护手、刀柄、刀环
  const sword = (lon0, lat0, lon1, lat1) => {
    g.save()
    g.lineCap = 'round'
    for (const [w, c] of [[16, 'rgba(255,120,150,.35)'], [8, 'rgba(255,190,205,.75)'], [3, 'rgba(255,245,248,1)']]) {
      g.strokeStyle = c
      g.lineWidth = w
      g.beginPath()
      g.moveTo(px(lon0), py(lat0))
      g.lineTo(px(lon1), py(lat1))
      g.stroke()
    }
    g.restore()
  }
  sword(22, 52, -24, -30)
  // 护手 + 刀柄 + 刀环
  g.save()
  g.translate(px(-24), py(-30))
  g.rotate(Math.atan2(py(-30) - py(52), px(-24) - px(22)))
  g.fillStyle = 'rgba(255,200,212,.95)'
  g.fillRect(-4, -22, 10, 44)
  g.fillStyle = 'rgba(214,40,80,.95)'
  g.fillRect(6, -8, 70, 16)
  g.strokeStyle = 'rgba(255,210,220,.95)'
  g.lineWidth = 5
  g.beginPath()
  g.arc(92, 0, 14, 0, TAU)
  g.stroke()
  g.restore()
  // 地貌字
  g.save()
  g.fillStyle = 'rgba(70,8,30,.62)'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 ${Math.round(Hh * 0.2)}px ${FONTS.serif}`
  g.fillText('高', px(-40), py(10))
  g.font = `900 ${Math.round(Hh * 0.15)}px ${FONTS.serif}`
  g.fillText('手', px(16), py(-6))
  g.restore()
  // 冰盖
  for (const [lat, dir] of [[90, 1], [-90, -1]]) {
    const gr = g.createLinearGradient(0, py(lat), 0, py(lat - dir * 18))
    gr.addColorStop(0, 'rgba(240,248,255,1)')
    gr.addColorStop(1, 'rgba(240,248,255,0)')
    g.fillStyle = gr
    g.fillRect(0, Math.min(py(lat), py(lat - dir * 18)), W, Math.abs(py(lat - dir * 18) - py(lat)))
  }
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  // 夜面灯光：沿峡谷两岸 + 大陆上的城市
  const cn = document.createElement('canvas')
  cn.width = W / 2
  cn.height = Hh / 2
  const n = cn.getContext('2d')
  n.fillStyle = '#000'
  n.fillRect(0, 0, cn.width, cn.height)
  const qx = (lon) => px(lon) / 2
  const qy = (lat) => py(lat) / 2
  for (let i = 0; i < 520; i++) {
    const t = hash(i * 1.37)
    const along = [lerp(22, -24, t), lerp(52, -30, t)]
    const off = (hash(i * 4.1) - 0.5) * 9
    const inLand = hash(i * 7.7) > 0.45
    const lon = inLand ? -55 + hash(i * 2.2) * 95 : along[0] + off
    const lat = inLand ? -34 + hash(i * 3.3) * 70 : along[1] + off * 0.6
    n.fillStyle = `rgba(255,${190 + Math.round(hash(i) * 50)},${150 + Math.round(hash(i * 5) * 60)},${0.4 + hash(i * 6) * 0.6})`
    n.beginPath()
    n.arc(qx(lon), qy(lat), 0.6 + hash(i * 8) * 1.6, 0, TAU)
    n.fill()
  }
  const night = new THREE.CanvasTexture(cn)
  night.colorSpace = THREE.SRGBColorSpace
  // 云：一层白色云絮（透明度）
  const cc = document.createElement('canvas')
  cc.width = W / 2
  cc.height = Hh / 2
  const k = cc.getContext('2d')
  k.fillStyle = '#000'
  k.fillRect(0, 0, cc.width, cc.height)
  for (let i = 0; i < 150; i++) {
    const x = hash(i * 3.1 + 7) * cc.width
    const y = (0.12 + hash(i * 1.9 + 3) * 0.76) * cc.height
    const r = 6 + hash(i * 5.7) * 34
    const gr = k.createRadialGradient(x, y, 0, x, y, r * 2)
    gr.addColorStop(0, `rgba(255,255,255,${0.1 + hash(i) * 0.22})`)
    gr.addColorStop(1, 'rgba(255,255,255,0)')
    k.fillStyle = gr
    k.beginPath()
    k.ellipse(x, y, r * 2.6, r, (hash(i * 2) - 0.5) * 0.6, 0, TAU)
    k.fill()
  }
  const clouds = new THREE.CanvasTexture(cc)
  return { tex, night, clouds }
}

export function createNewPlanet(THREE, { R = 1 } = {}) {
  const { tex, night, clouds } = newPlanetTexture(THREE)
  const sunDir = new THREE.Vector3(0.85, 0.3, 0.45).normalize()
  const group = new THREE.Group()
  const spin = new THREE.Group()
  group.add(spin)
  const surf = new THREE.Mesh(
    new THREE.SphereGeometry(R, 128, 64),
    new THREE.ShaderMaterial({
      uniforms: { day: { value: tex }, night: { value: night }, clouds: { value: clouds }, sunDir: { value: sunDir }, drift: { value: 0 } },
      vertexShader: EARTH_VS,
      fragmentShader: `uniform sampler2D day; uniform sampler2D night; uniform sampler2D clouds; uniform vec3 sunDir; uniform float drift;
        varying vec3 vN; varying vec3 vP; varying vec2 vUv;
        void main(){ vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vP); vec3 L = normalize(sunDir); float ndl = dot(N, L);
          vec3 a = texture2D(day, vUv).rgb; float cl = texture2D(clouds, vUv + vec2(drift, 0.)).r;
          vec3 col = a * max(ndl + .04, 0.) * 1.1 * (1. - cl * .35) + vec3(1.) * cl * max(ndl, 0.) * .55;
          float ocean = smoothstep(.0, .08, a.b - a.r);
          vec3 H = normalize(L + V); col += vec3(1., .9, .9) * pow(max(dot(N, H), 0.), 90.) * ocean * .5 * step(0., ndl);
          col += texture2D(night, vUv).rgb * (1. - smoothstep(-.1, .2, ndl)) * 2.2;
          float fr = pow(1. - max(dot(N, V), 0.), 3.); col += vec3(1., .45, .65) * fr * smoothstep(-.3, .5, ndl) * .6;
          gl_FragColor = vec4(col, 1.); }`
    })
  )
  spin.add(surf)
  const atmo = createHalo(THREE, R, R * 1.12, new THREE.Color(1.0, 0.42, 0.62), sunDir, 0.04 * R, 1.0)
  group.add(atmo.mesh)
  // 一圈细环（斜着，像那把刀的角度）
  const ringGeo = new THREE.RingGeometry(R * 1.45, R * 2.05, 220, 1)
  const ring = new THREE.Mesh(
    ringGeo,
    new THREE.ShaderMaterial({
      uniforms: { sunDir: { value: sunDir }, R0: { value: R * 1.45 }, R1: { value: R * 2.05 }, center: { value: new THREE.Vector3() }, Rp: { value: R } },
      vertexShader: `varying vec3 vP; varying vec3 vL; void main(){ vL = position; vec4 wp = modelMatrix * vec4(position, 1.); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 sunDir; uniform float R0; uniform float R1; uniform vec3 center; uniform float Rp; varying vec3 vP; varying vec3 vL;
        float h(float x){ return fract(sin(x * 91.7) * 43758.5); }
        void main(){ float r = length(vL.xy); float u = (r - R0) / (R1 - R0);
          float band = .45 + .55 * sin(u * 61.) * sin(u * 23. + 1.3); band *= smoothstep(0., .08, u) * smoothstep(1., .82, u);
          band *= .6 + .4 * h(floor(u * 140.));
          // 星球挡住太阳的那段环在影子里
          vec3 L = normalize(sunDir); vec3 oc = vP - center; float t = dot(oc, L); vec3 cl = oc - L * t; float sh = (t < 0. && length(cl) < Rp) ? .12 : 1.;
          vec3 c = mix(vec3(1., .55, .68), vec3(1., .92, .95), u) * band * .8 * sh;
          gl_FragColor = vec4(c, band * .85); }`,
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false
    })
  )
  ring.rotation.set(-Math.PI / 2 + 0.38, 0.0, -0.52)
  group.add(ring)
  return {
    group,
    update(t) {
      spin.rotation.y = -1.52 + t * 0.022
      surf.material.uniforms.drift.value = t * 0.002
      atmo.set(group)
      group.updateMatrixWorld(true)
      group.getWorldPosition(ring.material.uniforms.center.value)
    }
  }
}
