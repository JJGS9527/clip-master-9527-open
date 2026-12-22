/**
 * 太空手机 —— 一部手机：钛金属边框、玻璃后盖（三摄凸台）、正面黑玻璃屏幕。
 * 本地坐标：x 短边、y 长边、z 屏幕法线（屏幕朝 +z）。尺寸见 PHONE（和 shared/spacePhone.ts 的 SP_PHONE 一致：屏幕 9:16，宽 SCREEN_W）。
 * 屏幕内容：screen.material 的 map（新闻）+ on（亮度）+ flash（闪一下）；landscape = 横着拿（内容的「上」是本地 -x）。
 */
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

/** 和 shared/spacePhone.ts 的 SP_PHONE 一致 */
export const PHONE = { sw: 0.5625, sh: 1.0, bezel: 0.026, depth: 0.072, radius: 0.07, screenRadius: 0.05 }

export function createPhone(THREE, { landscape = true, scale = 1, envMap = null } = {}) {
  const W = PHONE.sw + PHONE.bezel * 2
  const Hh = PHONE.sh + PHONE.bezel * 2
  const D = PHONE.depth
  const group = new THREE.Group()
  const inner = new THREE.Group()
  inner.scale.setScalar(scale)
  group.add(inner)
  const frameMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#9a968f'), metalness: 1, roughness: 0.3, envMap, envMapIntensity: 1.2 })
  // 机身：平面上大圆角（和真手机一样）+ 边上一圈小倒角，挤出来
  const bev = 0.014
  const bodyGeo = new THREE.ExtrudeGeometry(roundedShape(THREE, W - bev * 2, Hh - bev * 2, PHONE.radius - bev), { depth: D - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 5, curveSegments: 18 })
  bodyGeo.translate(0, 0, -(D - bev * 2) / 2)
  const body = new THREE.Mesh(bodyGeo, frameMat)
  inner.add(body)
  // 后盖玻璃（磨砂深色）
  const backMat = new THREE.MeshStandardMaterial({ color: new THREE.Color('#2b2f36'), metalness: 0.15, roughness: 0.42, envMap, envMapIntensity: 0.8, side: THREE.DoubleSide })
  const back = new THREE.Mesh(new THREE.ShapeGeometry(roundedShape(THREE, W - 0.02, Hh - 0.02, PHONE.radius - 0.01), 18), backMat)
  back.rotation.y = Math.PI
  back.position.z = -D / 2 - 0.0004
  inner.add(back)
  // 三摄凸台
  const bump = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.24, 0.018, 4, 0.05), new THREE.MeshStandardMaterial({ color: '#30343b', metalness: 0.3, roughness: 0.3, envMap }))
  bump.position.set(-W / 2 + 0.17, Hh / 2 - 0.17, -D / 2 - 0.009)
  inner.add(bump)
  const lensMat = new THREE.MeshStandardMaterial({ color: '#05070a', metalness: 0.6, roughness: 0.08, envMap, envMapIntensity: 1.6 })
  const ringMat = new THREE.MeshStandardMaterial({ color: '#9a978f', metalness: 1, roughness: 0.25, envMap })
  for (const [x, y] of [[-0.05, 0.05], [0.05, -0.0], [-0.05, -0.06]]) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.012, 32), ringMat)
    ring.rotation.x = Math.PI / 2
    ring.position.set(bump.position.x + x, bump.position.y + y, bump.position.z - 0.012)
    inner.add(ring)
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.014, 32), lensMat)
    lens.rotation.x = Math.PI / 2
    lens.position.copy(ring.position)
    lens.position.z -= 0.002
    inner.add(lens)
  }
  // 侧键
  const keyMat = frameMat
  for (const [y, h] of [[0.18, 0.12], [0.02, 0.12]]) {
    const k = new THREE.Mesh(new RoundedBoxGeometry(0.008, h, 0.026, 2, 0.003), keyMat)
    k.position.set(-W / 2 + 0.001, y, 0)
    inner.add(k)
  }
  const pk = new THREE.Mesh(new RoundedBoxGeometry(0.008, 0.18, 0.026, 2, 0.003), keyMat)
  pk.position.set(W / 2 - 0.001, 0.12, 0)
  inner.add(pk)
  // 正面：黑玻璃（整面）+ 屏幕
  const glass = new THREE.Mesh(
    new THREE.ShapeGeometry(roundedShape(THREE, W - 0.026, Hh - 0.026, PHONE.radius - 0.013), 18),
    new THREE.MeshStandardMaterial({ color: '#020304', metalness: 0.0, roughness: 0.06, envMap, envMapIntensity: 1.2 })
  )
  glass.position.z = D / 2 + 0.0004
  inner.add(glass)
  const screenGeo = roundedPlane(THREE, PHONE.sw, PHONE.sh, PHONE.screenRadius, 10)
  const screenMat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: null },
      hasMap: { value: 0 },
      on: { value: 0 },
      flash: { value: 0 },
      landscape: { value: landscape ? 1 : 0 },
      sunDir: { value: new THREE.Vector3(1, 0, 0) },
      time: { value: 0 }
    },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vP; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position,1.); vP = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform sampler2D map; uniform float hasMap; uniform float on; uniform float flash; uniform float landscape; uniform vec3 sunDir; uniform float time;
      varying vec2 vUv; varying vec3 vN; varying vec3 vP;
      void main(){
        // 横着拿：内容的右 = 本地 +y，上 = 本地 -x
        vec2 cuv = landscape > .5 ? vec2(vUv.y, 1. - vUv.x) : vUv;
        vec3 c = hasMap > .5 ? texture2D(map, cuv).rgb : vec3(0.);
        c *= on;
        c += vec3(.92, .96, 1.) * flash;
        // 玻璃上的反光：太阳在屏幕上的一道高光（很淡）
        vec3 N = normalize(vN); vec3 V = normalize(cameraPosition - vP); vec3 R = reflect(-V, N);
        float spec = pow(max(dot(R, normalize(sunDir)), 0.), 220.) * 1.4;
        float sheen = pow(1. - max(dot(N, V), 0.), 5.) * .06;
        c += vec3(1., .97, .92) * spec + vec3(.5, .6, .75) * sheen;
        // 黑屏也不是纯黑（玻璃下面的面板）
        c += vec3(.004, .005, .007);
        gl_FragColor = vec4(c, 1.);
      }`
  })
  const screen = new THREE.Mesh(screenGeo, screenMat)
  screen.position.z = D / 2 + 0.0012
  inner.add(screen)
  // 听筒 / 前摄小孔
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.012, 24), new THREE.MeshBasicMaterial({ color: '#000000' }))
  hole.position.set(0, Hh / 2 - PHONE.bezel - 0.03, D / 2 + 0.0016)
  inner.add(hole)
  return { group, screen, screenMat, size: { W: W * scale, H: Hh * scale, D: D * scale } }
}

function roundedShape(THREE, w, h, r) {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
  s.lineTo(x + w, y + h - r)
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false)
  s.lineTo(x + r, y + h)
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false)
  s.lineTo(x, y + r)
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
  return s
}
/** 圆角矩形平面（uv 0..1 铺满外接矩形） */
function roundedPlane(THREE, w, h, r, seg) {
  const s = new THREE.Shape()
  const x = -w / 2
  const y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  const g = new THREE.ShapeGeometry(s, seg)
  const pos = g.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - x) / w
    uv[i * 2 + 1] = (pos.getY(i) - y) / h
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  return g
}
