import { previewLog } from '../previewLog'

/**
 * 着色器编译、缓存与 uniform 绑定。
 *
 * 两件事必须做对：
 * 1. **编译失败要能定位。** 着色器报错只给一行 "ERROR: 0:37: ..."，
 *    不把带行号的源码一起打出来根本没法查。这里出错时会把整段源码带行号写进日志。
 * 2. **程序必须缓存。** 编译链接是同步阻塞的（几毫秒到几十毫秒），
 *    每帧重编就等于每帧卡一下。按 key 缓存，一个效果只编一次。
 */

/** 所有效果共用的顶点着色器：一个全屏三角带，把 clip 空间和 UV 直接对上。 */
export const FULLSCREEN_VERT = `#version 300 es
layout(location = 0) in vec2 aPos;
out vec2 vUv;
void main() {
  // aPos 是 [-1,1] 的全屏四边形，UV 由它线性推出来
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

/** 内建翻转 pass 的程序 key。走 GlProgramCache，所以也只编一次。 */
export const FLIP_PROGRAM_KEY = '__srcFlipY'

/**
 * 内建的「把源纹理上下翻正」pass。**不是效果**，是坐标系补丁。
 *
 * 为什么需要它：整条链的约定是「源纹理里 `vUv.y=1` 对应画面顶部」，这个约定靠上传时的
 * `UNPACK_FLIP_Y_WEBGL=1` 建立。但那个 pixelStorei 对 `ImageBitmap` 源是**被规范要求忽略**的
 * （ImageBitmap 自带朝向，不受 unpack 参数影响），实测 flip=0 与 flip=1 结果完全相同。
 * 于是解码器（`@kb/frame-source`）拉出来的 `ImageBitmap` 行序和 canvas / video 正好相反，
 * 不补这一下，凡是走 GL 的效果画面都是上下颠倒的。
 *
 * 为什么不在效果着色器里翻 `vUv`：`vUv` 不只用来采样，`cpuPixel()` 还用它推 Canvas2D 像素坐标，
 * 几何变形类效果（漩涡、万花筒、极坐标）的方向全靠它。翻 `vUv` 会连带把变形方向也翻掉。
 * 翻转必须发生在**纹理**这一级，所以做成一个独立 pass，下游一行都不用改。
 */
export const FLIP_Y_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
void main() {
  // 最近邻等价：翻转是整行搬运，不产生新的采样位置，不会引入插值损失
  fragColor = texture(uTex, vec2(vUv.x, 1.0 - vUv.y));
}
`

/** 内建「原样拷贝」pass 的程序 key（链上所有效果这一帧都原样通过时，用它把源画面搬进结果纹理）。 */
export const COPY_PROGRAM_KEY = '__copy'

export const COPY_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
void main() {
  fragColor = texture(uTex, vUv);
}
`

/** 片元着色器的公共前缀：精度声明 + 每个效果都会用到的输入。 */
export const FRAG_HEADER = `#version 300 es
precision highp float;
precision highp sampler2D;

in vec2 vUv;
out vec4 fragColor;

/** 上一级的画面（第一级就是解码出来的视频帧） */
uniform sampler2D uTex;
/** 画面像素尺寸，需要按像素取邻域的效果（锐化、边缘、模糊）用它算步长 */
uniform vec2 uSize;
/**
 * 片段内进度 0~1。由 glStage 统一设好，随时间变化的效果直接用。
 *
 * 注意这里**不再放** uAmount / uP0..uP2 那种「通用数值槽」——
 * 早期设计过，后来所有效果都改用具名 uniform（uAmt / uStep / uCell …），
 * 槽位一个都没人用。留着只会让人误以为那是参数通道。
 */
uniform float uProgress;

/** sRGB → 线性。调色运算在线性空间做才不会把中间调压暗。 */
vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

/** 线性 → sRGB */
vec3 toSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

/** Rec.709 亮度（和 Canvas2D 版本用的系数保持一致，迁移后颜色才对得上） */
float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1.0e-10;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

/** 稳定的伪随机（做颗粒、抖动用）。不用时间做种子，避免每帧闪烁不可控。 */
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

/**
 * ── 坐标系桥接 ──
 *
 * CPU 版效果全部在 Canvas2D 的像素坐标里算：原点左上、y 向下、单位是像素。
 * GL 这边 vUv 的 y 是向上的（上传时做了 FLIP_Y，所以 vUv.y=1 对应画面顶部）。
 *
 * 几何变形类效果对 y 方向敏感 —— 漩涡、万花筒、极坐标一翻 y 就是反方向。
 * 所以变形运算必须先换回 CPU 的坐标系算完，再换回 UV 采样，否则画面会左右/旋向不一致。
 */

/**
 * vUv → Canvas2D **整数**像素索引（原点左上、y 向下）。
 *
 * 这里必须 floor：CPU 版的 remap 是双层整数循环 map(x, y)，
 * 传进变形公式的是**整数**索引；而片元中心落在 i+0.5。
 * 不 floor 就会带半像素偏移，最近邻取样时约一半像素会挑到隔壁那个源像素 ——
 * 肉眼看不出，但就不是「逐像素一致」了。
 */
vec2 cpuPixel() {
  return floor(vec2(vUv.x, 1.0 - vUv.y) * uSize);
}

/**
 * Canvas2D 像素坐标 → 采样 UV，行为对齐 CPU 版的 sample()：
 * 四舍五入到最近的像素中心 + 钳到边缘（不是双线性 —— CPU 版就是最近邻，
 * 这里照抄才能做到逐像素一致；换成双线性会更平滑但和现有画面不一样）。
 */
vec2 cpuUvNearest(vec2 px) {
  // 这里刻意**不加** 「.5 进位」的 eps。试过 +1e-4（想让对称几何算出的 x.5
  // 按 JS 的 Math.round 进位），实测反而更差：变形类效果的源坐标是连续值，
  // 落在 .5 附近 1e-4 以内的像素本来就有一批，补 eps 把它们整批推到了另一格 ——
  // 鱼眼/漩涡/水波/隧道从「逐像素一致」退化成有几十个点不一致。
  // 结论：平局按 float32 自己的结果走，代价是极少数像素采到隔壁那一格。
  vec2 p = clamp(floor(px + 0.5), vec2(0.0), uSize - vec2(1.0));
  return vec2((p.x + 0.5) / uSize.x, 1.0 - (p.y + 0.5) / uSize.y);
}

/** 按 CPU 坐标取源像素（变形类效果的统一取样口） */
vec4 sampleCpu(vec2 px) {
  return texture(uTex, cpuUvNearest(px));
}

/**
 * ── 8 位量化桥接 ──
 *
 * CPU 版效果写的是 Uint8ClampedArray：每次赋值都会钳到 0~255 并取整。
 * 有几个效果会把刚写进去的值再读出来接着算（fx-pastel / fx-dehaze / fx-popart / fx-oldfilm），
 * 中间那一次取整是会改变最终结果的，不复刻就对不上。
 *
 * q8 照 ES 规范的 ToUint8Clamp 来：小数正好 .5 时向偶数取整，
 * 不是普通的四舍五入。用在「CPU 版写回数组之后又读出来」的位置。
 */
float q8(float v) {
  float x = clamp(v, 0.0, 255.0);
  float f = floor(x);
  float d = x - f;
  if (d > 0.5) return f + 1.0;
  if (d < 0.5) return f;
  return mod(f, 2.0) >= 1.0 ? f + 1.0 : f;
}

/**
 * 纹理里的 0~1 还原成 CPU 侧那个 0~255 整数。
 *
 * 纹理本身就是 8 位，这一步只是消掉 n/255 在 float32 里的舍入误差 ——
 * 差 1e-7 平时无所谓，但碰到 floor(x + 0.5) 这种硬判定就会翻边。
 */
float px255(float c) { return floor(c * 255.0 + 0.5); }
vec3 px255(vec3 c) { return floor(c * 255.0 + 0.5); }

/**
 * 分级量化的档位号：等价于 CPU 版的 Math.round(v / step)。
 *
 * 为什么不能直接写 floor(v / step + 0.5)：
 * GLSL 不要求除法按 IEEE 精确，驱动会把「除以常量」换成「乘倒数」，而倒数是往下舍的。
 * 于是 v 正好落在半档上时（levels=3 时 step=127.5，v=225 正好是 1.5 档）
 * 算出来是 1.4999999，floor 就少了一档 —— 那是整整一个色阶台阶（127）的偏差，
 * 分色海报类效果肉眼直接能看出色块位置不一样。
 *
 * 这里补的 eps 只在「正好平局」时起作用：v 是 0~255 的整数、step = 255/(levels-1)，
 * 非平局点距平局点至少 1/510 档（约 2e-3），远大于 1e-4，不会误伤。
 * 方向按 JS 的 Math.round 来（.5 进位）。
 */
float quantLevel(float v, float step) {
  return floor(v / step + 0.5 + 1.0e-4);
}
`

export type GlProgram = {
  program: WebGLProgram
  /** uniform 名 → location，缓存起来避免每帧 getUniformLocation */
  uniforms: Map<string, WebGLUniformLocation | null>
}

/** 把源码加上行号，编译报错时才定位得到。 */
function numbered(source: string): string {
  return source
    .split('\n')
    .map((line, index) => `${String(index + 1).padStart(4, ' ')}| ${line}`)
    .join('\n')
}

/**
 * 已经提交给驱动、还没取结果的一组编译 + 链接（见 GlProgramCache.prefetch）。
 *
 * WebGL 的 compileShader / linkProgram 本身只是往 GPU 进程发命令，真正卡主线程的是
 * 取结果的那几个同步查询（getShaderParameter / getProgramParameter 要等编译做完）。
 * 先提交、过一会儿再取，编译就在 GPU 进程那边和主线程并行着做了。
 */
type PendingProgram = {
  program: WebGLProgram
  vert: WebGLShader
  frag: WebGLShader
  vertSource: string
  fragSource: string
  label: string
}

/** 提交编译 + 链接，不取结果。建对象失败返回 null（调用方当成「这个程序不可用」）。 */
function startProgram(
  gl: WebGL2RenderingContext,
  fragSource: string,
  label: string,
  vertSource = FULLSCREEN_VERT
): PendingProgram | null {
  const vert = gl.createShader(gl.VERTEX_SHADER)
  const frag = gl.createShader(gl.FRAGMENT_SHADER)
  const program = gl.createProgram()
  if (!vert || !frag || !program) {
    previewLog.log('gl', 'error', '创建着色器对象失败', { label })
    if (vert) gl.deleteShader(vert)
    if (frag) gl.deleteShader(frag)
    if (program) gl.deleteProgram(program)
    return null
  }
  gl.shaderSource(vert, vertSource)
  gl.compileShader(vert)
  gl.shaderSource(frag, fragSource)
  gl.compileShader(frag)
  gl.attachShader(program, vert)
  gl.attachShader(program, frag)
  gl.linkProgram(program)
  return { program, vert, frag, vertSource, fragSource, label }
}

/**
 * 取一组已提交编译的结果（编译还没做完的话会在这里等）。
 * 报错的日志和 buildProgram 完全一样：编译失败带行号源码，链接失败带链接日志。
 */
function finishProgram(gl: WebGL2RenderingContext, pending: PendingProgram): GlProgram | null {
  const { program, vert, frag, label } = pending
  const shaderOk = (shader: WebGLShader, type: number, source: string): boolean => {
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return true
    previewLog.log('gl', 'error', `着色器编译失败：${label}:${type === gl.VERTEX_SHADER ? 'vert' : 'frag'}`, {
      类型: type === gl.VERTEX_SHADER ? 'vertex' : 'fragment',
      编译日志: gl.getShaderInfoLog(shader) ?? '(没有编译日志)',
      源码: numbered(source)
    })
    previewLog.count('gl.shaderCompileFailed')
    return false
  }
  const compiled = shaderOk(vert, gl.VERTEX_SHADER, pending.vertSource) && shaderOk(frag, gl.FRAGMENT_SHADER, pending.fragSource)
  // program 已经持有编译结果（或者已经确定失败），shader 对象可以删了
  gl.deleteShader(vert)
  gl.deleteShader(frag)
  if (!compiled) {
    gl.deleteProgram(program)
    return null
  }
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    previewLog.log('gl', 'error', `着色器链接失败：${label}`, {
      链接日志: gl.getProgramInfoLog(program) ?? '(没有链接日志)'
    })
    previewLog.count('gl.programLinkFailed')
    gl.deleteProgram(program)
    return null
  }
  return { program, uniforms: new Map() }
}

/** 编译 + 链接。任何一步失败都返回 null，调用方回退 Canvas2D。 */
export function buildProgram(
  gl: WebGL2RenderingContext,
  fragSource: string,
  label: string,
  vertSource = FULLSCREEN_VERT
): GlProgram | null {
  const pending = startProgram(gl, fragSource, label, vertSource)
  return pending ? finishProgram(gl, pending) : null
}

/** 取 uniform location（带缓存）。不存在的名字返回 null，设置时会被静默跳过。 */
export function uniformLoc(
  gl: WebGL2RenderingContext,
  entry: GlProgram,
  name: string
): WebGLUniformLocation | null {
  const cached = entry.uniforms.get(name)
  if (cached !== undefined) return cached
  const loc = gl.getUniformLocation(entry.program, name)
  entry.uniforms.set(name, loc)
  return loc
}

/**
 * 着色器程序缓存。
 *
 * key 一般用效果 id。同一个效果的着色器源码是固定的，编一次用到底；
 * 上下文丢失后由持有者调 clear()，恢复时重新编。
 */
export class GlProgramCache {
  private readonly gl: WebGL2RenderingContext
  private readonly cache = new Map<string, GlProgram | null>()
  /** 编译失败的 key 记下来，避免每帧重试同一个坏着色器把日志刷爆 */
  private readonly failed = new Set<string>()
  /** 预编译已提交、还没取结果的（见 prefetch / poll） */
  private readonly pending = new Map<string, PendingProgram>()
  /**
   * KHR_parallel_shader_compile：能问「编完没有」而不用等（COMPLETION_STATUS_KHR）。
   * 没有这个扩展时 poll 只能直接取结果（可能要等），所以预编译退回「每次少量、取完再交下一批」。
   */
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
    let ext: { COMPLETION_STATUS_KHR: number } | null = null
    try {
      ext = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null
    } catch {
      ext = null
    }
    this.parallel = ext
  }

  /** 有没有并行编译扩展（预编译的节奏按这个定，见 GlStage.warm） */
  get canPollCompletion(): boolean {
    return this.parallel !== null
  }

  get(key: string, buildSource: () => string): GlProgram | null {
    if (this.failed.has(key)) return null
    const hit = this.cache.get(key)
    if (hit !== undefined) return hit
    // 预编译已经提交了：直接取结果（GPU 进程那边多半已经编完，等也只等剩下那一点）
    const pending = this.pending.get(key)
    if (pending) {
      previewLog.count('gl.prefetchClaimed')
      return this.settle(key, pending)
    }
    return this.store(key, buildProgram(this.gl, buildSource(), key))
  }

  /**
   * 预编译：只提交编译 + 链接，不等结果（结果由 poll 或第一次 get 来取）。
   * 已经编过 / 已经提交过的 key 返回 false。
   */
  prefetch(key: string, buildSource: () => string): boolean {
    if (this.has(key)) return false
    const pending = startProgram(this.gl, buildSource(), key)
    if (!pending) {
      this.store(key, null)
      return false
    }
    this.pending.set(key, pending)
    return true
  }

  /**
   * 收已经编完的预编译结果，返回还没收的个数。
   *
   * 有并行编译扩展时只收「已经编完」的（问一下不会等）；没有扩展时最多收 `limit` 个，
   * 这些是上一个空闲时段提交的，GPU 进程已经编了一阵，等也只等剩下的那一点。
   */
  poll(limit = Infinity): number {
    const gl = this.gl
    let settled = 0
    for (const [key, pending] of [...this.pending]) {
      if (this.parallel) {
        let done = true
        try {
          done = Boolean(gl.getProgramParameter(pending.program, this.parallel.COMPLETION_STATUS_KHR))
        } catch {
          done = true
        }
        if (!done) continue
      } else if (settled >= limit) {
        break
      }
      this.settle(key, pending)
      settled += 1
    }
    return this.pending.size
  }

  /** 已提交预编译、还没取结果的个数 */
  get pendingCount(): number {
    return this.pending.size
  }

  /** 这个 key 编过了没有（成功、失败、已提交预编译都算，预编译时跳过） */
  has(key: string): boolean {
    return this.cache.has(key) || this.failed.has(key) || this.pending.has(key)
  }

  private settle(key: string, pending: PendingProgram): GlProgram | null {
    this.pending.delete(key)
    return this.store(key, finishProgram(this.gl, pending))
  }

  private store(key: string, built: GlProgram | null): GlProgram | null {
    this.cache.set(key, built)
    if (!built) {
      this.failed.add(key)
      previewLog.log('gl', 'warn', `效果 ${key} 的着色器不可用，这个效果回退 Canvas2D`, { key })
    }
    return built
  }

  /** 已经成功编译的效果数，进诊断报告 */
  get size(): number {
    return this.cache.size
  }

  get failedKeys(): string[] {
    return [...this.failed]
  }

  clear(): void {
    for (const entry of this.cache.values()) {
      if (entry) this.gl.deleteProgram(entry.program)
    }
    for (const entry of this.pending.values()) {
      this.gl.deleteShader(entry.vert)
      this.gl.deleteShader(entry.frag)
      this.gl.deleteProgram(entry.program)
    }
    this.cache.clear()
    this.failed.clear()
    this.pending.clear()
  }
}
