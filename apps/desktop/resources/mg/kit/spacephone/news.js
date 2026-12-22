/**
 * 太空手机 —— 手机屏幕上的新闻：一个小场景（星空 + 新家园「9527 星」慢慢转）渲进一张图，
 * 上面叠一层画布 UI（台标、LIVE、星历、标题条、跟着配音走的字幕、底部滚动条、深空中继的信号格、偶尔的信号干扰），
 * 合成进 rtScreen（线性颜色），手机屏幕直接贴它。
 *   landscape：内容是横的（1280×720），否则竖的（720×1280）
 *   headline：标题条；channel：台名；subs：[{ t0, t1, text }]（相对新闻开始的秒）；ticker：滚动条的字
 */
import { TAU, clamp, c01, smooth, hash, FONTS } from '../dicelife/common.js'
import { createNewPlanet, createSky } from './planets.js'

export function createNews(THREE, renderer, { landscape = true, headline = '', channel = '9527 星际新闻', subs = [], ticker = '', stardate = '', starsTex = null } = {}) {
  const CW = landscape ? 1280 : 720
  const CH = landscape ? 720 : 1280
  // 新闻里的星球场景
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#000000')
  const cam = new THREE.PerspectiveCamera(landscape ? 26 : 38, CW / CH, 0.05, 6000)
  if (starsTex) scene.add(createSky(THREE, starsTex, { seed: 9 }).group)
  const planet = createNewPlanet(THREE, { R: 1 })
  scene.add(planet.group)
  const rtPlanet = new THREE.WebGLRenderTarget(CW, CH, { type: THREE.HalfFloatType, samples: 4 })
  // UI 画布
  const cv = document.createElement('canvas')
  cv.width = CW
  cv.height = CH
  const g = cv.getContext('2d')
  const ui = new THREE.CanvasTexture(cv)
  ui.colorSpace = THREE.SRGBColorSpace
  // 合成
  const rtScreen = new THREE.WebGLRenderTarget(CW, CH, { type: THREE.HalfFloatType })
  const cmat = new THREE.ShaderMaterial({
    uniforms: { planet: { value: rtPlanet.texture }, ui: { value: ui }, time: { value: 0 }, glitch: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: `uniform sampler2D planet; uniform sampler2D ui; uniform float time; uniform float glitch; varying vec2 vUv;
      float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec2 uv = vUv;
        // 深空中继的信号干扰：横条错位 + 雪花
        float band = step(.985 - glitch * .25, h1(vec2(floor(uv.y * 48.), floor(time * 12.))));
        uv.x += band * (h1(vec2(floor(time * 12.), floor(uv.y * 48.))) - .5) * .06 * (glitch + .2);
        vec3 p = texture2D(planet, uv).rgb;
        vec4 u = texture2D(ui, uv);
        vec3 c = mix(p, u.rgb, u.a);
        float snow = h1(uv * vec2(640., 360.) + time * 61.) * (glitch * .35 + band * .25);
        c += snow * .5;
        // 扫描线（很淡）
        c *= .94 + .06 * sin(vUv.y * 900.);
        gl_FragColor = vec4(c, 1.);
      }`,
    depthTest: false,
    depthWrite: false
  })
  const cScene = new THREE.Scene()
  const cQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cmat)
  cQuad.frustumCulled = false
  cScene.add(cQuad)
  const cCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const sans = FONTS.sans
  const tickerText = (ticker || subs.map((s) => s.text).join('　')).replace(/\s+/g, ' ')
  const U = Math.min(CW, CH) / 720

  const rr = (x, y, w, h, r) => {
    g.beginPath()
    g.moveTo(x + r, y)
    g.arcTo(x + w, y, x + w, y + h, r)
    g.arcTo(x + w, y + h, x, y + h, r)
    g.arcTo(x, y + h, x, y, r)
    g.arcTo(x, y, x + w, y, r)
    g.closePath()
  }
  const fit = (text, maxW, size, weight = 800) => {
    let s = size
    g.font = `${weight} ${s}px ${sans}`
    while (s > 10 && g.measureText(text).width > maxW) {
      s -= 1
      g.font = `${weight} ${s}px ${sans}`
    }
    return s
  }

  function drawUI(t) {
    g.clearRect(0, 0, CW, CH)
    const inA = smooth((t - 0.15) / 0.5)
    // 台标
    g.save()
    g.globalAlpha = inA
    const lx = 28 * U
    const ly = 26 * U
    rr(lx, ly, 96 * U, 56 * U, 8 * U)
    const lg = g.createLinearGradient(lx, ly, lx + 96 * U, ly + 56 * U)
    lg.addColorStop(0, '#ff6b8a')
    lg.addColorStop(1, '#d81e4f')
    g.fillStyle = lg
    g.fill()
    g.fillStyle = '#fff'
    g.font = `900 ${30 * U}px ${sans}`
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.fillText('9527', lx + 48 * U, ly + 29 * U)
    g.textAlign = 'left'
    g.font = `800 ${21 * U}px ${sans}`
    g.fillStyle = 'rgba(255,255,255,.95)'
    g.fillText(channel, lx + 108 * U, ly + 19 * U)
    g.font = `600 ${12 * U}px ${sans}`
    g.fillStyle = 'rgba(200,220,255,.75)'
    g.fillText('STELLAR NEWS · 深空中继', lx + 108 * U, ly + 42 * U)
    // LIVE + 星历
    const live = 0.6 + 0.4 * Math.sin(t * 5)
    const rx = CW - 28 * U
    g.textAlign = 'right'
    g.font = `800 ${16 * U}px ${sans}`
    const lw = g.measureText('LIVE 直播').width + 34 * U
    rr(rx - lw, ly + 2 * U, lw, 30 * U, 15 * U)
    g.fillStyle = 'rgba(214,22,52,.92)'
    g.fill()
    g.fillStyle = `rgba(255,255,255,${live})`
    g.beginPath()
    g.arc(rx - lw + 15 * U, ly + 17 * U, 5 * U, 0, TAU)
    g.fill()
    g.fillStyle = '#fff'
    g.fillText('LIVE 直播', rx - 12 * U, ly + 18 * U)
    g.font = `600 ${13 * U}px ${sans}`
    g.fillStyle = 'rgba(220,230,255,.85)'
    g.fillText(stardate, rx, ly + 48 * U)
    // 信号格
    for (let i = 0; i < 4; i++) {
      const on = i < 3 || Math.sin(t * 3.1) > 0
      g.fillStyle = on ? 'rgba(120,255,190,.9)' : 'rgba(255,255,255,.25)'
      const bh = (6 + i * 4) * U
      g.fillRect(rx - 150 * U + i * 8 * U, ly + 54 * U - bh, 5 * U, bh)
    }
    g.restore()
    // 星球名牌（引线指向星球）
    const na = smooth((t - 1.2) / 0.6)
    if (na > 0) {
      g.save()
      g.globalAlpha = na
      const px0 = landscape ? CW * 0.43 : CW * 0.7
      const py0 = landscape ? CH * 0.3 : CH * 0.24
      g.strokeStyle = 'rgba(255,255,255,.8)'
      g.lineWidth = 1.5 * U
      g.beginPath()
      g.moveTo(px0, py0)
      g.lineTo(px0 + 40 * U, py0 - 30 * U)
      g.lineTo(px0 + 40 * U + 150 * U * na, py0 - 30 * U)
      g.stroke()
      g.textAlign = 'left'
      g.textBaseline = 'alphabetic'
      g.font = `800 ${20 * U}px ${sans}`
      g.fillStyle = '#fff'
      g.fillText('9527 星', px0 + 46 * U, py0 - 38 * U)
      g.font = `600 ${12 * U}px ${sans}`
      g.fillStyle = 'rgba(255,190,205,.95)'
      g.fillText('人类新家园 · NEW HOME', px0 + 46 * U, py0 - 14 * U)
      g.restore()
    }
    // 标题条
    const ha = smooth((t - 0.6) / 0.45)
    const barY = landscape ? CH - 170 * U : CH - 300 * U
    if (ha > 0) {
      g.save()
      const bw = (CW - 56 * U) * ha
      g.fillStyle = 'rgba(214,22,52,.96)'
      rr(28 * U, barY, Math.min(84 * U, bw), 52 * U, 4 * U)
      g.fill()
      g.fillStyle = '#fff'
      g.font = `900 ${22 * U}px ${sans}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      if (bw > 60 * U) g.fillText('快讯', 70 * U, barY + 27 * U)
      if (bw > 90 * U) {
        g.fillStyle = 'rgba(250,250,252,.97)'
        g.fillRect(112 * U, barY, bw - 84 * U, 52 * U)
        g.save()
        g.beginPath()
        g.rect(112 * U, barY, bw - 84 * U, 52 * U)
        g.clip()
        g.fillStyle = '#121620'
        g.textAlign = 'left'
        const s = fit(headline, CW - 180 * U, 26 * U, 900)
        g.font = `900 ${s}px ${sans}`
        g.fillText(headline, 128 * U, barY + 27 * U)
        g.restore()
      }
      g.restore()
    }
    // 字幕（跟配音）
    const cur = subs.find((s) => t >= s.t0 && t < s.t1 + 0.15)
    if (cur) {
      const ca = c01((t - cur.t0) / 0.12) * c01((cur.t1 + 0.15 - t) / 0.12)
      g.save()
      g.globalAlpha = ca
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const s = fit(cur.text, CW - 90 * U, 24 * U, 700)
      g.font = `700 ${s}px ${sans}`
      const tw = g.measureText(cur.text).width
      const cy = barY + 84 * U
      rr(CW / 2 - tw / 2 - 14 * U, cy - 20 * U, tw + 28 * U, 40 * U, 6 * U)
      g.fillStyle = 'rgba(6,10,18,.72)'
      g.fill()
      g.fillStyle = '#fff'
      g.fillText(cur.text, CW / 2, cy + 1 * U)
      g.restore()
    }
    // 滚动条
    if (tickerText) {
      const ty = CH - 44 * U
      g.save()
      g.globalAlpha = inA
      g.fillStyle = 'rgba(8,14,28,.88)'
      g.fillRect(0, ty, CW, 44 * U)
      g.fillStyle = 'rgba(214,22,52,.96)'
      g.fillRect(0, ty, 96 * U, 44 * U)
      g.fillStyle = '#fff'
      g.font = `900 ${17 * U}px ${sans}`
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('星际快讯', 48 * U, ty + 22 * U)
      g.beginPath()
      g.rect(100 * U, ty, CW - 100 * U, 44 * U)
      g.clip()
      g.textAlign = 'left'
      g.font = `600 ${17 * U}px ${sans}`
      const line = `${tickerText}　◆　`
      const w = g.measureText(line).width
      let x = CW - ((t * 90 * U) % w) - w * 0.2
      g.fillStyle = 'rgba(235,240,255,.95)'
      for (let k = 0; k < 4; k++) {
        g.fillText(line, x, ty + 23 * U)
        x += w
      }
      g.restore()
    }
    ui.needsUpdate = true
  }

  return {
    texture: rtScreen.texture,
    /** t：新闻开始后的秒（< 0 = 还没开始） */
    update(t) {
      if (t < -0.5) return
      // 星球：画面偏左（横）/ 偏上（竖），慢慢转，镜头慢慢推
      const k = Math.max(0, t)
      planet.update(k)
      const d = (landscape ? 5.6 : 7.0) - k * 0.04
      cam.position.set(landscape ? 1.25 : 0.0, landscape ? 0.2 : -0.75, d)
      cam.lookAt(landscape ? 1.25 : 0.0, landscape ? 0.12 : -0.75, 0)
      planet.group.position.set(landscape ? 0.0 : 0.0, 0, 0)
      planet.group.rotation.z = 0.12
      renderer.setRenderTarget(rtPlanet)
      renderer.setClearColor(0x000000, 1)
      renderer.clear(true, true, true)
      renderer.render(scene, cam)
      drawUI(k)
      // 信号干扰：开头和偶尔几下
      const glitch = Math.max(c01(1 - k / 0.7), hash(Math.floor(k * 3) + 0.37) > 0.93 ? 0.6 : 0)
      cmat.uniforms.time.value = k
      cmat.uniforms.glitch.value = glitch
      renderer.setRenderTarget(rtScreen)
      renderer.render(cScene, cCam)
      renderer.setRenderTarget(null)
    }
  }
}
