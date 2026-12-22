import { previewLog } from '../previewLog'
import type { MotionValues } from '../motionParams'
import { createGlHost, type GlHost } from './glContext'
import { COPY_FRAG, COPY_PROGRAM_KEY, FLIP_PROGRAM_KEY, FLIP_Y_FRAG, GlProgramCache, uniformLoc, type GlProgram } from './glProgram'
import { GlPingPong, type GlOutputRect } from './glTargets'
import { glEffectDef, glEffectIds, runtimeGlEffectIds, type GlEffectContext, type GlEffectDef } from './glEffects'
import type { FaceMeshSample } from '../faceMeshes'

/**
 * 一次 render 的结果：GL 画布 + 结果所在的那一块（2D 坐标）。
 * 画布只增不减（见 GlPingPong.presentToCanvas），取图必须按矩形取：
 * `ctx.drawImage(out.canvas, out.sx, out.sy, out.sw, out.sh, x, y, w, h)`。
 */
export type GlRenderOutput = GlOutputRect & { canvas: HTMLCanvasElement }

/**
 * GL 效果台。
 *
 * 对外只有一个能力：**给一张源画面 + 一串效果，返回一张画好的画布**，
 * 让 Canvas2D 侧直接 drawImage 拿走参与合成。
 *
 * 刻意做成「可选加速器」而不是「新渲染器」：
 * - 拿不到 WebGL2、着色器编译失败、上下文丢失、这一串效果里有没迁移的 —— 全部返回 null，
 *   调用方原样走 Canvas2D。所以最坏情况是没提速，不会是画面坏掉。
 * - 只处理「逐像素」这一类效果。字幕、贴纸、分屏的矢量绘制留在 Canvas2D，
 *   Skia 画路径和文字比手写 GL 靠得住得多。
 *
 * 迁移是分批做的，剩下的按批加进 GL_EFFECTS 就能自动生效，这里不用改。
 * 当前进度看 glEffectIds().length，也会写进预览诊断报告的「效果后端」一节。
 */

export type GlEffectItem = {
  id: string
  values: MotionValues
  /** 片段内进度 0~1 */
  progress: number
  /** 片段内时间（秒） */
  time: number
  /** 人脸类效果这一帧的五官点（引擎按当帧素材时间取好，见 engine.glItemsOf）；别的效果不填 */
  face?: FaceMeshSample | null
  /**
   * 计时：效果条总长（秒）、一帧多少秒、作用画面的时间窗（秒，相对效果条起点）。
   * 和 AppliedEffect 的同名字段一样（引擎在 glItemsOf 里照抄）；按画面计时的效果
   * （色彩还原「每段画面重新还原」）要用，别的效果不看。
   */
  duration?: number
  frameSec?: number
  winStart?: number
  winEnd?: number
}

/**
 * 这一层在整块画布里的位置与整块画布的尺寸。
 *
 * 为什么需要：GL 这一趟只处理**这一层的绘制框**（纹理就是 box.w × box.h），
 * 而逐像素调色类效果在 Canvas2D 侧也是只处理绘制框（`applyPixels` 取的就是 box 区域），
 * 两边一致，所以那批效果不需要这个信息。
 *
 * 但**遮罩类不一样**：Canvas2D 侧的遮罩是在整张 `work` 画布上算的（`buildGradientMask(W, H)`
 * 拿的是画布尺寸），也就是说 `pos` / `cx` / `angle` 都是**画布坐标系**里的量。
 * 不把画布几何传进来，同一个 0.5 的分界位置在 GL 里会落在「素材中间」而不是「画面中间」——
 * 素材没有铺满画布时（竖屏素材放 16:9 工程）两者差得很远，而且是静默错位。
 */
export type GlFrameGeometry = {
  canvasWidth: number
  canvasHeight: number
  /** 这一层绘制框在画布里的左上角 */
  boxX: number
  boxY: number
}

export class GlStage {
  private host: GlHost | null = null
  private programs: GlProgramCache | null = null
  private chain: GlPingPong | null = null
  /** 试过一次就不再反复尝试建上下文（失败通常是环境性的，重试只是白耗） */
  private initTried = false
  private stats = { frames: 0, passes: 0, fallbacks: 0 }

  /** 有没有可用的 GL 后端。第一次调用会尝试初始化。 */
  available(width: number, height: number): boolean {
    if (this.host && !this.host.lost()) return true
    if (this.host?.lost()) {
      // 上下文丢了：着色器和纹理全废了，重建一套。丢失事件本身已经在 glContext 里记过。
      this.teardown()
    }
    if (this.initTried && !this.host) return false
    this.initTried = true
    const host = createGlHost(width, height)
    if (!host) return false
    this.host = host
    this.programs = new GlProgramCache(host.gl)
    this.chain = new GlPingPong(host.gl)
    previewLog.log('gl', 'info', 'GL 效果台已就绪', {
      已迁移效果数: glEffectIds().length,
      已迁移效果: glEffectIds()
    })
    return true
  }

  /**
   * 这一串效果能不能整串交给 GL 跑。
   *
   * 要求**全部**都已迁移：只迁一半就得在 GL 和 Canvas2D 之间来回搬像素，
   * 每次来回都是一次 GPU↔CPU 传输，比全程 Canvas2D 还慢。
   */
  canHandle(effects: readonly GlEffectItem[]): boolean {
    if (!effects.length) return false
    return effects.every((item) => {
      const def = glEffectDef(item.id)
      if (!def) return false
      /**
       * 逐实例再问一次。
       *
       * 有些效果**整体**能迁，但个别参数组合不行 —— 典型是遮罩：纯 alpha 渐变一行数学就够，
       * 可一旦开了「边缘描边」（画折线、虚线、发光）或「边缘毛化」（逐像素扰动 alpha），
       * 那部分是矢量绘制/CPU 噪声，一个 pass 表达不出来。
       * 这时候必须整串退回 Canvas2D，而不是画一个「少了描边的遮罩」——
       * 静默丢功能比慢得多难查。
       */
      return def.supports ? def.supports(item.values) : true
    })
  }

  /**
   * 跑一串效果。
   *
   * 成功返回内部画布和结果所在的矩形（调用方按矩形 drawImage 取走，矩形尺寸等于传入的 width/height）；
   * 任何一步失败返回 null，调用方走 Canvas2D。
   */
  render(
    source: TexImageSource,
    sourceWidth: number,
    sourceHeight: number,
    width: number,
    height: number,
    effects: readonly GlEffectItem[],
    frame: GlFrameGeometry
  ): GlRenderOutput | null {
    if (!this.available(width, height)) return null
    const host = this.host
    const programs = this.programs
    const chain = this.chain
    if (!host || !programs || !chain) return null
    if (host.lost()) return null

    const gl = host.gl
    if (!chain.begin(width, height)) {
      this.fallback('渲染目标建不起来')
      return null
    }
    if (!chain.upload(source, sourceWidth, sourceHeight)) {
      // upload 内部已经记过原因（通常是 video 还没解出首帧）
      this.stats.fallbacks += 1
      return null
    }
    /**
     * 行序补丁：`ImageBitmap` 源进纹理时 `UNPACK_FLIP_Y_WEBGL` 被忽略，行序和
     * canvas / video 相反。先跑一遍内建翻转 pass 把它摆正，后面的效果链就完全不用知道
     * 源是从哪来的。详见 `FLIP_Y_FRAG` 的说明。
     *
     * 宁可回退也不要画反：翻转程序建不起来时返回 null 走 Canvas2D，
     * 而不是「凑合画一帧」—— 上下颠倒的画面比慢一点严重得多。
     */
    if (chain.sourceNeedsFlip) {
      const flip = programs.get(FLIP_PROGRAM_KEY, () => FLIP_Y_FRAG)
      if (!flip) {
        this.fallback('源画面需要翻正，但翻转着色器不可用')
        return null
      }
      const flipped = chain.pass(flip.program, () => {
        const texLoc = uniformLoc(gl, flip, 'uTex')
        if (texLoc) gl.uniform1i(texLoc, 0)
      })
      if (!flipped) {
        this.fallback('源画面翻正 pass 执行失败')
        return null
      }
      previewLog.count('gl.srcFlipPasses')
    }

    const ctx: GlEffectContext = {
      width,
      height,
      canvasWidth: frame.canvasWidth,
      canvasHeight: frame.canvasHeight,
      progress: 0,
      time: 0
    }
    /** 公共 uniform 统一在这里设，效果自己的 bind 只管私有参数 */
    const common = (program: GlProgram, progress: number): void => {
      const texLoc = uniformLoc(gl, program, 'uTex')
      if (texLoc) gl.uniform1i(texLoc, 0)
      const sizeLoc = uniformLoc(gl, program, 'uSize')
      if (sizeLoc) gl.uniform2f(sizeLoc, width, height)
      const progressLoc = uniformLoc(gl, program, 'uProgress')
      if (progressLoc) gl.uniform1f(progressLoc, progress)
      // 画布几何：只有遮罩这类「坐标系是整块画布」的效果会声明这两个 uniform
      const canvasLoc = uniformLoc(gl, program, 'uCanvasSize')
      if (canvasLoc) gl.uniform2f(canvasLoc, frame.canvasWidth, frame.canvasHeight)
      const originLoc = uniformLoc(gl, program, 'uBoxOrigin')
      if (originLoc) gl.uniform2f(originLoc, frame.boxX, frame.boxY)
    }
    for (const item of effects) {
      const def = glEffectDef(item.id)
      if (!def) {
        this.fallback(`效果 ${item.id} 没有 GL 实现`)
        return null
      }
      ctx.progress = item.progress
      ctx.time = item.time
      ctx.face = item.face ?? null
      ctx.duration = item.duration
      ctx.frameSec = item.frameSec
      ctx.winStart = item.winStart
      ctx.winEnd = item.winEnd
      if (def.passes) {
        if (!this.runPasses(item, def, ctx, common)) return null
        continue
      }
      const program = programs.get(def.programKey ?? item.id, () => def.frag)
      if (!program) {
        // 着色器编译失败已经在 GlProgramCache 里记过，这里只统计
        this.stats.fallbacks += 1
        return null
      }
      const ok = chain.pass(program.program, () => {
        common(program, item.progress)
        def.bind(gl, program, item.values, ctx)
      })
      if (!ok) {
        this.fallback(`效果 ${item.id} 的 pass 执行失败`)
        return null
      }
      this.stats.passes += 1
    }

    if (!chain.hasResult) {
      /**
       * 一个 pass 都没跑：链上的效果这一帧全都原样通过（描边宽度 / 不透明度为 0 之类）。
       * 拷一遍源画面当结果，照样走 GL 出图 —— 回退到 Canvas2D 的话，为一个「什么都不做」的效果
       * 还要整帧 getImageData / putImageData 一次。
       */
      const copy = programs.get(COPY_PROGRAM_KEY, () => COPY_FRAG)
      if (!copy) return null
      const copied = chain.pass(copy.program, () => {
        const texLoc = uniformLoc(gl, copy, 'uTex')
        if (texLoc) gl.uniform1i(texLoc, 0)
      })
      if (!copied) return null
    }
    const rect = chain.presentToCanvas(host.canvas)
    if (!rect) {
      this.fallback('结果 blit 到画布失败')
      return null
    }
    this.stats.frames += 1
    return { canvas: host.canvas, ...rect }
  }

  /**
   * 预编译这些效果的着色器（时间线上用到的效果，工程打开 / 改动之后在空闲时调）。
   *
   * 编译链接是同步的，抠像描边那一串 6~8 个 program 第一次用到时要卡 70ms 上下 ——
   * 播放头第一次走进描边段，画面就顿一下。提前在空闲时编好，播放时只剩查缓存。
   *
   * 「提交」和「取结果」分开做（见 GlProgramCache.prefetch / poll）：真正卡主线程的是取结果时
   * 等 GPU 进程编完，提交本身很便宜。
   * - 有 KHR_parallel_shader_compile：一次全部提交，之后每个空闲时段只收已经编完的，主线程不等。
   * - 没有：每次提交 `budget` 个，下一个空闲时段再取（那时 GPU 进程已经编了一阵）。
   * 返回还剩几个没收（含已提交未收的），调用方下一个空闲时段接着来。
   */
  warm(ids: readonly string[], budget = 2): number {
    const keys = this.warmKeys(ids)
    if (!keys.length) return 0
    if (!this.available(16, 16)) return 0
    const programs = this.programs
    if (!programs) return 0
    const parallel = programs.canPollCompletion
    // 先收上一轮提交的
    programs.poll(parallel ? Infinity : budget)
    const cap = parallel ? Infinity : budget
    let left = 0
    let submitted = 0
    for (const entry of keys) {
      if (programs.has(entry.key)) continue
      if (submitted >= cap) {
        left += 1
        continue
      }
      if (programs.prefetch(entry.key, () => entry.frag)) submitted += 1
    }
    if (submitted) previewLog.count('gl.warmed', submitted)
    return left + programs.pendingCount
  }

  /** 这些效果要用到的全部程序（多 pass 效果按「所有可选步骤都打开」展开）。 */
  private warmKeys(ids: readonly string[]): Array<{ key: string; frag: string }> {
    const out: Array<{ key: string; frag: string }> = []
    const seen = new Set<string>()
    const push = (key: string, frag: string): void => {
      if (seen.has(key) || !frag) return
      seen.add(key)
      out.push({ key, frag })
    }
    for (const id of ids) {
      const def = glEffectDef(id)
      if (!def) continue
      const key = def.programKey ?? id
      if (def.passes) {
        const ctx: GlEffectContext = { width: 1080, height: 1920, canvasWidth: 1080, canvasHeight: 1920, progress: 0, time: 0 }
        for (const step of def.passes(def.warmValues ?? {}, ctx)) push(`${key}:${step.key}`, step.frag)
      } else {
        push(key, def.frag)
      }
    }
    if (out.length) {
      // 解码帧（ImageBitmap）要先翻正；一帧全部原样通过时要拷贝 —— 这两个内建程序也提前编
      push(FLIP_PROGRAM_KEY, FLIP_Y_FRAG)
      push(COPY_PROGRAM_KEY, COPY_FRAG)
    }
    return out
  }

  /**
   * 跑一个多 pass 效果（见 GlEffectDef.passes）。先把这个效果的输入留底，每一步都能用
   * `uOrig`（纹理单元 1）读到它；跑完把单元 1 解绑，免得下一个效果的写入目标碰上残留绑定。
   */
  private runPasses(
    item: GlEffectItem,
    def: GlEffectDef,
    ctx: GlEffectContext,
    common: (program: GlProgram, progress: number) => void
  ): boolean {
    const host = this.host
    const programs = this.programs
    const chain = this.chain
    if (!host || !programs || !chain || !def.passes) return false
    const steps = def.passes(item.values, ctx)
    if (!steps.length) return true
    const gl = host.gl
    const orig = chain.stash()
    if (!orig) {
      this.fallback(`效果 ${item.id} 的输入留底失败`)
      return false
    }
    try {
      for (const step of steps) {
        const program = programs.get(`${def.programKey ?? item.id}:${step.key}`, () => step.frag)
        if (!program) {
          this.stats.fallbacks += 1
          return false
        }
        const ok = chain.pass(program.program, () => {
          common(program, item.progress)
          const origLoc = uniformLoc(gl, program, 'uOrig')
          if (origLoc) {
            gl.activeTexture(gl.TEXTURE1)
            gl.bindTexture(gl.TEXTURE_2D, orig)
            gl.uniform1i(origLoc, 1)
            gl.activeTexture(gl.TEXTURE0)
          }
          step.bind(gl, program)
        })
        if (!ok) {
          this.fallback(`效果 ${item.id} 的「${step.key}」这一步执行失败`)
          return false
        }
        this.stats.passes += 1
      }
      return true
    } finally {
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, null)
      gl.activeTexture(gl.TEXTURE0)
    }
  }

  private fallback(reason: string): void {
    this.stats.fallbacks += 1
    // 回退本身不是错误，但连续回退说明 GL 路径形同虚设，要能看出来
    previewLog.log('gl', 'debug', 'GL 路径回退到 Canvas2D', {
      原因: reason,
      累计回退: this.stats.fallbacks,
      累计成功帧: this.stats.frames
    })
  }

  /** 诊断快照：GL 到底有没有在干活。 */
  snapshot(): Record<string, unknown> {
    return {
      可用: Boolean(this.host && !this.host.lost()),
      已尝试初始化: this.initTried,
      渲染器: this.host?.caps.renderer || '(未知)',
      浮点渲染目标: this.host?.caps.colorBufferFloat ?? false,
      已编译着色器: this.programs?.size ?? 0,
      编译失败的效果: this.programs?.failedKeys ?? [],
      已迁移效果数: glEffectIds().length,
      插件效果数: runtimeGlEffectIds().length,
      成功帧: this.stats.frames,
      pass数: this.stats.passes,
      回退次数: this.stats.fallbacks
    }
  }

  private teardown(): void {
    this.chain?.dispose()
    this.programs?.clear()
    this.host?.dispose()
    this.chain = null
    this.programs = null
    this.host = null
  }

  dispose(): void {
    if (this.host) {
      previewLog.log('gl', 'info', 'GL 效果台释放', this.snapshot())
    }
    this.teardown()
    this.initTried = false
  }
}
