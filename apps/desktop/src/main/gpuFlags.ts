import { app } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { mainLog, registerDiagnosticsSection } from './fileLog'

/** 实际生效的开关，供诊断报告核对（"我以为开了硬解" 与 "真的开了" 是两件事）。 */
const applied: string[] = []
let shaderCacheDisabled = false

function addSwitch(name: string, value?: string): void {
  if (value === undefined) app.commandLine.appendSwitch(name)
  else app.commandLine.appendSwitch(name, value)
  applied.push(value === undefined ? name : `${name}=${value}`)
}

export function enableGpuFlags(): void {
  // GPU 着色器磁盘缓存放在用户数据目录外（Windows 上经常因目录占用/权限报
  // "Unable to move the cache: 拒绝访问 / Gpu Cache Creation failed"），
  // 这里显式指向一个可写的临时目录；写不进去就干脆关掉着色器磁盘缓存。
  try {
    const dir = join(app.getPath('userData'), 'gpu-cache')
    mkdirSync(dir, { recursive: true })
    addSwitch('gpu-disk-cache-dir', dir)
  } catch (error) {
    // 走到这里意味着后续每次启动都要重编着色器，首帧会明显更慢
    shaderCacheDisabled = true
    addSwitch('disable-gpu-shader-disk-cache')
    mainLog('gpu:flags', 'warn', 'GPU 缓存目录不可写，已关闭着色器磁盘缓存（首帧会变慢）', {
      detail: error instanceof Error ? error.message : String(error)
    })
  }
  // Keep explicit driver choices intact. The MG worker must receive the same
  // backend when the user starts the editor in software rendering mode.
  const backend = app.commandLine.getSwitchValue('use-angle')
  if (backend) applied.push('use-angle=' + backend)
  if (backend === 'swiftshader' || app.commandLine.hasSwitch('disable-gpu')) {
    mainLog('gpu:flags', 'info', '按启动选项使用软件渲染', { 开关: applied })
    return
  }
  addSwitch('ignore-gpu-blocklist')
  if (!app.commandLine.hasSwitch('disable-gpu-rasterization')) addSwitch('enable-gpu-rasterization')
  addSwitch('enable-zero-copy')
  addSwitch('enable-accelerated-video-decode')
  addSwitch('enable-accelerated-mjpeg-decode')
  addSwitch('enable-native-gpu-memory-buffers')
  addSwitch('enable-features', 'CanvasOopRasterization,AcceleratedVideoDecode,AcceleratedVideoEncoder')
  if (process.platform === 'win32' && !backend) {
    addSwitch('use-angle', 'd3d11')
  }
  // 这条要能和后面 probeGpu 的实际特性表对照看：开关设了但特性仍 disabled = 驱动/黑名单问题
  mainLog('gpu:flags', 'info', 'GPU 命令行开关已设置', {
    数量: applied.length,
    着色器磁盘缓存: shaderCacheDisabled ? '已关闭' : '已启用',
    开关: applied
  })
}

registerDiagnosticsSection('GPU 启动开关', () => {
  if (!applied.length) return '（enableGpuFlags 还没执行）'
  return [
    `着色器磁盘缓存：${shaderCacheDisabled ? '已关闭（目录不可写）' : '已启用'}`,
    ...applied.map((item) => `  --${item}`)
  ].join('\n')
})
