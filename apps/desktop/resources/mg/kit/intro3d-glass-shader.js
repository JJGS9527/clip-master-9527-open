/**
 * intro3d-glass-shader.js —— 玻璃球组（intro3d-glass.js）的着色器：实心玻璃球逐像素算真光路的折射。
 *
 * 场景（折射里看到的和直接看到的是同一套光照）：
 * - 没有墙。背景是黑的；地面可选（y = uFloorY，只有聚光灯照到的那一圈是亮的，往外自然黑下去，看不到地平线和边）；
 * - 一盏聚光灯（uSpotPos 朝 uSpotDir，内外锥角）：只照亮中间；
 * - 看不见的摄影棚灯箱（两侧竖条 + 顶上一块 + 镜头后面一块）：直接看是黑的，只在玻璃的反射 / 折射里出现 —— 黑背景上的玻璃球靠它们勾出轮廓；
 * - 中间那层：抠出来的人（受聚光灯照）/ 一块片段面板（自发光，圆角）。
 * 一颗实心球 = 球心 vC、半径 vR：进球面折一次、出球面折一次（球心对称，不会全反射），红绿蓝三种折射率各算一遍（一点色散），表面按菲涅尔反射。
 * 球上的素材遮罩（mask）：在「镜头 → 球心」垂直的那个平面上取一个圆（羽化边），圆心永远正对镜头；圆里是素材（中间稍微放大，像隔着玻璃看），
 * 圆外是真折射，最上面再盖一层反射和高光。mosaic = 圆里是整幅画面在这个位置的那一块（一堆球拼成一张）。
 * local = 这颗球只折射它自己身后的一块素材板（倒着的一整张）。
 *
 * 折射着色器里不用循环（D3D 编译器会把带采样的循环展开好几遍，一个着色器编译几十秒）；每条光线打到什么只算一次（不然内联出来太大，D3D 直接链接失败）。
 */
import * as THREE from 'three'

export const MAX_SHADOWS = 48

/** 全部材质共用的场景参数（同一个对象：改一处，所有球、地面、人下一帧一起变） */
export function makeSceneUniforms(blank) {
  const v4 = () => new THREE.Vector4(1, 1, 0, 0)
  const arr = () => {
    const a = []
    for (let i = 0; i < MAX_SHADOWS; i += 1) a.push(new THREE.Vector4(0, 0, 1, 0))
    return a
  }
  return {
    uFloorOn: { value: 0 },
    uFloorY: { value: -1.2 },
    uAlbedo: { value: new THREE.Color(0.5, 0.5, 0.52) },
    uAmbient: { value: 0.0015 },
    uSpotPos: { value: new THREE.Vector3(0, 3.45, 2) },
    uSpotDir: { value: new THREE.Vector3(0, -0.92, -0.39).normalize() },
    uSpotAim: { value: new THREE.Vector3(0, -1.2, 0) },
    uSpotCosIn: { value: Math.cos((5 * Math.PI) / 180) },
    uSpotCosOut: { value: Math.cos((24 * Math.PI) / 180) },
    uSpotCol: { value: new THREE.Color(1, 0.97, 0.92) },
    uSpotGain: { value: 1.05 },
    uEnvCol: { value: new THREE.Color(1, 0.98, 0.95) },
    uEnvGain: { value: 1 },
    uChrome: { value: new THREE.Color(0.9, 0.91, 0.93) },
    uShadows: { value: arr() },
    uShadowN: { value: 0 },
    uCaust: { value: arr() },
    uCaustN: { value: 0 },
    uPOn: { value: 0 },
    uPTex: { value: blank },
    uPCover: { value: v4() },
    uPRect: { value: new THREE.Vector4(0, 0, 0.5, 1) },
    uPZ: { value: 0 },
    uPMode: { value: 0 },
    uPAlpha: { value: 1 },
    uPDark: { value: 0.12 },
    uRes: { value: new THREE.Vector2(1920, 1080) }
  }
}

const COMMON = /* glsl */ `
uniform float uFloorOn;
uniform float uFloorY;
uniform vec3 uAlbedo;
uniform float uAmbient;
uniform vec3 uSpotPos;
uniform vec3 uSpotDir;
uniform vec3 uSpotAim;
uniform float uSpotCosIn;
uniform float uSpotCosOut;
uniform vec3 uSpotCol;
uniform float uSpotGain;
uniform vec3 uEnvCol;
uniform float uEnvGain;
uniform vec3 uChrome;
uniform float uPOn;
uniform sampler2D uPTex;
uniform vec4 uPCover;
uniform vec4 uPRect;
uniform float uPZ;
uniform float uPMode;
uniform float uPAlpha;
uniform float uPDark;
uniform vec2 uRes;

// 折射里采样用显式 LOD（带隐式导数的采样在分支里会让 D3D 编译器展开、编译很慢）
vec4 tex(sampler2D t, vec2 uv) {
#ifdef GLASS_TRACE
  return textureLod(t, uv, 0.6);
#else
  return texture2D(t, uv);
#endif
}

/** 在不在聚光灯的光锥里（0..1，不算距离） */
float spotCone(vec3 p) {
  float c = smoothstep(uSpotCosOut, uSpotCosIn, dot(normalize(p - uSpotPos), uSpotDir));
  return c * c;
}
/** 聚光灯照度：锥角内亮、往外软软地黑下去，按距离平方衰减（地面光池中心大约 1） */
float spotE(vec3 p, vec3 n) {
  vec3 v = p - uSpotPos;
  float d = length(v);
  vec3 l = v / d;
  float cone = smoothstep(uSpotCosOut, uSpotCosIn, dot(l, uSpotDir));
  return uSpotGain * cone * cone * max(0.0, dot(n, -l)) * 17.0 / (d * d);
}
/** 一块柔光箱（方位角 / 仰角平面上的一个软边矩形） */
float softBox(vec2 p, vec2 c, vec2 h, float f) {
  vec2 q = abs(p - c) - h;
  return 1.0 - smoothstep(0.0, f, max(q.x, q.y));
}
/** 看不见的摄影棚：直接看是黑的，只在玻璃的反射 / 折射里出现（两侧偏后的竖条、顶上一块、镜头后面一块大的） */
vec3 envLight(vec3 d) {
  float az = atan(d.x, -d.z);
  float el = asin(clamp(d.y, -1.0, 1.0));
  vec2 p = vec2(az, el);
  float k = 0.0;
  // 两侧偏后的竖条（球边上那两道亮弧）
  k += 1.7 * softBox(p, vec2(1.15, 0.1), vec2(0.13, 0.62), 0.14);
  k += 1.3 * softBox(p, vec2(-1.15, 0.1), vec2(0.13, 0.62), 0.14);
  // 顶上一块（球顶的高光、球底折射出来的亮块）
  k += 1.0 * softBox(p, vec2(0.0, 1.1), vec2(0.8, 0.24), 0.2);
  // 正后方很淡的一点光（球中间不至于死黑，但还是透的、深的）
  k += 0.035 * softBox(p, vec2(0.0, 0.05), vec2(0.8, 0.45), 0.6);
  // 镜头后面一块大的（正面的反射）
  float azb = 3.14159265 - abs(az);
  k += 0.6 * softBox(vec2(azb, el), vec2(0.0, 0.4), vec2(0.6, 0.32), 0.3);
  // 下面一点地面的余光
  k += 0.035 * smoothstep(0.0, -0.45, d.y);
  return uEnvCol * uEnvGain * k;
}
/** 地面（只有光池那一圈亮，远处再保险压黑） */
vec3 floorColor(vec3 p) {
  float far = 1.0 - smoothstep(3.5, 9.0, length(p.xz - uSpotAim.xz));
  return uAlbedo * (uSpotCol * spotE(p, vec3(0.0, 1.0, 0.0)) + uAmbient) * far;
}
/** 抠出来的人受聚光灯照（光锥外面暗下去）；片段面板是自发光的 */
float personLight(vec3 p) { return uPMode > 0.5 ? 1.0 : mix(uPDark, 1.0, spotCone(p)); }
/** 人像贴着原画框的左右 / 上边（被原画面裁掉的手臂、肩膀）羽化掉；片段面板是圆角 */
float midEdge(vec2 uv) {
  if (uPMode > 0.5) {
    vec2 hs = uPRect.zw;
    vec2 q = abs(uv - 0.5) * 2.0 * hs - (hs - vec2(0.035));
    float dd = length(max(q, 0.0)) - 0.035;
    return 1.0 - smoothstep(-0.006, 0.0, dd);
  }
  return smoothstep(0.0, 0.05, uv.x) * smoothstep(0.0, 0.05, 1.0 - uv.x) * smoothstep(0.0, 0.03, 1.0 - uv.y);
}
/** 一条光线出了玻璃以后看到什么：中间那层（人 / 片段）→ 地面 → 看不见的灯箱；聚光灯本体是一个亮点（起点在光锥里才看得到） */
vec3 sceneHit(vec3 o, vec3 d) {
  vec3 col = envLight(d);
  if (uFloorOn > 0.5 && d.y < -1e-5) {
    float t = (uFloorY - o.y) / d.y;
    if (t > 1e-4) col = floorColor(o + d * t);
  }
  float hs = max(dot(d, normalize(uSpotPos - o)), 0.0);
  col += uSpotCol * (22.0 * smoothstep(0.9988, 0.9996, hs) + 0.9 * pow(hs, 900.0)) * spotCone(o);
  if (uPOn > 0.5 && d.z < -1e-5 && o.z > uPZ) {
    float tP = (uPZ - o.z) / d.z;
    vec3 h = o + d * tP;
    vec2 uv = (h.xy - uPRect.xy) / (2.0 * uPRect.zw) + 0.5;
    if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 && (uFloorOn < 0.5 || h.y > uFloorY)) {
      vec4 pc = tex(uPTex, uv * uPCover.xy + uPCover.zw);
      float a = (uPMode > 0.5 ? 1.0 : pc.a) * midEdge(uv);
      col = mix(col, pc.rgb * personLight(h), a * uPAlpha);
    }
  }
  return col;
}
`

const VERT_WN = /* glsl */ `
  varying vec3 vW;
  varying vec3 vN;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`

/** 实心玻璃球（每颗一个材质：玻璃色、自己的素材遮罩不一样；场景参数共用） */
export function glassMaterial(SU, blank, o = {}) {
  const uniforms = {
    ...SU,
    uIor: { value: o.ior || 1.5 },
    uDisp: { value: o.disp ?? 0.012 },
    uTint: { value: new THREE.Color(o.tint || '#ffffff') },
    uLocalOn: { value: 0 },
    uLTex: { value: blank },
    uLCover: { value: new THREE.Vector4(1, 1, 0, 0) },
    uLDist: { value: 4 },
    uLSize: { value: new THREE.Vector2(1.5, 1.5) },
    uMaskOn: { value: 0 },
    uMTex: { value: blank },
    uMCover: { value: new THREE.Vector4(1, 1, 0, 0) },
    uMRad: { value: 0.72 },
    uMFeather: { value: 0.3 },
    uMGain: { value: 1 },
    uMMosaic: { value: 0 }
  }
  return new THREE.ShaderMaterial({
    name: 'glass',
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vW;
      varying vec3 vC;
      varying float vR;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vR = length((modelMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      #define GLASS_TRACE
      ${COMMON}
      uniform float uIor;
      uniform float uDisp;
      uniform vec3 uTint;
      uniform float uLocalOn;
      uniform sampler2D uLTex;
      uniform vec4 uLCover;
      uniform float uLDist;
      uniform vec2 uLSize;
      uniform float uMaskOn;
      uniform sampler2D uMTex;
      uniform vec4 uMCover;
      uniform float uMRad;
      uniform float uMFeather;
      uniform float uMGain;
      uniform float uMMosaic;
      varying vec3 vW;
      varying vec3 vC;
      varying float vR;
      /** 出了玻璃打到什么；local：这颗先看它自己身后那块素材板（一整张倒着的画面），板外是真场景 */
      vec3 outHit(vec3 o, vec3 d) {
        if (uLocalOn > 0.5 && d.z < -1e-4) {
          float z = vC.z - uLDist * vR;
          vec3 h = o + d * ((z - o.z) / d.z);
          vec2 uv = (h.xy - vC.xy) / (2.0 * uLSize * vR) + 0.5;
          if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) return tex(uLTex, uv * uLCover.xy + uLCover.zw).rgb;
        }
        return sceneHit(o, d);
      }
      vec3 trace(vec3 P, vec3 d, vec3 n, float ior) {
        vec3 t1 = refract(d, n, 1.0 / ior);
        vec3 oc = P - vC;
        float b = dot(oc, t1);
        float c = dot(oc, oc) - vR * vR;
        float s = -b + sqrt(max(b * b - c, 0.0));
        vec3 q = P + t1 * s;
        vec3 ns = normalize(q - vC);
        vec3 r = refract(t1, -ns, ior);
        if (dot(r, r) < 1e-8) r = reflect(t1, -ns);
        return outHit(q, r) * mix(vec3(1.0), uTint, clamp(s / (2.0 * vR), 0.0, 1.0));
      }
      void main() {
        vec3 d = normalize(vW - cameraPosition);
        vec3 n = normalize(vW - vC);
        if (dot(n, d) > 0.0) discard;
        float cosi = clamp(-dot(d, n), 0.0, 1.0);
        float F = 0.04 + 0.96 * pow(1.0 - cosi, 5.0);
        vec3 refl = sceneHit(vW, reflect(d, n));
        vec3 col = vec3(trace(vW, d, n, uIor - uDisp).r, trace(vW, d, n, uIor).g, trace(vW, d, n, uIor + uDisp).b);
        // 素材遮罩：「镜头 → 球心」垂直的平面上的一个圆（圆心永远正对镜头）
        vec3 V = normalize(vC - cameraPosition);
        float dist = dot(vC - cameraPosition, V);
        vec3 Q = cameraPosition + d * (dist / max(1e-4, dot(d, V)));
        vec3 off = (Q - vC) / vR;
        vec3 rgt = normalize(cross(V, vec3(0.0, 1.0, 0.0)) + vec3(1e-5, 0.0, 0.0));
        vec3 upv = cross(rgt, V);
        vec2 p = vec2(dot(off, rgt), dot(off, upv)) / uMRad;
        float a = uMaskOn * (1.0 - smoothstep(1.0 - uMFeather, 1.0, length(p)));
        vec2 q = p * (0.8 + 0.2 * dot(p, p));
        vec2 uvD = clamp(q * 0.5 + 0.5, 0.0, 1.0);
        vec2 uvM = mix(uvD, gl_FragCoord.xy / uRes, uMMosaic);
        vec3 m = textureLod(uMTex, uvM * uMCover.xy + uMCover.zw, 0.0).rgb * uMGain;
        col = mix(col, m, a);
        gl_FragColor = vec4(mix(col, refl, F), 1.0);
      }
    `
  })
}

/** 地面：聚光灯的光池 + 每颗球的影子 + 影子中间玻璃聚出来的亮斑；远处黑下去（没有边、没有地平线） */
export function floorMaterial(SU) {
  return new THREE.ShaderMaterial({
    name: 'floor',
    uniforms: SU,
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
    `,
    fragmentShader: /* glsl */ `
      ${COMMON}
      uniform vec4 uShadows[${MAX_SHADOWS}];
      uniform float uShadowN;
      uniform vec4 uCaust[${MAX_SHADOWS}];
      uniform float uCaustN;
      varying vec3 vW;
      void main() {
        vec3 p = vec3(vW.x, uFloorY, vW.z);
        vec3 col = floorColor(p);
        float lit = spotE(p, vec3(0.0, 1.0, 0.0));
        float s = 1.0;
        for (int i = 0; i < ${MAX_SHADOWS}; i++) {
          if (float(i) >= uShadowN) break;
          vec4 sh = uShadows[i];
          float q = length(p.xz - sh.xy) / max(1e-5, sh.z);
          s *= 1.0 - sh.w * (1.0 - smoothstep(0.55, 1.12, q));
        }
        float caustic = 0.0;
        for (int i = 0; i < ${MAX_SHADOWS}; i++) {
          if (float(i) >= uCaustN) break;
          vec4 c = uCaust[i];
          vec2 q = (p.xz - c.xy) / max(1e-5, c.z);
          caustic += c.w * exp(-dot(q, q) * 2.2);
        }
        gl_FragColor = vec4(col * s + uAlbedo * uSpotCol * lit * caustic, 1.0);
      }
    `
  })
}

/** 中间那层：抠出来的人（贴图自带透明，受聚光灯照）/ 片段面板（不透明、自发光、圆角）；和折射里同一套采样 */
export function midMaterial(SU) {
  return new THREE.ShaderMaterial({
    name: 'mid',
    uniforms: SU,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vW;
      void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
    `,
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying vec2 vUv;
      varying vec3 vW;
      void main() {
        if (uFloorOn > 0.5 && vW.y < uFloorY) discard;
        vec4 pc = texture2D(uPTex, vUv * uPCover.xy + uPCover.zw);
        float a = (uPMode > 0.5 ? 1.0 : pc.a) * midEdge(vUv) * uPAlpha;
        if (a < 0.003) discard;
        gl_FragColor = vec4(pc.rgb * personLight(vW), a);
      }
    `
  })
}

/** 镜面铬（细杆、吊丝、底座）：反射的是同一个场景 + 灯箱 + 聚光灯高光 */
export function chromeMaterial(SU) {
  return new THREE.ShaderMaterial({
    name: 'chrome',
    uniforms: SU,
    side: THREE.DoubleSide,
    vertexShader: VERT_WN,
    fragmentShader: /* glsl */ `
      ${COMMON}
      varying vec3 vW;
      varying vec3 vN;
      void main() {
        vec3 d = normalize(vW - cameraPosition);
        vec3 n = normalize(vN);
        if (dot(n, d) > 0.0) n = -n;
        vec3 r = reflect(d, n);
        vec3 env = sceneHit(vW + n * 0.002, r);
        vec3 lv = uSpotPos - vW;
        float dl = length(lv);
        float rl = max(dot(r, lv / dl), 0.0);
        float glint = (pow(rl, 30.0) * 0.7 + pow(rl, 300.0) * 5.0) * spotCone(vW) * uSpotGain * 17.0 / (dl * dl);
        gl_FragColor = vec4(uChrome * (env * 0.92 + uSpotCol * glint), 1.0);
      }
    `
  })
}
