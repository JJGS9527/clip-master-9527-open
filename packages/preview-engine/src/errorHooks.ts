import { describeError, previewLog } from './previewLog'

/**
 * 全局错误捕获。装之前，渲染进程里任何未捕获异常都是「白屏 + 日志里什么都没有」：
 * 没有 window.onerror、没有 unhandledrejection、没有 ErrorBoundary。
 * 这里把四类逃逸路径全部接到 previewLog 上，保证「出了事至少知道出在哪」。
 */

let installed = false

/** 资源加载失败（img/video/audio/script/link）不会冒泡成 error 事件，只能在捕获阶段拿。 */
function describeTarget(target: EventTarget | null): Record<string, unknown> | null {
  if (!target || typeof (target as HTMLElement).tagName !== 'string') return null
  const el = target as HTMLElement & { src?: string; href?: string; currentSrc?: string }
  const tag = el.tagName.toLowerCase()
  const src = el.currentSrc || el.src || el.href || ''
  const info: Record<string, unknown> = { tag }
  if (src) {
    // 媒体 URL 带 encodeURIComponent 的完整路径，截断避免日志爆掉
    info.src = src.length > 300 ? `${src.slice(0, 300)}…` : src
  }
  if (tag === 'video' || tag === 'audio') {
    const media = el as unknown as HTMLMediaElement
    info.readyState = media.readyState
    info.networkState = media.networkState
    info.currentTime = Number(media.currentTime?.toFixed(3) ?? 0)
    const err = media.error
    if (err) {
      info.mediaErrorCode = err.code
      info.mediaErrorMessage = err.message
    }
  }
  return info
}

export function installGlobalErrorHooks(): void {
  if (installed) return
  if (typeof window === 'undefined') return
  installed = true

  // 1) 同步异常 + 资源加载失败
  window.addEventListener(
    'error',
    (event) => {
      const targetInfo = describeTarget(event.target)
      // event.target 不是 window 说明这是资源加载失败，不是脚本异常
      if (targetInfo && event.target !== window) {
        previewLog.error('resource', `资源加载失败：${targetInfo.tag}`, undefined, targetInfo)
        return
      }
      previewLog.error('uncaught', event.message || '未捕获异常', event.error, {
        source: event.filename,
        line: event.lineno,
        column: event.colno
      })
    },
    true
  )

  // 2) 未处理的 Promise 拒绝。项目里大量 void somePromise() 的写法，
  //    一旦内部抛错就只会走到这里 —— 没有这个钩子等于完全沉默。
  window.addEventListener('unhandledrejection', (event) => {
    previewLog.error('unhandled-rejection', '未处理的 Promise 拒绝', event.reason)
  })

  // 3) 被处理掉的拒绝如果之前报过，撤销记录（避免把「晚一点被 catch 了」的当成错误）
  window.addEventListener('rejectionhandled', (event) => {
    previewLog.debug('unhandled-rejection', '拒绝已被后续处理', {
      detail: describeError((event as PromiseRejectionEvent).reason).detail
    })
  })

  // 4) console.error 也收进来：三方库和 React 的告警只走 console，
  //    不接的话日志文件里看不到 React 的 key/hook 警告与渲染报错。
  if (typeof console !== 'undefined' && typeof console.error === 'function') {
    const original = console.error.bind(console)
    console.error = (...args: unknown[]): void => {
      original(...args)
      // 防止递归：previewLog.error 内部也会 console.error
      if (args[0] === '[kb-log-relay]') return
      try {
        const first = args[0]
        const msg = typeof first === 'string' ? first : describeError(first).detail
        // previewLog 自己打出来的行不要再收一遍
        if (typeof msg === 'string' && msg.startsWith('[kb:')) return
        const errArg = args.find((arg) => arg instanceof Error)
        previewLog.error('console', msg.slice(0, 300), errArg, {
          argc: args.length
        })
      } catch {
        /* 转发失败不能影响原始输出 */
      }
    }
  }

  previewLog.info('boot', 'global-error-hooks-installed')
}

/** 供 ErrorBoundary 调用：把 React 的组件栈一起记下来。 */
export function reportReactError(err: unknown, componentStack?: string): void {
  previewLog.error('react', 'React 渲染异常', err, {
    componentStack: componentStack?.split('\n').slice(0, 12).join('\n')
  })
}
