/*
 * 插件沙箱里的 kb 运行时（脚本插件 API v1，类型见 packages/plugin-sdk/src/api.ts）。
 *
 * 主进程按 kb-plugin://<插件 id>/__kb/runtime.js 下发，拼成 `(这个函数)(BOOT);`，BOOT 里是插件 id、版本和面板页面表。
 * 它是插件页面里**第一个**执行的脚本（后台页 __kb/host.html 和面板页都由协议注入在最前面）。
 *
 * 这个文件只是方便插件调用的一层封装，不是安全边界：插件代码能拿到同一个 MessagePort、发任意消息，
 * 所以宿主（renderer/src/lib/pluginHost.ts）对每条消息都按插件权限重新校验。
 *
 * 写法限制：主进程用 ?raw 原样读进来，不经过打包器，只能用浏览器直接认的 JS。
 */
(function (BOOT) {
  'use strict'

  var parentWin = window.parent
  var path = location.pathname
  var role = path === '/__kb/host.html' ? 'main' : 'panel'
  var panelId = role === 'panel' ? BOOT.panels[path] : undefined

  var port = null
  var outbox = []
  var seq = 0
  var pending = new Map()
  var handlers = new Map()
  var changeListeners = new Set()
  var readySent = false

  function send(message) {
    if (port) port.postMessage(message)
    else outbox.push(message)
  }

  function toError(value) {
    if (value instanceof Error) return value
    return new Error(typeof value === 'string' ? value : String(value && value.message ? value.message : value))
  }

  function call(method, args) {
    return new Promise(function (resolve, reject) {
      seq += 1
      var id = seq
      pending.set(id, { resolve: resolve, reject: reject })
      try {
        send({ t: 'call', id: id, method: method, args: args || [] })
      } catch (error) {
        pending.delete(id)
        reject(new Error('参数传不过去（只能传普通对象、数组、字符串、数字、ArrayBuffer）：' + toError(error).message))
      }
    })
  }

  function cloneable(value) {
    try {
      structuredClone(value)
      return value
    } catch (error) {
      try {
        return JSON.parse(JSON.stringify(value))
      } catch (error2) {
        return String(value)
      }
    }
  }

  function runCommand(message) {
    var handler = handlers.get(message.command)
    if (!handler) {
      send({ t: 'invokeResult', id: message.id, ok: false, error: '命令「' + message.command + '」没有注册（要在 main 脚本里调 kb.commands.register）' })
      return
    }
    Promise.resolve()
      .then(function () {
        return handler(message.args || {}, { caller: message.caller, commandId: message.command })
      })
      .then(
        function (value) {
          var out = value === undefined ? null : value
          try {
            send({ t: 'invokeResult', id: message.id, ok: true, value: out })
          } catch (error) {
            send({ t: 'invokeResult', id: message.id, ok: false, error: '命令的返回值传不回去（只能返回普通对象）：' + toError(error).message })
          }
        },
        function (error) {
          var err = toError(error)
          send({ t: 'invokeResult', id: message.id, ok: false, error: err.message, stack: String(err.stack || '').slice(0, 2000) })
        }
      )
  }

  function onPortMessage(event) {
    var message = event.data
    if (!message || typeof message !== 'object') return
    if (message.t === 'result') {
      var entry = pending.get(message.id)
      if (!entry) return
      pending.delete(message.id)
      if (message.ok) entry.resolve(message.value)
      else entry.reject(new Error(message.error || '宿主拒绝了这次调用'))
    } else if (message.t === 'invoke') {
      runCommand(message)
    } else if (message.t === 'event' && message.name === 'project.changed') {
      changeListeners.forEach(function (listener) {
        try {
          listener()
        } catch (error) {
          reportError(error)
        }
      })
    }
  }

  function reportError(error) {
    var err = toError(error)
    try {
      send({ t: 'error', message: err.message, stack: String(err.stack || '').slice(0, 2000) })
    } catch (ignored) {
      // 连报错都传不出去：只能放弃
    }
  }

  window.addEventListener('message', function (event) {
    if (port || event.source !== parentWin) return
    var data = event.data
    if (!data || data.__kb !== 'connect' || !event.ports || !event.ports[0]) return
    port = event.ports[0]
    port.onmessage = onPortMessage
    var queued = outbox.splice(0)
    for (var i = 0; i < queued.length; i += 1) port.postMessage(queued[i])
  })

  window.addEventListener('error', function (event) {
    reportError(event.error || event.message)
  })
  window.addEventListener('unhandledrejection', function (event) {
    reportError(event.reason)
  })
  window.addEventListener('load', function () {
    readySent = true
    send({ t: 'ready', commands: Array.from(handlers.keys()) })
  })

    // CSP 管不到 WebRTC：删掉构造函数（不是硬隔离，见 方案/插件系统方案.md 第 9 节）
    ;['RTCPeerConnection', 'webkitRTCPeerConnection', 'RTCDataChannel', 'RTCRtpSender', 'RTCRtpReceiver', 'RTCIceCandidate', 'RTCSessionDescription'].forEach(
      function (name) {
        try {
          Object.defineProperty(window, name, { value: undefined, writable: false, configurable: false })
        } catch (ignored) {
          // 有的环境里没有这些名字
        }
      }
    )

  function headersObject(headers) {
    if (!headers) return undefined
    var out = {}
    if (typeof headers.forEach === 'function' && !Array.isArray(headers)) {
      headers.forEach(function (value, key) {
        out[key] = String(value)
      })
      return out
    }
    if (Array.isArray(headers)) {
      headers.forEach(function (pair) {
        out[String(pair[0])] = String(pair[1])
      })
      return out
    }
    Object.keys(headers).forEach(function (key) {
      out[key] = String(headers[key])
    })
    return out
  }

  function bodyOf(body) {
    if (body === undefined || body === null) return undefined
    if (typeof body === 'string' || body instanceof ArrayBuffer) return body
    if (ArrayBuffer.isView(body)) return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength)
    throw new Error('body 只能是字符串、ArrayBuffer 或 Uint8Array')
  }

  var kb = {
    plugin: Object.freeze({ id: BOOT.id, version: BOOT.version, apiVersion: BOOT.apiVersion, role: role, panelId: panelId }),
    /**
     * 本插件的版式描述 / 文档（contributes.content.docs 里的 MotionDoc / EffectDoc）在软件里的 id。
     * kb.tools.call('add_motion', { motionId: kb.docs.id('keyword-card'), … }) 这样用（和 SDK 的 pluginDocId 同一个算法）。
     */
    docs: Object.freeze({
      id: function (docId) {
        if (typeof docId !== 'string' || !docId) throw new Error('kb.docs.id 要传文档 id（文档 JSON 里的 id）')
        return BOOT.docPrefix + '-' + docId.replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 60)
      }
    }),

    log: function (level, message, data) {
      var lv = level === 'warn' || level === 'error' ? level : 'info'
      send({ t: 'log', level: lv, message: String(message).slice(0, 2000), data: data === undefined ? undefined : cloneable(data) })
    },

    project: Object.freeze({
      get: function () {
        return call('project.get')
      },
      onChange: function (listener) {
        if (typeof listener !== 'function') throw new Error('onChange 要传一个函数')
        var first = changeListeners.size === 0
        changeListeners.add(listener)
        if (first) call('project.subscribe', [true]).catch(reportError)
        return function () {
          if (!changeListeners.delete(listener)) return
          if (changeListeners.size === 0) call('project.subscribe', [false]).catch(function () { })
        }
      }
    }),

    tools: Object.freeze({
      list: function () {
        return call('tools.list')
      },
      call: function (name, args) {
        return call('tools.call', [String(name), args === undefined ? {} : args])
      }
    }),

    edit: function (label, run) {
      if (typeof run !== 'function') return Promise.reject(new Error('kb.edit(label, run)：run 要是函数'))
      return call('edit.begin', [String(label)]).then(function (token) {
        return Promise.resolve()
          .then(run)
          .then(
            function (value) {
              return call('edit.end', [token]).then(function () {
                return value
              })
            },
            function (error) {
              return call('edit.end', [token]).then(
                function () {
                  throw error
                },
                function () {
                  throw error
                }
              )
            }
          )
      })
    },

    commands: Object.freeze({
      register: function (id, handler) {
        if (role !== 'main') throw new Error('命令只能在 main 脚本里注册（面板里用 kb.commands.run 调用）')
        if (typeof id !== 'string' || typeof handler !== 'function') throw new Error('kb.commands.register(id, handler)')
        if (BOOT.commands.indexOf(id) < 0) throw new Error('plugin.json 的 contributes.commands 里没有「' + id + '」')
        handlers.set(id, handler)
        // load 之后才注册的（await 之后）单独补报
        if (readySent) send({ t: 'register', command: id })
      },
      run: function (id, args) {
        return call('commands.run', [String(id), args === undefined ? {} : args])
      }
    }),

    ui: Object.freeze({
      toast: function (message, kind) {
        call('ui.toast', [String(message), kind === 'warn' || kind === 'error' ? kind : 'info']).catch(reportError)
      },
      confirm: function (message, detail) {
        return call('ui.confirm', [String(message), detail === undefined ? '' : String(detail)])
      },
      openPanel: function (id) {
        call('ui.openPanel', [String(id)]).catch(reportError)
      }
    }),

    files: Object.freeze({
      open: function (options) {
        return call('files.open', [options || {}])
      },
      saveAs: function (data, options) {
        return call('files.saveAs', [bodyOf(data), options || {}])
      }
    }),

    storage: Object.freeze({
      get: function (key) {
        return call('storage.get', [String(key)])
      },
      set: function (key, value) {
        return call('storage.set', [String(key), value === undefined ? undefined : cloneable(value)]).then(function () { })
      }
    }),

    secrets: Object.freeze({
      get: function (key) {
        return call('secrets.get', [String(key)])
      },
      set: function (key, value) {
        return call('secrets.set', [String(key), value === null || value === undefined ? null : String(value)]).then(function () { })
      }
    }),

    net: Object.freeze({
      fetch: function (url, init) {
        var options = init || {}
        var request
        try {
          request = { method: options.method ? String(options.method) : 'GET', headers: headersObject(options.headers), body: bodyOf(options.body) }
        } catch (error) {
          return Promise.reject(error)
        }
        return call('net.fetch', [String(url), request]).then(function (reply) {
          var status = reply.status >= 200 && reply.status <= 599 ? reply.status : 500
          var noBody = status === 204 || status === 205 || status === 304
          var response = new Response(noBody ? null : reply.body, { status: status, statusText: reply.statusText || '', headers: reply.headers || [] })
          try {
            Object.defineProperty(response, 'url', { value: reply.url || String(url) })
          } catch (ignored) {
            // url 改不了就算了
          }
          return response
        })
      }
    })
  }

  Object.defineProperty(window, 'kb', { value: Object.freeze(kb), writable: false, configurable: false, enumerable: true })

  // 打招呼：宿主收到后用 MessageChannel 回一个端口（见上面的 connect）
  parentWin.postMessage({ __kb: 'hello', v: 1, id: BOOT.id, role: role, panelId: panelId }, '*')
})
