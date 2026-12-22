import { previewLog } from '../previewLog'

/**
 * WebGL2 上下文与能力探测。
 *
 * 为什么要新开这条路：现在的效果链走 Canvas2D，而且中间画布是
 * `willReadFrequently: true`（=明确要求软件光栅化），104 个调色/变形效果还要
 * `getImageData` → JS 逐像素循环 → `putImageData`。1080p 一帧 207 万像素，
 * 每帧一次 GPU→CPU 回读 + 一趟 JS 循环 + 一次上传，这是预览掉帧的最大单一来源。
 *
 * WebGL 路径把同样的运算写成片元着色器，在 GPU 上并行跑，像素永远不回 CPU。
 *
 * 设计约束：
 * - **必须能回退。** 拿不到 WebGL2、着色器编译失败、上下文丢失，都要能落回 Canvas2D，
 *   绝不能让预览黑屏。所以这一层所有失败都返回 null 并留日志，不抛异常。
 * - **不接管整条管线。** 只负责「一层画面 + 一串效果 → 一张纹理」，
 *   合成、字幕、贴纸这些矢量绘制仍留在 Canvas2D（Skia 画路径比 GL 手写更靠得住）。
 */

export type GlCaps = {
  ok: boolean
  /** 拿不到时说明原因，直接可以写进日志/HUD */
  reason: string
  maxTextureSize: number
  /** 浮点纹理（做 HDR 中间结果、避免多 pass 累积量化误差） */
  colorBufferFloat: boolean
  /** 各向异性过滤最大倍数，0 = 不支持 */
  maxAnisotropy: number
  vendor: string
  renderer: string
}

const CONTEXT_ATTRS: WebGLContextAttributes = {
  alpha: true,
  // 效果链是逐像素运算，不需要多重采样；开了反而白耗带宽
  antialias: false,
  depth: false,
  stencil: false,
  // 我们自己控制何时把结果拷走，不让浏览器在合成后清空
  preserveDrawingBuffer: false,
  /**
   * 不用预乘 alpha。
   *
   * 中间结果是我们自己的纹理，链上每个 pass 读写的都是**非预乘**的 RGBA，
   * 这样像 fx-colorkey 那种「只改 a、不动 rgb」的着色器才是对的。
   * 如果声明 premultipliedAlpha:true，浏览器会认为 rgb 已经乘过 a，
   * 抠掉的区域就会在合成时透出亮边（经典的白边现象）。
   */
  premultipliedAlpha: false,
  // 效果链在离屏画布上跑，掉电性能档会让它掉到集显上
  powerPreference: 'high-performance'
  /**
   * 这里**绝对不能**加 desynchronized: true。
   *
   * 它是「低延迟呈现」的提示，只对**真正显示在屏幕上**的画布有意义 ——
   * Chromium 会把这块画布放到可以绕过合成器直接上屏的路径上。
   * 而我们这块画布从不上屏，只当 drawImage 的来源用：
   * 那条路径没有可供拷贝的前缓冲，drawImage 拿回来的是一张**不透明纯黑**。
   *
   * 症状很有欺骗性：readPixels 从帧缓冲读是完全正确的（着色器没问题），
   * 只有 presentToCanvas() → drawImage(glCanvas) 这一步出黑屏，
   * 于是所有走 GL 的效果全变黑，而 GL 侧一条错误日志都不会有。
   *
   * 主预览那块 2D 画布用 desynchronized 是对的（它要上屏），这个属性
   * 当初是从那边抄过来的，抄错了位置。
   */
}

export type GlHost = {
  gl: WebGL2RenderingContext
  canvas: HTMLCanvasElement
  caps: GlCaps
  /** 上下文是否已经丢失（丢失后所有绘制都要跳过并回退 Canvas2D） */
  lost: () => boolean
  dispose: () => void
}

function readCaps(gl: WebGL2RenderingContext): GlCaps {
  // WEBGL_debug_renderer_info 在部分环境被隐私策略摘掉，拿不到就留空
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
  const anisoExt = gl.getExtension('EXT_texture_filter_anisotropic')
  return {
    ok: true,
    reason: '',
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    // 没有这个扩展时多 pass 只能用 8bit 中间结果，颜色会有轻微阶梯
    colorBufferFloat: Boolean(gl.getExtension('EXT_color_buffer_float')),
    maxAnisotropy: anisoExt
      ? (gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number)
      : 0,
    vendor: debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL)) : '',
    renderer: debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : ''
  }
}

/**
 * 自检：GL 画好的画面，Canvas2D 到底取不取得回来。
 *
 * 为什么要专门测这一步：效果链最后是靠 `drawImage(glCanvas)` 把结果交给
 * Canvas2D 合成的。这一步坏掉的时候症状极具欺骗性 ——
 * 着色器编译成功、pass 执行成功、readPixels 从帧缓冲读出来的像素完全正确，
 * 一条错误日志都没有，但屏幕上是**不透明纯黑**。
 * （真实案例：给这块离屏画布加了 desynchronized:true，
 * Chromium 就把它放到绕过合成器的低延迟路径上，drawImage 拿回来的是空的。）
 *
 * 所以这里在建好上下文之后立刻验一次：往默认帧缓冲清一个已知颜色，
 * drawImage 到 1x1 的 2D 画布再读回来对一下。取不回来就当拿不到 WebGL，
 * 整条效果链回退 Canvas2D —— 慢，但画面是对的。
 *
 * 返回空串表示正常，否则是可以直接写进日志的原因。
 */
function readBackBroken(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement): string {
  const expect = [0, 128, 255]
  try {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(expect[0] / 255, expect[1] / 255, expect[2] / 255, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const dest = document.createElement('canvas')
    dest.width = 1
    dest.height = 1
    const probe = dest.getContext('2d', { willReadFrequently: true })
    if (!probe) return '拿不到 2D 上下文，没法自检取图'
    probe.drawImage(canvas, 0, 0, 1, 1)
    const px = probe.getImageData(0, 0, 1, 1).data
    if (px[3] < 250) return `取回的 alpha 是 ${px[3]}，应该是 255`
    const off = Math.max(
      Math.abs(px[0] - expect[0]),
      Math.abs(px[1] - expect[1]),
      Math.abs(px[2] - expect[2])
    )
    // 给 12 的余量：颜色管理/量化可以差一点，但差到纯黑就是取不回来
    if (off > 12) return `取回的颜色是 [${px[0]},${px[1]},${px[2]}]，应该接近 [0,128,255]`
    return ''
  } catch (error) {
    return `drawImage / getImageData 抛异常：${String(error)}`
  }
}

function failed(reason: string): GlCaps {
  return {
    ok: false,
    reason,
    maxTextureSize: 0,
    colorBufferFloat: false,
    maxAnisotropy: 0,
    vendor: '',
    renderer: ''
  }
}

/**
 * 建一个离屏 WebGL2 宿主。
 *
 * 失败返回 null —— 调用方必须准备好走 Canvas2D。这不是防御性编程：
 * 远程桌面、虚拟机、老驱动、GPU 进程崩溃之后都真的拿不到 WebGL2。
 */
export function createGlHost(width: number, height: number): GlHost | null {
  let canvas: HTMLCanvasElement
  try {
    canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width))
    canvas.height = Math.max(1, Math.round(height))
  } catch (error) {
    previewLog.error('gl', '创建离屏画布失败，效果链回退 Canvas2D', error)
    return null
  }

  const gl = canvas.getContext('webgl2', CONTEXT_ATTRS)
  if (!gl) {
    const caps = failed('这台机器拿不到 WebGL2 上下文')
    previewLog.log('gl', 'warn', 'WebGL2 不可用，效果链回退 Canvas2D（逐像素效果会明显更慢）', {
      原因: caps.reason,
      建议: '检查「设置 → 诊断」里的 Chromium GPU 特性表，webgl 项是不是 disabled'
    })
    previewLog.count('gl.unavailable')
    return null
  }

  const caps = readCaps(gl)

  // 取图这一步坏掉的话，GL 画得再对也是黑屏，而且不会有任何错误日志。
  // 宁可这里直接放弃 GL 回退 Canvas2D，也不能让用户看见黑画面。
  const readBackIssue = readBackBroken(gl, canvas)
  if (readBackIssue) {
    previewLog.log('gl', 'error', 'GL 结果取不回 Canvas2D，效果链整体回退 Canvas2D', {
      原因: readBackIssue,
      渲染器: caps.renderer || '(被隐藏)',
      说明: '着色器和帧缓冲都是好的，坏在 drawImage(glCanvas) 这一步；预览会变慢但画面正确'
    })
    previewLog.count('gl.readBackBroken')
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return null
  }

  let contextLost = false

  // 上下文丢失是常态事件（驱动重置、显卡休眠、切换独显集显），不是异常。
  // 丢了之后所有 GL 调用静默失败，如果不标记就会画出全黑画面。
  const onLost = (event: Event): void => {
    event.preventDefault()
    contextLost = true
    previewLog.log('gl', 'error', 'WebGL 上下文丢失，效果链已回退 Canvas2D', {
      提示: '常见于驱动重置/显卡休眠；恢复事件到达后会自动重建资源'
    })
    previewLog.count('gl.contextLost')
  }
  const onRestored = (): void => {
    contextLost = false
    previewLog.log('gl', 'info', 'WebGL 上下文已恢复')
    previewLog.count('gl.contextRestored')
  }
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)

  previewLog.log('gl', 'info', 'WebGL2 就绪', {
    尺寸: `${canvas.width}x${canvas.height}`,
    最大纹理: caps.maxTextureSize,
    浮点渲染目标: caps.colorBufferFloat,
    各向异性: caps.maxAnisotropy || '不支持',
    厂商: caps.vendor || '(被隐藏)',
    渲染器: caps.renderer || '(被隐藏)'
  })

  return {
    gl,
    canvas,
    caps,
    lost: () => contextLost || gl.isContextLost(),
    dispose: () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
      // 主动释放：Chromium 同时活着的 WebGL 上下文数量有上限（约 16 个），
      // 反复建了不放会让后面的 getContext 直接返回 null。
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
}
