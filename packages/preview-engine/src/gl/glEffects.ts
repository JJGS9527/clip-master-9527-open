import { boolParam, numParam, strParam, type MotionValues } from '../motionParams'
import { readColorGradeExtra } from '../colorGrade'
import { MORE_PIXEL_IDS } from '../fxMore'
import type { FaceMeshSample } from '../faceMeshes'
import { COLOR_RESTORE_GLSL_CONSTS, colorRestorePlan, type ColorRestorePlan } from '../fxColorRestore'
import { FRAG_HEADER, uniformLoc, type GlProgram } from './glProgram'
import { FACE_GL_EFFECTS } from './glFace'

/**
 * 效果 → 片元着色器的注册表。
 *
 * 迁移纪律（很重要）：每个着色器都是对应 Canvas2D 实现的**逐式照抄**，
 * 包括在 sRGB 空间直接算（不转线性）、包括看起来不标准的系数。
 * 目的是让同一个效果在 GL 路径和 Canvas2D 路径下出一样的画面 ——
 * 否则用户换了个预览后端就发现调色变了，那比慢更难接受。
 *
 * 所以这里刻意**不做"顺手改进"**。要改画质是另一件事，得单独提出来。
 *
 * 没有登记在这里的效果自动继续走 Canvas2D，两条路可以共存。
 */

/**
 * 把颜色串解成 0~1 的三通道。行为对齐 Canvas2D 侧的两个解析器：
 * 三位简写要展开（#abc → #aabbcc），解析失败走调用方给的兜底色。
 *
 * 兜底色不统一是 Canvas2D 侧就有的差异，这里照搬：
 * - effects.ts 的 parseHex 失败给纯绿（抠像默认色）
 * - fxMore.ts 的 hexRgb 失败给调用方自己那个默认色
 */
function hexToVec3(hex: string, fallback: [number, number, number] = [0, 0, 0]): [number, number, number] {
  const raw = hex.trim().replace('#', '')
  const full = raw.length === 3 ? raw.split('').map((ch) => ch + ch).join('') : raw
  const value = Number.parseInt(full.slice(0, 6), 16)
  if (!Number.isFinite(value)) return fallback
  return [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}

/** effects.ts 的 parseHex 解析失败时的兜底色（纯绿）。 */
const HEX_GREEN: [number, number, number] = [0, 1, 0]

/**
 * 解成 0~255 的三通道。
 *
 * fxMore.ts 那批效果的配色是直接在 0~255 里参与运算的（比如三色调的线性插值、
 * 单色保留的欧氏距离）。传 0~1 再乘回 255 会引入几个 1e-5 的误差，
 * 碰上 dist > range 这种硬判定就可能翻边，所以这里直接给整数。
 */
function hexTo255(hex: string, fallback: [number, number, number]): [number, number, number] {
  const raw = hex.trim().replace('#', '')
  const full = raw.length === 3 ? raw.split('').map((ch) => ch + ch).join('') : raw
  const value = Number.parseInt(full.slice(0, 6), 16)
  if (!Number.isFinite(value)) return fallback
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export type GlEffectContext = {
  /** 这一层绘制框的像素宽高（着色器里的 uSize） */
  width: number
  height: number
  /**
   * 整块画布的像素宽高。
   *
   * 和 `width/height` 的区别很重要：GL 这一趟只处理这一层的绘制框，所以 `uSize` 是绘制框；
   * 但**遮罩类效果的坐标系是整块画布**（Canvas2D 侧是在整张 work 上算渐变再合成）。
   * 素材没铺满画布时两者不同，用错一个遮罩就会整体偏移。见 `GlFrameGeometry`。
   */
  canvasWidth: number
  canvasHeight: number
  /** 片段内进度 0~1 */
  progress: number
  /** 片段内时间（秒） */
  time: number
  /** 人脸类效果这一帧的五官点（GlEffectItem.face，引擎按当帧素材时间取好）；别的效果没有 */
  face?: FaceMeshSample | null
  /** 计时（见 GlEffectItem 同名字段）：效果条总长、一帧多少秒、作用画面的时间窗 */
  duration?: number
  frameSec?: number
  winStart?: number
  winEnd?: number
}

export type GlEffectDef = {
  /** 片元着色器主体（会自动拼上 FRAG_HEADER） */
  frag: string
  /** 设置这个效果自己的 uniform。uTex / uSize / uProgress 已由调用方设好。 */
  bind: (
    gl: WebGL2RenderingContext,
    program: GlProgram,
    values: MotionValues,
    ctx: GlEffectContext
  ) => void
  /**
   * 这一组**具体参数**能不能交给 GL。不写 = 全都能。
   *
   * 用于「效果整体能迁，但个别参数组合超出一个 pass 的表达能力」的情况。
   * 返回 false 时 `GlStage.canHandle` 会让整串效果退回 Canvas2D —— 宁可慢，
   * 也不能画出一个少了功能的版本。
   */
  supports?: (values: MotionValues) => boolean
  /**
   * 多 pass 效果：一个 pass 表达不了的（描边要先膨胀、再羽化、最后合回主体）在这里拆成几步。
   * 给了它，`frag` / `bind` 就不用了。
   *
   * - 第一步读的 `uTex` 是这个效果的输入（链上前一个效果的结果）；之后每一步读上一步的输出。
   * - 每一步都能用 `uOrig`（纹理单元 1）读到这个效果的**输入原图**，最后一步靠它把画面合回去。
   * - 按参数决定跑几步（羽化为 0 就不跑羽化那两步）；返回空数组 = 这一帧原样通过。
   */
  passes?: (values: MotionValues, ctx: GlEffectContext) => GlPassDef[]
  /**
   * 预编译（GlStage.warm）时传给 `passes` 的参数：要让所有可选步骤都展开（羽化、发光…），
   * 一次把这个效果可能用到的程序全编好。不给就按空参数（各步骤取默认值）展开。
   */
  warmValues?: MotionValues
  /**
   * 着色器缓存用的 key（不写 = 效果 id）。
   *
   * 内置效果的着色器在一次运行里不会变，按 id 缓存就够了；运行时注册的插件效果会热重载，
   * 源码一变 key 就得跟着变（插件那边用「id + 源码哈希」），否则 GlProgramCache 一直拿旧程序。
   */
  programKey?: string
}

/** 多 pass 效果里的一步。key 在同一个效果里唯一，着色器按「效果 id:key」缓存。 */
export type GlPassDef = {
  key: string
  frag: string
  bind: (gl: WebGL2RenderingContext, program: GlProgram) => void
}

/** 每个效果着色器都以这段开头，取到源色。 */
const SAMPLE = `
void main() {
  vec4 src = texture(uTex, vUv);
  vec3 c = src.rgb;
  float a = src.a;
`

const END = `
  fragColor = vec4(c, a);
}
`

/** HSL 转换：必须和 effects.ts 的 rgbToHsl / hslToRgb 数值一致（fx-hue 用的是 HSL 不是 HSV）。 */
const HSL_HELPERS = `
vec3 rgb2hsl(vec3 c) {
  float mx = max(max(c.r, c.g), c.b);
  float mn = min(min(c.r, c.g), c.b);
  float l = (mx + mn) * 0.5;
  if (mx == mn) return vec3(0.0, 0.0, l);
  float d = mx - mn;
  float s = l > 0.5 ? d / (2.0 - mx - mn) : d / (mx + mn);
  float h;
  if (mx == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
  else if (mx == c.g) h = (c.b - c.r) / d + 2.0;
  else h = (c.r - c.g) / d + 4.0;
  return vec3(h / 6.0, s, l);
}

float hue2rgb(float p, float q, float t) {
  if (t < 0.0) t += 1.0;
  if (t > 1.0) t -= 1.0;
  if (t < 1.0 / 6.0) return p + (q - p) * 6.0 * t;
  if (t < 0.5) return q;
  if (t < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
  return p;
}

vec3 hsl2rgb(vec3 hsl) {
  if (hsl.y == 0.0) return vec3(hsl.z);
  float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
  float p = 2.0 * hsl.z - q;
  return vec3(
    hue2rgb(p, q, hsl.x + 1.0 / 3.0),
    hue2rgb(p, q, hsl.x),
    hue2rgb(p, q, hsl.x - 1.0 / 3.0)
  );
}
`

/** 设一个 float uniform（名字不存在就静默跳过，方便着色器里删参数不用改 bind）。 */
function setFloat(gl: WebGL2RenderingContext, program: GlProgram, name: string, value: number): void {
  const loc = uniformLoc(gl, program, name)
  if (loc) gl.uniform1f(loc, value)
}

function setVec3(
  gl: WebGL2RenderingContext,
  program: GlProgram,
  name: string,
  value: [number, number, number]
): void {
  const loc = uniformLoc(gl, program, name)
  if (loc) gl.uniform3f(loc, value[0], value[1], value[2])
}

function setVec2(gl: WebGL2RenderingContext, program: GlProgram, name: string, x: number, y: number): void {
  const loc = uniformLoc(gl, program, name)
  if (loc) gl.uniform2f(loc, x, y)
}

/**
 * ── 抠像描边（fx-outline）的 GPU 版 ──
 *
 * Canvas2D 版（effects.ts applyOutlineBox）在 1080×1920 上要 getImageData 整帧、开七八个
 * 整帧大小的 Float32Array、来回扫十几遍，一帧 150 ms 上下，带描边的那几秒预览只剩 4~6 帧。
 * 这里照它的算法逐步拆成 pass：
 *
 *   膨胀（横）→ 膨胀（竖）→［羽化 横 / 竖］→ 算出描边 →［发光 横 / 竖］→ 合回主体
 *
 * 和 CPU 版一样用**方形**结构元做分离膨胀（先横后竖的滑动最大值），羽化 / 发光是分离的方框模糊，
 * 线型（实线 / 斜纹虚线 / 点线）、晃动、粗细脉动的公式逐式照抄。中间结果存在 RGBA8 里，
 * 羽化、发光会有 1/255 量级的量化差，肉眼看不出。
 * 「环形刻度」要先求整个主体的重心和平均半径（全图归约），一个 pass 做不了，那种线型留在 CPU（见 supports）。
 */
const OUTLINE_DILATE_H = `${FRAG_HEADER}uniform float uR;uniform float uTh;
void main() {
  vec2 px = cpuPixel();
  int r = int(uR);
  float m = 0.0;
  float mi = 0.0;
  for (int d = -r; d <= r; d++) {
    float k = texture(uTex, cpuUvNearest(px + vec2(float(d), 0.0))).a >= uTh ? 1.0 : 0.0;
    m = max(m, k);
    mi = max(mi, 1.0 - k);
    if (m > 0.5 && mi > 0.5) break;
  }
  // r = 主体膨胀，g = 背景膨胀（居中 / 内描边要用到「腐蚀」= 1 - 背景膨胀）
  fragColor = vec4(m, mi, 0.0, 1.0);
}
`

const OUTLINE_DILATE_V = `${FRAG_HEADER}uniform float uR;
void main() {
  vec2 px = cpuPixel();
  int r = int(uR);
  float m = 0.0;
  float mi = 0.0;
  for (int d = -r; d <= r; d++) {
    vec2 v = texture(uTex, cpuUvNearest(px + vec2(0.0, float(d)))).rg;
    m = max(m, v.r);
    mi = max(mi, v.g);
    if (m > 0.5 && mi > 0.5) break;
  }
  fragColor = vec4(m, mi, 0.0, 1.0);
}
`

/** 羽化：r = 膨胀结果的方框模糊，b = 腐蚀结果（1 - g）的方框模糊，g 原样带下去（居中描边用未羽化的值） */
const OUTLINE_SOFT_H = `${FRAG_HEADER}uniform float uS;
void main() {
  vec2 px = cpuPixel();
  int s = int(uS);
  float sr = 0.0;
  float sb = 0.0;
  for (int d = -s; d <= s; d++) {
    vec4 c = texture(uTex, cpuUvNearest(px + vec2(float(d), 0.0)));
    sr += c.r;
    sb += 1.0 - c.g;
  }
  float n = float(2 * s + 1);
  fragColor = vec4(sr / n, texture(uTex, cpuUvNearest(px)).g, sb / n, 1.0);
}
`

const OUTLINE_SOFT_V = `${FRAG_HEADER}uniform float uS;
void main() {
  vec2 px = cpuPixel();
  int s = int(uS);
  float sr = 0.0;
  float sb = 0.0;
  for (int d = -s; d <= s; d++) {
    vec4 c = texture(uTex, cpuUvNearest(px + vec2(0.0, float(d))));
    sr += c.r;
    sb += c.b;
  }
  float n = float(2 * s + 1);
  fragColor = vec4(sr / n, texture(uTex, cpuUvNearest(px)).g, sb / n, 1.0);
}
`

/** 描边本体：外描边 = 膨胀 - 主体；居中 = 膨胀 + 背景膨胀 - 1（边缘两侧各 r 的一圈）；内描边 = 主体 - 腐蚀 */
const OUTLINE_LINE = `${FRAG_HEADER}uniform sampler2D uOrig;uniform float uTh;uniform float uPos;uniform float uSoft;
void main() {
  vec2 px = cpuPixel();
  vec4 t = texture(uTex, cpuUvNearest(px));
  float mask = texture(uOrig, cpuUvNearest(px)).a >= uTh ? 1.0 : 0.0;
  float o;
  if (uPos < 0.5) o = clamp(t.r - mask, 0.0, 1.0);
  else if (uPos < 1.5) o = clamp(t.r + t.g - 1.0, 0.0, 1.0);
  else o = clamp(mask - (uSoft > 0.5 ? t.b : 1.0 - t.g), 0.0, 1.0);
  fragColor = vec4(o, 0.0, 0.0, 1.0);
}
`

/** 发光：把描边再做一次方框模糊放进 g，r 原样带下去 */
const OUTLINE_GLOW_H = `${FRAG_HEADER}uniform float uG;
void main() {
  vec2 px = cpuPixel();
  int g = int(uG);
  float s = 0.0;
  for (int d = -g; d <= g; d++) s += texture(uTex, cpuUvNearest(px + vec2(float(d), 0.0))).r;
  fragColor = vec4(texture(uTex, cpuUvNearest(px)).r, s / float(2 * g + 1), 0.0, 1.0);
}
`

const OUTLINE_GLOW_V = `${FRAG_HEADER}uniform float uG;
void main() {
  vec2 px = cpuPixel();
  int g = int(uG);
  float s = 0.0;
  for (int d = -g; d <= g; d++) s += texture(uTex, cpuUvNearest(px + vec2(0.0, float(d)))).g;
  fragColor = vec4(texture(uTex, cpuUvNearest(px)).r, s / float(2 * g + 1), 0.0, 1.0);
}
`

/** 合回主体：主体外的像素换成描边色（alpha 取大），主体内按描边强度往描边色混（和 CPU 版写回规则一致） */
const OUTLINE_COMPOSE = `${FRAG_HEADER}uniform sampler2D uOrig;uniform vec3 uColor;uniform float uTh;uniform float uOpacity;
uniform vec2 uOff;uniform float uGlow;uniform float uStyle;uniform float uDashLen;uniform float uPeriod;
uniform float uFeather;uniform float uFlow;uniform vec2 uDir;
float duty(vec2 p) {
  if (uStyle < 0.5) return 1.0;
  if (uStyle < 1.5) {
    float m = mod(p.x * uDir.x + p.y * uDir.y + uFlow, uPeriod);
    return 1.0 - clamp((m - uDashLen) / uFeather, 0.0, 1.0);
  }
  float gx = mod(p.x + uFlow, uPeriod);
  float gy = mod(p.y - uFlow * 0.6, uPeriod);
  float hl = uDashLen * 0.6;
  return (1.0 - clamp((gx - hl) / uFeather, 0.0, 1.0)) * (1.0 - clamp((gy - hl) / uFeather, 0.0, 1.0));
}
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uOrig, cpuUvNearest(px));
  vec4 t = texture(uTex, cpuUvNearest(px));
  float raw = t.r;
  if (uOff.x != 0.0 || uOff.y != 0.0) {
    vec2 q = px + uOff;
    raw = (q.x >= 0.0 && q.y >= 0.0 && q.x < uSize.x && q.y < uSize.y) ? texture(uTex, cpuUvNearest(q)).r : 0.0;
  }
  float dash = duty(px);
  float glowRaw = uGlow > 0.0 ? t.g * uGlow * 0.7 : 0.0;
  float amount = max(raw * dash, glowRaw * dash) * uOpacity;
  if (amount <= 0.002) {
    fragColor = src;
    return;
  }
  if (src.a < uTh) fragColor = vec4(uColor, max(src.a, clamp(amount, 0.0, 1.0)));
  else fragColor = vec4(clamp(src.rgb + (uColor - src.rgb) * amount, 0.0, 1.0), src.a);
}
`

/** 参数换算逐式照抄 effects.ts 的 applyOutlineBox（尺度按这一层绘制框的长边 / 720） */
function outlinePasses(values: MotionValues, ctx: GlEffectContext): GlPassDef[] {
  const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
  const scale = Math.max(ctx.width, ctx.height) / 720
  const baseRadius = clamp(Math.round(numParam(values, 'width', 4) * scale), 0, 80)
  const soft = clamp(Math.round(numParam(values, 'softness', 1) * scale), 0, 80)
  const opacity = clamp(numParam(values, 'opacity', 1), 0, 1)
  const threshold = clamp(numParam(values, 'threshold', 0.5), 0.01, 0.99)
  const position = strParam(values, 'position', 'outside')
  if (baseRadius <= 0 || opacity <= 0) return []
  const time = ctx.time
  const wobbleAmp = Math.max(0, numParam(values, 'wobbleAmp', 0)) * scale
  const wobbleFreq = Math.max(0.05, numParam(values, 'wobbleFreq', 1.6))
  const throb = clamp(numParam(values, 'throb', 0), 0, 1)
  const wave = Math.sin(time * Math.PI * 2 * wobbleFreq)
  const radius = Math.max(1, Math.round(baseRadius * (1 + throb * 0.25 * wave)))
  const offX = wobbleAmp > 0.01 ? Math.round(Math.sin(time * Math.PI * 2 * wobbleFreq) * wobbleAmp) : 0
  const offY = wobbleAmp > 0.01 ? Math.round(Math.cos(time * Math.PI * 2 * wobbleFreq * 0.83) * wobbleAmp) : 0
  const lineStyle = strParam(values, 'lineStyle', 'solid')
  const dashLen = Math.max(1, numParam(values, 'dashLen', 14) * scale)
  const dashGap = Math.max(1, numParam(values, 'dashGap', 10) * scale)
  const period = Math.max(2, dashLen + dashGap)
  const feather = Math.max(0.75, 1.5 * scale)
  const flow = numParam(values, 'dashFlow', 40) * scale * time
  const dashAngle = (numParam(values, 'dashAngle', 45) * Math.PI) / 180
  const glow = clamp(numParam(values, 'glow', 0), 0, 1.5)
  const glowSize = Math.max(0, numParam(values, 'glowSize', 8) * scale)
  const glowRadius = glow > 0.01 && glowSize > 0.5 ? Math.min(256, Math.round(glowSize)) : 0
  const color = hexToVec3(strParam(values, 'color', '#ffffff'), HEX_GREEN)
  const steps: GlPassDef[] = [
    {
      key: 'dilate-h',
      frag: OUTLINE_DILATE_H,
      bind: (gl, program) => {
        setFloat(gl, program, 'uR', radius)
        setFloat(gl, program, 'uTh', threshold)
      }
    },
    { key: 'dilate-v', frag: OUTLINE_DILATE_V, bind: (gl, program) => setFloat(gl, program, 'uR', radius) }
  ]
  if (soft > 0) {
    steps.push(
      { key: 'soft-h', frag: OUTLINE_SOFT_H, bind: (gl, program) => setFloat(gl, program, 'uS', soft) },
      { key: 'soft-v', frag: OUTLINE_SOFT_V, bind: (gl, program) => setFloat(gl, program, 'uS', soft) }
    )
  }
  steps.push({
    key: 'line',
    frag: OUTLINE_LINE,
    bind: (gl, program) => {
      setFloat(gl, program, 'uTh', threshold)
      setFloat(gl, program, 'uPos', position === 'outside' ? 0 : position === 'inside' ? 2 : 1)
      setFloat(gl, program, 'uSoft', soft > 0 ? 1 : 0)
    }
  })
  if (glowRadius > 0) {
    steps.push(
      { key: 'glow-h', frag: OUTLINE_GLOW_H, bind: (gl, program) => setFloat(gl, program, 'uG', glowRadius) },
      { key: 'glow-v', frag: OUTLINE_GLOW_V, bind: (gl, program) => setFloat(gl, program, 'uG', glowRadius) }
    )
  }
  steps.push({
    key: 'compose',
    frag: OUTLINE_COMPOSE,
    bind: (gl, program) => {
      setVec3(gl, program, 'uColor', color)
      setFloat(gl, program, 'uTh', threshold)
      setFloat(gl, program, 'uOpacity', opacity)
      setVec2(gl, program, 'uOff', offX, offY)
      setFloat(gl, program, 'uGlow', glowRadius > 0 ? glow : 0)
      setFloat(gl, program, 'uStyle', lineStyle === 'dash' ? 1 : lineStyle === 'dots' ? 2 : 0)
      setFloat(gl, program, 'uDashLen', dashLen)
      setFloat(gl, program, 'uPeriod', period)
      setFloat(gl, program, 'uFeather', feather)
      setFloat(gl, program, 'uFlow', flow)
      setVec2(gl, program, 'uDir', Math.cos(dashAngle), Math.sin(dashAngle))
    }
  })
  return steps
}

/**
 * 桶形（sign=+1）与枕形（sign=-1）失真共用一套着色器，只有 amount 的符号不同。
 * CPU 版就是同一个 applyBarrelKind 传 ±1，这里保持一样的结构。
 */
function barrelKind(sign: number): GlEffectDef {
  return {
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec2 d = (px - ctr) / length(ctr);
  float k = 1.0 + uAmt * dot(d, d);
  fragColor = sampleCpu(ctr + (px - ctr) * k);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.35) * sign)
  }
}

/**
 * ── 色彩还原（fx-fade-color）的 GPU 版 ──
 *
 * 逐式照抄 fxColorRestore.ts 的 colorRestorePixels（常数由 COLOR_RESTORE_GLSL_CONSTS 从同一张表生成）。
 * 坐标全部换回 Canvas2D 像素坐标（cpuPixel：原点左上、y 向下），取样用像素中心（crPx）。
 *
 * 和 CPU 版的唯一结构差别：CPU 先把每格（四象限采样、先后、发光）算成数组，逐像素查表；
 * 这里每个片元现算它周围四个格（光晕双线性要四个格心，自己那格必在其中）。
 * 随机数是同一个 32 位整数哈希，亮灭在两边逐格一致；浮点差只在 1/255 量级。
 *
 * 还原走完（u = 1）整帧原样输出：一段画面里大半时间是这个状态，直接短路。
 */
const COLOR_RESTORE_FRAG = `${FRAG_HEADER}
${COLOR_RESTORE_GLSL_CONSTS}
uniform float uU;
uniform float uCu;
uniform float uEnv;
uniform float uWashK;
uniform float uTick;
uniform float uTick16;
uniform float uTick14;
uniform float uTime;
uniform float uAmt;
uniform vec4 uSR;
uniform vec4 uSG;
uniform vec4 uSB;
uniform vec3 uSO;
uniform float uNoir;
uniform float uFront;
uniform float uK;
uniform float uSpan1;
uniform float uReveal;
uniform float uRough;
uniform float uWave;
uniform float uWaveK;
uniform float uCloudK;
uniform float uEdge;
uniform float uBand;
uniform float uEdgeAmt;
uniform float uShapeR;
uniform float uShapeCell;
uniform vec3 uEdgeColor;
uniform vec3 uEdgeHot;
uniform float uBs;

float crHash(int x, int y, int seed) {
  uint h = (uint(x) * 0x8da6b343u) ^ (uint(y) * 0xd8163841u) ^ (uint(seed) * 0xcb1ab31fu);
  h ^= h >> 15u;
  h *= 0x2c1b3c6du;
  h ^= h >> 12u;
  h *= 0x297a2d39u;
  h ^= h >> 15u;
  return float(h >> 8u) / 16777216.0;
}

float sm(float e0, float e1, float x) {
  float t = clamp((x - e0) / max(1.0e-6, e1 - e0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

/** Canvas2D 像素坐标 → 这个像素中心的颜色 */
vec3 crPx(vec2 p) {
  return texture(uTex, vec2((p.x + 0.5) / uSize.x, 1.0 - (p.y + 0.5) / uSize.y)).rgb;
}

float crNoise(vec2 q, int seed) {
  vec2 i = floor(q);
  vec2 f = q - i;
  vec2 w = f * f * (3.0 - 2.0 * f);
  int ix = int(i.x);
  int iy = int(i.y);
  float a = crHash(ix, iy, seed);
  float b = crHash(ix + 1, iy, seed);
  float c = crHash(ix, iy + 1, seed);
  float d = crHash(ix + 1, iy + 1, seed);
  float top = a + (b - a) * w.x;
  float bot = c + (d - c) * w.x;
  return top + (bot - top) * w.y;
}

float crSpatial(vec2 p, float l) {
  float W = uSize.x;
  float H = uSize.y;
  vec2 ctr = vec2(W, H) * 0.5;
  float maxD = length(ctr);
  int m = int(uReveal + 0.5);
  if (m == 0) return W > 1.0 ? p.x / (W - 1.0) : 0.0;
  if (m == 1) return W > 1.0 ? 1.0 - p.x / (W - 1.0) : 0.0;
  if (m == 2) return H > 1.0 ? p.y / (H - 1.0) : 0.0;
  if (m == 3) return H > 1.0 ? 1.0 - p.y / (H - 1.0) : 0.0;
  if (m == 4) return (p.x + p.y) / max(1.0, W - 1.0 + H - 1.0);
  if (m == 5) return (W - 1.0 - p.x + p.y) / max(1.0, W - 1.0 + H - 1.0);
  if (m == 6) return maxD > 0.0 ? length(p - ctr) / maxD : 0.0;
  if (m == 7) return maxD > 0.0 ? 1.0 - length(p - ctr) / maxD : 0.0;
  if (m == 8) return 1.0 - l;
  if (m == 9) return crHash(int(floor(p.x)), int(floor(p.y)), 11);
  if (m == 10) return crNoise(p * uCloudK, 19);
  if (m == 12) {
    float dd = maxD > 0.0 ? length(p - ctr) / maxD : 0.0;
    return clamp(dd * 1.05 + 0.12 * sin(dd * 14.0 - uTime * 3.0), 0.0, 1.0);
  }
  if (m == 13) {
    float ang = atan(p.y - ctr.y, p.x - ctr.x) / 6.283185307179586 + 0.5;
    float dd = maxD > 0.0 ? length(p - ctr) / maxD : 0.0;
    return fract(ang + dd * 2.0);
  }
  if (m == 14) {
    float hx = abs(p.x - ctr.x) / max(1.0, ctr.x);
    float hy = abs(p.y - ctr.y) / max(1.0, ctr.y);
    return clamp(min(hx, hy), 0.0, 1.0);
  }
  if (m == 15) return clamp(floor(p.y / max(1.0, H / 9.0)) / 8.0, 0.0, 1.0);
  return W > 1.0 ? p.x / (W - 1.0) : 0.0;
}

/** 方向位置 + 所在格错落 + 噪声波动（CPU 的 crS） */
float crS(vec2 p, float l, ivec2 cell) {
  float s = crSpatial(p, l) + (crHash(cell.x, cell.y, 7) - 0.5) * uRough * ROUGH_K;
  if (uWave > 0.0) s += (crNoise(vec2(p.x * uWaveK + uTime * 0.4, p.y * uWaveK), 17) - 0.5) * uWave * WAVE_K;
  return clamp(s, 0.0, 1.0);
}

float crRank(float l) {
  return uK * (1.0 - sm(RANK_LO, RANK_HI, l));
}

float crTau(float s, float rank) {
  float t1 = T1_START + uSpan1 * s;
  float t2 = T2_START + T2_SPAN * s;
  return t1 + (t2 - t1) * rank;
}

struct CrCell {
  float g;
  vec3 col;
  float tau;
};

/** 一格：四象限采样 → 先后；要发光就再算亮灭、强度、颜色（CPU 版每格那一段） */
CrCell crCell(ivec2 c, bool glow) {
  CrCell r;
  r.g = 0.0;
  r.col = vec3(0.0);
  float bs = uBs;
  vec2 o = vec2(c) * bs;
  vec2 lim = uSize - 1.0;
  float qa = floor(bs * 0.25);
  float qb = floor(bs * 0.75);
  vec3 c0 = crPx(min(o + vec2(qa, qa), lim));
  vec3 c1 = crPx(min(o + vec2(qb, qa), lim));
  vec3 c2 = crPx(min(o + vec2(qa, qb), lim));
  vec3 c3 = crPx(min(o + vec2(qb, qb), lim));
  float l0 = luma(c0);
  float l1 = luma(c1);
  float l2 = luma(c2);
  float l3 = luma(c3);
  float lc = (l0 + l1 + l2 + l3) * 0.25;
  vec2 ctr = min(o + floor(bs * 0.5), lim);
  bool blocks = int(uReveal + 0.5) == 11;
  float s = blocks ? crHash(c.x, c.y, 13) : crS(ctr, lc, c);
  float rank = crRank(lc);
  r.tau = crTau(s, rank);
  if (!glow || uEnv <= 0.0) return r;
  float bc = uBand * (1.0 + BAND_DARK * rank);
  float band = 1.0 - sm(PLATEAU * bc, bc, abs(uU - r.tau));
  float lmax = max(max(l0, l1), max(l2, l3));
  float lmin = min(min(l0, l1), min(l2, l3));
  float sparkWin = SPARK * sm(0.22, 0.34, uU) * (1.0 - sm(0.6, 0.72, uU));
  float spark = sparkWin > 0.0 ? sparkWin * sm(0.12, 0.3, lmax - lmin) * sm(0.45, 0.6, lmax) : 0.0;
  float level = max(band, spark);
  if (level <= 0.0) return r;
  int tk = int(uTick + 0.5);
  if (crHash(c.x, c.y, 1000 + tk) >= ON_BASE + ON_BAND * level) return r;
  float inten = level * min(1.0, 0.8 + 0.4 * crHash(c.x, c.y, 3000 + tk));
  vec3 cm = (c0 + c1 + c2 + c3) * 0.25;
  float mx = max(max(cm.r, cm.g), cm.b);
  float g = uEdgeAmt * inten * sm(0.02, 0.12, mx) * uEnv;
  if (g <= 0.0) return r;
  vec3 n = clamp(1.0 - (1.0 - cm / max(mx, 1.0e-3)) * 1.15, 0.0, 1.0);
  if (crHash(c.x, c.y, 2000 + tk) < HOT_P) n += (uEdgeHot - n) * 0.5;
  r.g = g;
  r.col = n;
  return r;
}

void main() {
  vec4 src = texture(uTex, vUv);
  if (uU >= 1.0) {
    fragColor = src;
    return;
  }
  vec3 c = src.rgb;
  vec2 p = cpuPixel();
  float l = luma(c);
  float bs = uBs;
  ivec2 cell = ivec2(floor(p / bs));
  int reveal = int(uReveal + 0.5);
  int edge = int(uEdge + 0.5);
  bool grid = edge == 9;
  bool blocks = reveal == 11;
  float tau = 0.0;
  float gOwn = 0.0;
  vec3 colOwn = vec3(0.0);
  vec3 halo = vec3(0.0);
  if (grid) {
    vec2 f = (p + 0.5) / bs - 0.5;
    vec2 i0 = floor(f);
    vec2 t = f - i0;
    vec2 nmax = ceil(uSize / bs) - 1.0;
    ivec2 a = ivec2(clamp(i0, vec2(0.0), nmax));
    ivec2 b = ivec2(clamp(i0 + 1.0, vec2(0.0), nmax));
    CrCell c00 = crCell(a, true);
    CrCell c10 = crCell(ivec2(b.x, a.y), true);
    CrCell c01 = crCell(ivec2(a.x, b.y), true);
    CrCell c11 = crCell(b, true);
    halo = (c00.col * (c00.g * (1.0 - t.x) * (1.0 - t.y)) + c10.col * (c10.g * t.x * (1.0 - t.y))
      + c01.col * (c01.g * (1.0 - t.x) * t.y) + c11.col * (c11.g * t.x * t.y)) * HALO_K;
    // 自己那一格必在这四格里（左半格 → a 是左邻、b 是自己；右半格 → a 是自己）
    CrCell own = c11;
    if (cell.x == a.x && cell.y == a.y) own = c00;
    else if (cell.y == a.y) own = c10;
    else if (cell.x == a.x) own = c01;
    gOwn = own.g;
    colOwn = own.col;
    tau = own.tau;
  } else if (blocks) {
    tau = crCell(cell, false).tau;
  }
  if (!blocks) tau = crTau(crS(p, l, cell), crRank(l));
  float passed = sm(tau - PASS_SOFT, tau + PASS_SOFT, uU);
  float colorAmt = uFront > 0.5 ? passed : max(uCu, passed);
  float desat = uAmt * (1.0 - colorAmt);
  vec4 cl = vec4(c, l);
  vec3 st = uNoir > 0.5
    ? vec3(clamp(l * 1.75 - 96.0 / 255.0, 0.0, 1.0))
    : vec3(dot(uSR, cl), dot(uSG, cl), dot(uSB, cl)) + uSO;
  vec3 base = c + (st - c) * desat;
  float q = 0.0;
  float core = 1.0;
  if (grid) {
    vec2 lp = abs((p - vec2(cell) * bs + 0.5) / bs - 0.5) * 2.0;
    q = max(lp.x, lp.y);
    core = 1.0 - sm(CORE_IN, CORE_OUT, q);
  }
  if (uWashK > 0.0 && passed < 1.0) {
    float wa = uWashK * sm(WASH_LO, WASH_HI, l) * (1.0 - passed) * (grid ? 1.0 - TILE_K + TILE_K * core : 1.0);
    if (wa > 0.0) {
      float bl = luma(base);
      base += (vec3(bl + (1.0 - bl) * WASH_TO) - base) * wa;
    }
  }
  float edgeAll = uEdgeAmt * uEnv;
  if (grid) {
    vec3 add = vec3(0.0);
    if (gOwn > 0.0 && core > 0.0) {
      float wt = (1.0 - sm(WHITE_IN, WHITE_OUT, q)) * WHITE_K;
      add = clamp((colOwn + (uEdgeHot - colOwn) * wt) * (gOwn * core), 0.0, 1.0);
    }
    base = 1.0 - (1.0 - base) * (1.0 - add) * (1.0 - clamp(halo, 0.0, 1.0));
  } else if (edge != 0 && edgeAll > 0.002) {
    float d = uU - tau;
    if (edge == 1) {
      float kk = d / max(0.001, uBand);
      float gg = exp(-kk * kk);
      float e = gg * edgeAll;
      if (e > 0.002) {
        vec3 col = pow(uEdgeColor + (uEdgeHot - uEdgeColor) * gg, vec3(1.4));
        base += (col - base) * min(1.0, e);
      }
    } else if (edge >= 2 && edge <= 5) {
      float cs = uShapeCell;
      vec2 cg = floor(p / cs);
      int gx = int(cg.x);
      int gy = int(cg.y);
      vec2 sc = cg * cs + cs * 0.5 + vec2(crHash(gx, gy, 21) - 0.5, crHash(gx, gy, 22) - 0.5) * cs * 0.5;
      float ls = luma(crPx(clamp(floor(sc), vec2(0.0), uSize - 1.0)));
      ivec2 jc = ivec2(clamp(floor(sc / bs), vec2(0.0), ceil(uSize / bs) - 1.0));
      float s = blocks ? crHash(jc.x, jc.y, 13) : crS(sc, ls, jc);
      float kk = (uU - crTau(s, crRank(ls))) / max(0.001, uBand);
      float bandC = exp(-kk * kk);
      if (bandC > 0.03) {
        vec2 dd = p - sc;
        float R = uShapeR;
        float a = 0.0;
        if (edge == 4) {
          float qq = length(dd) / R;
          a = qq < 1.0 ? (1.0 - qq) * (1.0 - qq) : 0.0;
        } else if (edge == 3) {
          float X = dd.x / (R * 0.9);
          float Y = -dd.y / (R * 0.9) + 0.15;
          float tt = X * X + Y * Y - 1.0;
          float hh = tt * tt * tt - X * X * Y * Y * Y;
          a = hh <= 0.0 ? clamp(1.0 - length(vec2(X, Y)) / 1.5, 0.0, 1.0) : 0.0;
        } else {
          vec2 ad = abs(dd);
          float core0 = max(0.0, 1.0 - length(dd) / (R * 0.35));
          float armV = max(0.0, 1.0 - ad.x / (R * 0.14)) * max(0.0, 1.0 - ad.y / R);
          float armH = max(0.0, 1.0 - ad.y / (R * 0.14)) * max(0.0, 1.0 - ad.x / R);
          float tw = 0.65 + 0.35 * sin(uTime * 5.0 + float(gx * 7 + gy * 13));
          a = min(1.0, max(core0, max(armV, armH) * 1.15) * tw);
          if (edge == 5) a = min(1.0, a * 1.7);
        }
        if (a > 0.002) {
          float e = clamp(a * bandC * edgeAll, 0.0, 1.0);
          vec3 col = uEdgeColor + (uEdgeHot - uEdgeColor) * clamp(a * 1.2, 0.0, 1.0);
          base += (col - base) * e;
        }
      }
    } else {
      float band = 1.0 - sm(0.0, uBand, abs(d));
      float e = clamp(band * edgeAll, 0.0, 1.0);
      if (e > 0.002) {
        if (edge == 6) {
          int ix = int(p.x);
          int iy = int(p.y);
          if (crHash(ix, iy, 5000 + int(uTick16 + 0.5)) > 0.5) {
            vec3 col = crHash(ix, iy, 6000) > 0.5 ? uEdgeHot : uEdgeColor;
            base += (col - base) * e;
          }
        } else if (edge == 7) {
          float flick = 0.7 + 0.3 * crHash(cell.x, cell.y, 7000 + int(uTick14 + 0.5));
          bool onMain = ((cell.x + cell.y) & 1) == 0;
          vec3 col = onMain ? uEdgeColor : uEdgeHot * flick;
          base += (col - base) * e;
        } else if (edge == 8) {
          base += vec3(0.8, 140.0 * 0.55 / 255.0, 50.0 * 0.2 / 255.0) * e;
        }
      }
    }
  }
  fragColor = vec4(clamp(base, 0.0, 1.0), src.a);
}
`

function setVec4(
  gl: WebGL2RenderingContext,
  program: GlProgram,
  name: string,
  a: number,
  b: number,
  c: number,
  d: number
): void {
  const loc = uniformLoc(gl, program, name)
  if (loc) gl.uniform4f(loc, a, b, c, d)
}

function bindColorRestore(gl: WebGL2RenderingContext, program: GlProgram, plan: ColorRestorePlan): void {
  setFloat(gl, program, 'uU', plan.u)
  setFloat(gl, program, 'uCu', plan.cu)
  setFloat(gl, program, 'uEnv', plan.env)
  setFloat(gl, program, 'uWashK', plan.wash * plan.washRamp)
  setFloat(gl, program, 'uTick', plan.tick)
  setFloat(gl, program, 'uTick16', plan.tick16)
  setFloat(gl, program, 'uTick14', plan.tick14)
  setFloat(gl, program, 'uTime', plan.time)
  setFloat(gl, program, 'uAmt', plan.amount)
  const m = plan.styleM
  // 风格矩阵：CPU 版在 0~255 里乘，这里输入是 0~1，系数不变、常数项 /255
  setVec4(gl, program, 'uSR', m[0], m[1], m[2], m[3])
  setVec4(gl, program, 'uSG', m[5], m[6], m[7], m[8])
  setVec4(gl, program, 'uSB', m[10], m[11], m[12], m[13])
  setVec3(gl, program, 'uSO', [m[4] / 255, m[9] / 255, m[14] / 255])
  setFloat(gl, program, 'uNoir', plan.noir ? 1 : 0)
  setFloat(gl, program, 'uFront', plan.front ? 1 : 0)
  setFloat(gl, program, 'uK', plan.k)
  setFloat(gl, program, 'uSpan1', plan.span1)
  setFloat(gl, program, 'uReveal', plan.reveal)
  setFloat(gl, program, 'uRough', plan.rough)
  setFloat(gl, program, 'uWave', plan.wave)
  setFloat(gl, program, 'uWaveK', plan.waveK)
  setFloat(gl, program, 'uCloudK', plan.cloudK)
  setFloat(gl, program, 'uEdge', plan.edge)
  setFloat(gl, program, 'uBand', plan.band)
  setFloat(gl, program, 'uEdgeAmt', plan.edgeAmount)
  setFloat(gl, program, 'uShapeR', plan.shapeR)
  setFloat(gl, program, 'uShapeCell', plan.shapeCell)
  setVec3(gl, program, 'uEdgeColor', plan.edgeColor)
  setVec3(gl, program, 'uEdgeHot', plan.edgeHot)
  setFloat(gl, program, 'uBs', plan.bs)
}

export const GL_EFFECTS: Record<string, GlEffectDef> = {
  // ── 逐通道调色：一行数学，GPU 上几乎零成本 ──

  'fx-brightness': {
    // Canvas2D 版是 data += amount*255，这里在 0~1 空间等价于 += amount
    frag: `${FRAG_HEADER}uniform float uK;${SAMPLE}
  c = clamp(c + uK, 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uK', numParam(values, 'amount', 0.15))
  },

  'fx-exposure': {
    frag: `${FRAG_HEADER}uniform float uMul;${SAMPLE}
  c = clamp(c * uMul, 0.0, 1.0);
${END}`,
    bind: (gl, program, values) =>
      setFloat(gl, program, 'uMul', 2 ** numParam(values, 'stops', 0.35))
  },

  'fx-contrast': {
    // factor 完全照抄 Canvas2D 的 (259*(a*255+255))/(255*(259-a*255))，
    // 这是个经验公式，换成常见的 (c-0.5)*k+0.5 会得到不同的观感
    frag: `${FRAG_HEADER}uniform float uFactor;${SAMPLE}
  c = clamp((c - 0.5) * uFactor + 0.5, 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => {
      const amount = numParam(values, 'amount', 0.2)
      const factor = (259 * (amount * 255 + 255)) / (255 * (259 - amount * 255))
      setFloat(gl, program, 'uFactor', factor)
    }
  },

  'fx-saturate': {
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  float l = luma(c);
  c = clamp(vec3(l) + (c - vec3(l)) * uAmt, 0.0, 1.0);
${END}`,
    bind: (gl, program, values) =>
      setFloat(gl, program, 'uAmt', 1 + numParam(values, 'amount', 0.25))
  },

  'fx-grayscale': {
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  c = mix(c, vec3(luma(c)), uAmt);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 1))
  },

  'fx-invert': {
    // 照抄 data += (255 - data - data) * amount，等价于 c + (1-2c)*amount
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  c = clamp(c + (vec3(1.0) - c - c) * uAmt, 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 1))
  },

  'fx-sepia': {
    // 逐通道先 min(1,·) 再 mix —— 顺序和 Canvas2D 一致，先 mix 再 clamp 结果会偏亮
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 s = vec3(
    min(1.0, dot(c, vec3(0.393, 0.769, 0.189))),
    min(1.0, dot(c, vec3(0.349, 0.686, 0.168))),
    min(1.0, dot(c, vec3(0.272, 0.534, 0.131)))
  );
  c = mix(c, s, uAmt);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.85))
  },

  'fx-vignette': {
    // 超椭圆距离：|dx|^(2/round) + |dy|^(2/round) 再开 round/2 次方。
    // 归一化用 (size-1)/2 而不是 size/2 —— CPU 版就是拿 (width-1)/2 当中心和分母的，
    // 用 size/2 会有约 1/W 的比例偏差，暗角半径就对不上了。
    frag: `${FRAG_HEADER}uniform float uAmt;uniform float uSizeV;uniform float uRound;${SAMPLE}
  // 不能叫 half —— 那是 GLSL 的保留字，会在编译期报错
  vec2 mid = (uSize - vec2(1.0)) * 0.5;
  vec2 d = (cpuPixel() - mid) / max(vec2(1.0), mid);
  float e = 2.0 / max(0.05, uRound);
  float dist = pow(pow(abs(d.x), e) + pow(abs(d.y), e), uRound * 0.5);
  float t = clamp((dist - uSizeV) / max(0.05, 1.0 - uSizeV), 0.0, 1.0);
  c *= 1.0 - uAmt * t * t;
${END}`,
    bind: (gl, program, values) => {
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
      setFloat(gl, program, 'uSizeV', numParam(values, 'size', 0.55))
      setFloat(gl, program, 'uRound', numParam(values, 'round', 1))
    }
  },

  'fx-color': {
    // 五合一调色。运算顺序必须是 曝光→对比度→亮度→gamma→饱和度→色温→色调→影调分区→自然饱和度→曲线，
    // 换顺序结果就不一样（gamma 放最后会把已经加过的色温也压掉）。扩展项逐式照抄 colorGrade.ts / applyColorBox
    frag: `${FRAG_HEADER}
uniform float uBright;uniform float uContrast;uniform float uSat;uniform float uGamma;uniform float uTemp;
uniform float uExpMul;uniform float uTint;uniform float uHi;uniform float uSh;uniform float uWh;uniform float uBl;
uniform float uVib;uniform float uExtraOn;uniform float uCurveOn;
uniform float uCM[5];uniform float uTM[5];uniform float uCR[5];uniform float uTR[5];
uniform float uCG[5];uniform float uTG[5];uniform float uCB[5];uniform float uTB[5];
float evalCurve(float x, float ys[5], float ms[5]) {
  float v = clamp(x, 0.0, 1.0);
  float seg = min(floor(v * 4.0), 3.0);
  int i = int(seg);
  float t = v * 4.0 - seg;
  float t2 = t * t;
  float t3 = t2 * t;
  return (2.0 * t3 - 3.0 * t2 + 1.0) * ys[i] + (t3 - 2.0 * t2 + t) * 0.25 * ms[i]
    + (-2.0 * t3 + 3.0 * t2) * ys[i + 1] + (t3 - t2) * 0.25 * ms[i + 1];
}
${SAMPLE}
  if (a == 0.0) { fragColor = src; return; }
  c = c * uExpMul;
  c = (c - 0.5) * uContrast + 0.5 + uBright;
  c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / uGamma));
  float l = luma(c);
  c = vec3(l) + (c - vec3(l)) * uSat;
  c.r += uTemp * 0.18;
  c.b -= uTemp * 0.18;
  if (uExtraOn > 0.5) {
    c.g -= uTint * 0.12;
    c.r += uTint * 0.06;
    c.b += uTint * 0.06;
    float lt = luma(c);
    float sw = pow(clamp(1.0 - lt / 0.5, 0.0, 1.0), 2.0);
    float hw = pow(clamp((lt - 0.5) / 0.5, 0.0, 1.0), 2.0);
    float bw = pow(clamp(1.0 - lt / 0.25, 0.0, 1.0), 2.0);
    float ww = pow(clamp((lt - 0.75) / 0.25, 0.0, 1.0), 2.0);
    c += vec3(uSh * 0.25 * sw + uHi * 0.25 * hw + uBl * 0.15 * bw + uWh * 0.15 * ww);
    if (uVib != 0.0) {
      c = clamp(c, 0.0, 1.0);
      float k = 1.0 + uVib;
      if (uVib > 0.0) {
        float sat = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
        float skin = clamp((c.r - c.g) * 4.0, 0.0, 1.0) * clamp((c.g - c.b) * 4.0, 0.0, 1.0);
        k = 1.0 + uVib * (1.0 - sat) * (1.0 - 0.65 * skin);
      }
      float lv = luma(c);
      c = vec3(lv) + (c - vec3(lv)) * k;
    }
    if (uCurveOn > 0.5) {
      c.r = evalCurve(evalCurve(c.r, uCM, uTM), uCR, uTR);
      c.g = evalCurve(evalCurve(c.g, uCM, uTM), uCG, uTG);
      c.b = evalCurve(evalCurve(c.b, uCM, uTM), uCB, uTB);
    }
  }
  c = clamp(c, 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => {
      setFloat(gl, program, 'uBright', numParam(values, 'brightness', 0))
      setFloat(gl, program, 'uContrast', numParam(values, 'contrast', 1))
      setFloat(gl, program, 'uSat', numParam(values, 'saturation', 1))
      setFloat(gl, program, 'uGamma', Math.min(3, Math.max(0.2, numParam(values, 'gamma', 1))))
      setFloat(gl, program, 'uTemp', numParam(values, 'temperature', 0))
      const extra = readColorGradeExtra(values)
      setFloat(gl, program, 'uExpMul', 2 ** extra.exposure)
      setFloat(gl, program, 'uExtraOn', extra.identity ? 0 : 1)
      setFloat(gl, program, 'uTint', extra.tint)
      setFloat(gl, program, 'uHi', extra.highlights)
      setFloat(gl, program, 'uSh', extra.shadows)
      setFloat(gl, program, 'uWh', extra.whites)
      setFloat(gl, program, 'uBl', extra.blacks)
      setFloat(gl, program, 'uVib', extra.vibrance)
      setFloat(gl, program, 'uCurveOn', extra.curvesActive ? 1 : 0)
      const arrays: Array<[string, number[]]> = [
        ['uCM', extra.curves.M.ys], ['uTM', extra.curves.M.ms],
        ['uCR', extra.curves.R.ys], ['uTR', extra.curves.R.ms],
        ['uCG', extra.curves.G.ys], ['uTG', extra.curves.G.ms],
        ['uCB', extra.curves.B.ys], ['uTB', extra.curves.B.ms]
      ]
      for (const [name, data] of arrays) {
        // 数组 uniform 按名字取到的就是 [0] 的位置；GLSL 优化掉没用到的数组时拿到 null，跳过即可
        const loc = uniformLoc(gl, program, name)
        if (loc) gl.uniform1fv(loc, new Float32Array(data))
      }
    }
  },

  'fx-hue': {
    frag: `${FRAG_HEADER}${HSL_HELPERS}uniform float uShift;uniform float uSat;${SAMPLE}
  if (a == 0.0) { fragColor = src; return; }
  vec3 hsl = rgb2hsl(c);
  hsl.x = fract(hsl.x + uShift + 1.0);
  hsl.y = clamp(hsl.y * uSat, 0.0, 1.0);
  c = hsl2rgb(hsl);
${END}`,
    bind: (gl, program, values) => {
      setFloat(gl, program, 'uShift', numParam(values, 'hue', 0) / 360)
      setFloat(gl, program, 'uSat', numParam(values, 'saturation', 1))
    }
  },

  // ── 需要采样邻域的：这类在 CPU 上最贵（每像素多次数组寻址），GPU 上是白送的 ──

  'fx-mosaic': {
    // CPU 版取每个格子**左上角**那个像素的颜色铺满整格，这里照抄：
    // 用 cpuPixel 算出格子原点，再按 CPU 坐标系取样
    frag: `${FRAG_HEADER}uniform float uCell;
void main() {
  vec2 cell = floor(cpuPixel() / uCell) * uCell;
  fragColor = sampleCpu(cell);
}
`,
    bind: (gl, program, values) =>
      setFloat(gl, program, 'uCell', Math.max(2, Math.round(numParam(values, 'size', 12))))
  },

  'fx-sharpen': {
    // 核和 CPU 版一致：blur = (上下左右 + 中心*4)/8，再 center + (center-blur)*amount*2。
    // 边界那一圈 CPU 版是**跳过不处理**的（循环从 1 到 size-1），这里同样原样返回，
    // 否则边缘 1px 会和 Canvas2D 路径不一样。
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = sampleCpu(px);
  if (px.x < 1.0 || px.y < 1.0 || px.x > uSize.x - 2.0 || px.y > uSize.y - 2.0) {
    fragColor = src;
    return;
  }
  vec3 c = src.rgb;
  vec3 l = sampleCpu(px + vec2(-1.0, 0.0)).rgb;
  vec3 r = sampleCpu(px + vec2(1.0, 0.0)).rgb;
  // CPU 版的 i-width*4 / i+width*4 是「上一行 / 下一行」，在 y 向下的坐标里就是 -1 / +1
  vec3 u = sampleCpu(px + vec2(0.0, -1.0)).rgb;
  vec3 d = sampleCpu(px + vec2(0.0, 1.0)).rgb;
  vec3 blur = (l + r + u + d + c * 4.0) / 8.0;
  fragColor = vec4(clamp(c + (c - blur) * uAmt * 2.0, 0.0, 1.0), src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.55))
  },

  'fx-outline': {
    // 多 pass，见上面 outlinePasses 的说明；frag / bind 不用
    frag: '',
    bind: () => undefined,
    passes: outlinePasses,
    // 羽化、发光都打开：预编译时把 8 个程序一次编齐
    warmValues: { softness: 1, glow: 1, glowSize: 8 },
    // 环形刻度要全图求重心 / 平均半径，留在 Canvas2D
    supports: (values) => strParam(values, 'lineStyle', 'solid') !== 'ring'
  },

  'fx-colorkey': {
    // 距离归一化用 441.67（= sqrt(3)*255），和 Canvas2D 版一致
    frag: `${FRAG_HEADER}
uniform vec3 uKey;uniform float uSimilarity;uniform float uBlend;uniform float uInvert;
${SAMPLE}
  float dist = length((c - uKey) * 255.0) / 441.67;
  float keep = clamp((dist - uSimilarity) / uBlend, 0.0, 1.0);
  keep = mix(keep, 1.0 - keep, uInvert);
  a *= keep;
${END}`,
    bind: (gl, program, values) => {
      setVec3(gl, program, 'uKey', hexToVec3(strParam(values, 'color', '#ffffff'), HEX_GREEN))
      setFloat(gl, program, 'uSimilarity', numParam(values, 'similarity', 0.12))
      setFloat(gl, program, 'uBlend', Math.max(0.0001, numParam(values, 'blend', 0.06)))
      setFloat(gl, program, 'uInvert', boolParam(values, 'invert', false) ? 1 : 0)
    }
  },

  // ── 几何变形：CPU 上每像素都要重新寻址一次源数组（还要先整体拷一份），
  //    是逐像素效果里第二贵的一批。GPU 上这就是一次纹理采样，白送。 ──

  'fx-fisheye': {
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec2 d = px - ctr;
  float maxR = length(ctr);
  float r = length(d) / maxR;
  float k = 1.0 + uAmt * r * r;
  fragColor = sampleCpu(ctr + d * k);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
  },

  'fx-swirl': {
    /**
     * 漩涡：按半径衰减的旋转角。
     *
     * CPU 版是 atan2 求角 + 加偏移 + cos/sin 还原。这里换成旋转矩阵直接转向量：
     * cos(a+δ)*r ≡ dx·cosδ − dy·sinδ，恒等式，但不用 atan2，
     * 而且 δ 是个小角，float32 下 cos/sin 的相对精度比在大角度上高得多。
     */
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec2 d = px - ctr;
  float t = 1.0 - clamp(length(d) / length(ctr), 0.0, 1.0);
  float phi = uAmt * t * t;
  float cs = cos(phi);
  float sn = sin(phi);
  fragColor = sampleCpu(ctr + vec2(d.x * cs - d.y * sn, d.y * cs + d.x * sn));
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 1.2))
  },

  'fx-ripple': {
    // 同 fx-tunnel：只改半径不改方向，所以沿原方向缩放即可，不必绕 atan2 一圈
    frag: `${FRAG_HEADER}uniform float uAmp;uniform float uFreq;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec2 d = px - ctr;
  float r = length(d);
  if (r <= 0.0) {
    fragColor = sampleCpu(ctr);
    return;
  }
  float shift = sin(r / max(1.0, uFreq) * 6.283185307179586) * uAmp;
  fragColor = sampleCpu(ctr + d * ((r + shift) / r));
}
`,
    bind: (gl, program, values) => {
      setFloat(gl, program, 'uAmp', numParam(values, 'amount', 8))
      setFloat(gl, program, 'uFreq', numParam(values, 'freq', 10))
    }
  },

  // bulge 与 pinch 在 CPU 版共用 applyRadiusWarp，只差 invert 标志，这里也共用同一段着色器
  'fx-bulge': {
    frag: `${FRAG_HEADER}uniform float uAmt;uniform float uInvert;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec2 d = px - ctr;
  float maxR = length(ctr);
  float t = 1.0 - clamp(length(d) / maxR, 0.0, 1.0);
  float k = uInvert > 0.5 ? 1.0 - uAmt * t : 1.0 + uAmt * t;
  fragColor = sampleCpu(ctr + d * k);
}
`,
    bind: (gl, program, values) => {
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
      setFloat(gl, program, 'uInvert', 0)
    }
  },

  'fx-pinch': {
    frag: `${FRAG_HEADER}uniform float uAmt;uniform float uInvert;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec2 d = px - ctr;
  float maxR = length(ctr);
  float t = 1.0 - clamp(length(d) / maxR, 0.0, 1.0);
  float k = uInvert > 0.5 ? 1.0 - uAmt * t : 1.0 + uAmt * t;
  fragColor = sampleCpu(ctr + d * k);
}
`,
    bind: (gl, program, values) => {
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
      setFloat(gl, program, 'uInvert', 1)
    }
  },

  'fx-tunnel': {
    /**
     * 隧道：半径做幂变换，角度不变。
     *
     * CPU 版写的是 atan2 求角 → cos/sin 还原方向。这里改成沿原方向缩放：
     * cos(atan2(dy,dx)) * L 恒等于 dx/r * L，数学上完全一样，
     * 但少了 atan2 + cos/sin 三次超越函数。float32 下这三次的误差会被半径放大，
     * 落在最近邻取整的 .5 边界上就会挑到隔壁像素 —— 实测能差出十几个点。
     */
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec2 d = px - ctr;
  float maxR = length(ctr);
  float rpx = length(d);
  if (rpx <= 0.0) {
    fragColor = sampleCpu(ctr);
    return;
  }
  float nr = pow(rpx / maxR, 1.0 + uAmt * 0.8);
  fragColor = sampleCpu(ctr + d * (nr * maxR / rpx));
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.85))
  },

  'fx-kaleido': {
    // 把角度折进一个扇区再镜像回来。offset 让整体可旋转，
    // 所以 y 方向绝不能弄错 —— 翻了 y 万花筒的镜像轴就歪了
    frag: `${FRAG_HEADER}uniform float uSector;uniform float uOffset;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec2 d = px - ctr;
  float r = length(d);
  float wrap = uSector * 2.0;
  float ang = atan(d.y, d.x) - uOffset;
  // GLSL 的 mod 对负数也返回 [0, wrap)，和 JS 里那两次取模等价
  ang = mod(ang, wrap);
  ang = ang > uSector ? wrap - ang : ang;
  ang += uOffset;
  fragColor = sampleCpu(ctr + vec2(cos(ang), sin(ang)) * r);
}
`,
    bind: (gl, program, values) => {
      const segments = Math.max(2, Math.round(numParam(values, 'segments', 6)))
      setFloat(gl, program, 'uSector', Math.PI / segments)
      setFloat(gl, program, 'uOffset', (numParam(values, 'rotate', 0) * Math.PI) / 180)
    }
  },

  'fx-tile': {
    frag: `${FRAG_HEADER}uniform float uTiles;
void main() {
  vec2 px = cpuPixel();
  // 源坐标非负，GLSL 的 mod 直接等价于 CPU 版那个 ((v % n) + n) % n
  fragColor = sampleCpu(mod(px * uTiles, uSize));
}
`,
    bind: (gl, program, values) =>
      setFloat(gl, program, 'uTiles', Math.max(1, numParam(values, 'tiles', 3)))
  },

  'fx-polar': {
    // maxR 用 min(cx, cy)（不是对角线），amount 是「往极坐标位置插值多少」
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  float maxR = min(ctr.x, ctr.y);
  vec2 uv01 = px / uSize;
  float ang = (uv01.x - 0.5) * 6.283185307179586;
  float r = uv01.y * maxR;
  vec2 target = ctr + vec2(cos(ang), sin(ang)) * r;
  fragColor = sampleCpu(px + (target - px) * uAmt);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 1))
  },

  // ── 调色补完：和第一批同类，一行数学 ──

  'fx-temperature': {
    // CPU 版只动 R 和 B，G 不碰
    frag: `${FRAG_HEADER}uniform float uT;${SAMPLE}
  c.r = clamp(c.r + uT * (48.0 / 255.0), 0.0, 1.0);
  c.b = clamp(c.b - uT * (48.0 / 255.0), 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uT', numParam(values, 'amount', 0.35))
  },

  'fx-gamma': {
    // CPU 版查表 lut[v] = 255*(v/255)^g，等价于 c^g（注意是乘幂不是 1/g）
    frag: `${FRAG_HEADER}uniform float uG;${SAMPLE}
  c = pow(clamp(c, 0.0, 1.0), vec3(uG));
${END}`,
    bind: (gl, program, values) =>
      setFloat(gl, program, 'uG', Math.max(0.2, numParam(values, 'amount', 0.7)))
  },

  'fx-highlights': {
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  float t = clamp((luma(c) - 0.55) / 0.45, 0.0, 1.0);
  c = clamp(c * (1.0 + uAmt * t), 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', -0.25))
  },

  'fx-lift': {
    // CPU 里是 clamp(1 - luma/255/0.5)，即 1 - luma01/0.5
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  float t = clamp(1.0 - luma(c) / 0.5, 0.0, 1.0);
  c = clamp(c + uAmt * (70.0 / 255.0) * t, 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.25))
  },

  'fx-clarity': {
    // 3x3 亮度均值做局部对比，mid 让中间调最强、黑白两头不动。边界一圈 CPU 版跳过
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = sampleCpu(px);
  if (px.x < 1.0 || px.y < 1.0 || px.x > uSize.x - 2.0 || px.y > uSize.y - 2.0) {
    fragColor = src;
    return;
  }
  float l = luma(src.rgb);
  float mid = 1.0 - abs(l - 0.5) * 2.0;
  float blur = 0.0;
  for (int oy = -1; oy <= 1; oy++) {
    for (int ox = -1; ox <= 1; ox++) {
      blur += luma(sampleCpu(px + vec2(float(ox), float(oy))).rgb);
    }
  }
  blur /= 9.0;
  float sharpen = (l - blur) * uAmt * mid;
  fragColor = vec4(clamp(src.rgb + sharpen, 0.0, 1.0), src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
  },

  'fx-fade': {
    // 往 (145,140,135) 这个灰去插值，不夹 clamp（CPU 版也没夹，靠 Uint8ClampedArray）
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 target = vec3(145.0, 140.0, 135.0) / 255.0;
  c = clamp(c + (target - c) * uAmt, 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.4))
  },

  'fx-cinematic': {
    // 高光偏暖、暗部偏青，经典的青橙分离。系数照抄，别对称化
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  float t = luma(c);
  float shadow = 1.0 - t;
  c.r = clamp(c.r + ((40.0 - 18.0) * t * uAmt - 12.0 * shadow * uAmt) / 255.0, 0.0, 1.0);
  c.g = clamp(c.g + (6.0 * t * uAmt + 8.0 * shadow * uAmt) / 255.0, 0.0, 1.0);
  c.b = clamp(c.b + (-22.0 * t * uAmt + 28.0 * shadow * uAmt) / 255.0, 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.55))
  },

  'fx-cyberpunk': {
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 s = c;
  c.r = clamp(s.r + (s.r * 0.25 + s.b * 0.2 - s.g * 0.1) * uAmt, 0.0, 1.0);
  c.g = clamp(s.g + (s.g * 0.05 - s.r * 0.15) * uAmt, 0.0, 1.0);
  c.b = clamp(s.b + (s.b * 0.35 + s.r * 0.1 - s.g * 0.05) * uAmt, 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.65))
  },

  'fx-lomo': {
    // 三通道各自不同的饱和增益 + 偏移，最后再压一层暗角
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = sampleCpu(px);
  vec3 c = src.rgb;
  float l = luma(c);
  c.r = clamp(l + (c.r - l) * (1.0 + uAmt * 0.7) + 8.0 * uAmt / 255.0, 0.0, 1.0);
  c.g = clamp(l + (c.g - l) * (1.0 + uAmt * 0.55) + 18.0 * uAmt / 255.0, 0.0, 1.0);
  c.b = clamp(l + (c.b - l) * (1.0 + uAmt * 0.4) - 10.0 * uAmt / 255.0, 0.0, 1.0);
  vec2 ctr = uSize * 0.5;
  float maxR = length(ctr);
  float vig = 1.0 - clamp((length(px - ctr) / maxR - 0.35) * uAmt * 1.4, 0.0, 0.75);
  fragColor = vec4(c * vig, src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.7))
  },

  'fx-bleach': {
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  float l = luma(c);
  vec3 target = vec3(
    min(1.0, l + (1.0 - l) * 0.35),
    min(1.0, l + (1.0 - l) * 0.25),
    min(1.0, l + (1.0 - l) * 0.15)
  );
  c = mix(c, target, uAmt);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
  },

  'fx-night': {
    // 夜视绿：G 抬到 1.35 倍并 min(1)，R/B 压到很低
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  float l = luma(c);
  c = mix(c, vec3(l * 0.15, min(1.0, l * 1.35), l * 0.2), uAmt);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.8))
  },

  'fx-vibrance': {
    // 已经饱和的地方少加、灰的地方多加，所以增益跟当前饱和度反相关
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  float mx = max(max(c.r, c.g), c.b);
  float avg = (c.r + c.g + c.b) / 3.0;
  float sat = mx - avg;
  float t = uAmt * (1.0 - sat);
  float l = luma(c);
  c = clamp(vec3(l) + (c - vec3(l)) * (1.0 + t), 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.35))
  },

  'fx-threshold': {
    frag: `${FRAG_HEADER}uniform float uLevel;${SAMPLE}
  c = vec3(luma(c) >= uLevel ? 1.0 : 0.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uLevel', numParam(values, 'level', 0.5))
  },

  'fx-posterize': {
    // step 是 0~255 空间的，这里换算成 0~1；round 必须按 255 空间算才和 CPU 一致
    frag: `${FRAG_HEADER}uniform float uStep;${SAMPLE}
  c = vec3(q8(quantLevel(px255(c.r), uStep) * uStep), q8(quantLevel(px255(c.g), uStep) * uStep), q8(quantLevel(px255(c.b), uStep) * uStep)) / 255.0;
${END}`,
    bind: (gl, program, values) => {
      const levels = Math.max(2, Math.round(numParam(values, 'levels', 4)))
      setFloat(gl, program, 'uStep', 255 / (levels - 1))
    }
  },

  'fx-solarize': {
    // 阈值是 127（0~255），换到 0~1 是 127/255
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 flipped = vec3(
    c.r * 255.0 > 127.0 ? 1.0 - c.r : c.r,
    c.g * 255.0 > 127.0 ? 1.0 - c.g : c.g,
    c.b * 255.0 > 127.0 ? 1.0 - c.b : c.b
  );
  c = mix(c, flipped, uAmt);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.7))
  },

  'fx-duotone': {
    // 整幅只剩两个色，按亮度插值。原色完全丢掉
    frag: `${FRAG_HEADER}uniform vec3 uShadow;uniform vec3 uHighlight;${SAMPLE}
  c = mix(uShadow, uHighlight, luma(c));
${END}`,
    bind: (gl, program, values) => {
      setVec3(gl, program, 'uShadow', hexToVec3(strParam(values, 'shadow', '#0f172a'), HEX_GREEN))
      setVec3(gl, program, 'uHighlight', hexToVec3(strParam(values, 'highlight', '#f59e0b'), HEX_GREEN))
    }
  },

  'fx-tint': {
    frag: `${FRAG_HEADER}uniform vec3 uColor;uniform float uAmt;${SAMPLE}
  c = mix(c, uColor, uAmt);
${END}`,
    bind: (gl, program, values) => {
      setVec3(gl, program, 'uColor', hexToVec3(strParam(values, 'color', '#38bdf8'), HEX_GREEN))
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.35))
    }
  },

  // ── 模糊 / 卷积：CPU 上每个像素要采样十几次并累加，GPU 上是白送 ──

  'fx-motionblur': {
    // 沿角度方向按步长 2 采样，从 -length 到 +length。循环上界给常量再 break，
    // 部分驱动对非常量上界的循环优化很差
    frag: `${FRAG_HEADER}uniform float uLen;uniform vec2 uDir;
void main() {
  vec2 px = cpuPixel();
  vec4 sum = vec4(0.0);
  float n = 0.0;
  for (int t = 0; t < 256; t++) {
    float k = -uLen + float(t) * 2.0;
    if (k > uLen) break;
    sum += sampleCpu(px + uDir * k);
    n += 1.0;
  }
  fragColor = sum / max(1.0, n);
}
`,
    bind: (gl, program, values) => {
      const length = Math.max(1, Math.round(numParam(values, 'amount', 12)))
      const angle = (numParam(values, 'angle', 0) * Math.PI) / 180
      setFloat(gl, program, 'uLen', length)
      const loc = uniformLoc(gl, program, 'uDir')
      if (loc) gl.uniform2f(loc, Math.cos(angle), Math.sin(angle))
    }
  },

  'fx-radialblur': {
    /**
     * 绕中心转着采样：15 个 tap（CPU 版 taps=7，-7..7）。
     *
     * 每个 tap 都是把原向量转一个小角度，所以用旋转矩阵而不是 atan2 + cos/sin：
     * 十五个 tap 各自的取整误差会叠加，用 atan2 的写法实测有 7% 像素差到 16 个色阶。
     */
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec2 d = px - ctr;
  vec3 sum = vec3(0.0);
  for (int t = -7; t <= 7; t++) {
    float phi = float(t) * 0.045 * uAmt;
    float cs = cos(phi);
    float sn = sin(phi);
    sum += sampleCpu(ctr + vec2(d.x * cs - d.y * sn, d.y * cs + d.x * sn)).rgb;
  }
  fragColor = vec4(sum / 15.0, sampleCpu(px).a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
  },

  'fx-zoomblur': {
    // 朝中心逐级缩小采样，8 个 tap（CPU 版 taps=8，t=0..7）
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec3 sum = vec3(0.0);
  for (int t = 0; t < 8; t++) {
    float s = 1.0 - (float(t) / 8.0) * uAmt * 0.55;
    sum += sampleCpu(ctr + (px - ctr) * s).rgb;
  }
  fragColor = vec4(sum / 8.0, sampleCpu(px).a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.4))
  },

  'fx-frost': {
    /**
     * 磨砂玻璃：随机抖动采样 + 整体提亮。
     *
     * CPU 版用的是 Math.random()，**每帧都不一样**（画面本身在沸腾）。
     * 这里改用「像素坐标 + 时间」的哈希：同样在动，但同一时刻是确定的。
     * 所以这个效果做不到逐像素一致 —— 它在 CPU 上也做不到。
     */
    frag: `${FRAG_HEADER}uniform float uRadius;uniform float uSeed;
void main() {
  vec2 px = cpuPixel();
  vec2 jitter = vec2(
    hash(px + vec2(uSeed, 0.0)) - 0.5,
    hash(px + vec2(0.0, uSeed + 7.3)) - 0.5
  ) * uRadius * 2.0;
  vec4 s = sampleCpu(px + jitter);
  fragColor = vec4(
    clamp(s.r * 0.85 + 40.0 / 255.0, 0.0, 1.0),
    clamp(s.g * 0.9 + 30.0 / 255.0, 0.0, 1.0),
    clamp(s.b * 0.95 + 35.0 / 255.0, 0.0, 1.0),
    s.a
  )
;
}
`,
    bind: (gl, program, values, ctx) => {
      const amount = numParam(values, 'amount', 0.45)
      setFloat(gl, program, 'uRadius', Math.max(1, Math.round(amount * 6)))
      // 用片段内时间当种子，保持 CPU 版那种「一直在动」的观感
      setFloat(gl, program, 'uSeed', ctx.time * 60)
    }
  },

  'fx-watercolor': {
    // 抖动是整数哈希 ((x*17+y*13) % (2r+1)) - r，确定性的，可以逐像素一致
    frag: `${FRAG_HEADER}uniform float uRadius;
void main() {
  vec2 px = cpuPixel();
  float span = uRadius * 2.0 + 1.0;
  float jx = mod(px.x * 17.0 + px.y * 13.0, span) - uRadius;
  float jy = mod(px.x * 7.0 + px.y * 19.0, span) - uRadius;
  // CPU 版是先各自 clamp 到画面内再取样
  vec2 j = clamp(px + vec2(jx, jy), vec2(0.0), uSize - vec2(1.0));
  vec4 base = sampleCpu(px);
  vec4 off = sampleCpu(j);
  fragColor = vec4(base.rgb * 0.35 + off.rgb * 0.65, base.a);
}
`,
    bind: (gl, program, values) =>
      setFloat(gl, program, 'uRadius', Math.max(1, Math.round(numParam(values, 'radius', 4))))
  },

  'fx-oilpaint': {
    // 按 radius×radius 的块求均值再铺满整块。块内取样越界时 CPU 版是 min(size-1, ...)
    frag: `${FRAG_HEADER}uniform float uRadius;
void main() {
  vec2 px = cpuPixel();
  vec2 origin = floor(px / uRadius) * uRadius;
  vec3 sum = vec3(0.0);
  float n = 0.0;
  for (int oy = 0; oy < 32; oy++) {
    if (float(oy) >= uRadius) break;
    for (int ox = 0; ox < 32; ox++) {
      if (float(ox) >= uRadius) break;
      vec2 s = min(origin + vec2(float(ox), float(oy)), uSize - vec2(1.0));
      sum += sampleCpu(s).rgb;
      n += 1.0;
    }
  }
  fragColor = vec4(sum / max(1.0, n), sampleCpu(px).a);
}
`,
    bind: (gl, program, values) =>
      // 循环上界写死 32，radius 也夹到 32，超过就退回 Canvas2D 的行为不一致，宁可夹住
      setFloat(gl, program, 'uRadius', Math.min(32, Math.max(1, Math.round(numParam(values, 'radius', 3)))))
  },

  // ── 风格化 ──

  'fx-crt': {
    // 桶形畸变 + 隔行扫描线 + 暗角。畸变中心归一化用 cx/cy（不是对角线）
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec2 ctr = uSize * 0.5;
  vec2 d = (px - ctr) / ctr;
  float r2 = dot(d, d);
  float k = 1.0 + uAmt * 0.12 * r2;
  // CPU 版先 clamp 到画面内再 round，顺序不能换
  vec2 s = clamp(ctr + (px - ctr) * k, vec2(0.0), uSize - vec2(1.0));
  float scan = mod(px.y, 2.0) < 1.0 ? 1.0 : 1.0 - uAmt * 0.28;
  float vig = 1.0 - clamp(r2 * uAmt * 0.55, 0.0, 0.7);
  vec4 src = sampleCpu(s);
  fragColor = vec4(src.rgb * scan * vig, src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.65))
  },

  /**
   * fx-sketch 没有 GL 实现，故意的。
   *
   * CPU 版是**原地反馈滤波**：先整幅转灰写回 data，第二遍求梯度时读的还是 data，
   * 而左邻居和上邻居在本轮已经被写成描边值了。也就是说每个像素的结果依赖
   * 它左边和上面那个像素的结果，是一条串行的递推链。
   *
   * 片元着色器天生并行，表达不了这种依赖。硬写成「干净的灰度梯度」实测有
   * 九成以上像素对不上（最大差 255），画面明显不是同一张，所以留给 Canvas2D。
   */

  'fx-cartoon': {
    /**
     * 梯度取的是**原图红通道**（CPU 里 src[i±4] 就是 R），不是亮度。
     *
     * 两处必须在 0~255 整数域里算：
     * - 梯度：mag > 48 是硬判定，浮点域算出来的 48.000001 会让边界像素多描一道边
     * - 分级：CPU 写回 Uint8ClampedArray 时会取整（levels=5 时 127.5 → 128），
     *   下一步的 *0.25 读的是取整后的值
     */
    frag: `${FRAG_HEADER}uniform float uStep;
void main() {
  vec2 px = cpuPixel();
  vec4 src = sampleCpu(px);
  vec3 v = px255(src.rgb);
  vec3 posterized = vec3(
    q8(quantLevel(v.r, uStep) * uStep),
    q8(quantLevel(v.g, uStep) * uStep),
    q8(quantLevel(v.b, uStep) * uStep)
  );
  if (px.x < 1.0 || px.y < 1.0 || px.x > uSize.x - 2.0 || px.y > uSize.y - 2.0) {
    fragColor = vec4(posterized / 255.0, src.a);
    return;
  }
  float gx = px255(sampleCpu(px + vec2(1.0, 0.0)).r) - px255(sampleCpu(px - vec2(1.0, 0.0)).r);
  float gy = px255(sampleCpu(px + vec2(0.0, 1.0)).r) - px255(sampleCpu(px - vec2(0.0, 1.0)).r);
  float mag = sqrt(gx * gx + gy * gy);
  vec3 outv = posterized;
  if (mag > 48.0) outv = vec3(q8(outv.r * 0.25), q8(outv.g * 0.25), q8(outv.b * 0.25));
  fragColor = vec4(outv / 255.0, src.a);
}
`,
    bind: (gl, program, values) => {
      const levels = Math.max(2, Math.round(numParam(values, 'levels', 5)))
      setFloat(gl, program, 'uStep', 255 / (levels - 1))
    }
  },

  'fx-comic': {
    // = cartoon(levels 默认 4) + 每隔 3 像素点一下暖色。量化处理同 fx-cartoon
    frag: `${FRAG_HEADER}uniform float uStep;
void main() {
  vec2 px = cpuPixel();
  vec4 src = sampleCpu(px);
  vec3 v = px255(src.rgb);
  vec3 out0 = vec3(
    q8(quantLevel(v.r, uStep) * uStep),
    q8(quantLevel(v.g, uStep) * uStep),
    q8(quantLevel(v.b, uStep) * uStep)
  );
  if (px.x >= 1.0 && px.y >= 1.0 && px.x <= uSize.x - 2.0 && px.y <= uSize.y - 2.0) {
    float gx = px255(sampleCpu(px + vec2(1.0, 0.0)).r) - px255(sampleCpu(px - vec2(1.0, 0.0)).r);
    float gy = px255(sampleCpu(px + vec2(0.0, 1.0)).r) - px255(sampleCpu(px - vec2(0.0, 1.0)).r);
    if (sqrt(gx * gx + gy * gy) > 48.0) {
      out0 = vec3(q8(out0.r * 0.25), q8(out0.g * 0.25), q8(out0.b * 0.25));
    }
  }
  if (mod(px.x, 3.0) < 1.0 && mod(px.y, 3.0) < 1.0) {
    out0.r = min(255.0, out0.r + 18.0);
    out0.g = min(255.0, out0.g + 8.0);
  }
  fragColor = vec4(out0 / 255.0, src.a);
}
`,
    bind: (gl, program, values) => {
      const levels = Math.max(2, Math.round(numParam(values, 'levels', 4)))
      setFloat(gl, program, 'uStep', 255 / (levels - 1))
    }
  },

  'fx-halftone': {
    // 白底 + 网点。网点圆心在 size*(k+0.5)，半径随亮度反相关，点内取该点颜色的 0.2 倍
    frag: `${FRAG_HEADER}uniform float uCell;
void main() {
  vec2 px = cpuPixel();
  float a = sampleCpu(px).a;
  vec2 k = floor(px / uCell);
  // CPU 循环起点是 size/2，步长 size → 圆心 = size*(k+0.5)
  vec2 center = (k + 0.5) * uCell;
  // 取样点用 floor(center)，和 CPU 的 Math.floor(cy)/Math.floor(cx) 一致
  vec4 dot0 = sampleCpu(floor(center));
  float rad = (1.0 - luma(dot0.rgb)) * (uCell * 0.48);
  fragColor = distance(px, center) <= rad ? vec4(dot0.rgb * 0.2, a) : vec4(1.0, 1.0, 1.0, a);
}
`,
    bind: (gl, program, values) =>
      setFloat(gl, program, 'uCell', Math.max(3, Math.round(numParam(values, 'size', 6))))
  },

  'fx-led': {
    // 黑底方格：每格取中心色铺内部，格子边上留 1px 黑缝
    frag: `${FRAG_HEADER}uniform float uCell;
void main() {
  vec2 px = cpuPixel();
  vec2 origin = floor(px / uCell) * uCell;
  vec2 off = px - origin;
  if (off.x < 1.0 || off.y < 1.0 || off.x >= uCell - 1.0 || off.y >= uCell - 1.0) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  float halfCell = floor(uCell * 0.5);
  vec2 s = min(origin + vec2(halfCell), uSize - vec2(1.0));
  fragColor = vec4(sampleCpu(s).rgb, 1.0);
}
`,
    bind: (gl, program, values) =>
      setFloat(gl, program, 'uCell', Math.max(3, Math.round(numParam(values, 'size', 8))))
  },

  'fx-gameboy': {
    // 四级灰阶查表后染成 GB 绿
    frag: `${FRAG_HEADER}uniform float uContrast;${SAMPLE}
  float l = clamp((luma(c) * 255.0 - 128.0) * uContrast + 128.0, 0.0, 255.0);
  int idx = int(min(3.0, floor(l / 256.0 * 4.0)));
  float v = idx == 0 ? 15.0 : (idx == 1 ? 72.0 : (idx == 2 ? 140.0 : 210.0));
  c = vec3(v * 0.35, v, v * 0.28) / 255.0;
${END}`,
    bind: (gl, program, values) =>
      setFloat(gl, program, 'uContrast', 1 + numParam(values, 'amount', 0.2))
  },

  'fx-dither': {
    // 有序抖动：8 级 Bayer 近似，((x*3+y*5)%8)/8 - 0.5
    frag: `${FRAG_HEADER}uniform float uStep;
void main() {
  vec2 px = cpuPixel();
  vec4 src = sampleCpu(px);
  float bay = mod(px.x * 3.0 + px.y * 5.0, 8.0) / 8.0 - 0.5;
  vec3 v = clamp(src.rgb * 255.0 + bay * uStep, 0.0, 255.0);
  fragColor = vec4(vec3(q8(quantLevel(v.r, uStep) * uStep), q8(quantLevel(v.g, uStep) * uStep), q8(quantLevel(v.b, uStep) * uStep)) / 255.0, src.a);
}
`,
    bind: (gl, program, values) => {
      const levels = Math.max(2, Math.round(numParam(values, 'levels', 4)))
      setFloat(gl, program, 'uStep', 255 / (levels - 1))
    }
  },

  'fx-glitch': {
    /**
     * 数字故障：随机水平条带做单通道位移。
     *
     * CPU 版整段建立在 Math.random() 上（条带位置、高度、位移量、被移的通道全随机），
     * **每帧都不同**。GPU 这边改成按条带号哈希：观感一致、同一时刻确定，
     * 但做不到和 CPU 逐像素一致 —— CPU 版自己也不可复现。
     */
    frag: `${FRAG_HEADER}uniform float uAmt;uniform float uSeed;
void main() {
  vec2 px = cpuPixel();
  vec4 src = sampleCpu(px);
  // 条带高度 2~10 像素，和 CPU 版的随机区间一致
  float bandH = 2.0 + floor(hash(vec2(floor(px.y / 6.0), uSeed)) * 8.0);
  float band = floor(px.y / bandH);
  float pick = hash(vec2(band, uSeed + 3.1));
  // 只有一部分条带出故障，比例跟 amount 走
  if (pick > 0.12 + uAmt * 0.35) {
    fragColor = src;
    return;
  }
  float shift = (hash(vec2(band, uSeed + 11.7)) - 0.5) * uSize.x * uAmt * 0.35;
  vec4 moved = sampleCpu(px + vec2(shift, 0.0));
  float ch = floor(hash(vec2(band, uSeed + 23.3)) * 3.0);
  vec3 c = src.rgb;
  if (ch < 1.0) c.r = moved.r;
  else if (ch < 2.0) c.g = moved.g;
  else c.b = moved.b;
  fragColor = vec4(c, src.a);
}
`,
    bind: (gl, program, values, ctx) => {
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.35))
      setFloat(gl, program, 'uSeed', Math.floor(ctx.time * 24))
    }
  },

  'fx-vhs': {
    /**
     * 录像带：故障（强度 ×0.35）+ 隔三行压暗 + 按行正弦抖动 + 通道偏色。
     * 故障那一半同样依赖随机，见 fx-glitch 的说明。
     */
    frag: `${FRAG_HEADER}uniform float uAmt;uniform float uSeed;
void main() {
  vec2 px = cpuPixel();
  float gAmt = uAmt * 0.35;
  // 先算 glitch 后的颜色
  vec4 src = sampleCpu(px);
  vec3 g = src.rgb;
  float bandH = 2.0 + floor(hash(vec2(floor(px.y / 6.0), uSeed)) * 8.0);
  float band = floor(px.y / bandH);
  if (hash(vec2(band, uSeed + 3.1)) <= 0.12 + gAmt * 0.35) {
    float shift = (hash(vec2(band, uSeed + 11.7)) - 0.5) * uSize.x * gAmt * 0.35;
    vec4 moved = sampleCpu(px + vec2(shift, 0.0));
    float ch = floor(hash(vec2(band, uSeed + 23.3)) * 3.0);
    if (ch < 1.0) g.r = moved.r;
    else if (ch < 2.0) g.g = moved.g;
    else g.b = moved.b;
  }
  // 再叠扫描线 + 行抖动 + 通道增益（CPU 版这一步读的是已经 glitch 过的数据）
  float line = mod(px.y, 3.0) < 1.0 ? 1.0 - uAmt * 0.25 : 1.0;
  float jitter = floor(sin(px.y * 0.35) * uAmt * 3.0 + 0.5);
  vec3 j = sampleCpu(px + vec2(jitter, 0.0)).rgb;
  // 抖动取的是 glitch 后的图，这里用当前像素的 glitch 结果近似横向位移的那一份
  vec3 base = abs(jitter) < 0.5 ? g : j;
  fragColor = vec4(base.r * line, base.g * line * 0.92, base.b * line * 1.05, src.a);
}
`,
    bind: (gl, program, values, ctx) => {
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.55))
      setFloat(gl, program, 'uSeed', Math.floor(ctx.time * 24))
    }
  },

  // ── 影调 / 配色补完：全是逐像素代数，搬到 GPU 后基本不占时间 ──

  'fx-thermal': {
    // 热成像伪彩：暗部走红、亮部转黄，蓝通道随亮度反向衰减
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  float t = dot(px255(c), vec3(0.2126, 0.7152, 0.0722)) / 255.0;
  vec3 tgt = vec3(
    t < 0.5 ? t * 2.0 : 1.0,
    t < 0.5 ? 0.0 : (t - 0.5) * 2.0,
    (1.0 - t) * (180.0 / 255.0)
  );
  c = clamp(mix(c, tgt, uAmt), 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 1))
  },

  'fx-infrared': {
    // 通道轮转式假红外：R←G、G←B*0.2、B←R*0.15
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 s = c;
  c = clamp(vec3(
    mix(s.r, s.g, uAmt),
    mix(s.g, s.b * 0.2, uAmt),
    mix(s.b, s.r * 0.15, uAmt)
  ), 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 1))
  },

  'fx-xray': {
    // X 光片：先反相再错位加权到别的通道
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 inv = 1.0 - c;
  vec3 s = c;
  c = clamp(vec3(
    mix(s.r, inv.g * 0.35, uAmt),
    mix(s.g, inv.b * 0.85, uAmt),
    mix(s.b, inv.r * 0.95, uAmt)
  ), 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 1))
  },

  'fx-tritone': {
    // 三色调：亮度 0~0.5 在阴影→中间调之间插值，0.5~1 在中间调→高光之间
    frag: `${FRAG_HEADER}uniform vec3 uShadow;uniform vec3 uMid;uniform vec3 uHigh;${SAMPLE}
  float t = dot(px255(c), vec3(0.2126, 0.7152, 0.0722)) / 255.0;
  vec3 v = t < 0.5 ? mix(uShadow, uMid, t * 2.0) : mix(uMid, uHigh, (t - 0.5) * 2.0);
  c = clamp(v, 0.0, 255.0) / 255.0;
${END}`,
    bind: (gl, program, values) => {
      setVec3(gl, program, 'uShadow', hexTo255(strParam(values, 'shadow', '#1e1b4b'), [30, 27, 75]))
      setVec3(gl, program, 'uMid', hexTo255(strParam(values, 'mid', '#e11d48'), [225, 29, 72]))
      setVec3(gl, program, 'uHigh', hexTo255(strParam(values, 'highlight', '#fde68a'), [253, 230, 138]))
    }
  },

  'fx-channelswap': {
    // 通道对调。注意 CPU 版每种模式只动两个通道，第三个保持原值
    frag: `${FRAG_HEADER}uniform float uMode;${SAMPLE}
  vec3 s = c;
  if (uMode < 0.5) c = vec3(s.g, s.r, s.b);
  else if (uMode < 1.5) c = vec3(s.b, s.g, s.r);
  else c = vec3(s.r, s.b, s.g);
${END}`,
    bind: (gl, program, values) => {
      const mode = strParam(values, 'mode', 'rbg')
      setFloat(gl, program, 'uMode', mode === 'grb' ? 0 : mode === 'bgr' ? 1 : 2)
    }
  },

  'fx-dehaze': {
    /**
     * 去雾：先各通道减黑电平再提对比，然后围绕**原始**亮度拉饱和。
     *
     * 中间那一步 CPU 是写回 Uint8ClampedArray 再读出来的，所以必须过 q8，
     * 不然去雾强度大的时候能差出 1~2 个色阶。
     */
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 v = px255(c);
  float lum = dot(v, vec3(0.2126, 0.7152, 0.0722));
  vec3 lifted = vec3(
    q8(clamp((v.r - 18.0 * uAmt) * (1.0 + uAmt * 0.28), 0.0, 255.0)),
    q8(clamp((v.g - 16.0 * uAmt) * (1.0 + uAmt * 0.28), 0.0, 255.0)),
    q8(clamp((v.b - 22.0 * uAmt) * (1.0 + uAmt * 0.32), 0.0, 255.0))
  );
  c = clamp(lum + (lifted - lum) * (1.0 + uAmt * 0.35), 0.0, 255.0) / 255.0;
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
  },

  'fx-splittone': {
    // 分离色调：权重是亮度的平方，暗部偏阴影色、亮部偏高光色
    frag: `${FRAG_HEADER}uniform vec3 uShadow;uniform vec3 uHigh;uniform float uAmt;${SAMPLE}
  vec3 v = px255(c);
  float t = dot(v, vec3(0.2126, 0.7152, 0.0722)) / 255.0;
  float w = t * t;
  vec3 shift = ((1.0 - w) * (uShadow - 128.0) + w * (uHigh - 128.0)) * uAmt * 0.55;
  c = clamp(v + shift, 0.0, 255.0) / 255.0;
${END}`,
    bind: (gl, program, values) => {
      setVec3(gl, program, 'uShadow', hexTo255(strParam(values, 'shadow', '#1d4ed8'), [29, 78, 216]))
      setVec3(gl, program, 'uHigh', hexTo255(strParam(values, 'highlight', '#f97316'), [249, 115, 22]))
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
    }
  },

  'fx-crossprocess': {
    // 交叉冲印：R 提亮压蓝、G 混一点 R、B 抬黑电平
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 s = c;
  vec3 n = clamp(vec3(
    s.r * 1.15 + 0.08 - s.b * 0.12,
    s.g * 0.92 + s.r * 0.08,
    s.b * 0.78 + 0.18
  ), 0.0, 1.0);
  c = clamp(mix(s, n, uAmt), 0.0, 1.0);
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.6))
  },

  'fx-moonlight': {
    // 月光：往亮度靠，同时红通道再压 18、蓝通道抬 20
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 v = px255(c);
  float lum = dot(v, vec3(0.2126, 0.7152, 0.0722));
  c = clamp(vec3(
    mix(v.r, lum * 0.45, uAmt) - 18.0 * uAmt,
    mix(v.g, lum * 0.7, uAmt),
    mix(v.b, lum * 1.05 + 20.0, uAmt)
  ), 0.0, 255.0) / 255.0;
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.7))
  },

  'fx-sunset': {
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  c = clamp(px255(c) + vec3(38.0, 8.0, -28.0) * uAmt, 0.0, 255.0) / 255.0;
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.6))
  },

  'fx-pastel': {
    // 马卡龙：先往浅色提，再降饱和。提亮那一步 CPU 写回过数组，要 q8
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 v = px255(c);
  vec3 lifted = vec3(
    q8(v.r + (210.0 - v.r) * uAmt * 0.45),
    q8(v.g + (200.0 - v.g) * uAmt * 0.4),
    q8(v.b + (205.0 - v.b) * uAmt * 0.4)
  );
  float lum = dot(lifted, vec3(0.2126, 0.7152, 0.0722));
  c = clamp(lum + (lifted - lum) * (1.0 - uAmt * 0.35), 0.0, 255.0) / 255.0;
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.5))
  },

  'fx-metallic': {
    // 金属：亮度先绕 128 拉 1.6 倍对比，再按微差的通道增益染上冷银色
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 v = px255(c);
  float lum = dot(v, vec3(0.2126, 0.7152, 0.0722));
  float shine = clamp(128.0 + (lum - 128.0) * 1.6, 0.0, 255.0);
  c = clamp(vec3(
    mix(v.r, shine * 1.02, uAmt),
    mix(v.g, shine * 0.98, uAmt),
    mix(v.b, shine * 0.9, uAmt)
  ), 0.0, 255.0) / 255.0;
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.7))
  },

  'fx-ice': {
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 v = px255(c);
  c = clamp(vec3(
    v.r * (1.0 - 0.25 * uAmt),
    v.g * (1.0 + 0.08 * uAmt) + 12.0 * uAmt,
    v.b * (1.0 + 0.28 * uAmt) + 22.0 * uAmt
  ), 0.0, 255.0) / 255.0;
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.65))
  },

  'fx-matrix': {
    // 只留绿：R/B 压到亮度的一成，G 放到 1.25 倍
    frag: `${FRAG_HEADER}uniform float uAmt;${SAMPLE}
  vec3 v = px255(c);
  float lum = dot(v, vec3(0.2126, 0.7152, 0.0722));
  c = clamp(vec3(
    mix(v.r, lum * 0.08, uAmt),
    mix(v.g, lum * 1.25, uAmt),
    mix(v.b, lum * 0.12, uAmt)
  ), 0.0, 255.0) / 255.0;
${END}`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.85))
  },

  'fx-isolate': {
    // 单色保留：和目标色的 RGB 欧氏距离超过阈值就去色。441.67 是 sqrt(3)*255 的近似值，照抄
    frag: `${FRAG_HEADER}uniform vec3 uKey;uniform float uRange;uniform float uGray;${SAMPLE}
  vec3 v = px255(c);
  float dist = length(v - uKey) / 441.67;
  if (dist > uRange) {
    float lum = dot(v, vec3(0.2126, 0.7152, 0.0722));
    c = clamp(lum + (v - lum) * (1.0 - uGray), 0.0, 255.0) / 255.0;
  }
${END}`,
    bind: (gl, program, values) => {
      setVec3(gl, program, 'uKey', hexTo255(strParam(values, 'color', '#ef4444'), [239, 68, 68]))
      setFloat(gl, program, 'uRange', numParam(values, 'range', 0.22))
      setFloat(gl, program, 'uGray', numParam(values, 'gray', 1))
    }
  },

  'fx-popart': {
    /**
     * 波普：分级色阶 + 通道错位增益。
     * R 通道 CPU 版是「先量化写回、再读出来乘 1.15」，两步之间那次取整必须复刻。
     */
    frag: `${FRAG_HEADER}uniform float uStep;${SAMPLE}
  vec3 v = px255(c);
  // levels=3 时 step=127.5，分级结果正好落在 x.5 上。CPU 写回数组会取整成 128，
  // 而 GPU 的 float→unorm8 在 .5 上的取舍是实现自定义的（实测给 127），
  // 所以三个通道都要显式 q8，不然会整级偏一档（128 的差）。
  float r0 = q8(quantLevel(v.r, uStep) * uStep);
  float g0 = q8(quantLevel(clamp(v.g * 1.15, 0.0, 255.0), uStep) * uStep);
  float b0 = q8(quantLevel(clamp(v.b * 0.85, 0.0, 255.0), uStep) * uStep);
  c = vec3(q8(r0 * 1.15), g0, b0) / 255.0;
${END}`,
    bind: (gl, program, values) => {
      const levels = Math.max(2, Math.round(numParam(values, 'levels', 3)))
      setFloat(gl, program, 'uStep', 255 / (levels - 1))
    }
  },

  'fx-security': {
    // 监控画面：去色偏绿 + 每 4 行压暗一行
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float scan = mod(px.y, 4.0) < 0.5 ? 1.0 - uAmt * 0.2 : 1.0;
  float lum = dot(px255(src.rgb), vec3(0.2126, 0.7152, 0.0722));
  vec3 c = clamp(vec3(lum * 0.75, lum * 0.85, lum * 0.7) * scan, 0.0, 255.0) / 255.0;
  fragColor = vec4(c, src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.7))
  },

  // ── 位置相关的光照 / 压暗：CPU 上要按行列取坐标，GPU 上坐标本来就有 ──

  'fx-spotlight': {
    // 聚光：到光心距离的平方衰减，下限 0.08 保证暗部不死黑
    frag: `${FRAG_HEADER}uniform vec2 uCenter;uniform float uMaxR;uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float d = length(px - uCenter) / max(1.0, uMaxR);
  float light = clamp(1.0 - d * d * uAmt, 0.08, 1.0);
  fragColor = vec4(clamp(src.rgb * light, 0.0, 1.0), src.a);
}
`,
    bind: (gl, program, values, ctx) => {
      const radius = numParam(values, 'radius', 0.45)
      const loc = uniformLoc(gl, program, 'uCenter')
      if (loc) {
        gl.uniform2f(loc, numParam(values, 'cx', 0.5) * ctx.width, numParam(values, 'cy', 0.5) * ctx.height)
      }
      setFloat(gl, program, 'uMaxR', Math.hypot(ctx.width, ctx.height) * radius)
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.75))
    }
  },

  'fx-noir': {
    // 黑白硬调 + 四周压暗。中心用 size/2、半径用 hypot(size/2)，和 CPU 版一致
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  vec2 ctr = uSize * 0.5;
  float lum = clamp((dot(px255(src.rgb), vec3(0.2126, 0.7152, 0.0722)) - 128.0) * (1.0 + uAmt) + 128.0, 0.0, 255.0);
  float vig = 1.0 - clamp((length(px - ctr) / length(ctr) - 0.4) * uAmt, 0.0, 0.8);
  fragColor = vec4(vec3(clamp(lum * vig, 0.0, 255.0) / 255.0), src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.8))
  },

  'fx-lightleak': {
    // 漏光：按边计算 0~1 的坡度，超过 0.4/1.4 才开始亮，叠一层暖色
    frag: `${FRAG_HEADER}uniform float uAmt;uniform float uSide;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float u = uSide < 0.5 ? px.x / uSize.x
          : uSide < 1.5 ? 1.0 - px.x / uSize.x
          : 1.0 - px.y / uSize.y;
  float t = clamp(u * 1.4 - 0.4, 0.0, 1.0) * uAmt;
  vec3 c = clamp(px255(src.rgb) + vec3(220.0, 120.0, 40.0) * t, 0.0, 255.0) / 255.0;
  fragColor = vec4(c, src.a);
}
`,
    bind: (gl, program, values) => {
      const side = strParam(values, 'side', 'right')
      // CPU 版只对 left / top 走特殊分支，right 和其它值都落到同一支
      setFloat(gl, program, 'uSide', side === 'left' ? 1 : side === 'top' ? 2 : 0)
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
    }
  },

  'fx-underwater': {
    // 水下：整体偏青蓝，再按行叠一道正弦水纹亮度
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float caustic = 1.0 + sin(px.y * 0.09) * 0.08 * uAmt;
  vec3 gain = vec3(1.0 - 0.35 * uAmt, 1.0 + 0.08 * uAmt, 1.0 + 0.28 * uAmt);
  fragColor = vec4(clamp(src.rgb * gain * caustic, 0.0, 1.0), src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.7))
  },

  'fx-fog': {
    // 雾：越往下越浓（depth 0.65~1），往灰白靠
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float fog = uAmt * ((px.y / uSize.y) * 0.35 + 0.65);
  vec3 v = px255(src.rgb);
  vec3 c = clamp(v + (vec3(210.0, 214.0, 220.0) - v) * fog, 0.0, 255.0) / 255.0;
  fragColor = vec4(c, src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.45))
  },

  'fx-hologram': {
    // 全息：青蓝染色 + 每 3 行一道扫描线，再和原图按 amount 混回去
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float scan = mod(px.y, 3.0) < 0.5 ? 1.0 - uAmt * 0.25 : 1.0;
  vec3 v = px255(src.rgb);
  float lum = dot(v, vec3(0.2126, 0.7152, 0.0722));
  vec3 tint = vec3(lum * 0.25 + 20.0, lum * 0.95 + 40.0, lum * 1.15 + 60.0);
  vec3 c = clamp(tint * scan * uAmt + v * (1.0 - uAmt), 0.0, 255.0) / 255.0;
  fragColor = vec4(c, src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.7))
  },

  'fx-scanline': {
    // 扫描线：只有 y 能被 gap 整除的那些行被压暗，其余原样
    frag: `${FRAG_HEADER}uniform float uGap;uniform float uMul;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float mul = mod(px.y, uGap) < 0.5 ? uMul : 1.0;
  fragColor = vec4(clamp(src.rgb * mul, 0.0, 1.0), src.a);
}
`,
    bind: (gl, program, values) => {
      setFloat(gl, program, 'uGap', Math.max(2, Math.round(numParam(values, 'gap', 3))))
      setFloat(gl, program, 'uMul', 1 - numParam(values, 'amount', 0.35))
    }
  },

  'fx-tilt': {
    /**
     * 移轴：离焦平面越远，纵向盒式模糊半径越大（0~8 像素 × amount）。
     *
     * 半径逐行变化，循环上界给固定值再 break —— 非常量上界在部分驱动上会退化成不展开。
     */
    frag: `${FRAG_HEADER}uniform float uCy;uniform float uBand;uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float dist = abs(px.y - uCy) / uSize.y - uBand;
  float radius = min(64.0, floor(clamp(dist, 0.0, 1.0) * uAmt * 8.0 + 0.5));
  if (radius <= 0.0) {
    fragColor = src;
    return;
  }
  vec3 sum = vec3(0.0);
  float n = 0.0;
  for (int k = -64; k <= 64; k++) {
    float f = float(k);
    if (f < -radius) continue;
    if (f > radius) break;
    sum += sampleCpu(vec2(px.x, clamp(px.y + f, 0.0, uSize.y - 1.0))).rgb;
    n += 1.0;
  }
  fragColor = vec4(sum / n, src.a);
}
`,
    bind: (gl, program, values, ctx) => {
      setFloat(gl, program, 'uCy', numParam(values, 'cy', 0.5) * ctx.height)
      setFloat(gl, program, 'uBand', numParam(values, 'band', 0.18))
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.7))
    }
  },

  // ── 几何 / 采样重排：一次纹理取样搞定，CPU 上要开一份副本再逐点搬 ──

  'fx-quadmirror': {
    // 四分镜。mode=v 只镜像纵向、mode=h 只镜像横向、其它两个方向都镜
    frag: `${FRAG_HEADER}uniform float uMode;
void main() {
  vec2 px = cpuPixel();
  float hx = floor(uSize.x * 0.5);
  float hy = floor(uSize.y * 0.5);
  float sx = (uMode > 0.5 && uMode < 1.5) ? px.x : (px.x < hx ? px.x : uSize.x - 1.0 - px.x);
  float sy = uMode > 1.5 ? px.y : (px.y < hy ? px.y : uSize.y - 1.0 - px.y);
  fragColor = sampleCpu(vec2(sx, sy));
}
`,
    bind: (gl, program, values) => {
      const mode = strParam(values, 'mode', 'both')
      setFloat(gl, program, 'uMode', mode === 'v' ? 1 : mode === 'h' ? 2 : 0)
    }
  },

  'fx-slice': {
    // 错切条带：奇偶行分别往两边推。整数行号取模，边缘钳住
    frag: `${FRAG_HEADER}uniform float uCell;uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  float shift = floor((mod(floor(px.y / uCell), 2.0) * 2.0 - 1.0) * uAmt + 0.5);
  fragColor = sampleCpu(vec2(px.x + shift, px.y));
}
`,
    bind: (gl, program, values) => {
      setFloat(gl, program, 'uCell', Math.max(4, Math.round(numParam(values, 'size', 18))))
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 16))
    }
  },

  'fx-prism': {
    // 棱镜分光：R 左移、B 右移、G 下移 0.4 倍偏移量。alpha 保持原样
    frag: `${FRAG_HEADER}uniform float uOff;uniform float uOffY;
void main() {
  vec2 px = cpuPixel();
  float r = sampleCpu(vec2(px.x - uOff, px.y)).r;
  float g = sampleCpu(vec2(px.x, px.y + uOffY)).g;
  float b = sampleCpu(vec2(px.x + uOff, px.y)).b;
  fragColor = vec4(r, g, b, texture(uTex, vUv).a);
}
`,
    bind: (gl, program, values) => {
      const offset = Math.round(numParam(values, 'offset', 6))
      setFloat(gl, program, 'uOff', offset)
      setFloat(gl, program, 'uOffY', Math.round(offset * 0.4))
    }
  },

  'fx-echo': {
    // 残影：和左侧若干像素处的自己混合
    frag: `${FRAG_HEADER}uniform float uOff;uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  vec3 ghost = sampleCpu(vec2(px.x - uOff, px.y)).rgb;
  fragColor = vec4(clamp(mix(src.rgb, ghost, uAmt), 0.0, 1.0), src.a);
}
`,
    bind: (gl, program, values) => {
      setFloat(gl, program, 'uOff', Math.round(numParam(values, 'offset', 14)))
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.4))
    }
  },

  'fx-radialchroma': {
    // 径向色散：偏移量随半径线性增大，只动 R 和 B，G 与 alpha 原样
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  vec2 ctr = uSize * 0.5;
  float maxR = length(ctr);
  vec2 d = px - ctr;
  // CPU 版这里除了两次 maxR（一次归一化半径、一次缩放偏移量），照抄
  float k = (uAmt * (length(d) / maxR)) / max(1.0, maxR);
  float r = sampleCpu(vec2(ctr.x + d.x * (1.0 - k), px.y)).r;
  float b = sampleCpu(vec2(ctr.x + d.x * (1.0 + k), px.y)).b;
  fragColor = vec4(r, src.g, b, src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 8))
  },

  'fx-hexcell': {
    // 蜂窝马赛克：奇数行整体右移半格，取所在格中心的颜色。alpha 保持原样
    frag: `${FRAG_HEADER}uniform float uCell;
void main() {
  vec2 px = cpuPixel();
  float hexH = uCell * 0.866;
  float row = floor(px.y / hexH);
  float off = mod(row, 2.0) >= 1.0 ? uCell * 0.5 : 0.0;
  float col = floor((px.x - off) / uCell);
  vec2 center = vec2(col * uCell + off + uCell * 0.5, row * hexH + hexH * 0.5);
  fragColor = vec4(sampleCpu(center).rgb, texture(uTex, vUv).a);
}
`,
    bind: (gl, program, values) => {
      setFloat(gl, program, 'uCell', Math.max(6, Math.round(numParam(values, 'size', 16))))
    }
  },

  'fx-crystallize': {
    // 晶格：方格中心 + 一个由中心坐标推出来的确定性抖动（不是随机数，可复现）
    frag: `${FRAG_HEADER}uniform float uCell;uniform float uHalf;
void main() {
  vec2 px = cpuPixel();
  float cx = min(uSize.x - 1.0, floor(px.x / uCell) * uCell + uHalf);
  float cy = min(uSize.y - 1.0, floor(px.y / uCell) * uCell + uHalf);
  float jitter = mod(cx * 13.0 + cy * 7.0, 7.0) - 3.0;
  fragColor = vec4(sampleCpu(vec2(cx + jitter, cy + jitter)).rgb, texture(uTex, vUv).a);
}
`,
    bind: (gl, program, values) => {
      const size = Math.max(4, Math.round(numParam(values, 'size', 14)))
      setFloat(gl, program, 'uCell', size)
      setFloat(gl, program, 'uHalf', Math.floor(size / 2))
    }
  },

  'fx-barrel': barrelKind(1),
  'fx-pincushion': barrelKind(-1),

  'fx-wave': {
    // 波浪：整行按正弦横移，位移取整
    frag: `${FRAG_HEADER}uniform float uAmp;uniform float uFreq;
void main() {
  vec2 px = cpuPixel();
  float shift = floor(sin((px.y / uSize.y) * 6.283185307179586 * uFreq) * uAmp + 0.5);
  fragColor = sampleCpu(vec2(px.x + shift, px.y));
}
`,
    bind: (gl, program, values) => {
      const amp = numParam(values, 'amount', 10)
      // CPU 版 amp <= 0 直接 return，这里传 0 让位移恒为 0，效果等价
      setFloat(gl, program, 'uAmp', amp > 0 ? amp : 0)
      setFloat(gl, program, 'uFreq', numParam(values, 'freq', 2))
    }
  },

  'fx-chromatic': {
    // 横向色散（固定偏移量版）：只动 R 和 B
    frag: `${FRAG_HEADER}uniform float uOff;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float r = sampleCpu(vec2(px.x - uOff, px.y)).r;
  float b = sampleCpu(vec2(px.x + uOff, px.y)).b;
  fragColor = vec4(r, src.g, b, src.a);
}
`,
    bind: (gl, program, values) => {
      const offset = Math.round(numParam(values, 'offset', 4))
      // CPU 版 offset <= 0 直接 return
      setFloat(gl, program, 'uOff', offset > 0 ? offset : 0)
    }
  },

  // ── 边缘 / 颗粒：邻域差分，GPU 上是白送 ──

  'fx-neon': {
    /**
     * 霓虹描边：横竖一阶差分的模长当发光量，压暗原色再叠上去。
     * CPU 版只取 R 通道做差分，也只跑内圈 [1, size-2]，边缘一圈原样保留。
     */
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  if (px.x < 1.0 || px.y < 1.0 || px.x > uSize.x - 2.0 || px.y > uSize.y - 2.0) {
    fragColor = src;
    return;
  }
  float dx = px255(sampleCpu(px + vec2(1.0, 0.0)).r) - px255(sampleCpu(px - vec2(1.0, 0.0)).r);
  float dy = px255(sampleCpu(px + vec2(0.0, 1.0)).r) - px255(sampleCpu(px - vec2(0.0, 1.0)).r);
  float mag = length(vec2(dx, dy)) * uAmt;
  vec3 v = px255(src.rgb);
  vec3 c = clamp(vec3(
    v.r * 0.15 + mag * 1.4,
    v.g * 0.25 + mag,
    v.b * 0.55 + mag * 1.6
  ), 0.0, 255.0) / 255.0;
  fragColor = vec4(c, src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.8))
  },

  'fx-blueprint': {
    // 蓝图：R/G 压到纸底色，B 按边缘强度从 18 走到 180。同样只跑内圈
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  if (px.x < 1.0 || px.y < 1.0 || px.x > uSize.x - 2.0 || px.y > uSize.y - 2.0) {
    fragColor = src;
    return;
  }
  float dx = px255(sampleCpu(px + vec2(1.0, 0.0)).r) - px255(sampleCpu(px - vec2(1.0, 0.0)).r);
  float dy = px255(sampleCpu(px + vec2(0.0, 1.0)).r) - px255(sampleCpu(px - vec2(0.0, 1.0)).r);
  float line = clamp(length(vec2(dx, dy)) * 1.6, 0.0, 255.0);
  float ink = 18.0 + (180.0 - 18.0) * (line / 255.0);
  vec3 v = px255(src.rgb);
  vec3 c = clamp(vec3(
    mix(v.r, 18.0, uAmt),
    mix(v.g, 46.0, uAmt),
    mix(v.b, ink, uAmt)
  ), 0.0, 255.0) / 255.0;
  fragColor = vec4(c, src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.9))
  },

  'fx-emboss': {
    // 浮雕：和左上角邻居做差再加 128 灰底。CPU 版第 0 行和第 0 列不处理
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  if (px.x < 1.0 || px.y < 1.0) {
    fragColor = src;
    return;
  }
  vec3 here = px255(src.rgb);
  vec3 up = px255(sampleCpu(px - vec2(1.0, 1.0)).rgb);
  fragColor = vec4(clamp(128.0 + (here - up) * uAmt, 0.0, 255.0) / 255.0, src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 1))
  },

  'fx-edges': {
    // 边缘检测：三通道差分求和当梯度，模长 ×0.2 输出灰度。内圈才算
    frag: `${FRAG_HEADER}uniform float uAmt;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  if (px.x < 1.0 || px.y < 1.0 || px.x > uSize.x - 2.0 || px.y > uSize.y - 2.0) {
    fragColor = src;
    return;
  }
  vec3 right = px255(sampleCpu(px + vec2(1.0, 0.0)).rgb);
  vec3 left = px255(sampleCpu(px - vec2(1.0, 0.0)).rgb);
  vec3 down = px255(sampleCpu(px + vec2(0.0, 1.0)).rgb);
  vec3 up = px255(sampleCpu(px - vec2(0.0, 1.0)).rgb);
  vec3 hx = right - left;
  vec3 hy = down - up;
  float gx = hx.r + hx.g + hx.b;
  float gy = hy.r + hy.g + hy.b;
  float mag = clamp(length(vec2(gx, gy)) * 0.2 * uAmt, 0.0, 255.0);
  fragColor = vec4(vec3(mag / 255.0), src.a);
}
`,
    bind: (gl, program, values) => setFloat(gl, program, 'uAmt', numParam(values, 'amount', 1))
  },

  'fx-grain': {
    /**
     * 胶片颗粒。
     *
     * CPU 版用 Math.random()，**每帧都不一样**，本来就不可复现；
     * GPU 这边用坐标 + 时间哈希，观感一致、同一时刻确定，但和 CPU 逐像素对不上。
     * 三个通道共用同一个噪声值（CPU 版也是同一个 n），所以只有明暗抖动、不出彩噪。
     */
    frag: `${FRAG_HEADER}uniform float uAmt;uniform float uSeed;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float n = (hash(px + vec2(uSeed, uSeed * 1.7)) - 0.5) * uAmt * 2.0;
  fragColor = vec4(clamp(px255(src.rgb) + n, 0.0, 255.0) / 255.0, src.a);
}
`,
    bind: (gl, program, values, ctx) => {
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.12) * 255)
      setFloat(gl, program, 'uSeed', Math.floor(ctx.time * 24))
    }
  },

  'fx-oldfilm': {
    /**
     * 老电影：棕褐 + 颗粒 + 四周压暗。
     *
     * 颗粒同样来自 Math.random()（还有一条随机划痕），做不到逐像素一致 ——
     * 这里用哈希噪声代替，划痕按帧号哈希决定出不出、出在哪一列。
     */
    frag: `${FRAG_HEADER}uniform float uAmt;uniform float uSeed;
void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  vec3 v = px255(src.rgb);
  vec3 sepia = min(vec3(255.0), vec3(
    v.r * 0.393 + v.g * 0.769 + v.b * 0.189,
    v.r * 0.349 + v.g * 0.686 + v.b * 0.168,
    v.r * 0.272 + v.g * 0.534 + v.b * 0.131
  ));
  float n = (hash(px + vec2(uSeed, uSeed * 2.3)) - 0.5) * 40.0 * uAmt;
  vec3 grained = vec3(q8(sepia.r + n), q8(sepia.g + n), q8(sepia.b + n));
  // 随机划痕：整帧只有一列，按帧号哈希决定
  float scratchOn = hash(vec2(uSeed, 7.77)) < 0.35 * uAmt ? 1.0 : 0.0;
  float scratchX = floor(hash(vec2(uSeed, 13.13)) * uSize.x);
  if (scratchOn > 0.5 && abs(px.x - scratchX) < 0.5) grained = vec3(220.0);
  vec2 ctr = uSize * 0.5;
  float vig = 1.0 - clamp((length(px - ctr) / length(ctr) - 0.45) * uAmt, 0.0, 0.65);
  fragColor = vec4(clamp(grained * vig, 0.0, 255.0) / 255.0, src.a);
}
`,
    bind: (gl, program, values, ctx) => {
      setFloat(gl, program, 'uAmt', numParam(values, 'amount', 0.7))
      setFloat(gl, program, 'uSeed', Math.floor(ctx.time * 24))
    }
  },

  // ── 抠像 / 遮罩：只改 alpha，是 CPU 上最贵的一批（每像素九次取样） ──

  'fx-luma': {
    /**
     * 亮度遮罩：按亮度算保留系数，只乘 alpha，不动 RGB。
     *
     * mode 的命名沿用 Canvas2D 版：bright 是「亮的地方透明」（keep 取了反），
     * 看着反直觉但必须照抄，不然用户已经调好的遮罩会整体翻过来。
     */
    frag: `${FRAG_HEADER}
uniform float uMode;uniform float uThr;uniform float uSoft;
uniform float uMin;uniform float uMax;uniform float uInvert;
${SAMPLE}
  float lum = dot(px255(c), vec3(0.2126, 0.7152, 0.0722)) / 255.0;
  float keep;
  if (uMode > 0.5 && uMode < 1.5) {
    keep = clamp((lum - (uThr - uSoft)) / uSoft, 0.0, 1.0);
  } else if (uMode > 1.5) {
    float low = clamp((lum - (uMin - uSoft)) / uSoft, 0.0, 1.0);
    float high = clamp(((uMax + uSoft) - lum) / uSoft, 0.0, 1.0);
    keep = min(low, high);
  } else {
    keep = 1.0 - clamp((lum - (uThr - uSoft)) / uSoft, 0.0, 1.0);
  }
  if (uInvert > 0.5) keep = 1.0 - keep;
  a = floor(px255(a) * keep + 0.5) / 255.0;
${END}`,
    bind: (gl, program, values) => {
      const mode = strParam(values, 'mode', 'bright')
      setFloat(gl, program, 'uMode', mode === 'dark' ? 1 : mode === 'range' ? 2 : 0)
      setFloat(gl, program, 'uThr', Math.min(1, Math.max(0, numParam(values, 'threshold', 0.82))))
      setFloat(gl, program, 'uSoft', Math.max(0.0001, numParam(values, 'softness', 0.08)))
      setFloat(gl, program, 'uMin', Math.min(1, Math.max(0, numParam(values, 'lumaMin', 0.12))))
      setFloat(gl, program, 'uMax', Math.min(1, Math.max(0, numParam(values, 'lumaMax', 0.88))))
      setFloat(gl, program, 'uInvert', boolParam(values, 'invert', false) ? 1 : 0)
    }
  },

  'fx-chroma': {
    /**
     * 色度键（绿幕）。
     *
     * CPU 版先算一张全图的 UV 距离场，再做 3×3 平均。距离只取决于当前像素的颜色，
     * 所以着色器里直接现取九次就行，不需要额外的中间纹理。
     *
     * 这是 CPU 上最贵的效果之一：1080p 全画幅要跑两百万像素 × 九次取样 + 一遍去溢色。
     */
    frag: `${FRAG_HEADER}
uniform vec2 uKeyUv;uniform float uSim;uniform float uBlend;uniform float uSpill;
uniform float uClipB;uniform float uClipW;uniform float uGamma;
uniform float uInvert;uniform float uQuality;uniform float uKeyChan;

/** BT.601 的 U/V（照抄 effects.ts 的 rgbToUv，系数不要换成 709） */
vec2 rgb2uv(vec3 c) {
  return vec2(
    -0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b,
    0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b
  );
}

float keyDist(vec2 px) {
  return length(rgb2uv(sampleCpu(px).rgb) - uKeyUv);
}

void main() {
  vec2 px = cpuPixel();
  vec4 src = texture(uTex, vUv);
  float d;
  if (uQuality > 0.5) {
    float sum = 0.0;
    for (int oy = -1; oy <= 1; oy++) {
      for (int ox = -1; ox <= 1; ox++) {
        sum += keyDist(px + vec2(float(ox), float(oy)));
      }
    }
    d = sum / 9.0;
  } else {
    d = keyDist(px);
  }
  float alpha = uBlend > 1.0e-4 ? clamp((d - uSim) / uBlend, 0.0, 1.0) : (d > uSim ? 1.0 : 0.0);
  if (uGamma != 1.0) alpha = pow(alpha, uGamma);
  if (uInvert > 0.5) alpha = 1.0 - alpha;
  if (uClipW > uClipB) alpha = clamp((alpha - uClipB) / max(1.0e-4, uClipW - uClipB), 0.0, 1.0);
  vec3 v = px255(src.rgb);
  if (uSpill > 0.0) {
    // 去溢色：主键通道明显高于另两个通道的平均时，把它拉回来
    float others = uKeyChan < 0.5 ? (v.g + v.b) * 0.5 : uKeyChan < 1.5 ? (v.r + v.b) * 0.5 : (v.r + v.g) * 0.5;
    float chan = uKeyChan < 0.5 ? v.r : uKeyChan < 1.5 ? v.g : v.b;
    if (chan > others) {
      float next = chan + (others - chan) * uSpill * (1.0 - alpha * 0.35);
      if (uKeyChan < 0.5) v.r = next;
      else if (uKeyChan < 1.5) v.g = next;
      else v.b = next;
    }
    float lum = dot(v, vec3(0.2126, 0.7152, 0.0722));
    float desat = clamp(uSpill * (1.0 - alpha), 0.0, 1.0) * 0.55;
    v += (lum - v) * desat;
  }
  fragColor = vec4(clamp(v, 0.0, 255.0) / 255.0, floor(px255(src.a) * alpha + 0.5) / 255.0);
}
`,
    bind: (gl, program, values) => {
      const [kr, kg, kb] = hexTo255(strParam(values, 'color', '#00ff00'), [0, 255, 0])
      const r = kr / 255
      const g = kg / 255
      const b = kb / 255
      const loc = uniformLoc(gl, program, 'uKeyUv')
      if (loc) {
        gl.uniform2f(loc, -0.168736 * r - 0.331264 * g + 0.5 * b, 0.5 * r - 0.418688 * g - 0.081312 * b)
      }
      setFloat(gl, program, 'uSim', Math.min(1, Math.max(0.00001, numParam(values, 'similarity', 0.12))))
      setFloat(gl, program, 'uBlend', Math.max(0, numParam(values, 'blend', 0.1)))
      setFloat(gl, program, 'uSpill', Math.min(1, Math.max(0, numParam(values, 'spill', 0.45))))
      setFloat(gl, program, 'uClipB', Math.min(0.49, Math.max(0, numParam(values, 'clipBlack', 0))))
      setFloat(gl, program, 'uClipW', Math.min(1, Math.max(0.5, numParam(values, 'clipWhite', 1))))
      setFloat(gl, program, 'uGamma', Math.min(3, Math.max(0.2, numParam(values, 'gamma', 1))))
      setFloat(gl, program, 'uInvert', boolParam(values, 'invert', false) ? 1 : 0)
      setFloat(gl, program, 'uQuality', boolParam(values, 'quality', true) ? 1 : 0)
      // 键色里最强的那个通道就是要去溢色的通道
      setFloat(gl, program, 'uKeyChan', kg >= kr && kg >= kb ? 1 : kb >= kr ? 2 : 0)
    }
  },

  // ── 色彩还原：一个 pass 做完整体回彩 / 泛白 / 像素格发光，公式和 CPU 版共用 fxColorRestore.ts ──
  'fx-fade-color': {
    frag: COLOR_RESTORE_FRAG,
    bind: (gl, program, values, ctx) => bindColorRestore(gl, program, colorRestorePlan(values, ctx, ctx.width, ctx.height))
  },

  // ── 遮罩：纯 alpha 调制，一行数学就够；坐标系是**整块画布**，见 GlFrameGeometry ──
  'fx-mask-linear': maskGlDef(),
  'fx-mask-gradient': maskGlDef(),

  // ── 人脸（美颜 / 变形）：一个着色器做完变形 + 磨皮美白，见 glFace.ts ──
  ...FACE_GL_EFFECTS
}

/**
 * 遮罩着色器。`fx-mask-linear` 与 `fx-mask-gradient` 共用一份。
 *
 * 逐式照抄 `effects.ts` 的 `buildGradientMask` + `applyGradientMasks`：
 * - 坐标系是**整块画布**（uCanvasSize / uBoxOrigin），不是这一层的绘制框。
 *   Canvas2D 侧是在整张 work 画布上画渐变再 destination-in，所以 pos/cx/cy/angle
 *   都是画布里的量。这一条搞错就会「素材没铺满画布时遮罩整体偏移」。
 * - `alpha(x) = clamp((invert ? 1-x : x) * strength, 0, 1)`，于是渐变两端的 alpha
 *   只有两个值：x=0 端是 `aLo`，x=1 端是 `aHi`。着色器只算「渐变参数」，再在两端之间插值。
 * - reveal = `destination-in` = `dstA *= srcA`；hide = `destination-out` = `dstA *= 1 - srcA`。
 *
 * 只迁能**精确**表达的三种渐变：linear（线性遮罩用）、mirror、radial/circle。
 * rect / diamond 依赖 `ctx.filter = blur()`（一个 pass 出不来真高斯），
 * angle 是 240 片扇形累加（着色器会更平滑 = 和现有画面不一样），这三种由 `supports` 挡掉。
 */
function maskGlDef(): GlEffectDef {
  return {
    frag: `${FRAG_HEADER}
uniform vec2 uCanvasSize;
uniform vec2 uBoxOrigin;
/** 0=linear 1=mirror 2=radial/circle */
uniform int uMaskKind;
uniform float uALo;
uniform float uAHi;
/** 1 = 挖空（destination-out），0 = 只留（destination-in） */
uniform float uHide;
/** linear / mirror：分界线方向 */
uniform vec2 uDir;
/** linear：渐变的两个色标位置（已归一化到 0~1） */
uniform vec2 uStops;
/** radial：中心（画布像素）、半径（画布像素）、内圈位置 */
uniform vec2 uCenter;
uniform float uRadius;
uniform float uInner;
${SAMPLE}
  // 画布坐标（连续值，不取整：渐变是平滑的，用像素中心即可）
  vec2 canvasPx = uBoxOrigin + vec2(vUv.x, 1.0 - vUv.y) * uSize;
  float cov = 1.0;
  if (uMaskKind == 2) {
    float u = clamp(length(canvasPx - uCenter) / max(1.0, uRadius), 0.0, 1.0);
    // 0~inner 是实心，inner~1 线性收到 0
    cov = u <= uInner ? 1.0 : 1.0 - (u - uInner) / max(1e-6, 1.0 - uInner);
  } else {
    // 把像素投到分界线法向上，再换算成渐变参数 g（和 CPU 版的 at(p) 完全一致）
    // 变量不能叫 half：那是 GLSL 的保留字
    vec2 mid = uCanvasSize * 0.5;
    float p = dot(canvasPx - mid, uDir);
    // 四角投影的极值就是渐变的两端
    float p0 = dot(vec2(0.0, 0.0) - mid, uDir);
    float p1 = dot(vec2(uCanvasSize.x, 0.0) - mid, uDir);
    float p2 = dot(uCanvasSize - mid, uDir);
    float p3 = dot(vec2(0.0, uCanvasSize.y) - mid, uDir);
    float pmin = min(min(p0, p1), min(p2, p3));
    float pmax = max(max(p0, p1), max(p2, p3));
    float span = max(1.0, pmax - pmin);
    float g = clamp((p - pmin) / span, 0.0, 1.0);
    if (uMaskKind == 1) {
      // mirror：两端 aLo、中间 aHi
      cov = 1.0 - abs(2.0 * g - 1.0);
    } else {
      float s0 = uStops.x;
      float s1 = uStops.y;
      // 两个色标重合时 canvas 取后一个 → 变成硬边阶跃，这里照样处理
      cov = (s1 - s0) > 1e-6 ? clamp((g - s0) / (s1 - s0), 0.0, 1.0) : (g >= s0 ? 1.0 : 0.0);
    }
  }
  float maskA = clamp(mix(uALo, uAHi, cov), 0.0, 1.0);
  a *= mix(maskA, 1.0 - maskA, uHide);
${END}`,
    bind: (gl, program, values, ctx) => {
      // 钳制口径逐条对齐 buildGradientMask
      const type = maskGlType(values)
      const invert = boolParam(values, 'invert', false)
      const strength = clampNum(numParam(values, 'strength', 1), 0, 1)
      const feather = clampNum(numParam(values, 'feather', type === 'linear' ? 0.18 : 0.35), 0, 1)
      const hide = strParam(values, 'mode', 'reveal') === 'hide'
      setFloat(gl, program, 'uALo', invert ? strength : 0)
      setFloat(gl, program, 'uAHi', invert ? 0 : strength)
      setFloat(gl, program, 'uHide', hide ? 1 : 0)
      const kindLoc = uniformLoc(gl, program, 'uMaskKind')
      const kind = type === 'mirror' ? 1 : type === 'radial' || type === 'circle' ? 2 : 0
      if (kindLoc) gl.uniform1i(kindLoc, kind)

      const angle = (numParam(values, 'angle', 90) * Math.PI) / 180
      const dirLoc = uniformLoc(gl, program, 'uDir')
      if (dirLoc) gl.uniform2f(dirLoc, Math.cos(angle), Math.sin(angle))

      const W = ctx.canvasWidth
      const H = ctx.canvasHeight
      const maxDim = Math.max(W, H)
      if (kind === 2) {
        const size = clampNum(numParam(values, 'size', 0.7), 0.02, 2)
        const centerLoc = uniformLoc(gl, program, 'uCenter')
        if (centerLoc) {
          gl.uniform2f(centerLoc, numParam(values, 'cx', 0.5) * W, numParam(values, 'cy', 0.5) * H)
        }
        setFloat(gl, program, 'uRadius', Math.max(1, (size * maxDim) / 2))
        setFloat(gl, program, 'uInner', clampNum(1 - feather, 0, 0.995))
        return
      }
      /**
       * linear 的色标位置。
       *
       * span 依赖角度和画布尺寸，所以只能在这里算一次再传进去（着色器里也算了一份 span
       * 用于 g，两边用的是同一组公式，结果一致）。
       */
      const ux = Math.cos(angle)
      const uy = Math.sin(angle)
      let pmin = Infinity
      let pmax = -Infinity
      for (const [px, py] of [
        [0, 0],
        [W, 0],
        [W, H],
        [0, H]
      ] as Array<[number, number]>) {
        const p = (px - W / 2) * ux + (py - H / 2) * uy
        if (p < pmin) pmin = p
        if (p > pmax) pmax = p
      }
      const span = Math.max(1, pmax - pmin)
      const pos = clampNum(numParam(values, 'pos', 0.5), 0, 1)
      const center = pmin + span * pos
      const halfBand = Math.max(1, span * feather * 0.5)
      const stopsLoc = uniformLoc(gl, program, 'uStops')
      if (stopsLoc) {
        gl.uniform2f(
          stopsLoc,
          clampNum((center - halfBand - pmin) / span, 0, 1),
          clampNum((center + halfBand - pmin) / span, 0, 1)
        )
      }
    },
    supports: (values) => {
      /**
       * 「遮罩外填充」由 Canvas2D 的 `foldMaskBackground` 在 blit 尾段用 destination-over 做，
       * GL 这一趟整个绕过了那段。当前这两个效果的参数表里没有 bgOpacity（永远读到 0），
       * 所以现在不会命中；写在这里是为了以后谁给它们加了背景色参数时，
       * GL 路径会自动退回而不是静默丢掉填充。
       */
      if (clampNum(numParam(values, 'bgOpacity', 0), 0, 1) > 0.001) return false
      // 边缘毛化：逐像素扰动 alpha（CPU 噪声），一个 pass 复刻不出同样的结果
      if (clampNum(numParam(values, 'frayAmount', 0), 0, 1) > 0.001) return false
      // 边缘描边：沿遮罩边界画折线/虚线/发光，是矢量绘制，按架构约定留在 Canvas2D
      if (strParam(values, 'edgeMode', 'none') !== 'none') {
        const width = Math.max(0, numParam(values, 'edgeWidth', 4))
        const opacity = clampNum(numParam(values, 'edgeOpacity', 1), 0, 1)
        if (width > 0.2 && opacity > 0.01) return false
      }
      // rect / diamond 要真高斯模糊，angle 是 240 片扇形累加，都做不到逐像素一致
      const type = maskGlType(values)
      return type === 'linear' || type === 'mirror' || type === 'radial' || type === 'circle'
    }
  }
}

/**
 * 这一条遮罩的渐变类型。
 *
 * `fx-mask-linear` 在 Canvas2D 侧是写死 `'linear'` 的（`applyGradientMasks` 里
 * `item.id === 'fx-mask-linear' ? 'linear' : strParam(values,'type','mirror')`），
 * 而它的参数表里**没有** `type` 这一项 —— 所以读不到 type 就意味着这是线性遮罩。
 */
function maskGlType(values: MotionValues): string {
  const raw = strParam(values, 'type', '')
  return raw || 'linear'
}

function clampNum(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value))
}

/**
 * 运行时注册的 GL 效果（插件提供的着色器效果、LUT）。
 *
 * 和 `GL_EFFECTS` 分开放：内置表是静态的，迁移进度、诊断报告都按它统计；
 * 运行时这张可以随插件安装 / 卸载 / 热重载增删。查找统一走 {@link glEffectDef}。
 */
const RUNTIME_GL_EFFECTS = new Map<string, GlEffectDef>()

/** 登记一个运行时 GL 效果。和内置 id 重名时拒绝（返回 false），同 id 再登记就是替换。 */
export function registerGlEffect(id: string, def: GlEffectDef): boolean {
  if (Object.hasOwn(GL_EFFECTS, id)) return false
  RUNTIME_GL_EFFECTS.set(id, def)
  return true
}

export function unregisterGlEffect(id: string): boolean {
  return RUNTIME_GL_EFFECTS.delete(id)
}

/** 按 id 取 GL 实现：先内置，再运行时登记的。没有返回 undefined。 */
export function glEffectDef(effectId: string): GlEffectDef | undefined {
  return Object.hasOwn(GL_EFFECTS, effectId) ? GL_EFFECTS[effectId] : RUNTIME_GL_EFFECTS.get(effectId)
}

/** 这个效果有 GL 实现吗？没有就走 Canvas2D。 */
export function hasGlEffect(effectId: string): boolean {
  return Object.hasOwn(GL_EFFECTS, effectId) || RUNTIME_GL_EFFECTS.has(effectId)
}

const MORE_PIXEL_SET = new Set<string>(MORE_PIXEL_IDS)

/**
 * 这个效果的参数要不要跟效果定义的默认值合并。
 *
 * 引擎传给效果的是**裸** `clip.effect.params`（只做过关键帧求值），没有合并默认值。
 * 而 Canvas2D 侧两个文件的取值方式是**不一样的**：
 * - effects.ts 的 `valuesOf` = `mergeEffectParams(def, params)` → 用效果定义的默认值
 * - fxMore.ts 的 `valuesOf` = `params ?? {}`   → 只用 numParam 里写死的兜底值
 *
 * 这个不对称不是我加的，但 GL 路径必须照着来：统一合并会让 fxMore 那批效果在
 * 「用户没设过这个参数」时取到和 Canvas2D 不同的默认值，画面就对不上了。
 *
 * 所以按效果归属决定：MORE_PIXEL_IDS 里的用裸参数，其余合并。
 */
export function glEffectNeedsMerge(effectId: string): boolean {
  return !MORE_PIXEL_SET.has(effectId)
}

/** 已迁移到 GL 的效果 id 列表（进诊断报告，也方便对照还剩多少要迁）。只算内置效果。 */
export function glEffectIds(): string[] {
  return Object.keys(GL_EFFECTS).sort()
}

/** 运行时登记的 GL 效果 id（插件），诊断报告单独列 */
export function runtimeGlEffectIds(): string[] {
  return [...RUNTIME_GL_EFFECTS.keys()].sort()
}
