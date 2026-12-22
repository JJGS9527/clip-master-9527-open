/**
 * aitutorial 讲解动画的公用小工具：缓动、时间点、图标（Tabler）、代码高亮、打字、AI 公司 logo。
 * 只在 aitutorial*.js 里用。所有动画都按「镜头里第几秒」摆样子，不用 GSAP、不用 CSS 动画（每一帧只由时间决定）。
 */
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const clamp01 = (v) => clamp(v, 0, 1)
export const lerp = (a, b, k) => a + (b - a) * k
export const seg = (t, a, b) => clamp01((t - a) / Math.max(1e-6, b - a))
export const easeOut = (x) => 1 - Math.pow(1 - clamp01(x), 3)
export const easeOut5 = (x) => 1 - Math.pow(1 - clamp01(x), 5)
export const easeIn = (x) => Math.pow(clamp01(x), 3)
export const easeInOut = (x) => {
  const t = clamp01(x)
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
export const easeOutBack = (x, s = 1.7) => {
  const t = clamp01(x) - 1
  return 1 + (s + 1) * t * t * t + s * t * t
}
export const mk = (tag, cls, parent, html) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (html != null) e.innerHTML = html
  if (parent) parent.appendChild(e)
  return e
}
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
export const fx = (n, d = 3) => Number(n).toFixed(d)

/** 出场：透明度 + 上浮 + 轻微缩放（k = 0..1） */
export function rise(el, k, dist = 2.2, scale = 0.04) {
  const e = easeOut(k)
  el.style.opacity = fx(clamp01(k * 1.6))
  el.style.transform = `translate3d(0,${fx((1 - e) * dist)}rem,0) scale(${fx(1 - scale + scale * e, 4)})`
}
export function pop(el, k) {
  const e = easeOutBack(k, 2.2)
  el.style.opacity = fx(clamp01(k * 2.2))
  el.style.transform = `scale(${fx(0.6 + 0.4 * e, 4)})`
}
export function slideX(el, k, dist = 3) {
  const e = easeOut(k)
  el.style.opacity = fx(clamp01(k * 1.8))
  el.style.transform = `translate3d(${fx((1 - e) * dist)}rem,0,0)`
}

/**
 * n 项各在镜头第几秒出现：cues[k] 给了就用（念到这一项的时刻），没给的在 [a, b·d] 里均匀排开。
 * 至少间隔 gap 秒（念得太快时往后推），最后一项不晚于 d − 0.4。
 */
export function cueTimes(n, cues, d, a = 0.45, b = 0.62, gap = 0.18) {
  const out = []
  const span = Math.max(0.2, d * b - a)
  for (let k = 0; k < n; k += 1) {
    const c = Array.isArray(cues) ? Number(cues[k]) : NaN
    out.push(Number.isFinite(c) && c >= 0 ? c : a + (n <= 1 ? 0 : (span * k) / (n - 1)))
  }
  for (let k = 1; k < n; k += 1) if (out[k] < out[k - 1] + gap) out[k] = out[k - 1] + gap
  const last = Math.max(0.3, d - 0.4)
  for (let k = 0; k < n; k += 1) out[k] = Math.min(out[k], last)
  return out
}

// ── 图标：Tabler（kb-mg://lib/icons/icons/outline/<名>.svg），先全部取好，建 DOM 时同步用 ──
const ICON_ALIAS = {
  film: 'movie', layers: 'stack-2', monitor: 'device-desktop', image: 'photo', grid: 'layout-grid', globe: 'world', warn: 'alert-triangle',
  type: 'typography', ok: 'circle-check', info: 'info-circle', tip: 'bulb', terminal: 'terminal-2', chat: 'message', ai: 'sparkles', play: 'player-play'
}
const iconText = new Map()
const iconName = (n) => ICON_ALIAS[String(n || '').trim()] || String(n || '').trim().toLowerCase()
export async function preloadIcons(names) {
  const want = [...new Set(names.map(iconName).filter(Boolean))].filter((n) => !iconText.has(n))
  await Promise.all(
    want.map((n) =>
      fetch(`kb-mg://lib/icons/icons/outline/${n}.svg`)
        .then((r) => (r.ok ? r.text() : ''))
        .catch(() => '')
        .then((txt) => iconText.set(n, txt.replace(/<path stroke="none"[^>]*\/>/g, '').replace(/ (width|height)="24"/g, '').replace(/ class="[^"]*"/, '')))
    )
  )
}
/** 图标（span 里一个 svg，线宽 / 颜色跟着 CSS 走：stroke = currentColor） */
export function icon(name, cls, parent) {
  const n = iconName(name)
  const s = mk('span', `at-ico ${cls || ''}`, parent)
  s.innerHTML = iconText.get(n) || iconText.get('sparkles') || ''
  return s
}
export const ICONS_USED = ['check', 'x', 'sparkles', 'arrow-right', 'folder', 'file-code', 'file', 'terminal-2', 'send', 'loader-2', 'lock', 'player-play', 'player-pause', 'refresh', 'bulb', 'alert-triangle', 'circle-check', 'info-circle', 'git-branch', 'copy', 'keyboard', 'heart', 'star', 'bookmark', 'user-plus', 'brand-github', 'message', 'code', 'cube', 'world', 'camera', 'clock', 'eye', 'target', 'device-desktop', 'stack-2', 'sun', 'droplet', 'box', 'bolt', 'photo', 'layout-grid', 'movie', 'video', 'typography', 'list', 'robot', 'adjustments-horizontal', 'download', 'route', 'chart-line', 'arrow-back-up']

// ── AI 公司 logo（resources/mg/assets/ailogos，单色的用白色版） ──
const MONO = new Set(['openai', 'grok', 'xai', 'xiaomimimo', 'anthropic', 'cursor', 'ollama', 'midjourney', 'runway', 'suno', 'groq', 'apple', 'github'])
export const LOGO_NAMES = {
  openai: 'OpenAI', 'claude-color': 'Claude', anthropic: 'Anthropic', 'gemini-color': 'Gemini', 'google-color': 'Google', grok: 'Grok', xai: 'xAI', 'deepseek-color': 'DeepSeek',
  xiaomimimo: 'Xiaomi MiMo', 'kimi-color': 'Kimi', 'qwen-color': '通义千问', 'zhipu-color': '智谱 GLM', 'nvidia-color': 'NVIDIA', 'meta-color': 'Meta', 'mistral-color': 'Mistral',
  'huggingface-color': 'Hugging Face', ollama: 'Ollama', 'perplexity-color': 'Perplexity', 'doubao-color': '豆包', 'hunyuan-color': '腾讯混元', 'wenxin-color': '文心',
  'minimax-color': 'MiniMax', 'stepfun-color': '阶跃星辰', 'spark-color': '讯飞星火', 'microsoft-color': 'Microsoft', 'copilot-color': 'Copilot', cursor: 'Cursor',
  'baichuan-color': '百川', 'yi-color': '零一万物', 'cohere-color': 'Cohere', 'stability-color': 'Stability AI', midjourney: 'Midjourney', runway: 'Runway', 'kling-color': '可灵',
  suno: 'Suno', groq: 'Groq', 'aws-color': 'AWS', 'azure-color': 'Azure', 'alibabacloud-color': '阿里云', apple: 'Apple', github: 'GitHub', 'codex-color': 'Codex',
  'trae-color': 'Trae', 'langchain-color': 'LangChain', 'sensenova-color': '商汤日日新', 'bytedance-color': '字节跳动'
}
export function logoUrl(id, dark = true) {
  const k = String(id || '').replace(/\.svg$/, '')
  return `kb-mg://lib/mg/assets/ailogos/${k}${MONO.has(k) && dark ? '-white' : ''}.svg`
}

// ── 打字：按时间露出前 n 个字（中英文都按字符算；保留换行） ──
export function typed(text, k) {
  const chars = Array.from(String(text || ''))
  const n = Math.round(clamp01(k) * chars.length)
  return chars.slice(0, n).join('')
}

// ── 代码高亮（JS / 终端够用的简单版） ──
const KW = new Set(['import', 'from', 'export', 'const', 'let', 'var', 'new', 'function', 'return', 'if', 'else', 'for', 'of', 'in', 'await', 'async', 'class', 'extends', 'true', 'false', 'null', 'undefined', 'this'])
export function hlJs(line) {
  const out = []
  const re = /(\/\/.*$)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)|(\b\d+(?:\.\d+)?(?:e-?\d+)?\b|0x[0-9a-f]+)|([A-Za-z_$][\w$]*)|(\s+)|([^\sA-Za-z_$\d'"`/]+|\/)/gi
  let m
  let prevWord = ''
  while ((m = re.exec(line))) {
    const [all, com, str, num, word, ws] = m
    if (com) out.push(`<span class="tk-c">${esc(com)}</span>`)
    else if (str) out.push(`<span class="tk-s">${esc(str)}</span>`)
    else if (num) out.push(`<span class="tk-n">${esc(num)}</span>`)
    else if (word) {
      const next = line.slice(re.lastIndex).match(/^\s*\(/)
      if (KW.has(word)) out.push(`<span class="tk-k">${word}</span>`)
      else if (prevWord === 'new' || /^[A-Z]/.test(word)) out.push(`<span class="tk-t">${word}</span>`)
      else if (next) out.push(`<span class="tk-f">${word}</span>`)
      else out.push(`<span class="tk-v">${word}</span>`)
      prevWord = word
    } else if (ws) out.push(ws)
    else out.push(`<span class="tk-p">${esc(all)}</span>`)
  }
  return out.join('')
}

/** 一张有标题栏的窗口卡（三个圆点 + 标题），返回 { win, bar, body } */
export function windowCard(parent, title, cls = '') {
  const win = mk('div', `at-win ${cls}`, parent)
  const bar = mk('div', 'at-win-bar', win)
  mk('div', 'at-win-dots', bar, '<i></i><i></i><i></i>')
  mk('div', 'at-win-title', bar, esc(title || ''))
  const body = mk('div', 'at-win-body', win)
  return { win, bar, body }
}

/** 镜头里一个光标沿弧线从 a 移到 b（k = 0..1），返回位置 */
export function arc(a, b, k, bend = 0.18) {
  const e = easeInOut(k)
  const x = lerp(a[0], b[0], e)
  const y = lerp(a[1], b[1], e) - Math.sin(Math.PI * e) * Math.hypot(b[0] - a[0], b[1] - a[1]) * bend
  return [x, y]
}

export const CURSOR_SVG =
  '<svg viewBox="0 0 24 24"><path d="M4 2.5 19.5 13l-7.2 1.4L8.5 21z" fill="#fff" stroke="#111" stroke-width="1.3" stroke-linejoin="round"/></svg>'
