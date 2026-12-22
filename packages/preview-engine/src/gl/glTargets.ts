import { previewLog } from '../previewLog'

/**
 * 纹理、帧缓冲与「乒乓」多 pass 链。
 *
 * 多 pass 是效果链的基础：每个效果读上一级的结果、写到另一张纹理，下一个效果再反过来。
 * 两张纹理来回倒（ping-pong）就够了，不必每个 pass 都新建 —— 新建纹理会触发显存分配，
 * 每帧做几十次会直接把帧时间拖爆。
 *
 * 纹理与帧缓冲都按尺寸复用：尺寸没变就不重新分配。尺寸变了（改画幅、改预览分辨率）
 * 才重建一次。
 */

export type GlTarget = {
  texture: WebGLTexture
  framebuffer: WebGLFramebuffer
  width: number
  height: number
}

function createTexture(gl: WebGL2RenderingContext, width: number, height: number): WebGLTexture | null {
  const texture = gl.createTexture()
  if (!texture) return null
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  // CLAMP_TO_EDGE 是必须的：变形类效果（鱼眼、漩涡、缩放模糊）会采到 [0,1] 之外，
  // 默认的 REPEAT 会让画面边缘出现对侧内容的镜像，看起来像鬼影。
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.bindTexture(gl.TEXTURE_2D, null)
  return texture
}

function createTarget(gl: WebGL2RenderingContext, width: number, height: number): GlTarget | null {
  const texture = createTexture(gl, width, height)
  if (!texture) {
    previewLog.log('gl', 'error', '创建渲染目标纹理失败', { width, height })
    return null
  }
  const framebuffer = gl.createFramebuffer()
  if (!framebuffer) {
    gl.deleteTexture(texture)
    return null
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    // 常见于尺寸超过 MAX_TEXTURE_SIZE 或显存不足
    previewLog.log('gl', 'error', '帧缓冲不完整，效果链回退 Canvas2D', {
      status,
      width,
      height,
      提示: '尺寸可能超过 MAX_TEXTURE_SIZE，或显存不足'
    })
    previewLog.count('gl.framebufferIncomplete')
    gl.deleteFramebuffer(framebuffer)
    gl.deleteTexture(texture)
    return null
  }
  return { texture, framebuffer, width, height }
}

/**
 * 一条乒乓链。
 *
 * 用法：
 *   chain.begin(w, h)                     // 确保尺寸
 *   const src = chain.upload(videoElement) // 源画面进纹理
 *   for (效果 of 效果表) chain.pass(...)   // 每次 pass 自动切换读写目标
 *   chain.readInto(ctx2d)                  // 结果画回 Canvas2D 参与合成
 */
/**
 * 同一帧里常有好几层走 GL，尺寸各不相同（满屏的抠像层 1080×1920、contain 进来的横屏 B-roll 1080×608、
 * 分屏格子…）。原来只留一套目标 / 一张源纹理 / 一个画布尺寸：层与层之间尺寸一变就整套删掉重建，
 * WebGL 画布也跟着改尺寸重新分配绘制缓冲 —— 两层交替时，每帧要重建两遍。
 * 现在按尺寸各留几套（最近用过的优先保留），超出才释放最久没用的。
 */
const MAX_TARGET_SETS = 4
/** 源纹理上限：视频层按尺寸各一张，静态图片每张各一张（见 upload 的复用），一帧里几层图片 + 视频也不会互相挤掉 */
const MAX_SOURCE_TEXTURES = 8

type TargetSet = {
  targets: [GlTarget | null, GlTarget | null]
  stash: GlTarget | null
  usedAt: number
}

/**
 * held / heldKey：这张纹理里现在装的是哪个**内容不会再变**的源（图片元素、ImageBitmap），
 * 下一次传同一个源进来就不用重新上传（见 upload）。canvas / video 每帧都会变，不记。
 */
type SourceSlot = { texture: WebGLTexture; width: number; height: number; usedAt: number; held?: TexImageSource | null; heldKey?: string }

/** 静态图片各自的纹理槽编号（按对象认，不影响回收） */
const imageSlotIds = new WeakMap<object, number>()
let imageSlotSeq = 0

/**
 * 内容不会再变的源的指纹，空串 = 会变（canvas / video）或者还没加载好。
 *
 * - 图片元素：加载完内容就定了；换了 src 指纹也跟着变。
 * - ImageBitmap：生来只读（解码器拉出来的每一帧都是新对象，所以视频帧不会误判成「同一张」）。
 */
function staticSourceKey(source: TexImageSource): string {
  if (typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement) {
    return source.complete && source.naturalWidth > 0 ? `img|${source.currentSrc || source.src}|${source.naturalWidth}x${source.naturalHeight}` : ''
  }
  if (typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap) return source.width > 0 ? `bmp|${source.width}x${source.height}` : ''
  return ''
}

/** GL 输出在画布上的那一块（2D 坐标系，原点左上）。画布只增不减，取图时必须按这个矩形取。 */
export type GlOutputRect = { sx: number; sy: number; sw: number; sh: number }

export class GlPingPong {
  private readonly gl: WebGL2RenderingContext
  private targets: [GlTarget | null, GlTarget | null] = [null, null]
  /**
   * 多 pass 效果的「原图」留底（见 `stash()`）。和两张乒乓目标分开：
   * 多 pass 效果中间那几步会把两张乒乓纹理都写一遍，原图要单独留一份给最后一步合成。
   */
  private stashTarget: GlTarget | null = null
  /** 按尺寸缓存的目标套（见 MAX_TARGET_SETS）。`targets` / `stashTarget` 指向当前尺寸那一套。 */
  private readonly targetSets = new Map<string, TargetSet>()
  private currentSet: TargetSet | null = null
  /** 按尺寸缓存的源纹理（见 MAX_SOURCE_TEXTURES）。 */
  private readonly sourceSlots = new Map<string, SourceSlot>()
  private useTick = 0
  private sourceTexture: WebGLTexture | null = null
  private sourceWidth = 0
  private sourceHeight = 0
  private quad: WebGLBuffer | null = null
  private vao: WebGLVertexArrayObject | null = null
  /** 当前读的是哪一个 target（-1 = 还在读 sourceTexture） */
  private readSlot = -1
  private width = 0
  private height = 0
  /**
   * 刚上传的那张源纹理行序是不是**反的**（需要一个翻转 pass 才符合全链约定）。
   *
   * 由 `upload()` 按源类型置位。真正翻转由调用方（GlStage）跑 `FLIP_Y_FRAG` 完成。
   */
  private srcFlip = false

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl
  }

  /** 全屏四边形只建一次。用 VAO 把顶点属性状态也一起记住，每 pass 少几个 GL 调用。 */
  private ensureQuad(): boolean {
    const gl = this.gl
    if (this.vao) return true
    const buffer = gl.createBuffer()
    const vao = gl.createVertexArray()
    if (!buffer || !vao) {
      previewLog.log('gl', 'error', '创建全屏四边形失败')
      return false
    }
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    // 两个三角形铺满 clip 空间
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    )
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    gl.bindBuffer(gl.ARRAY_BUFFER, null)
    this.quad = buffer
    this.vao = vao
    return true
  }

  /**
   * 确保两张目标纹理是这个尺寸。这个尺寸用过就直接复用那一套（零分配），
   * 同一帧里几层尺寸不同也不会互相把对方的目标删掉。
   */
  begin(width: number, height: number): boolean {
    const gl = this.gl
    const w = Math.max(1, Math.round(width))
    const h = Math.max(1, Math.round(height))
    if (!this.ensureQuad()) return false
    const key = `${w}x${h}`
    let set = this.targetSets.get(key)
    if (!set) {
      set = { targets: [null, null], stash: null, usedAt: 0 }
      this.targetSets.set(key, set)
      this.evictTargetSets(set)
    }
    set.usedAt = ++this.useTick
    this.currentSet = set
    this.width = w
    this.height = h
    for (let slot = 0; slot < 2; slot += 1) {
      if (!set.targets[slot]) {
        const target = createTarget(gl, w, h)
        if (!target) return false
        set.targets[slot] = target
      }
    }
    this.targets = set.targets
    this.stashTarget = set.stash
    this.readSlot = -1
    return true
  }

  /** 超过上限时释放最久没用的那几套（keep 是刚建的这一套，不能删）。 */
  private evictTargetSets(keep: TargetSet): void {
    while (this.targetSets.size > MAX_TARGET_SETS) {
      let oldestKey = ''
      let oldest: TargetSet | null = null
      for (const [key, set] of this.targetSets) {
        if (set === keep) continue
        if (!oldest || set.usedAt < oldest.usedAt) {
          oldest = set
          oldestKey = key
        }
      }
      if (!oldest) return
      this.releaseSet(oldest)
      this.targetSets.delete(oldestKey)
    }
  }

  private releaseSet(set: TargetSet): void {
    const gl = this.gl
    for (const target of [...set.targets, set.stash]) {
      if (!target) continue
      gl.deleteFramebuffer(target.framebuffer)
      gl.deleteTexture(target.texture)
    }
    set.targets = [null, null]
    set.stash = null
    if (this.currentSet === set) {
      this.currentSet = null
      this.targets = [null, null]
      this.stashTarget = null
    }
  }

  /**
   * 这个尺寸的源纹理（没有就建；超过上限释放最久没用的）。
   * 图片元素每张单独一张纹理（image 传进来）：同尺寸的几张图轮流上 GL 时不会互相把对方挤掉、每帧都重传。
   */
  private sourceSlotFor(width: number, height: number, image: HTMLImageElement | null = null): SourceSlot | null {
    let key = `${width}x${height}`
    if (image) {
      let id = imageSlotIds.get(image)
      if (id === undefined) {
        id = ++imageSlotSeq
        imageSlotIds.set(image, id)
      }
      key += `|i${id}`
    }
    const hit = this.sourceSlots.get(key)
    if (hit) {
      hit.usedAt = ++this.useTick
      return hit
    }
    const texture = createTexture(this.gl, Math.max(1, width), Math.max(1, height))
    if (!texture) return null
    // width/height = 0 表示「还没按真实内容分配过」，第一次上传走 texImage2D
    const slot: SourceSlot = { texture, width: 0, height: 0, usedAt: ++this.useTick }
    this.sourceSlots.set(key, slot)
    while (this.sourceSlots.size > MAX_SOURCE_TEXTURES) {
      let oldestKey = ''
      let oldest: SourceSlot | null = null
      for (const [k, s] of this.sourceSlots) {
        if (s === slot) continue
        if (!oldest || s.usedAt < oldest.usedAt) {
          oldest = s
          oldestKey = k
        }
      }
      if (!oldest) break
      this.gl.deleteTexture(oldest.texture)
      this.sourceSlots.delete(oldestKey)
    }
    return slot
  }

  /**
   * 把源画面（video / canvas / image / ImageBitmap）上传成纹理。
   *
   * 这是唯一一次 CPU→GPU 传输，而且对 HTMLVideoElement 与 ImageBitmap 来说通常是零拷贝的
   * GPU 纹理共享（Chromium 把解码器输出的纹理直接给 WebGL），
   * 不像 Canvas2D 的 getImageData 那样要把像素搬回内存。
   *
   * 注意上传完要看 `sourceNeedsFlip`：不是所有源的行序都一样，见那个属性的说明。
   */
  upload(source: TexImageSource, width: number, height: number): boolean {
    const gl = this.gl
    /**
     * `UNPACK_FLIP_Y_WEBGL` 对 `ImageBitmap` 源是被忽略的（规范如此，ImageBitmap 自带朝向），
     * 所以它进纹理之后行序和 canvas / video 相反。这里只**记下事实**，翻正交给调用方
     * 用一个独立 pass 做 —— 翻转不能在这里做，这个函数只负责上传，没有 program 可用。
     */
    this.srcFlip = typeof ImageBitmap !== 'undefined' && source instanceof ImageBitmap
    const staticKey = staticSourceKey(source)
    const image = staticKey && typeof HTMLImageElement !== 'undefined' && source instanceof HTMLImageElement ? source : null
    // 按尺寸取源纹理：几层源尺寸不同时各用各的，texSubImage2D 才走得通（尺寸一变就得 texImage2D 重新分配）
    const slot = this.sourceSlotFor(width, height, image)
    if (!slot) return false
    this.sourceTexture = slot.texture
    this.sourceWidth = slot.width
    this.sourceHeight = slot.height
    /**
     * 同一张静态图已经在这张纹理里了：不再上传。
     *
     * 图片层每帧都走一遍 GL，原来每帧都 texSubImage2D 一次图片元素 —— 这一步要在 CPU 上
     * 解码 / 转格式再传，960×720 一张就 8 ms 左右（视频帧是 GPU 里直接共享，零点几毫秒），
     * 图片上挂个调色、色彩还原，播放时一大半时间花在重复上传同一张图上。
     */
    if (staticKey && slot.held === source && slot.heldKey === staticKey && slot.width === width && slot.height === height) {
      this.readSlot = -1
      previewLog.count('gl.uploadReused')
      return true
    }
    slot.held = null
    slot.heldKey = ''
    gl.bindTexture(gl.TEXTURE_2D, this.sourceTexture)
    // Y 轴翻转：WebGL 的纹理原点在左下，而 video/canvas 的原点在左上
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
    try {
      if (this.sourceWidth === width && this.sourceHeight === height) {
        // 尺寸没变用 texSubImage2D：不重新分配显存，比 texImage2D 便宜
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, source)
      } else {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source)
        this.sourceWidth = width
        this.sourceHeight = height
        slot.width = width
        slot.height = height
      }
    } catch (error) {
      // video 还没解出第一帧时上传会抛（readyState 不够），这时候跳过这一帧就好
      previewLog.error('gl', '上传源画面到纹理失败，这一帧回退 Canvas2D', error, {
        width,
        height
      })
      previewLog.count('gl.uploadFailed')
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
      gl.bindTexture(gl.TEXTURE_2D, null)
      return false
    }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0)
    gl.bindTexture(gl.TEXTURE_2D, null)
    if (staticKey) {
      slot.held = source
      slot.heldKey = staticKey
    }
    this.readSlot = -1
    return true
  }

  /**
   * 最近一次 `upload()` 的源是否行序相反、需要先跑一遍翻转 pass。
   *
   * 调用方必须在跑效果之前处理掉它，否则整幅画面上下颠倒。
   */
  get sourceNeedsFlip(): boolean {
    return this.srcFlip
  }

  /** 当前要读的纹理。 */
  private currentRead(): WebGLTexture | null {
    if (this.readSlot < 0) return this.sourceTexture
    return this.targets[this.readSlot]?.texture ?? null
  }

  /**
   * 跑一个 pass：读当前纹理，写到另一张，然后交换。
   * bindUniforms 里设该效果自己的参数（uTex / uSize 由这里统一设好）。
   */
  pass(
    program: WebGLProgram,
    bindUniforms: (gl: WebGL2RenderingContext) => void
  ): boolean {
    const gl = this.gl
    const read = this.currentRead()
    if (!read || !this.vao) return false
    const writeSlot = this.readSlot === 0 ? 1 : 0
    const target = this.targets[writeSlot]
    if (!target) return false

    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer)
    gl.viewport(0, 0, target.width, target.height)
    gl.useProgram(program)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, read)
    bindUniforms(gl)
    gl.bindVertexArray(this.vao)
    // 效果链是「整幅替换」，不需要混合；开着 BLEND 会让半透明源被叠两次
    gl.disable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.readSlot = writeSlot
    return true
  }

  /** 一个 pass 都没跑过（效果表为空）时，结果就是源纹理本身。 */
  get hasResult(): boolean {
    return this.readSlot >= 0
  }

  /**
   * 把「当前要读的那张」留一份底，返回留底纹理。多 pass 效果（描边：膨胀 → 羽化 → 合成）
   * 跑之前调一次：中间几步都在乒乓纹理上倒腾，最后一步要靠这张原图把主体和描边合回去。
   *
   * 还在读源纹理时（链上第一个效果）直接返回源纹理：它在下一次 `upload()` 之前不会被改写，
   * 也从来不是渲染目标，不会和写入目标撞成反馈环。否则把当前结果 blit 进单独的留底目标。
   */
  stash(): WebGLTexture | null {
    const gl = this.gl
    if (this.readSlot < 0) return this.sourceTexture
    const current = this.targets[this.readSlot]
    if (!current) return null
    if (!this.stashTarget || this.stashTarget.width !== this.width || this.stashTarget.height !== this.height) {
      if (this.stashTarget) {
        gl.deleteFramebuffer(this.stashTarget.framebuffer)
        gl.deleteTexture(this.stashTarget.texture)
      }
      this.stashTarget = createTarget(gl, this.width, this.height)
      // 留底也跟着这一尺寸的目标套走，下次同尺寸直接复用
      if (this.currentSet) this.currentSet.stash = this.stashTarget
      if (!this.stashTarget) return null
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, current.framebuffer)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.stashTarget.framebuffer)
    gl.blitFramebuffer(0, 0, this.width, this.height, 0, 0, this.width, this.height, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    return this.stashTarget.texture
  }

  /**
   * 把结果画到 WebGL 画布上，供 Canvas2D 用 drawImage 取走。返回结果在画布上的那一块（2D 坐标）。
   *
   * 为什么不用 readPixels：readPixels 是 GPU→CPU 同步回读，会强制等待管线排空，
   * 正是我们要避开的东西。改成「blit 到默认帧缓冲 → Canvas2D drawImage(glCanvas)」
   * 全程留在 GPU 侧（drawImage 从一个加速 canvas 到另一个是纹理拷贝）。
   *
   * 画布只增不减：改 WebGL 画布尺寸会重新分配绘制缓冲，同一帧里几层尺寸不同时原来每层都要改一次。
   * 结果放在画布**左上角**（2D 坐标系）—— 默认帧缓冲的原点在左下，所以 blit 的目标纵向从
   * `canvas.height - h` 起。调用方按返回的矩形取图。
   */
  presentToCanvas(canvas: HTMLCanvasElement): GlOutputRect | null {
    const gl = this.gl
    const target = this.readSlot >= 0 ? this.targets[this.readSlot] : null
    if (canvas.width < this.width || canvas.height < this.height) {
      canvas.width = Math.max(canvas.width, this.width)
      canvas.height = Math.max(canvas.height, this.height)
    }
    if (!target) return null
    const top = canvas.height - this.height
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, target.framebuffer)
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null)
    gl.blitFramebuffer(
      0,
      0,
      target.width,
      target.height,
      0,
      top,
      this.width,
      top + this.height,
      gl.COLOR_BUFFER_BIT,
      gl.NEAREST
    )
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    return { sx: 0, sy: 0, sw: this.width, sh: this.height }
  }

  private releaseTargets(): void {
    for (const set of this.targetSets.values()) this.releaseSet(set)
    this.targetSets.clear()
    this.currentSet = null
    this.targets = [null, null]
    this.stashTarget = null
  }

  dispose(): void {
    const gl = this.gl
    this.releaseTargets()
    for (const slot of this.sourceSlots.values()) gl.deleteTexture(slot.texture)
    this.sourceSlots.clear()
    this.sourceTexture = null
    if (this.quad) {
      gl.deleteBuffer(this.quad)
      this.quad = null
    }
    if (this.vao) {
      gl.deleteVertexArray(this.vao)
      this.vao = null
    }
  }
}
