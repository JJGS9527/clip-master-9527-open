// One human-approved view of the current editor. A URL is never a grant.
import { createServer } from 'node:http'
import { randomInt } from 'node:crypto'
import { WebSocketServer, WebSocket } from 'ws'

const maxBody = 4096
const clamp = (x, n) => Math.min(n, Math.max(0, Math.round(x)))
const arrows = new Set(['Space', 'Left', 'Right', 'Up', 'Down', 'Home', 'End'])
const buttons = new Set(['leftButtonDown', 'shift'])
const types = new Set(['mouseDown', 'mouseUp', 'mouseMove', 'mouseWheel', 'mouseLeave'])

export async function createSession(win, pages, authorize, onDone) {
  const wc = win.webContents
  const wss = new WebSocketServer({ noServer: true, maxPayload: maxBody, perMessageDeflate: false })
  let origin = '', peer, approved = false, ended = false, visible = false, displayed = false
  let timeout, heartbeat, next, capturing = false, waiting = false, alive = true
  let pressed = null, lastSize = '', lastFrame, blocked = true, awaitingSince = 0
  const held = new Set()
  const resource = new Map([
    ['/', [pages.html, 'text/html']], ['/client.js', [pages.js, 'text/javascript']], ['/panel.css', [pages.css, 'text/css']]
  ])
  const server = createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src " + origin.replace('http:', 'ws:') + "; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    if (!origin || ended || req.method !== 'GET' || 'http://' + req.headers.host !== origin) {
      res.writeHead(403).end()
      return
    }
    const file = resource.get(req.url)
    if (!file) { res.writeHead(404).end(); return }
    res.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8' }).end(file[0])
  })
  const live = () => !ended && !win.isDestroyed() && !wc.isDestroyed() && !wc.isCrashed()
  const send = data => {
    if (peer?.readyState === WebSocket.OPEN) peer.send(JSON.stringify(data))
  }
  const cursor = (_event, value) => { if (approved && !blocked) send({ cursor: value }) }
  function release() {
    if (live()) {
      if (pressed) wc.sendInputEvent({ ...pressed, type: 'mouseUp', modifiers: [] })
      for (const keyCode of held) wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers: [] })
    }
    pressed = null
    held.clear()
  }
  function stop() {
    if (ended) return
    try { release() } catch { /* editor already closed */ }
    ended = true
    clearTimeout(timeout)
    clearTimeout(next)
    clearInterval(heartbeat)
    if (approved && !wc.isDestroyed()) wc.send('mcp:panel-live', false)
    approved = false
    for (const key of ['destroyed', 'render-process-gone', 'did-start-loading']) wc.off(key, stop)
    wc.off('cursor-changed', cursor)
    win.off('closed', stop)
    peer?.close(4002, 'ended')
    wss.close()
    server.close()
    server.closeAllConnections()
    lastFrame = null
    onDone()
  }
  function expiry(ms) {
    clearTimeout(timeout)
    timeout = setTimeout(stop, ms)
  }
  function control(m) {
    if (!live() || !approved || !m || typeof m.type !== 'string') return
    const type = m.type
    if (type === 'exit') { stop(); return }
    if (type === 'ack') { if (waiting && !blocked && visible) displayed = true; waiting = false; return }
    if (type === 'redraw') { waiting = false; lastFrame = null; return }
    if (type === 'visible' || type === 'blur') {
      if (type === 'visible') { visible = m.value === true; lastFrame = null }
      if (!visible) { waiting = false; displayed = false }
      if (!visible || type === 'blur') release()
      return
    }
    if (!visible || blocked || !win.isEnabled()) return
    if (type === 'resize') { lastFrame = null; return }
    if (!displayed) return
    if (type === 'keyDown' || type === 'keyUp') {
      if (!arrows.has(m.key) || m.mods?.length) return
      if (type === 'keyDown') held.add(m.key)
      else if (!held.delete(m.key)) return
      wc.sendInputEvent({ type, keyCode: m.key, modifiers: [] })
      return
    }
    if (!types.has(type) || !Number.isFinite(m.x) || !Number.isFinite(m.y)) return
    const [width, height] = win.getContentSize()
    const x = clamp(m.x * width, width - 1), y = clamp(m.y * height, height - 1)
    // Leave application menus, activation, settings and OS shortcuts on the desktop.
    if (m.x < 0 || m.x > 1 || m.y < 0 || m.y > 1 || y < 28 || (m.button !== undefined && m.button !== 0 && type !== 'mouseMove')) {
      if (pressed) release()
      return
    }
    if (type === 'mouseWheel') {
      if (Number.isFinite(m.dx) && Number.isFinite(m.dy)) {
        wc.sendInputEvent({ type, x, y, deltaX: clamp(m.dx + 2400, 4800) - 2400, deltaY: clamp(m.dy + 2400, 4800) - 2400, canScroll: true })
      }
      return
    }
    const modifiers = Array.isArray(m.mods) ? m.mods.filter(x => buttons.has(x)).slice(0, 2) : []
    const e = { type, x, y, button: 'left', modifiers, clickCount: type === 'mouseMove' ? 0 : m.count === 2 ? 2 : 1 }
    if (type === 'mouseDown') {
      if (pressed) release()
      pressed = e
      wc.focus()
    }
    if (type === 'mouseMove' && pressed) pressed = { ...pressed, x, y }
    if (type === 'mouseUp') {
      if (!pressed) return
      pressed = null
    }
    wc.sendInputEvent(e)
  }
  // At most one capture and one unacknowledged frame. Hidden panels are idle.
  // A fixed local check only, never evaluate input from the tab.
  async function draw() {
    if (!live()) { stop(); return }
    const started = Date.now()
    try {
      if (!approved || !visible || capturing || peer?.readyState !== WebSocket.OPEN || peer.bufferedAmount > 256000) return
      capturing = true
      {
        const restricted = !win.isEnabled() || await wc.executeJavaScript(
          "Array.from(document.querySelectorAll('dialog[open],[aria-modal=true],[role=dialog],.modal-backdrop,.modal-mask,.modal-overlay,input[type=password]')).some(el=>el.getClientRects().length>0)"
        )
        if (!live()) return
        if (blocked !== restricted) {
          blocked = restricted
          if (blocked) { release(); waiting = false; displayed = false }
          lastFrame = null
          send({ paused: blocked })
        }
        if (waiting && started - awaitingSince > 5000) { lastFrame = null; waiting = false }
      }
      if (blocked) { send({ paused: true }); return }
      if (waiting) return
      const [w, h] = win.getContentSize()
      if (lastSize !== w + ':' + h) {
        lastSize = w + ':' + h
        send({ width: w, height: h })
      }
      const frame = await wc.capturePage(undefined, { stayHidden: true, stayAwake: true })
      if (!live() || !approved || !visible || frame.isEmpty() || peer?.readyState !== WebSocket.OPEN) return
      const sized = frame.getSize().width > 2048 ? frame.resize({ width: 2048 }) : frame
      const data = sized.toJPEG(90)
      if (!lastFrame?.equals(data)) {
        lastFrame = data
        waiting = true
        awaitingSince = Date.now()
        peer.send(data)
      }
    } catch { stop() }
    finally {
      capturing = false
      if (!ended) next = setTimeout(draw, visible && !blocked ? Math.max(8, 48 - (Date.now() - started)) : 250)
    }
  }
  server.on('upgrade', (req, sock, head) => {
    if (!origin || ended || peer || req.url !== '/surface' || req.headers.origin !== origin ||
        'http://' + req.headers.host !== origin || req.headers['sec-websocket-protocol'] !== 'clip-editor.v1') {
      sock.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
      return
    }
    wss.handleUpgrade(req, sock, head, ws => wss.emit('connection', ws))
  })
  wss.on('connection', async ws => {
    if (peer || !live()) { ws.terminate(); return }
    peer = ws
    ws.on('close', stop)
    ws.on('error', stop)
    ws.on('pong', () => { alive = true })
    ws.on('message', (payload, binary) => {
      if (binary || !approved || ended) return
      try { control(JSON.parse(payload.toString('utf8'))) } catch { /* ignore malformed data */ }
    })
    const code = String(randomInt(100000, 1000000))
    send({ compare: code })
    expiry(90000)
    try {
      const granted = await authorize(code)
      if (!granted || !live() || peer !== ws || ws.readyState !== WebSocket.OPEN) { stop(); return }
      approved = true
      visible = true
      wc.send('mcp:panel-live', true)
      expiry(2 * 60 * 60 * 1000)
      heartbeat = setInterval(() => {
        if (!alive) { ws.terminate(); return }
        alive = false
        ws.ping()
      }, 12000)
      send({ ready: true })
      void draw()
    } catch { stop() }
  })
  await new Promise((resolve, reject) => {
    let retries = 16
    const listen = () => server.listen(randomInt(49152, 65536), '127.0.0.1')
    const fail = err => {
      if (['EADDRINUSE', 'EACCES'].includes(err.code) && retries-- > 0) listen()
      else reject(err)
    }
    server.on('error', fail)
    server.once('listening', () => {
      server.off('error', fail)
      server.on('error', stop)
      origin = 'http://127.0.0.1:' + server.address().port
      resolve()
    })
    listen()
  })
  if (!live()) { stop(); throw Error('请先打开剪辑窗口。') }
  for (const key of ['destroyed', 'render-process-gone', 'did-start-loading']) wc.once(key, stop)
  wc.on('cursor-changed', cursor)
  win.once('closed', stop)
  expiry(120000)
  return {
    stop,
    status: () => ({
      ok: true, running: !ended, displayed: displayed && approved && !ended, connected: approved && !ended,
      ...(!ended && !peer ? { panel_url: origin + '/' } : {}),
      message: ended ? '工作台已断开，工程仍在本机。' : approved && blocked ? '请在桌面编辑器处理弹窗。' : approved && !visible ? '请显示工作台标签。' : approved && !displayed ? '等待工作台呈现画面。' : approved ? '已连接当前编辑窗口。' : peer ? '等待用户在剪辑高手中核对配对码。' : '将 panel_url 作为浏览器标签在 Codex 右侧打开，再由本人核对配对码。'
    })
  }
}
