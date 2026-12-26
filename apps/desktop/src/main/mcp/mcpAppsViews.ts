/**
 * MCP Apps 卡片的 HTML（见 mcpApps.ts）。单文件、不联网、不引外部脚本：宿主把它放进沙箱 iframe，
 * 走 postMessage 上的 JSON-RPC（ui/initialize → ui/notifications/initialized，宿主推 ui/notifications/tool-result）。
 *
 * 两张卡片共用一段收发消息的脚本（RUNTIME_HEAD / runtimeTail），各自只写自己的 render(result)。
 *
 * 卡片里的脚本和样式刻意不用反引号、${} 和反斜杠：整段放在 TS 模板字符串里，反斜杠会被模板字符串吃掉。
 * 正则里用 [0-9]、[ ] 这类字符组；Windows 路径分隔符用 String.fromCharCode(92)。
 */

const BASE_CSS = `
:root { color-scheme: light dark; --bg: #ffffff; --fg: #1f2329; --muted: #646a73; --line: #e5e6eb; --card: #f7f8fa; --accent: #1664ff; --ok: #00a870; --warn: #e37318; }
:root[data-theme="dark"] { --bg: #1c1d1f; --fg: #e9eaec; --muted: #9ea2a8; --line: #34363b; --card: #26282c; --accent: #4c8dff; --ok: #2bc48a; --warn: #f0954a; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 14px/1.5 system-ui, -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; }
.wrap { padding: 12px; }
.head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; flex-wrap: wrap; }
.title { font-size: 15px; font-weight: 600; }
.sub { color: var(--muted); font-size: 12px; }
.note { margin-top: 10px; color: var(--muted); font-size: 12px; }
`

const STYLES_CSS = `
.back { border: 1px solid var(--line); background: var(--card); color: var(--fg); border-radius: 6px; padding: 1px 8px; font: inherit; font-size: 12px; cursor: pointer; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: 10px; }
.card { display: block; width: 100%; padding: 0; text-align: left; background: var(--card); color: inherit; font: inherit; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; cursor: pointer; }
.card:hover { border-color: var(--accent); }
.card:disabled { cursor: default; opacity: .6; }
.card.picked { outline: 2px solid var(--accent); outline-offset: -1px; }
.thumb { position: relative; aspect-ratio: 16 / 9; background: rgba(127, 127, 127, .12); display: flex; align-items: center; justify-content: center; color: var(--muted); font-size: 12px; }
.thumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.meta { padding: 6px 8px 8px; }
.name { font-weight: 600; font-size: 13px; }
.desc { color: var(--muted); font-size: 12px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.tag { display: inline-block; margin-left: 4px; padding: 0 6px; border-radius: 8px; background: var(--line); color: var(--muted); font-size: 11px; font-weight: 400; }
`

const EXPORT_CSS = `
.dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--muted); align-self: center; }
.dot.ok { background: var(--ok); }
.dot.warn { background: var(--warn); }
.file { border: 1px solid var(--line); border-radius: 10px; background: var(--card); padding: 10px; margin-bottom: 10px; }
.row { display: flex; align-items: center; gap: 8px; }
.fname { flex: 1; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.btn { flex: none; border: 1px solid var(--accent); background: var(--accent); color: #fff; border-radius: 6px; padding: 2px 10px; font: inherit; font-size: 12px; cursor: pointer; }
.btn:hover { filter: brightness(1.08); }
.btn:disabled { opacity: .5; cursor: default; filter: none; }
.facts { display: flex; flex-wrap: wrap; gap: 2px 14px; margin: 4px 0 8px; color: var(--muted); font-size: 12px; min-height: 18px; }
.fact b { color: var(--fg); font-weight: 600; margin-left: 4px; }
.strip { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; align-items: start; }
.strip.tall { grid-template-columns: repeat(6, minmax(0, 90px)); }
.frame { position: relative; aspect-ratio: 16 / 9; border-radius: 4px; overflow: hidden; background: rgba(127, 127, 127, .14); display: flex; align-items: center; justify-content: center; color: var(--muted); font-size: 11px; }
.frame img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.frame .t { position: absolute; right: 3px; bottom: 1px; color: #fff; font-size: 10px; text-shadow: 0 0 3px rgba(0, 0, 0, .9); }
.empty { grid-column: 1 / -1; color: var(--muted); font-size: 12px; padding: 4px 0; }
.path { margin-top: 6px; color: var(--muted); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.upload { margin-top: 10px; border-top: 1px solid var(--line); padding-top: 9px; }
.upload strong { font-size: 12px; }
.upload .row { align-items: flex-start; margin: 8px 0 1px; }
.upload .value { white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; font-size: 13px; line-height: 1.55; }
.fnote { margin-top: 4px; color: var(--accent); font-size: 12px; }
.fnote:empty { display: none; }
.msg { margin: 2px 0 8px; }
.extra { margin-top: 8px; font-size: 12px; }
.extra .label { color: var(--muted); }
.extra ul { margin: 2px 0 0; padding-left: 18px; }
@media (max-width: 440px) {
  .strip { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .strip.tall { grid-template-columns: repeat(3, minmax(0, 90px)); }
}
`

/** 两张卡片共用：发请求 / 收回包、转义、按内容报高度、跟宿主换深浅色、读工具结果里的 JSON、往对话里发话 */
const RUNTIME_HEAD = `
  var root = document.getElementById('app');
  var nextId = 1;
  var pending = {};
  var caps = {};
  var ready = false;
  var queued = [];
  function post(msg) { window.parent.postMessage(msg, '*'); }
  function request(method, params, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var id = nextId++;
      pending[id] = { resolve: resolve, reject: reject };
      post({ jsonrpc: '2.0', id: id, method: method, params: params || {} });
      setTimeout(function () { if (pending[id]) { delete pending[id]; reject(new Error('timeout')); } }, timeoutMs || 30000);
    });
  }
  function notify(method, params) { post({ jsonrpc: '2.0', method: method, params: params || {} }); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var lastHeight = 0;
  function resize() {
    var height = Math.ceil(document.documentElement.scrollHeight);
    if (height !== lastHeight) { lastHeight = height; notify('ui/notifications/size-changed', { height: height }); }
  }
  function theme(ctx) { if (ctx && (ctx.theme === 'dark' || ctx.theme === 'light')) document.documentElement.setAttribute('data-theme', ctx.theme); }
  function firstText(result) {
    var blocks = (result && result.content) || [];
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i] && blocks[i].type === 'text') return String(blocks[i].text || '');
    }
    return '';
  }
  function parse(result) {
    var text = firstText(result);
    if (!text) return null;
    try { var data = JSON.parse(text); return data && typeof data === 'object' ? data : null; } catch (e) { return null; }
  }
  function say(text) {
    if (!caps.message) return Promise.resolve(false);
    return request('ui/message', { role: 'user', content: [{ type: 'text', text: text }] }).then(function () { return true; }, function () { return false; });
  }
  function show(text) { root.innerHTML = '<div class="sub">' + esc(text) + '</div>'; resize(); }
`

/**
 * 握手和收消息。宿主照规范要等 ui/notifications/initialized 之后才推工具结果；
 * 万一先推了，先排队，握手完再画（那时才知道宿主让不让卡片读资源 / 调工具）。
 */
function runtimeTail(appName: string, cancelledText: string): string {
  return `
  function deliver(method, params) {
    if (method === 'ui/notifications/tool-result') render(params);
    else if (method === 'ui/notifications/tool-cancelled') show(${JSON.stringify(cancelledText)});
  }
  window.addEventListener('message', function (event) {
    var msg = event.data;
    if (!msg || msg.jsonrpc !== '2.0') return;
    if (msg.id != null && pending[msg.id] && ('result' in msg || 'error' in msg)) {
      var p = pending[msg.id];
      delete pending[msg.id];
      if (msg.error) p.reject(new Error(msg.error.message || 'error')); else p.resolve(msg.result);
      return;
    }
    if (typeof msg.method !== 'string') return;
    if (msg.method === 'ui/notifications/host-context-changed') theme(msg.params);
    else if (msg.method.indexOf('ui/notifications/tool-') === 0) { if (ready) deliver(msg.method, msg.params); else queued.push([msg.method, msg.params]); }
    else if (msg.id != null) post({ jsonrpc: '2.0', id: msg.id, result: {} });
  });
  function start(init, ok) {
    caps = (init && init.hostCapabilities) || {};
    theme(init && init.hostContext);
    ready = true;
    if (ok) notify('ui/notifications/initialized', {});
    var list = queued;
    queued = [];
    for (var i = 0; i < list.length; i++) deliver(list[i][0], list[i][1]);
    resize();
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(document.body);
  request('ui/initialize', { protocolVersion: '2026-01-26', appInfo: { name: ${JSON.stringify(appName)}, version: '1.0.0' }, appCapabilities: {} })
    .then(function (init) { start(init, true); }, function () { start(null, false); });
`
}

function viewHtml(options: { title: string; appName: string; loading: string; cancelled: string; css: string; script: string }): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${options.title}</title>
<style>${BASE_CSS}${options.css}</style>
</head>
<body>
<div class="wrap" id="app"><div class="sub">${options.loading}</div></div>
<script>
(function () {
${RUNTIME_HEAD}${options.script}${runtimeTail(options.appName, options.cancelled)}})();
</script>
</body>
</html>
`
}

// ── list_styles：风格卡片 ─────────────────────────────────────────────────

const STYLES_SCRIPT = `
  var lastSkills = null;
  function loadPoster(uri, box) {
    if (!caps.serverResources) return;
    request('resources/read', { uri: uri }).then(function (r) {
      var c = r && r.contents && r.contents[0];
      if (!c || !c.blob) return;
      var img = document.createElement('img');
      img.alt = '';
      img.src = 'data:' + (c.mimeType || 'image/jpeg') + ';base64,' + c.blob;
      box.textContent = '';
      box.appendChild(img);
    }).catch(function () {});
  }
  function card(opts) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'card';
    button.disabled = !!opts.disabled;
    button.innerHTML = '<div class="thumb">' + esc(opts.placeholder) + '</div><div class="meta"><div class="name">' + esc(opts.name) +
      (opts.tag ? '<span class="tag">' + esc(opts.tag) + '</span>' : '') + '</div>' + (opts.desc ? '<div class="desc">' + esc(opts.desc) + '</div>' : '') + '</div>';
    if (opts.poster) loadPoster(opts.poster, button.firstChild);
    if (!opts.disabled) button.addEventListener('click', opts.onClick);
    return button;
  }
  function frame(title, sub, back) {
    root.innerHTML = '';
    var head = document.createElement('div');
    head.className = 'head';
    if (back) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'back';
      b.textContent = '‹ 全部技能';
      b.addEventListener('click', back);
      head.appendChild(b);
    }
    head.insertAdjacentHTML('beforeend', '<span class="title">' + esc(title) + '</span><span class="sub">' + esc(sub) + '</span>');
    root.appendChild(head);
    var grid = document.createElement('div');
    grid.className = 'grid';
    root.appendChild(grid);
    var note = document.createElement('div');
    note.className = 'note';
    root.appendChild(note);
    return { grid: grid, note: note };
  }
  function renderStyles(data, fromSkills) {
    var styles = data['风格'] || [];
    var skill = data.skill || '';
    var view = frame(data['名字'] || skill, styles.length + ' 种风格 · 点一张就用它来剪', fromSkills ? function () { renderSkills(lastSkills); } : null);
    styles.forEach(function (s) {
      var tag = s['开发中'] ? '开发中' : (s['分组'] || '');
      var node = card({
        name: s['名字'] || s.id,
        desc: s['说明'] || '',
        tag: tag,
        placeholder: s['有样片'] ? '…' : '暂无样片',
        poster: s['有样片'] ? 'kb-poster://' + skill + '/' + s.id : '',
        disabled: !!s['开发中'],
        onClick: function () {
          var text = '用「' + (s['名字'] || s.id) + '」这个剪辑风格来剪（技能 ' + skill + '，风格 ' + s.id + '）';
          var all = view.grid.querySelectorAll('.card');
          for (var i = 0; i < all.length; i++) all[i].classList.remove('picked');
          node.classList.add('picked');
          say(text).then(function (sent) {
            view.note.textContent = sent ? '已发到对话：' + text : '在对话里回复：' + text;
            resize();
          });
        }
      });
      view.grid.appendChild(node);
    });
    if (!styles.length) view.note.textContent = data.message || '这个技能没有风格之分';
    resize();
  }
  function renderSkills(data) {
    lastSkills = data;
    var skills = data['技能'] || [];
    var view = frame('剪辑风格', skills.length + ' 个技能有风格可选 · 点开看每种风格', null);
    skills.forEach(function (k) {
      view.grid.appendChild(card({
        name: k['名字'] || k.skill,
        desc: (k['风格数'] || 0) + ' 种：' + (k['举例'] || []).join('、'),
        tag: k['来源'] ? '插件' : '',
        placeholder: '…',
        poster: 'kb-poster://' + k.skill,
        onClick: function () {
          if (caps.serverTools) {
            view.note.textContent = '正在读取风格…';
            request('tools/call', { name: 'list_styles', arguments: { skill: k.skill } }).then(function (r) {
              var got = parse(r);
              if (got && got.ok !== false && got['风格']) renderStyles(got, true);
              else view.note.textContent = (got && got.message) || '读不到这个技能的风格';
              resize();
            }, function () { view.note.textContent = '读不到这个技能的风格'; resize(); });
          } else {
            var text = '列出「' + (k['名字'] || k.skill) + '」的剪辑风格（list_styles，skill ' + k.skill + '）';
            say(text).then(function (sent) { view.note.textContent = sent ? '已发到对话：' + text : '在对话里回复：' + text; resize(); });
          }
        }
      }));
    });
    resize();
  }
  function render(result) {
    var data = parse(result);
    if (!data || data.ok === false) show((data && data.message) || '没有可显示的风格');
    else if (Array.isArray(data['风格'])) renderStyles(data, false);
    else if (Array.isArray(data['技能'])) renderSkills(data);
    else show('没有可显示的风格');
  }
`

export const STYLES_VIEW_HTML = viewHtml({
  title: '剪辑风格',
  appName: 'kb-clip-open-styles',
  loading: '正在读取风格…',
  cancelled: '这次调用取消了',
  css: STYLES_CSS,
  script: STYLES_SCRIPT
})

// ── export_video：成片卡片 ────────────────────────────────────────────────

/**
 * 认 export_video 的两种结果：完整合成 { ok, canceled?, outputs[], 方式, 响度: 一条一个字符串（多条时是数组）, 提醒[], 封面, message }，
 * 快速导出 { ok, canceled, outputPath, count, message }；没导出（体检挡回 blocked、取消、失败）只显示原因和要先修的问题。
 * 每条成片用 kb-export://frames?path=… 取时长 / 分辨率 / 大小和 6 张缩略帧；「打开所在文件夹」调 open_in_folder。
 */
const EXPORT_SCRIPT = `
  var FRAME_COUNT = 6;
  var SEP = String.fromCharCode(92);
  function isText(value) { return typeof value === 'string' && value.length > 0; }
  function baseName(path) {
    var s = String(path || '');
    var i = Math.max(s.lastIndexOf('/'), s.lastIndexOf(SEP));
    return i >= 0 ? s.slice(i + 1) : s;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function clock(sec) {
    var t = Math.max(0, Math.round(Number(sec) || 0));
    var h = Math.floor(t / 3600);
    var m = Math.floor((t % 3600) / 60);
    var s = t % 60;
    return h ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s);
  }
  function fileSize(bytes) {
    var n = Number(bytes) || 0;
    if (n >= 1073741824) return (n / 1073741824).toFixed(2) + ' GB';
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(n / 1024)) + ' KB';
  }
  function loudShort(value) {
    var text = String(value || '');
    var lufs = /成品响度[ ]*(-?[0-9.]+)[ ]*LUFS/.exec(text);
    var peak = /真峰值[ ]*(-?[0-9.]+)[ ]*dBTP/.exec(text);
    if (lufs) return lufs[1] + ' LUFS' + (peak ? '，峰值 ' + peak[1] + ' dBTP' : '');
    var cut = text.indexOf('（');
    return cut > 0 ? text.slice(0, cut) : text;
  }
  function asList(value) {
    var items = Array.isArray(value) ? value : (value == null || value === '' ? [] : [value]);
    var out = [];
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (item == null || item === '') continue;
      out.push(typeof item === 'string' ? item : JSON.stringify(item));
    }
    return out;
  }
  function addList(label, items) {
    if (!items.length) return;
    var box = document.createElement('div');
    box.className = 'extra';
    box.innerHTML = '<div class="label">' + esc(label) + '</div><ul>' + items.map(function (item) { return '<li>' + esc(item) + '</li>'; }).join('') + '</ul>';
    root.appendChild(box);
  }
  function header(title, sub, kind) {
    root.innerHTML = '<div class="head"><span class="dot ' + kind + '"></span><span class="title">' + esc(title) + '</span>' +
      (sub ? '<span class="sub">' + esc(sub) + '</span>' : '') + '</div>';
  }
  function setFacts(box, info, loudness) {
    var parts = [];
    if (info && info.seconds > 0) parts.push(['时长', clock(info.seconds)]);
    if (info && info.width && info.height) parts.push(['分辨率', info.width + '×' + info.height]);
    if (info && info.bytes) parts.push(['大小', fileSize(info.bytes)]);
    if (loudness) parts.push(['响度', loudShort(loudness)]);
    box.innerHTML = parts.map(function (part) { return '<span class="fact">' + esc(part[0]) + '<b>' + esc(part[1]) + '</b></span>'; }).join('');
    if (loudness && box.lastChild) box.lastChild.title = String(loudness);
  }
  function placeholders(strip) {
    var html = '';
    for (var i = 0; i < FRAME_COUNT; i++) html += '<div class="frame">…</div>';
    strip.innerHTML = html;
  }
  function loadFrames(path, strip, facts, loudness) {
    request('resources/read', { uri: 'kb-export://frames?path=' + encodeURIComponent(path) }, 90000).then(function (r) {
      var list = (r && r.contents) || [];
      var info = null;
      try { info = list[0] && list[0].text ? JSON.parse(list[0].text) : null; } catch (e) { info = null; }
      setFacts(facts, info, loudness);
      var sized = info && info.width > 0 && info.height > 0;
      var stamps = (info && info.frames) || [];
      strip.className = 'strip' + (sized && info.height > info.width ? ' tall' : '');
      strip.innerHTML = '';
      var shown = 0;
      for (var i = 1; i < list.length; i++) {
        var c = list[i];
        if (!c || !c.blob) continue;
        var cell = document.createElement('div');
        cell.className = 'frame';
        if (sized) cell.style.aspectRatio = info.width + ' / ' + info.height;
        var img = document.createElement('img');
        img.alt = '';
        img.src = 'data:' + (c.mimeType || 'image/jpeg') + ';base64,' + c.blob;
        cell.appendChild(img);
        if (typeof stamps[shown] === 'number') {
          var t = document.createElement('span');
          t.className = 't';
          t.textContent = clock(stamps[shown]);
          cell.appendChild(t);
        }
        strip.appendChild(cell);
        shown++;
      }
      if (!shown) strip.innerHTML = '<div class="empty">没有取到缩略帧</div>';
      resize();
    }, function (error) {
      strip.innerHTML = '<div class="empty">取不到缩略帧（' + esc(String((error && error.message) || '').slice(0, 80)) + '）</div>';
      resize();
    });
  }
  function uploadRow(card, label, value) {
    if (!isText(value)) return;
    var bar = document.createElement('div');
    bar.className = 'row';
    var name = document.createElement('span');
    name.textContent = label;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn';
    btn.textContent = '复制';
    btn.setAttribute('aria-label', '复制' + label);
    var body = document.createElement('div');
    body.className = 'value';
    body.textContent = value;
    btn.addEventListener('click', async function () {
      try {
        await navigator.clipboard.writeText(value);
        btn.textContent = '已复制';
      } catch (err) {
        var selection = window.getSelection();
        var range = document.createRange();
        range.selectNodeContents(body);
        if (selection) { selection.removeAllRanges(); selection.addRange(range); }
        btn.textContent = '请手动复制';
      }
    });
    bar.appendChild(name);
    bar.appendChild(btn);
    card.appendChild(bar);
    card.appendChild(body);
  }
  function fileCard(path, loudness, item) {
    var box = document.createElement('div');
    box.className = 'file';
    box.innerHTML =
      '<div class="row"><div class="fname" title="' + esc(path) + '">' + esc(baseName(path)) + '</div>' +
      '<button type="button" class="btn">打开所在文件夹</button></div>' +
      '<div class="facts"></div><div class="strip"></div>' +
      '<div class="path" title="' + esc(path) + '">' + esc(path) + '</div><div class="fnote"></div>';
    var facts = box.querySelector('.facts');
    var strip = box.querySelector('.strip');
    var button = box.querySelector('.btn');
    var fnote = box.querySelector('.fnote');
    setFacts(facts, null, loudness);
    if (caps.serverResources) {
      placeholders(strip);
      loadFrames(path, strip, facts, loudness);
    } else {
      strip.innerHTML = '<div class="empty">这个对话软件不让卡片读文件：缩略帧、时长和分辨率显示不了</div>';
    }
    function tell(text) { fnote.textContent = text; button.disabled = false; resize(); }
    if (caps.serverTools) {
      button.addEventListener('click', function () {
        button.disabled = true;
        fnote.textContent = '正在打开…';
        request('tools/call', { name: 'open_in_folder', arguments: { path: path } }).then(function (r) {
          var got = parse(r);
          var ok = r && !r.isError && !(got && got.ok === false);
          tell(ok ? '已在资源管理器里打开并选中这条成片' : ((got && got.message) || '打不开这个文件夹'));
        }, function () { tell('打不开这个文件夹：对话软件没有转发这次调用'); });
      });
    } else if (caps.message) {
      button.addEventListener('click', function () {
        var text = '打开成片所在的文件夹（open_in_folder，path：' + path + '）';
        say(text).then(function (sent) { tell(sent ? '已发到对话：' + text : '在对话里回复：' + text); });
      });
    } else {
      button.disabled = true;
      button.title = '这个对话软件不让卡片调工具';
      fnote.textContent = '在对话里说「打开成片所在的文件夹」';
    }
    if (item) {
      box.querySelector('.path').hidden = true;
      var card = document.createElement('section');
      card.className = 'upload';
      card.innerHTML = '<strong>手动发布资料</strong>';
      uploadRow(card, '标题', item.title);
      uploadRow(card, '简介', item.description);
      (Array.isArray(item.covers) ? item.covers : []).forEach(function (cover) {
        uploadRow(card, '封面地址' + (cover.ratio ? '（' + cover.ratio + '）' : cover.frame ? '（成片截帧）' : ''), cover.path);
      });
      uploadRow(card, '视频地址', path);
      [item.coverNote, item.warning].filter(isText).forEach(function (note) {
        var p = document.createElement('div');
        p.className = 'fnote';
        p.textContent = note;
        card.appendChild(p);
      });
      box.appendChild(card);
    }
    return box;
  }
  function renderNothing(data) {
    header(data.canceled ? '导出取消了' : (data.blocked ? '还没导出' : '没有导出'), '', 'warn');
    var msg = document.createElement('div');
    msg.className = 'msg';
    msg.textContent = data.message || '没有导出成片';
    root.appendChild(msg);
    var problems = [];
    (Array.isArray(data['问题']) ? data['问题'] : []).forEach(function (group) {
      var fixes = group && Array.isArray(group['必须修']) ? group['必须修'] : [];
      fixes.forEach(function (item) {
        problems.push((group['时间线'] ? '「' + group['时间线'] + '」' : '') + ((item && item['问题']) || '') + (item && item['怎么修'] ? '：' + item['怎么修'] : ''));
      });
    });
    addList('必须先修', problems);
    addList('还没核对的画面改动', asList(data['待核对']));
  }
  function render(result) {
    var data = parse(result);
    if (!data) {
      var raw = firstText(result);
      show(raw ? raw.slice(0, 400) : '没有可显示的导出结果');
      return;
    }
    var outputs = Array.isArray(data.outputs) ? data.outputs.filter(isText) : (isText(data.outputPath) ? [data.outputPath] : []);
    if (!outputs.length) {
      renderNothing(data);
      resize();
      return;
    }
    var partial = data.ok === false;
    var how = isText(data['方式']) ? data['方式'].split('（')[0] : '';
    var count = Number(data.count) > outputs.length ? data.count + ' 条（这里列出 ' + outputs.length + ' 条）' : outputs.length + ' 条';
    header(partial ? (data.canceled ? '导出中途取消' : '导出没有全部完成') : '成片已导出', count + (how ? ' · ' + how : ''), partial ? 'warn' : 'ok');
    var louds = asList(data['响度']);
    var aligned = louds.length === outputs.length;
    var handoffs = Array.isArray(data.manualUpload) ? data.manualUpload : [];
    for (var i = 0; i < outputs.length; i++) {
      var item = handoffs.find(function (row) { return row && row.videoPath === outputs[i]; });
      root.appendChild(fileCard(outputs[i], aligned ? louds[i] : '', item));
    }
    if (louds.length && !aligned) addList('响度', louds.map(function (item) { return loudShort(item); }));
    addList('提醒', asList(data['提醒']));
    addList('画面结束后的声音', asList(data['画面结束后的声音']));
    addList('封面', asList(data['封面']));
    if (isText(data.message)) {
      var note = document.createElement('div');
      note.className = 'note';
      note.textContent = data.message;
      root.appendChild(note);
    }
    resize();
  }
`

export const EXPORT_VIEW_HTML = viewHtml({
  title: '成片',
  appName: 'kb-clip-open-export',
  loading: '正在导出成片…导完这里会显示缩略帧、时长和响度',
  cancelled: '这次导出取消了',
  css: EXPORT_CSS,
  script: EXPORT_SCRIPT
})
