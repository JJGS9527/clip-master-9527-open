/**
 * 骰子人生 —— 老式显像管（CRT）的着色器：
 *   createCrtMaterial：电脑屏幕 / 胶片机观片窗用。桶形畸变、扫描线、荧光点阵、暗角、雪花、开机 / 关机动画、轻微 Ken Burns 推拉。
 *   createPowerPass：整个画面的「老电视关机」—— 画面先上下压成一条亮线，再左右缩成一个亮点，最后熄灭。
 *
 * 开机（on 0→1）：0–0.3 中间先亮出一条横线，0.3–0.75 横线往上下撑开成整屏（偏亮、发白），0.75–1 回到正常亮度。
 * 关机（off 0→1）：0–0.45 上下压扁到一条线（越压越亮），0.45–0.8 横线左右缩成一个点，0.8–1 点熄灭。
 */

/** 着色器里共用的一段：给 uv 和开关机进度，算出「这一点还亮不亮、要乘多少亮度」 */
const POWER_GLSL = /* glsl */ `
  // 关机：返回新的采样坐标（压扁）和亮度系数（w），屏幕外 w = 0
  vec3 powerOff(vec2 uv, float q) {
    if (q <= 0.0) return vec3(uv, 1.0);
    vec2 c = uv - 0.5;
    float sy = 1.0 - smoothstep(0.0, 0.45, q) * 0.992;
    float sx = 1.0 - smoothstep(0.45, 0.8, q) * 0.985;
    float fade = 1.0 - smoothstep(0.8, 1.0, q);
    vec2 s = c / vec2(sx, sy);
    float inside = step(abs(s.x), 0.5) * step(abs(s.y), 0.5);
    // 越压越亮（发白）；最后的亮点带一点光晕
    float boost = 1.0 + smoothstep(0.0, 0.45, q) * 2.2 + smoothstep(0.45, 0.8, q) * 2.0;
    float glow = smoothstep(0.45, 0.8, q) * exp(-dot(c * vec2(1.0, 1.6), c * vec2(1.0, 1.6)) * 900.0) * 3.0 * fade;
    return vec3(s + 0.5, inside * boost * fade + glow);
  }
  // 开机：返回亮度系数（越界 = 0）和发白量
  vec2 powerOn(vec2 uv, float p) {
    if (p >= 1.0) return vec2(1.0, 0.0);
    if (p <= 0.0) return vec2(0.0, 0.0);
    float cy = abs(uv.y - 0.5);
    float lineW = mix(0.0, 0.5, smoothstep(0.0, 0.3, p)) * (1.0 - step(0.3, p));
    float line = (1.0 - step(0.3, p)) * step(abs(uv.x - 0.5), lineW) * (1.0 - smoothstep(0.0, 0.004, cy));
    float open = smoothstep(0.3, 0.75, p) * 0.5;
    float body = step(0.3, p) * (1.0 - smoothstep(open - 0.004, open, cy));
    float white = (1.0 - smoothstep(0.45, 1.0, p));
    return vec2(max(line * 3.0, body), white);
  }
`

/**
 * 屏幕材质。uniforms：
 *   map / map2 + mix（两张图交叉，换镜头用）、ken（vec4：缩放、x 偏移、y 偏移、未用）
 *   sub（字幕贴图，透明底）、subA
 *   on（开机进度 0..1）、off（关机进度 0..1）、time、noise（雪花量 0..1）、bright（整体亮度）、curve（桶形畸变强度）
 *   lines（扫描线条数）、aspect（屏幕宽 / 高）
 */
export function createCrtMaterial(THREE, opts = {}) {
  const blank = new THREE.DataTexture(new Uint8Array([8, 10, 12, 255]), 1, 1)
  blank.needsUpdate = true
  const uniforms = {
    map: { value: opts.map || blank },
    map2: { value: blank },
    mixT: { value: 0 },
    ken: { value: new THREE.Vector4(1, 0, 0, 0) },
    ken2: { value: new THREE.Vector4(1, 0, 0, 0) },
    sub: { value: blank },
    subA: { value: 0 },
    on: { value: opts.on ?? 1 },
    off: { value: 0 },
    time: { value: 0 },
    noise: { value: 0 },
    bright: { value: opts.bright ?? 1.0 },
    curve: { value: opts.curve ?? 0.08 },
    lines: { value: opts.lines ?? 300 },
    aspect: { value: opts.aspect ?? 4 / 3 },
    tint: { value: new THREE.Color(opts.tint || '#ffffff') },
    film: { value: opts.film ? 1 : 0 },
    imgAspect: { value: 4 / 3 },
    imgAspect2: { value: 4 / 3 }
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform sampler2D map2; uniform float mixT; uniform vec4 ken; uniform vec4 ken2;
      uniform sampler2D sub; uniform float subA;
      uniform float on; uniform float off; uniform float time; uniform float noise; uniform float bright; uniform float curve;
      uniform float lines; uniform float aspect; uniform vec3 tint; uniform float film; uniform float imgAspect; uniform float imgAspect2;
      varying vec2 vUv;
      ${POWER_GLSL}
      float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      // 按屏幕比例把图「铺满」（cover），再按 ken 推拉
      vec3 imgA(sampler2D m, vec2 uv, vec4 k, float ia, float asp) {
        vec2 c = uv - 0.5;
        float r = ia / asp;
        if (r > 1.0) c.x /= r; else c.y *= r;
        c = c / k.x + k.yz;
        return texture2D(m, c + 0.5).rgb;
      }
      vec3 img(sampler2D m, vec2 uv, vec4 k, float ia) { return imgA(m, uv, k, ia, aspect); }
      void main() {
        vec2 uv = vUv;
        // 桶形畸变
        vec2 cc = uv - 0.5;
        float d2 = dot(cc * vec2(aspect, 1.0), cc * vec2(aspect, 1.0));
        uv = 0.5 + cc * (1.0 + curve * d2);
        // 屏幕外沿：圆角矩形 + 一个像素宽的柔边（硬切会在镜头一动时边缘和四角一跳一跳地闪）
        vec2 q = abs(uv - 0.5) - 0.5 + 0.04;
        float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.04;
        float aa = fwidth(dist) * 1.25 + 1e-5;
        float edge = 1.0 - smoothstep(-aa, aa, dist);
        vec3 pw = powerOff(uv, off);
        vec2 suv = clamp(pw.xy, 0.0, 1.0);
        vec3 col = mix(img(map, suv, ken, imgAspect), img(map2, suv, ken2, imgAspect2), mixT);
        // 字幕（屏幕坐标，不跟 Ken Burns 走）
        vec4 s = texture2D(sub, suv);
        col = mix(col, s.rgb, s.a * subA);
        // 胶片（观片窗）：窗里是一格 35mm 胶片 —— 两边黑色片基上一排齿孔（背光透亮），中间是画面；
        // 画面褪成暖黄的老胶片色、抬黑压对比、每格换的颗粒、灰尘、竖划痕、轻微闪烁、片门晃动（只晃胶片，窗框不动）
        if (film > 0.5) {
          float fr = floor(time * 24.0);
          vec2 f = suv + (vec2(h21(vec2(fr, 1.3)), h21(vec2(fr, 7.1))) - 0.5) * vec2(0.0016, 0.0032);
          float band = 0.085;
          vec2 iuv = vec2((f.x - band) / (1.0 - 2.0 * band), f.y);
          vec3 pic = imgA(map, clamp(iuv, 0.0, 1.0), ken, imgAspect, aspect * (1.0 - 2.0 * band));
          float lum = dot(pic, vec3(0.299, 0.587, 0.114));
          vec3 sep = vec3(lum) * vec3(1.18, 0.97, 0.72);
          pic = mix(pic, sep, 0.82);
          pic = (pic - 0.5) * 1.18 + 0.5 + 0.04;
          pic = mix(pic, pic * pic * (3.0 - 2.0 * pic), 0.35);
          float gr = h21(f * vec2(900.0, 700.0) + fr * 13.7) - 0.5;
          pic += gr * 0.2 * (1.1 - lum * 0.7);
          float dust = 0.0;
          for (int i = 0; i < 7; i++) {
            float fi = float(i);
            vec2 p = vec2(h21(vec2(fr * 0.131 + fi, 1.7)), h21(vec2(2.3, fr * 0.173 + fi * 1.3)));
            float rad = 0.0035 + 0.007 * h21(vec2(fi * 2.1, fr * 0.07));
            float on1 = step(0.55, h21(vec2(fr * 0.37, fi * 3.1)));
            dust += on1 * (1.0 - smoothstep(rad * 0.4, rad, distance(f * vec2(aspect, 1.0), p * vec2(aspect, 1.0))));
          }
          pic *= 1.0 - clamp(dust, 0.0, 1.0) * 0.75;
          float sx = band + (1.0 - 2.0 * band) * h21(vec2(floor(time * 8.0), 4.4));
          pic *= 1.0 - (1.0 - smoothstep(0.0, 0.0016, abs(f.x - sx))) * step(0.62, h21(vec2(floor(time * 8.0), 9.9))) * 0.45;
          pic *= 1.0 - 0.5 * smoothstep(0.3, 0.72, length((iuv - 0.5) * vec2(aspect * 0.8, 1.0)));
          // 片基 + 齿孔（一边 4 个，圆角方孔）
          float px = fwidth(f.x) * 1.5 + 1e-5;
          float inSide = smoothstep(band - px, band + px, abs(f.x - 0.5) * -1.0 + 0.5) ;
          float sideM = 1.0 - inSide;
          vec2 hc = vec2((abs(f.x - 0.5) - (0.5 - band * 0.5)) * aspect, (fract(f.y * 4.0 + 0.5) - 0.5) / 4.0);
          vec2 hq = abs(hc) - vec2(band * aspect * 0.2, 0.05) + 0.012;
          float hd = length(max(hq, 0.0)) + min(max(hq.x, hq.y), 0.0) - 0.012;
          float hole = 1.0 - smoothstep(-fwidth(hd), fwidth(hd), hd);
          vec3 base = vec3(0.06, 0.045, 0.03) + gr * 0.03;
          vec3 holeCol = vec3(1.05, 0.95, 0.78);
          // 画面和片基之间一道细黑线（画格边）
          float line = 1.0 - smoothstep(0.0, px * 1.5, abs(abs(f.x - 0.5) - (0.5 - band)) - 0.002);
          col = mix(pic * (1.0 - line * 0.85), mix(base, holeCol, hole), sideM);
          col *= 0.93 + 0.07 * sin(time * 47.0 + sin(time * 5.0) * 3.0);
        }        // 雪花
        float sn = h21(suv * vec2(640.0, 480.0) + fract(time * 61.0) * 100.0);
        col = mix(col, vec3(sn), noise);
        // 扫描线 + 荧光点阵：细到一个像素放不下就渐渐淡掉（不然镜头一动全是摩尔纹在闪）
        float fl = fwidth(suv.y * lines);
        float slAmp = 0.1 * (1.0 - smoothstep(0.16, 0.42, fl));
        float sl = 1.0 - slAmp + slAmp * sin(suv.y * lines * 6.28318);
        float pxf = vUv.x * lines * aspect * 3.0;
        float fm = 1.0 - smoothstep(0.3, 0.7, fwidth(pxf));
        float px = mod(floor(pxf), 3.0);
        vec3 mask = mix(vec3(1.0), 0.97 + 0.09 * vec3(px < 0.5 ? 1.0 : 0.0, abs(px - 1.0) < 0.5 ? 1.0 : 0.0, px > 1.5 ? 1.0 : 0.0), fm);
        col *= sl * mask;
        // 暗角
        float vg = smoothstep(0.85, 0.25, length(cc * vec2(1.0, 1.1)));
        col *= mix(0.62, 1.0, vg);
        // 开机
        vec2 po = powerOn(uv, on);
        col = mix(col, vec3(1.0), po.y * 0.6) * po.x;
        col *= pw.z * bright * tint * edge;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `
  })
  return { mat, uniforms }
}

/**
 * 整个画面的后期：把场景渲到 rt（带 MSAA），再画到屏幕；叠 UI 层（画布贴图）、关机效果、整体淡入淡出。
 *   const pass = createPowerPass(THREE, renderer, W, H)
 *   pass.render(scene, camera, { off, fade, ui })
 */
export function createPowerPass(THREE, renderer, W, H) {
  const rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, type: THREE.HalfFloatType })
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1)
  blank.needsUpdate = true
  const uniforms = { scene: { value: rt.texture }, ui: { value: blank }, uiA: { value: 0 }, off: { value: 0 }, fade: { value: 1 } }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D scene; uniform sampler2D ui; uniform float uiA; uniform float off; uniform float fade;
      varying vec2 vUv;
      ${POWER_GLSL}
      void main() {
        vec3 pw = powerOff(vUv, off);
        vec4 c = texture2D(scene, pw.xy);
        vec4 u = texture2D(ui, pw.xy);
        gl_FragColor = vec4(c.rgb, 1.0);
        #include <tonemapping_fragment>
        // UI 层在色调映射之后叠（颜色不被压），再一起做关机和淡入淡出
        vec3 col = mix(gl_FragColor.rgb, u.rgb, u.a * uiA);
        gl_FragColor = vec4(min(col * pw.z, vec3(4.0)) * fade, 1.0);
        #include <colorspace_fragment>
      }
    `
  })
  // UI 层是 sRGB 画布：先解码成线性再混（ShaderMaterial 不会自动转），这里在 JS 里把 ui 贴图设成 SRGBColorSpace，采样时 three 会解码
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
  quad.frustumCulled = false
  const scene2 = new THREE.Scene()
  scene2.add(quad)
  const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const render = (scene, camera, o = {}) => {
    renderer.setRenderTarget(rt)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    uniforms.off.value = o.off || 0
    uniforms.fade.value = o.fade ?? 1
    if (o.ui) {
      uniforms.ui.value = o.ui
      uniforms.uiA.value = o.uiA ?? 1
    } else uniforms.uiA.value = 0
    renderer.render(scene2, cam2)
  }
  return { render, rt, uniforms }
}
