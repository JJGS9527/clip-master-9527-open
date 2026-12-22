import { existsSync, statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { net, protocol } from 'electron'
import { mainCount, mainLog } from './fileLog'

/**
 * 构建版在进程内提供静态界面，不开放端口。与开源版 Vite 开发服务保持同源，
 * 让两种启动方式共用本版的界面偏好。独立 profile 和端口将数据与其他安装隔离。
 * 只应答指定主机，其他 HTTP 请求仍由 Chromium 处理。
 */
const HOST = 'localhost:5178'
export const RENDERER_ORIGIN = `http://${HOST}`

let servedRoot = ''

/** 注册应答（只注册一次），返回主窗口要加载的地址。 */
export function rendererEntryUrl(rendererDir: string): string {
  if (!servedRoot) {
    servedRoot = resolve(rendererDir)
    const root = servedRoot
    protocol.handle('http', (request) => serve(request, root))
    mainLog('window', 'info', '界面由进程内的 http://localhost:5178 提供（和开发态同源，共用 localStorage）', { root })
  }
  return `${RENDERER_ORIGIN}/index.html`
}

function serve(request: Request, root: string): Promise<Response> | Response {
  const url = new URL(request.url)
  // 不是界面自己的主机：原样交回 Chromium 的网络栈
  if (url.host !== HOST) return net.fetch(request, { bypassCustomProtocolHandlers: true })

  let pathname: string
  try {
    pathname = decodeURIComponent(url.pathname)
  } catch {
    return new Response('Bad Request', { status: 400 })
  }
  const file = resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`)
  // URL 解析已经折叠了 `..`，但 `%2F` 解码出来的分隔符要在这里拦
  if (!file.startsWith(root + sep)) {
    mainCount('window.rendererForbidden')
    mainLog('window', 'warn', '拒绝界面目录以外的路径', { url: request.url.slice(0, 200) })
    return new Response('Forbidden', { status: 403 })
  }
  if (!existsSync(file) || !statSync(file).isFile()) {
    mainCount('window.rendererNotFound')
    // 浏览器自己会要 favicon，这一条不算问题
    mainLog('window', /[\\/]favicon\.ico$/i.test(file) ? 'debug' : 'warn', '界面请求的文件不存在', {
      path: pathname.slice(0, 200)
    })
    return new Response('Not Found', { status: 404 })
  }
  // file:// 交给 Chromium 读（认 asar，按扩展名给 Content-Type）
  return net.fetch(pathToFileURL(file).toString())
}
