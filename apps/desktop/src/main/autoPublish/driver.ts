/**
 * 自动发布的「手」：在电脑上的 Edge / Chrome 的一个标签页里（见 browser.ts），用 Chromium 调试协议模拟鼠标和键盘。
 *
 * - 找元素：在页面里跑一段脚本，按 CSS 候选 + 可见文字（正则）找到第一个**看得见**的元素，滚到视口里，量出中心点；
 * - 点：Input.dispatchMouseEvent（移过去 → 按下 → 松开），网页收到的是可信的真实点击；
 * - 打字：Input.insertText（中文直接整段插入，不走输入法）；回车、退格、Ctrl+A 用 Input.dispatchKeyEvent；
 * - 选文件：系统「打开文件」对话框点不了 —— 给页面里的 <input type=file> 打个标记，用 DOM.setFileInputFiles 把文件交给它。
 *
 * 每一步都限时、可取消；失败时由调用方截图。动作之间留一点人手的间隔（几十到几百毫秒）只是为了让页面的前端框架
 * 来得及响应（很多上传页点完按钮要等动画、等接口），不是为了伪装：不改浏览器指纹、不绕验证码。
 */
import { writeFile } from 'node:fs/promises'

/** 一条调试协议连接（浏览器标签页的 WebSocket，见 browser.ts 的 connectTab；自测里也可以换成别的实现） */
export type CdpTransport = {
  send: (method: string, params?: Record<string, unknown>) => Promise<unknown>
  closed: () => boolean
  close: () => void
}

export class PublishAbort extends Error {
  constructor(message = '已取消') {
    super(message)
    this.name = 'PublishAbort'
  }
}

/** 页面上要用户自己处理的情况（验证码、短信验证、风控）：停下，把窗口留给用户 */
export class PublishNeedsUser extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PublishNeedsUser'
  }
}

export class PublishNeedsLogin extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PublishNeedsLogin'
  }
}

export type Query = {
  /** CSS 选择器候选（逗号分开的也行），按顺序试 */
  css?: string | string[]
  /** 元素的可见文字要匹配这个正则（不区分大小写）；只给 text 时在按钮 / 链接 / 可点的元素里找 */
  text?: string
  /** 只在这个容器里找 */
  within?: string
  /** 取第几个匹配（默认 0） */
  index?: number
}

export type Box = { x: number; y: number; w: number; h: number }

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

/** 页面里找元素的脚本（序列化后注入）。返回中心点（CSS 像素，相对视口）或 null */
function findScript(query: Query, mark?: string): string {
  return `(() => {
  const q = ${JSON.stringify(query)};
  const mark = ${JSON.stringify(mark ?? '')};
  const root = q.within ? document.querySelector(q.within) : document;
  if (!root) return null;
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05;
  };
  const css = Array.isArray(q.css) ? q.css : q.css ? [q.css] : [];
  let list = [];
  for (const sel of css) {
    try { list.push(...root.querySelectorAll(sel)); } catch (e) {}
  }
  if (!css.length) list = [...root.querySelectorAll('button, a, [role="button"], [role="tab"], [role="menuitem"], [role="radio"], [role="option"], label, li, span, div, p')];
  if (q.text) {
    const re = new RegExp(q.text, 'i');
    list = list.filter((el) => {
      const t = (el.innerText || el.textContent || el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.value || '').trim();
      return t.length > 0 && t.length < 80 && re.test(t);
    });
    // 文字匹配时取最里层的那个（外层的 div 也「包含」这几个字）
    list = list.filter((el) => !list.some((other) => other !== el && el.contains(other)));
  }
  // file input 本来就是藏起来的：不看可见性
  const files = mark && list.length && list.every((el) => el.tagName === 'INPUT' && el.type === 'file');
  const shown = files ? list : list.filter(visible);
  const el = shown[q.index || 0];
  if (!el) return null;
  if (mark) { el.setAttribute('data-kb-pick', mark); return { x: 0, y: 0, w: 0, h: 0 }; }
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
})()`
}

export class PageDriver {
  private attached = false

  constructor(
    private readonly cdp: CdpTransport,
    private readonly signal: AbortSignal,
    private readonly onStep: (step: string) => void
  ) { }

  private checkAbort(): void {
    if (this.signal.aborted) throw new PublishAbort('已取消')
    if (this.cdp.closed()) throw new PublishAbort('浏览器标签页被关掉了')
  }

  step(label: string): void {
    this.onStep(label)
  }

  async attach(): Promise<void> {
    if (this.attached) return
    this.attached = true
    await this.send('Page.enable')
    await this.send('DOM.enable')
    await this.send('Runtime.enable')
    // 发布的那个标签页放到最前面：你能看着它操作，页面也不会被当成后台标签降速
    await this.send('Page.bringToFront').catch(() => undefined)
  }

  /** 断开调试连接（标签页留着：发完的、停在发布前的都要能看） */
  detach(): void {
    if (!this.attached) return
    this.attached = false
    this.cdp.close()
  }

  /** 发一条调试协议命令；30 秒不回就算失败（页面卡死 / 正在跳转时命令可能永远不回，不能把整个发布队列卡住） */
  send<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T> {
    this.checkAbort()
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`浏览器没响应（${method} 超过 30 秒）`)), 30_000)
      this.cdp.send(method, params ?? {}).then(
        (value) => {
          clearTimeout(timer)
          resolve(value as T)
        },
        (error: unknown) => {
          clearTimeout(timer)
          reject(error instanceof Error ? error : new Error(String(error)))
        }
      )
    })
  }

  async pause(ms: number): Promise<void> {
    const until = Date.now() + ms
    while (Date.now() < until) {
      this.checkAbort()
      await sleep(Math.min(200, until - Date.now()))
    }
  }

  /** 页面里跑一段表达式，拿回 JSON 值 */
  async eval<T>(expression: string): Promise<T | null> {
    const out = await this.send<{ result?: { value?: T }; exceptionDetails?: unknown }>('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    })
    return out.exceptionDetails ? null : (out.result?.value ?? null)
  }

  /** 标签页现在的网址 */
  async url(): Promise<string> {
    return (await this.eval<string>('location.href').catch(() => null)) ?? ''
  }

  /** 打开网址，等页面加载完（最多 30 秒）再多等 settleMs 让前端框架把界面画出来 */
  async goto(url: string, settleMs = 2500): Promise<void> {
    await this.send('Page.navigate', { url })
    await this.pause(800)
    const until = Date.now() + 30_000
    while (Date.now() < until) {
      if ((await this.eval<string>('document.readyState').catch(() => null)) === 'complete') break
      await this.pause(500)
    }
    await this.pause(settleMs)
  }

  /** 页面上现在有没有这些字（看整页可见文字） */
  async hasText(pattern: string): Promise<boolean> {
    return (
      (await this.eval<boolean>(`(() => { const t = document.body ? document.body.innerText : ''; return new RegExp(${JSON.stringify(pattern)}, 'i').test(t) })()`)) === true
    )
  }

  async find(query: Query): Promise<Box | null> {
    return this.eval<Box>(findScript(query))
  }

  /** 等到条件成立（每 500ms 看一次），超时抛错 */
  async waitFor<T>(label: string, probe: () => Promise<T | null | false>, timeoutMs: number): Promise<T> {
    const until = Date.now() + timeoutMs
    for (; ;) {
      this.checkAbort()
      const value = await probe().catch(() => null)
      if (value) return value as T
      if (Date.now() > until) throw new Error(`等「${label}」超时（${Math.round(timeoutMs / 1000)} 秒）`)
      await sleep(500)
    }
  }

  async waitFind(label: string, query: Query, timeoutMs = 20_000): Promise<Box> {
    return this.waitFor(label, () => this.find(query), timeoutMs)
  }

  /** 在某个点上点一下（移过去 → 按下 → 松开） */
  async clickAt(x: number, y: number): Promise<void> {
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' })
    await this.pause(60 + Math.random() * 90)
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
    await this.pause(40 + Math.random() * 60)
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
  }

  async click(label: string, query: Query, timeoutMs = 20_000): Promise<void> {
    this.step(`点「${label}」`)
    const box = await this.waitFind(label, query, timeoutMs)
    // scrollIntoView 之后等滚动停下再量一次，点到的才是它
    await this.pause(250)
    const again = (await this.find(query)) ?? box
    await this.clickAt(again.x, again.y)
    await this.pause(500)
  }

  /** 有就点、没有就算了（关引导弹窗、「我知道了」这类） */
  async clickIf(query: Query): Promise<boolean> {
    const box = await this.find(query)
    if (!box) return false
    await this.clickAt(box.x, box.y)
    await this.pause(400)
    return true
  }

  async key(key: 'Enter' | 'Backspace' | 'Tab' | 'Escape' | 'a', modifiers = 0): Promise<void> {
    const codes: Record<string, { code: string; keyCode: number; text?: string }> = {
      Enter: { code: 'Enter', keyCode: 13, text: '\r' },
      Backspace: { code: 'Backspace', keyCode: 8 },
      Tab: { code: 'Tab', keyCode: 9 },
      Escape: { code: 'Escape', keyCode: 27 },
      a: { code: 'KeyA', keyCode: 65 }
    }
    const info = codes[key]
    const base = { key, code: info.code, windowsVirtualKeyCode: info.keyCode, nativeVirtualKeyCode: info.keyCode, modifiers }
    // Ctrl+A 光发按键不一定触发全选（要靠浏览器的编辑命令），带上 selectAll 命令
    const commands = key === 'a' && modifiers === 2 ? { commands: ['selectAll'] } : {}
    await this.send('Input.dispatchKeyEvent', {
      type: info.text && !modifiers ? 'keyDown' : 'rawKeyDown',
      ...base,
      ...(info.text && !modifiers ? { text: info.text } : {}),
      ...commands
    })
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
    await this.pause(80)
  }

  /** 打一段字（一段段插进去，长文本不一次塞完：有的编辑器一次插几千字会卡） */
  async type(text: string): Promise<void> {
    const chunks = text.match(/[\s\S]{1,40}/g) ?? []
    for (const chunk of chunks) {
      await this.send('Input.insertText', { text: chunk })
      await this.pause(40 + Math.random() * 60)
    }
  }

  /** 点进输入框、全选删掉原来的字、再打新的 */
  async fill(label: string, query: Query, text: string, timeoutMs = 20_000): Promise<void> {
    await this.click(label, query, timeoutMs)
    this.step(`填「${label}」`)
    // Ctrl+A（modifiers 2 = Ctrl）全选再删
    await this.key('a', 2)
    await this.key('Backspace')
    await this.type(text)
    await this.pause(300)
  }

  /** 输入一串话题：每个打完按回车（标签框）或者打成 #话题 + 空格（正文里） */
  async typeTags(tags: string[], style: 'field' | 'hash'): Promise<void> {
    for (const tag of tags) {
      if (style === 'field') {
        await this.type(tag)
        await this.pause(500)
        await this.key('Enter')
      } else {
        await this.type(`#${tag}`)
        // 平台会弹话题联想，等它出来再空格结束
        await this.pause(900)
        await this.type(' ')
      }
      await this.pause(300)
    }
  }

  /** 把文件交给页面里的上传框（不弹系统对话框） */
  async setFiles(label: string, query: Query, files: string[], timeoutMs = 20_000): Promise<void> {
    this.step(`选文件「${label}」`)
    const mark = `kb${Date.now().toString(36)}`
    await this.waitFor(label, () => this.eval<Box>(findScript(query, mark)), timeoutMs)
    const doc = await this.send<{ root: { nodeId: number } }>('DOM.getDocument', { depth: 0 })
    const found = await this.send<{ nodeId: number }>('DOM.querySelector', { nodeId: doc.root.nodeId, selector: `[data-kb-pick="${mark}"]` })
    if (!found.nodeId) throw new Error(`找到了「${label}」又丢了（页面刷新了？）`)
    await this.send('DOM.setFileInputFiles', { nodeId: found.nodeId, files })
    await this.pause(1200)
  }

  /** 截一张图写到 path（失败排查用） */
  async screenshot(path: string): Promise<string | null> {
    try {
      if (this.cdp.closed()) return null
      const shot = (await this.cdp.send('Page.captureScreenshot', { format: 'png' })) as { data?: string }
      if (!shot.data) return null
      await writeFile(path, Buffer.from(shot.data, 'base64'))
      return path
    } catch {
      return null
    }
  }
}
