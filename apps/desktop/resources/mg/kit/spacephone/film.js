/**
 * 太空手机 —— 出图：场景先渲进一张 HalfFloat 线性图，再过一遍「70 年代科幻胶片」：
 *   胶片曲线（高光柔和滚落）、高光边缘一圈暖色晕（halation）、黑位抬起一点（褪色）、饱和度降一点、暗部偏青绿 / 亮部偏暖、
 *   随亮度变化的颗粒、轻微片门晃动、偶尔一两颗灰尘、暗角；最后 fade 整体压黑（淡出）。
 * strength 0–1：整体强度（默认 0.5，「淡一点」）。和 shared/spacePhone.ts 的 SP_FILM（正片那层用的效果参数）配套。
 */
export function createFilm(THREE, renderer, W, H, { strength = 0.5 } = {}) {
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: true, samples: 4 })
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: rt.texture },
      res: { value: new THREE.Vector2(W, H) },
      time: { value: 0 },
      frame: { value: 0 },
      k: { value: strength },
      exposure: { value: 1 },
      fade: { value: 0 },
      flash: { value: 0 }
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float time; uniform float frame; uniform float k; uniform float exposure; uniform float fade; uniform float flash;
      varying vec2 vUv;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      vec3 filmic(vec3 x){ x *= exposure; vec3 a = x * (2.51 * x + .03); vec3 b = x * (2.43 * x + .59) + .14; return clamp(a / b, 0., 1.); }
      vec3 toSrgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
      void main(){
        // 片门晃动（很轻）
        vec2 weave = vec2(sin(time * 7.3) * .5 + sin(time * 13.1) * .3, sin(time * 5.7 + 1.) * .4) * .00045 * k;
        vec2 uv = vUv + weave;
        vec3 c = texture2D(tDiffuse, uv).rgb;
        // halation：亮的地方周围一圈暖色
        vec3 glow = vec3(0.);
        vec2 px = 1. / res;
        for (int i = 0; i < 12; i++) {
          float a = float(i) * 0.5235988;
          vec2 o = vec2(cos(a), sin(a));
          vec3 s1 = texture2D(tDiffuse, uv + o * px * 3.5).rgb;
          vec3 s2 = texture2D(tDiffuse, uv + o * px * 9.).rgb;
          glow += max(s1 - .9, 0.) * .6 + max(s2 - 1.1, 0.) * .4;
        }
        glow /= 12.;
        c += glow * vec3(1., .42, .2) * (1.6 * k + .25);
        c = filmic(c);
        c = toSrgb(c);
        // 调色：饱和度降一点，暗部偏青绿、亮部偏暖，黑位抬起、白位压一点
        float l = dot(c, vec3(.299, .587, .114));
        c = mix(c, vec3(l), .22 * k);
        vec3 sh = vec3(.93, 1.0, .985);
        vec3 hi = vec3(1.04, 1.0, .9);
        c *= mix(mix(vec3(1.), sh, k), mix(vec3(1.), hi, k), smoothstep(.15, .85, l));
        c = mix(vec3(.045, .042, .05) * k * 1.4, vec3(1. - .05 * k), c);
        // 暗角
        vec2 q = vUv - .5;
        q.x *= res.x / res.y;
        c *= 1. - smoothstep(.45, 1.15, length(q)) * .55 * k;
        // 颗粒：中间调最多
        float g = h1(vUv * res + vec2(frame * 13.7, frame * 7.1)) + h1(vUv * res * .5 + frame * 3.3) - 1.;
        c += g * (.055 + .03 * (1. - abs(l * 2. - 1.))) * k;
        // 灰尘：每帧最多一两颗（确定的随机）
        for (int i = 0; i < 2; i++) {
          float f = frame + float(i) * 17.;
          if (h1(vec2(f, 3.1)) < .12 * k) {
            vec2 p = vec2(h1(vec2(f, 5.7)), h1(vec2(f, 9.3)));
            vec2 d = (vUv - p) * res / res.y;
            float r = (.0012 + h1(vec2(f, 1.9)) * .002);
            float dust = smoothstep(r, r * .3, length(d * vec2(1., .6 + h1(vec2(f, 2.2)))));
            c = mix(c, h1(vec2(f, 7.7)) > .5 ? vec3(.92) : vec3(.05), dust * .65);
          }
        }
        c += flash;
        c *= 1. - fade;
        gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
      }`,
    depthTest: false,
    depthWrite: false
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
  quad.frustumCulled = false
  const qScene = new THREE.Scene()
  qScene.add(quad)
  const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  return {
    rt,
    uniforms: mat.uniforms,
    /** passes：[[scene, camera], …] 依次渲（第二个起只清深度，叠在前面上面） */
    render(passes, { time, frame, fade = 0, flash = 0, exposure = 1 }) {
      renderer.setRenderTarget(rt)
      renderer.setClearColor(0x000000, 1)
      renderer.clear(true, true, true)
      passes.forEach(([s, c], i) => {
        if (i > 0) renderer.clearDepth()
        renderer.render(s, c)
      })
      renderer.setRenderTarget(null)
      mat.uniforms.time.value = time
      mat.uniforms.frame.value = frame
      mat.uniforms.fade.value = fade
      mat.uniforms.flash.value = flash
      mat.uniforms.exposure.value = exposure
      renderer.render(qScene, qCam)
    }
  }
}
