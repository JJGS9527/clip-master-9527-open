/**
 * 卡片库：resources/mg/cards（scripts/build-mg-cards.mjs 生成，406 张，改编自 HyperFrames Student Kit 的 style-library）。
 *
 * 每张卡片是一个独立的 HyperFrames 合成：根节点 `[data-composition-id]` 固定 1920×1080、文案在 `[data-slot]` 元素里、
 * 一条 paused GSAP 时间线挂在 `window.__timelines[id]`、颜色字体都走同风格的 tokens.css。
 * 这里把它就地适配成 MG 场景片段（write_mg_scene 的模板模式直接用）：
 * - tokens.css 内联（去掉在线字体 @import，字体链末尾补中文字体）
 * - 卡片脚本运行前：按 MG.params 填槽位（==词== 变成卡片原来的荧光笔 <mark>、\n 换行、空串隐藏）、
 *   中文去掉负字距、放不下自动缩字号、整张卡按画幅等比缩放居中（整屏卡露边用卡片底色补齐）
 * - 卡片脚本运行后：MG.add 接管它的时间线；叠加卡在场景结尾补一个淡出
 * 卡片源码一个字不改（构建时只换了 GSAP 地址和参考品牌字样），升级卡片库重跑构建脚本就行。
 */
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { MgCardStyleInfo, MgExampleEntry } from '../shared/mgScene'

export type MgCardEntry = MgExampleEntry & { card: NonNullable<MgExampleEntry['card']> }
type CardIndex = { version: number; styles: Record<string, MgCardStyleInfo>; cards: MgCardEntry[] }

let cache: { file: string; mtimeMs: number; index: CardIndex } | null = null

async function loadIndex(mgDir: string): Promise<CardIndex> {
  const file = join(mgDir, 'cards', 'index.json')
  const info = await stat(file)
  if (cache && cache.file === file && cache.mtimeMs === info.mtimeMs) return cache.index
  const raw = JSON.parse(await readFile(file, 'utf8')) as Partial<CardIndex>
  const index: CardIndex = {
    version: Number(raw.version) || 1,
    styles: raw.styles ?? {},
    cards: (Array.isArray(raw.cards) ? raw.cards : []).filter(
      (c): c is MgCardEntry => Boolean(c && typeof c.name === 'string' && c.card && typeof c.card.file === 'string')
    )
  }
  cache = { file, mtimeMs: info.mtimeMs, index }
  return index
}

/** 卡片清单（mg_reference topic=cards 用；不含源码） */
export async function mgCardList(mgDir: string): Promise<{ ok: true; list: MgCardEntry[]; styles: Record<string, MgCardStyleInfo> } | { ok: false; message: string }> {
  try {
    const index = await loadIndex(mgDir)
    return { ok: true, list: index.cards, styles: index.styles }
  } catch (error) {
    return { ok: false, message: `卡片库读不出来（resources/mg/cards/index.json）：${error instanceof Error ? error.message : String(error)}` }
  }
}

/** 一张卡片的模板（write_mg_scene({ template: 'card-…' }) 用）：清单条目 + 适配好的场景 HTML */
export async function mgCardTemplate(mgDir: string, name: string): Promise<({ ok: true; html: string } & MgCardEntry) | { ok: false; message: string }> {
  let index: CardIndex
  try {
    index = await loadIndex(mgDir)
  } catch (error) {
    return { ok: false, message: `卡片库读不出来：${error instanceof Error ? error.message : String(error)}` }
  }
  const entry = index.cards.find((c) => c.name === name)
  if (!entry) return { ok: false, message: `没有卡片「${name}」（mg_reference topic=cards 按用途 / 风格查名字）` }
  const folder = entry.card.file.split('/')[0]
  try {
    const [html, tokens] = await Promise.all([
      readFile(join(mgDir, 'cards', ...entry.card.file.split('/')), 'utf8'),
      readFile(join(mgDir, 'cards', folder, 'tokens.css'), 'utf8')
    ])
    return { ok: true, ...entry, html: adaptCardHtml(entry, html, tokens) }
  } catch (error) {
    return { ok: false, message: `卡片「${name}」的源码读不出来：${error instanceof Error ? error.message : String(error)}` }
  }
}

/** 字体变量末尾补中文字体（按通用族选：衬线 → 宋体系，无衬线 → 黑体系，手写 → 楷体系） */
const CJK_FALLBACK: Record<string, string> = {
  serif: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "SimSun"',
  'sans-serif': '"Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei"',
  'system-ui': '"Noto Sans SC", "Source Han Sans SC", "PingFang SC", "Microsoft YaHei"',
  monospace: '"Noto Sans SC", "Microsoft YaHei"',
  cursive: '"LXGW WenKai", "KaiTi", "STKaiti"'
}

export function patchTokens(css: string): string {
  return css
    .replace(/@import\s+url\([^)]*\)\s*;?/g, '')
    .replace(/(--font-[\w-]+\s*:\s*)([^;]+);/g, (whole, head: string, value: string) => {
      if (/var\(/.test(value)) return whole
      const parts = value.split(',').map((p) => p.trim())
      const generic = parts[parts.length - 1]?.replace(/["']/g, '')
      const fallback = CJK_FALLBACK[generic] ?? CJK_FALLBACK['sans-serif']
      const body = CJK_FALLBACK[generic] ? parts.slice(0, -1) : parts
      return `${head}${[...body, fallback, CJK_FALLBACK[generic] ? generic : 'sans-serif'].join(', ')};`
    })
}

/**
 * 卡片脚本运行前：填槽位、缩字、缩放。浏览器里跑（ES2017），不能用 TS 语法；__CFG__ 由 adaptCardHtml 换成 JSON。
 * 量尺寸时舞台还没缩放（布局坐标就是 1920×1080 设计稿坐标），量完最后才把整张卡缩放到画幅。
 */
const PRE_SCRIPT = String.raw`(function () {
  var CFG = __CFG__;
  var MGX = window.MG || {};
  var P = MGX.params || {};
  var C = MGX.config || { width: 1920, height: 1080, duration: 6 };
  var stage = document.getElementById('kb-card-stage');
  var root = stage && stage.querySelector('[data-composition-id]');
  if (!root) { if (MGX.warn) MGX.warn('卡片没有根节点（data-composition-id）'); return; }
  var ALLOWED = { b: 1, strong: 1, i: 1, em: 1, mark: 1, br: 1, span: 1, u: 1, sup: 1, sub: 1, small: 1 };
  var CJK = /[\u3000-\u30ff\u3400-\u9fff\uf900-\ufaff\uff00-\uffef]/;
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function clean(s) {
    return s.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g, function (m, close, tag, attrs) {
      tag = tag.toLowerCase();
      if (!ALLOWED[tag]) return '';
      if (close) return '</' + tag + '>';
      var cls = /\bclass\s*=\s*"([\w\s-]*)"/.exec(attrs);
      return '<' + tag + (cls && (tag === 'span' || tag === 'mark') ? ' class="' + cls[1] + '"' : '') + '>';
    });
  }
  function toHtml(text, markClasses) {
    var rich = /<\/?(b|strong|i|em|mark|br|span|u|sup|sub|small)\b/i.test(text);
    var html = rich ? clean(text) : esc(text);
    var k = 0;
    html = html.replace(/==([^=\n]+)==/g, function (_, w) {
      var cls = markClasses.length ? markClasses[Math.min(k, markClasses.length - 1)] : '';
      k += 1;
      return '<mark' + (cls ? ' class="' + cls + '"' : '') + '>' + w + '</mark>';
    });
    return html.replace(/\n/g, '<br>');
  }
  // 槽位里原本就是逐字 / 逐词的 span（卡片脚本按 span 的 class 或 id 做错峰）：新文字照同样的 span 结构拆开。
  // 只有 class 的：一个字（中文）/ 一个词（英文）一个 span；带 id 的（脚本按 id 点名）：保留原来那几个 span，把文字均分进去。
  // ==词== 落在卡片原来的强调 class 上（如 "word accent"）。
  function spanShape(el) {
    var kids = el.children;
    if (kids.length < 2) return null;
    var total = '';
    var counts = {};
    var ids = false;
    for (var i = 0; i < kids.length; i += 1) {
      var kid = kids[i];
      if (kid.tagName !== 'SPAN' || kid.children.length) return null;
      total += kid.textContent;
      var c = kid.getAttribute('class') || '';
      counts[c] = (counts[c] || 0) + 1;
      if (kid.id) ids = true;
    }
    if (total.replace(/\s/g, '') !== el.textContent.replace(/\s/g, '')) return null;
    var base = '';
    var best = -1;
    for (var k in counts) if (counts[k] > best) { best = counts[k]; base = k; }
    var accent = '';
    for (var k2 in counts) if (k2 !== base) { accent = k2; break; }
    return { kids: Array.prototype.slice.call(kids), base: base, accent: accent, ids: ids };
  }
  function units(text) {
    var segs = [];
    var re = /==([^=\n]+)==/g;
    var last = 0;
    var m;
    while ((m = re.exec(text))) {
      if (m.index > last) segs.push({ t: text.slice(last, m.index), hi: false });
      segs.push({ t: m[1], hi: true });
      last = re.lastIndex;
    }
    if (last < text.length) segs.push({ t: text.slice(last), hi: false });
    var cjk = CJK.test(text);
    var out = [];
    segs.forEach(function (s) {
      var parts = cjk ? Array.from(s.t.replace(/\s+/g, '')) : s.t.split(/\s+/);
      parts.forEach(function (p) { if (p) out.push({ t: p, hi: s.hi }); });
    });
    return { list: out, cjk: cjk };
  }
  function fillSpans(el, text, shape) {
    var u = units(text);
    var sep = u.cjk ? '' : ' ';
    // 中文：去掉 span 之间的空白文字节点（源码里的换行缩进会渲染成空格）
    if (u.cjk) Array.prototype.slice.call(el.childNodes).forEach(function (n) { if (n.nodeType === 3 && !n.textContent.trim()) el.removeChild(n); });
    var clsOf = function (hi) { return hi && shape.accent ? shape.accent : shape.base; };
    if (!shape.ids) {
      el.innerHTML = u.list.map(function (x) { var c = clsOf(x.hi); return '<span' + (c ? ' class="' + c + '"' : '') + '>' + esc(x.t) + '</span>'; }).join(sep ? ' ' : '');
      return;
    }
    var N = shape.kids.length;
    var groups = [];
    for (var g = 0; g < N; g += 1) groups.push({ t: [], hi: false });
    var L = u.list.length;
    u.list.forEach(function (x, idx) {
      var gi = L <= N ? idx : Math.min(N - 1, Math.floor((idx * N) / L));
      groups[gi].t.push(x.t);
      if (x.hi) groups[gi].hi = true;
    });
    shape.kids.forEach(function (kid, i) {
      var grp = groups[i];
      if (!grp.t.length) { kid.textContent = ''; kid.style.display = 'none'; return; }
      kid.textContent = grp.t.join(sep);
      var c = clsOf(grp.hi);
      if (c) kid.setAttribute('class', c); else kid.removeAttribute('class');
    });
  }
  function hide(el) {
    var pd = el.parentElement ? getComputedStyle(el.parentElement).display : '';
    if (/flex|grid/.test(pd)) el.style.display = 'none'; else el.style.visibility = 'hidden';
  }
  var filled = [];
  var slots = root.querySelectorAll('[data-slot]');
  for (var i = 0; i < slots.length; i += 1) {
    var el = slots[i];
    var key = el.getAttribute('data-slot');
    if (!Object.prototype.hasOwnProperty.call(P, key)) continue;
    var v = P[key];
    if (v === null || v === undefined) continue;
    var text = String(v);
    // 图片槽位：值是 write_mg_scene assets 里声明的素材名（MG.asset 换成地址），或直接给 kb-media / data 地址；空 = 用卡片自带的占位纹理
    if (CFG.images && CFG.images.indexOf(key) >= 0) {
      if (!text.trim()) continue;
      var url = /^(kb-media|kb-mg|data|blob):/.test(text) ? text : (MGX.asset ? MGX.asset(text) : null);
      if (url) {
        if (el.tagName === 'IMG') el.setAttribute('src', url);
        else {
          el.style.backgroundImage = 'url("' + String(url).replace(/"/g, '%22') + '")';
          el.style.backgroundSize = 'cover';
          el.style.backgroundPosition = 'center';
          el.style.backgroundRepeat = 'no-repeat';
        }
      }
      continue;
    }
    // 空串 = 不要这个槽位（原来就是空的槽位多半是脚本自己填的，不动它）
    if (!text.trim()) { if (el.textContent.trim()) hide(el); continue; }
    var marks = [];
    var ms = el.querySelectorAll('mark');
    for (var j = 0; j < ms.length; j += 1) marks.push(ms[j].getAttribute('class') || '');
    var shape = !/<|\n/.test(text) ? spanShape(el) : null;
    if (shape) fillSpans(el, text, shape);
    else el.innerHTML = toHtml(text, marks);
    if (CJK.test(text)) {
      var ls = parseFloat(getComputedStyle(el).letterSpacing);
      if (ls < 0) el.style.letterSpacing = '0px';
      // 中文没有空格可断：折行时按行均分，免得最后一行只剩一个字（只改折行风格，不把 nowrap 变成可折行）
      el.style.setProperty('text-wrap-style', 'balance');
    }
    filled.push(el);
  }
  // 强调色（accent 参数）：两套风格的变量名不一样，都设上
  function hexRgb(c) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
    if (!m) return null;
    var h = m[1].length === 3 ? m[1].replace(/(.)/g, '$1$1') : m[1];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  if (typeof P.accent === 'string' && P.accent.trim()) {
    var a = P.accent.trim();
    var de = document.documentElement.style;
    de.setProperty('--accent', a);
    if (CFG.style === 'vox-explainer') de.setProperty('--yellow', a);
    var rgb = hexRgb(a);
    if (rgb) de.setProperty('--accent-rgb', rgb.join(', '));
  }
  // 放不下就缩字号：自己的框横向溢出、裁切容器溢出、超出卡片右缘 / 下缘（留 24px）
  var R = root.getBoundingClientRect();
  function need(el) {
    var r = 1;
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) r = Math.min(r, el.clientWidth / el.scrollWidth);
    var p = el.parentElement;
    if (p && p !== root) {
      var pcs = getComputedStyle(p);
      if ((pcs.overflowX !== 'visible' || pcs.overflow !== 'visible') && p.clientWidth > 0 && p.scrollWidth > p.clientWidth + 1) r = Math.min(r, p.clientWidth / p.scrollWidth);
    }
    var b = el.getBoundingClientRect();
    if (b.width > 0 && b.right > R.right - 24) r = Math.min(r, Math.max(0.1, (R.right - 24 - b.left) / b.width));
    if (b.height > 0 && b.bottom > R.bottom - 24 && b.top < R.bottom) r = Math.min(r, Math.sqrt(Math.max(0.1, (R.bottom - 24 - b.top) / b.height)));
    return r;
  }
  for (var f = 0; f < filled.length; f += 1) {
    var node = filled[f];
    var base = parseFloat(getComputedStyle(node).fontSize);
    if (!base) continue;
    for (var step = 0; step < 8; step += 1) {
      var r = need(node);
      if (r >= 0.995) break;
      var size = parseFloat(getComputedStyle(node).fontSize) * Math.max(0.6, r * 0.98);
      if (size < base * 0.38) { node.style.fontSize = (base * 0.38).toFixed(1) + 'px'; break; }
      node.style.fontSize = size.toFixed(1) + 'px';
    }
  }
  // 整张卡按画幅等比缩放、居中；整屏卡露出来的边用卡片底色补
  var W = C.width || 1920, H = C.height || 1080;
  var s = Math.min(W / 1920, H / 1080);
  var ox = (W - 1920 * s) / 2, oy = (H - 1080 * s) / 2;
  stage.style.transform = 'translate(' + ox.toFixed(2) + 'px,' + oy.toFixed(2) + 'px) scale(' + s.toFixed(5) + ')';
  if (CFG.tier !== 'tier2' && (Math.abs(ox) > 0.5 || Math.abs(oy) > 0.5)) {
    var bg = getComputedStyle(root).backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
      document.documentElement.style.background = bg;
      document.body.style.background = bg;
    }
  }
})();`

/** 卡片脚本运行后：接管时间线；叠加卡在场景结尾补淡出（卡片自己没出场动画时不会硬切消失） */
const POST_SCRIPT = String.raw`(function () {
  var CFG = __CFG__;
  var MGX = window.MG || {};
  var tl = window.__timelines && window.__timelines[CFG.id];
  if (!tl) { if (MGX.warn) MGX.warn('卡片「' + CFG.id + '」没有注册动画时间线（window.__timelines）'); return; }
  var D = (MGX.config && MGX.config.duration) || 6;
  var root = document.querySelector('#kb-card-stage [data-composition-id]');
  if (CFG.tier === 'tier2' && root && D > 1.2) tl.to(root, { autoAlpha: 0, duration: 0.3, ease: 'power2.in' }, Math.max(0.6, D - 0.34));
  if (MGX.add) MGX.add(tl);
})();`

function headStyles(html: string): string {
  const head = /<head[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1] ?? ''
  return [...head.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n')
}

function bodyOf(html: string): string {
  const body = /<body[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1]
  if (body !== undefined) return body
  return html.replace(/<!doctype[^>]*>/i, '').replace(/<\/?(html|head)[^>]*>/gi, '').replace(/<head[^>]*>[\s\S]*?<\/head>/i, '')
}

/** HyperFrames 卡片 → MG 场景片段（不带 html / head：worker 会把它放进 body 再补运行时） */
export function adaptCardHtml(entry: MgCardEntry, cardHtml: string, tokensCss: string): string {
  const cfg = JSON.stringify({
    id: entry.card.compositionId,
    tier: entry.card.tier,
    style: entry.card.style,
    images: entry.card.slots.filter((s) => s.type === 'image').map((s) => s.name)
  }).replace(/</g, '\\u003c')
  const body = bodyOf(cardHtml)
  const firstScript = body.search(/<script\b/i)
  const markup = firstScript >= 0 ? body.slice(0, firstScript) : body
  const scripts = firstScript >= 0 ? body.slice(firstScript) : ''
  const title = `${entry.name}：${entry.title}`.replace(/--/g, '—')
  return [
    `<!-- 卡片库 ${title}`,
    `  改编自 HyperFrames Student Kit 卡片库（MIT + Student Kit Use Permission，版权声明见 resources/mg/cards/NOTICE.md）。`,
    `  源文件 ${entry.card.file}；适配层（填槽位 / 缩字 / 缩放 / 淡出）在 main/mgCards.ts。`,
    `  槽位：${entry.card.slots.map((s) => s.name).join('、') || '无'}；accent 强调色 -->`,
    '<style>',
    patchTokens(tokensCss),
    '</style>',
    '<style>',
    headStyles(cardHtml),
    '</style>',
    '<style>',
    'html, body { margin: 0; }',
    '#kb-card-stage { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 0 0; }',
    ':where(#kb-card-stage) mark { background: var(--accent, #FFD23F); color: inherit; padding: 0 .1em; }',
    '</style>',
    '<div id="kb-card-stage">',
    markup.trim(),
    '</div>',
    `<script>${PRE_SCRIPT.replace('__CFG__', () => cfg)}</script>`,
    scripts.trim(),
    `<script>${POST_SCRIPT.replace('__CFG__', () => cfg)}</script>`,
    ''
  ].join('\n')
}
