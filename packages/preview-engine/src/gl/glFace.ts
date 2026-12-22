/**
 * 人脸类效果（fxFace.ts）的 GL 版：一个片元着色器把 facePlan 的变形图元、磨皮、美白、红润、
 * 美妆（修容 / 腮红 / 高光 / 眼影 / 口红 / 亮眼）、去黑眼圈、白牙一次做完。
 * 公式逐式照抄 fxFace.ts 的 renderFacePlan（Canvas2D 那条路），两边出一样的画面；
 * 取样都是双线性（纹理本来就是 LINEAR 过滤，见 glTargets.createTexture）。
 *
 * 五官点不在参数里：引擎在 glItemsOf 里按当帧素材时间取好（GlEffectItem.face），这里从 ctx.face 读。
 * 三张遮罩栅格（同一块矩形，256 像素见方，上传几乎不花时间）每帧上传，用到哪张传哪张：
 * 纹理单元 2 = skin（R 皮肤 / G 牙齿 / B 眼下），3 = paint（R 嘴唇 / G 腮红 / B 眼影），
 * 4 = light（R 修容 / G 高光 / B 眼睛）。
 */
import { FACE_EFFECT_ASSETS, FACE_MAX_PRIMS, FACE_TAPS, LIP_REF, facePlan } from '../fxFace'
import { LIVE_LIP_ID } from '../fxLiveLips'
import { LIVE_LIP_GL } from './glLiveLips'
import { FRAG_HEADER, uniformLoc, type GlProgram } from './glProgram'
import type { GlEffectContext, GlEffectDef } from './glEffects'
import type { MotionValues } from '../motionParams'

const FACE_FRAG = `${FRAG_HEADER}
uniform vec4 uPa[${FACE_MAX_PRIMS}];
uniform vec4 uPb[${FACE_MAX_PRIMS}];
uniform vec4 uPc[${FACE_MAX_PRIMS}];
uniform int uCount;
uniform sampler2D uMask;
uniform sampler2D uPaint;
uniform sampler2D uLight;
uniform vec4 uMaskRect;
uniform float uMaskOn;
uniform float uPaintOn;
uniform float uLightOn;
uniform vec2 uTaps[${FACE_TAPS}];
uniform vec4 uBrow;
uniform float uSmooth;
uniform float uTwoSig2;
uniform float uWhite;
uniform float uRosy;
uniform float uTeeth;
uniform float uEyebag;
uniform float uLip;
uniform vec3 uLipColor;
uniform float uBlush;
uniform vec3 uBlushColor;
uniform float uShadow;
uniform vec3 uShadowColor;
uniform float uContour;
uniform float uHighlight;
uniform float uBright;

// 逆向映射：输出像素 → 源画面坐标（和 fxFace.ts faceWarpPoint 一致）
vec2 faceWarp(vec2 p) {
  for (int i = 0; i < ${FACE_MAX_PRIMS}; i++) {
    if (i >= uCount) break;
    vec4 a = uPa[i];
    vec4 b = uPb[i];
    vec4 c = uPc[i];
    vec2 d = p - a.xy;
    float u = d.x * b.x + d.y * b.y;
    float v = -d.x * b.y + d.y * b.x;
    float uu = u / a.z;
    float vv = v / a.w;
    float d2 = uu * uu + vv * vv;
    if (d2 >= 1.0) continue;
    // kind（c.x）：0 缩放、1 推移、2 平台缩放（c.w = 平台半径）
    float f = c.x > 1.5 ? 1.0 - smoothstep(c.w, 1.0, sqrt(d2)) : (1.0 - d2) * (1.0 - d2);
    if (c.x > 0.5 && c.x < 1.5) {
      p -= c.yz * f;
    } else {
      u *= 1.0 - b.z * f;
      v *= 1.0 - b.w * f;
      p = a.xy + vec2(u * b.x - v * b.y, u * b.y + v * b.x);
    }
  }
  return p;
}

// 双线性取样，像素下标坐标（像素 i 的中心在 i + 0.5）
vec4 bil(vec2 q) {
  return texture(uTex, vec2((q.x + 0.5) / uSize.x, 1.0 - (q.y + 0.5) / uSize.y));
}

float skinProb(vec3 c) {
  vec3 p = c * 255.0;
  float y = 0.299 * p.r + 0.587 * p.g + 0.114 * p.b;
  float cb = 128.0 - 0.168736 * p.r - 0.331264 * p.g + 0.5 * p.b;
  float cr = 128.0 + 0.5 * p.r - 0.418688 * p.g - 0.081312 * p.b;
  return smoothstep(130.0, 142.0, cr) * (1.0 - smoothstep(172.0, 185.0, cr))
    * smoothstep(72.0, 85.0, cb) * (1.0 - smoothstep(128.0, 138.0, cb))
    * smoothstep(35.0, 70.0, y);
}

void main() {
  vec2 q = faceWarp(cpuPixel());
  vec4 src = bil(q);
  vec3 c = src.rgb;
  if (uMaskOn + uPaintOn + uLightOn > 0.5) {
    vec2 mUv = (q - uMaskRect.xy) / uMaskRect.zw;
    if (mUv.x >= 0.0 && mUv.y >= 0.0 && mUv.x <= 1.0 && mUv.y <= 1.0) {
      // 没传的那张当全黑（和 Canvas2D 那边 null 栅格一样）
      vec4 mk = uMaskOn > 0.5 ? texture(uMask, mUv) : vec4(0.0);
      vec4 mp = uPaintOn > 0.5 ? texture(uPaint, mUv) : vec4(0.0);
      vec4 ml = uLightOn > 0.5 ? texture(uLight, mUv) : vec4(0.0);
      float sp = skinProb(src.rgb);
      // 腮红 / 眼影 / 修容 / 高光只上在皮肤上（盖在脸上的刘海、发丝不染色）
      float sg = smoothstep(0.0, 0.4, sp);
      if (mk.r > 0.003) {
        // 磨皮只做到眉毛往上一点（额头常盖着刘海），见 fxFace.ts FacePlan.brow
        float above = dot(q - uBrow.xy, uBrow.zw);
        float k = uSmooth * mk.r * sp * smoothstep(-0.16, -0.02, above);
        if (uSmooth > 0.0 && k > 0.003) {
          vec3 sum = c;
          float ws = 1.0;
          for (int i = 0; i < ${FACE_TAPS}; i++) {
            vec3 t = bil(q + uTaps[i]).rgb;
            vec3 e = t - c;
            float wt = (i < 8 ? 0.9 : (i < 16 ? 0.7 : 0.45)) * exp(-dot(e, e) / uTwoSig2);
            sum += t * wt;
            ws += wt;
          }
          c += (sum / ws - c) * (k * 0.9);
        }
        float kw = uWhite * mk.r * sp;
        if (kw > 0.0) c += (log(vec3(1.0) + 3.0 * c) / log(4.0) - c) * (kw * 0.75);
        float kr = uRosy * mk.r * sp;
        if (kr > 0.0) c = clamp(c + vec3(0.06, -0.012, 0.012) * kr, 0.0, 1.0);
      }
      // 美妆：修容 → 腮红 → 高光 → 眼影 → 口红 → 亮眼（顺序和 renderFacePlan 一致）
      if (ml.r > 0.003 && uContour > 0.0) {
        float k = uContour * ml.r * 0.9 * sg;
        c += (c * vec3(0.76, 0.68, 0.62) - c) * k;
      }
      if (mp.g > 0.003 && uBlush > 0.0) {
        float k = uBlush * mp.g * 0.55 * sg;
        c += (clamp(c * uBlushColor * 1.15, 0.0, 1.0) - c) * k;
      }
      if (ml.g > 0.003 && uHighlight > 0.0) {
        float k = uHighlight * ml.g * 0.9 * sg;
        c += (vec3(1.0) - c) * (0.5 * k);
      }
      if (mp.b > 0.003 && uShadow > 0.0) {
        float k = uShadow * mp.b * 0.8 * sg;
        c += (clamp(c * uShadowColor, 0.0, 1.0) - c) * k;
      }
      if (mp.r > 0.003 && uLip > 0.0) {
        float k = uLip * mp.r * 0.85;
        float s = luma(c) / ${LIP_REF.toFixed(4)};
        c += (clamp(uLipColor * s, 0.0, 1.0) - c) * k;
      }
      if (ml.b > 0.003 && uBright > 0.0) {
        float k = uBright * ml.b * 0.85;
        c += (clamp((c - 0.5) * 1.3 + 0.57, 0.0, 1.0) - c) * k;
      }
      if (mk.b > 0.003 && uEyebag > 0.0) {
        float l = luma(c);
        c += (vec3(1.0) - c) * (uEyebag * mk.b * 0.22 * (1.0 - l));
      }
      if (mk.g > 0.003 && uTeeth > 0.0) {
        float l = luma(c);
        float mx = max(max(c.r, c.g), c.b);
        float mn = min(min(c.r, c.g), c.b);
        float sat = mx > 0.0 ? (mx - mn) / mx : 0.0;
        float tl = smoothstep(0.3, 0.55, l) * (1.0 - smoothstep(0.25, 0.55, sat));
        float kt = uTeeth * mk.g * tl * 0.85;
        if (kt > 0.0) c += (clamp(vec3(l * 1.06 - 0.01, l * 1.06, l * 1.06 + 0.03), 0.0, 1.0) - c) * kt;
      }
    }
  }
  fragColor = vec4(c, src.a);
}
`

function setFloat(gl: WebGL2RenderingContext, program: GlProgram, name: string, value: number): void {
  const loc = uniformLoc(gl, program, name)
  if (loc) gl.uniform1f(loc, value)
}

function setVec3(gl: WebGL2RenderingContext, program: GlProgram, name: string, value: readonly [number, number, number]): void {
  const loc = uniformLoc(gl, program, name)
  if (loc) gl.uniform3f(loc, value[0], value[1], value[2])
}

/** 三张遮罩纹理，每个 GL 上下文一组（上下文丢了 GlStage 会换新的 gl 对象，这里自然重建） */
const maskTextures = new WeakMap<WebGL2RenderingContext, Array<WebGLTexture | null>>()

function maskTexture(gl: WebGL2RenderingContext, slot: number): WebGLTexture | null {
  let list = maskTextures.get(gl)
  if (!list) {
    list = [null, null, null]
    maskTextures.set(gl, list)
  }
  const hit = list[slot]
  if (hit && gl.isTexture(hit)) return hit
  const tex = gl.createTexture()
  if (!tex) return null
  gl.bindTexture(gl.TEXTURE_2D, tex)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  // 先放一个 1×1 黑点：没传过遮罩的单元也是完整纹理（不然只变形的那几款每帧报「纹理不可渲染」）
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))
  list[slot] = tex
  return tex
}

/** 采样器名、纹理单元、开关 uniform（和 FaceMask 的三张栅格一一对应） */
const MASK_SLOTS = [
  { sampler: 'uMask', flag: 'uMaskOn', unit: 2, key: 'skin' },
  { sampler: 'uPaint', flag: 'uPaintOn', unit: 3, key: 'paint' },
  { sampler: 'uLight', flag: 'uLightOn', unit: 4, key: 'light' }
] as const

const pa = new Float32Array(FACE_MAX_PRIMS * 4)
const pb = new Float32Array(FACE_MAX_PRIMS * 4)
const pc = new Float32Array(FACE_MAX_PRIMS * 4)

function bindFace(gl: WebGL2RenderingContext, program: GlProgram, values: MotionValues, ctx: GlEffectContext): void {
  const sample = ctx.face ?? null
  const plan = sample ? facePlan(sample, values, ctx.width, ctx.height) : null
  const count = plan ? Math.min(FACE_MAX_PRIMS, plan.prims.length) : 0
  const countLoc = uniformLoc(gl, program, 'uCount')
  if (countLoc) gl.uniform1i(countLoc, count)
  if (plan && count) {
    pa.fill(0)
    pb.fill(0)
    pc.fill(0)
    plan.prims.slice(0, count).forEach((p, i) => {
      pa.set([p.cx, p.cy, p.rx, p.ry], i * 4)
      pb.set([p.cs, p.sn, p.kx, p.ky], i * 4)
      pc.set([p.kind, p.vx, p.vy, p.d0], i * 4)
    })
    for (const [name, data] of [
      ['uPa', pa],
      ['uPb', pb],
      ['uPc', pc]
    ] as const) {
      const loc = uniformLoc(gl, program, name)
      if (loc) gl.uniform4fv(loc, data)
    }
  }
  setFloat(gl, program, 'uSmooth', plan?.smooth ?? 0)
  setFloat(gl, program, 'uTwoSig2', 2 * (plan?.sigma ?? 0.1) ** 2)
  setFloat(gl, program, 'uWhite', plan?.white ?? 0)
  setFloat(gl, program, 'uRosy', plan?.rosy ?? 0)
  setFloat(gl, program, 'uTeeth', plan?.teeth ?? 0)
  setFloat(gl, program, 'uEyebag', plan?.eyebag ?? 0)
  setFloat(gl, program, 'uLip', plan?.lip ?? 0)
  setFloat(gl, program, 'uBlush', plan?.blush ?? 0)
  setFloat(gl, program, 'uShadow', plan?.shadow ?? 0)
  setFloat(gl, program, 'uContour', plan?.contour ?? 0)
  setFloat(gl, program, 'uHighlight', plan?.highlight ?? 0)
  setFloat(gl, program, 'uBright', plan?.bright ?? 0)
  if (plan) {
    setVec3(gl, program, 'uLipColor', plan.lipColor)
    setVec3(gl, program, 'uBlushColor', plan.blushColor)
    setVec3(gl, program, 'uShadowColor', plan.shadowColor)
  }
  const tapsLoc = uniformLoc(gl, program, 'uTaps')
  if (tapsLoc && plan) gl.uniform2fv(tapsLoc, plan.taps)
  const browLoc = uniformLoc(gl, program, 'uBrow')
  if (browLoc && plan) gl.uniform4f(browLoc, plan.brow[0], plan.brow[1], plan.brow[2], plan.brow[3])
  const mask = plan?.mask ?? null
  const rectLoc = uniformLoc(gl, program, 'uMaskRect')
  if (rectLoc && mask) gl.uniform4f(rectLoc, mask.x, mask.y, mask.w, mask.h)
  MASK_SLOTS.forEach((slot, n) => {
    const data = mask ? mask[slot.key] : null
    setFloat(gl, program, slot.flag, data ? 1 : 0)
    const loc = uniformLoc(gl, program, slot.sampler)
    if (!loc) return
    // 没用到的单元也绑上自己的纹理：采样器默认指向单元 0，留着别的纹理可能撞上渲染目标（反馈回路）
    gl.activeTexture(gl.TEXTURE0 + slot.unit)
    const tex = maskTexture(gl, n)
    gl.bindTexture(gl.TEXTURE_2D, tex)
    if (mask && data && tex) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        mask.mw,
        mask.mh,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      )
    }
    gl.uniform1i(loc, slot.unit)
  })
  gl.activeTexture(gl.TEXTURE0)
}

const FACE_GL_DEF: GlEffectDef = { frag: FACE_FRAG, bind: bindFace }

/** 人脸分类的全部效果共用一个着色器（参数不同而已） */
export const FACE_GL_EFFECTS: Record<string, GlEffectDef> = Object.fromEntries(
  FACE_EFFECT_ASSETS.map((def) => [def.id, def.id === LIVE_LIP_ID ? LIVE_LIP_GL : FACE_GL_DEF])
)
