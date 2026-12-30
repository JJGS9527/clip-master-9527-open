/**
 * 屏幕页面：网页文章（带浏览器外框）、搜索结果、百科词条、聊天记录（手机）、社交动态、备忘录、代码编辑器、电子书。
 * 全是用代码画的界面（虚构的站名 / 网址 / 人名），不是截图。
 */
import { icon, rr } from '../kit'
import { CODE_LINES, DOMAINS, SEARCH_TABS, SITES, WIKI_LABELS, WIKI_VALUES } from './corpus'
import {
  alphaOf,
  drawFlow,
  pageText,
  drawRuns,
  flow,
  fontOf,
  line1,
  lineWithWord,
  textW,
  type C,
  type Flow,
  type Para,
  type Run,
  type WordBox
} from './layout'
import { AVATAR_COLORS, T, avatar, fams, hair, markOver, markPlan, markUnder, opened, photo, sheetShadow, type PageIn, type PageModel } from './pageKit'
import { focusPara, fitLine } from './pagesPrint'
import { pick, type Rand } from './pool'

const seedOf = (p: PageIn): number => p.i * 5.17 + 3.3

function rand(seed: number): Rand {
  let a = Math.floor(seed * 1000) | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 把排好的字整体挪 (dx, dy)（气泡先按 0 排，量完宽度再放到右边） */
function shift(f: Flow, dx: number, dy: number): Flow {
  return {
    ...f,
    bottom: f.bottom + dy,
    lines: f.lines.map((l) => ({ ...l, y: l.y + dy, runs: l.runs.map((r) => ({ ...r, x: r.x + dx })) })),
    focus: f.focus ? { ...f.focus, x: f.focus.x + dx, base: f.focus.base + dy } : null
  }
}

/** 排好的字最宽那一行有多宽 */
function widest(c: C, f: Flow, x0: number): number {
  let w = 0
  for (const l of f.lines) {
    const last = l.runs[l.runs.length - 1]
    if (!last) continue
    w = Math.max(w, last.x + textW(c, f.font, last.t) + l.ls * Math.max(0, Array.from(last.t).length - 1) - x0)
  }
  return w
}

function dots3(c: C, x: number, y: number, r: number, color: string): void {
  c.fillStyle = color
  for (let i = -1; i <= 1; i += 1) {
    c.beginPath()
    c.arc(x + i * r * 3.2, y, r, 0, Math.PI * 2)
    c.fill()
  }
}

/** 刷新箭头（图标表里没有，手画一个） */
function reload(c: C, x: number, y: number, s: number, color: string): void {
  c.strokeStyle = color
  c.lineWidth = s * 0.1
  c.lineCap = 'round'
  c.beginPath()
  c.arc(x, y, s * 0.36, -Math.PI * 0.35, Math.PI * 1.45)
  c.stroke()
  c.fillStyle = color
  c.beginPath()
  const ax = x + Math.cos(-Math.PI * 0.35) * s * 0.36
  const ay = y + Math.sin(-Math.PI * 0.35) * s * 0.36
  c.moveTo(ax + s * 0.16, ay - s * 0.02)
  c.lineTo(ax - s * 0.08, ay - s * 0.16)
  c.lineTo(ax - s * 0.02, ay + s * 0.12)
  c.closePath()
  c.fill()
}

// ── 网页文章（浏览器窗口） ──────────────────────────────────────────

export function webPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  // 宽屏浏览器：正文栏居中偏左、两边留白（标题里的关键词离窗口左边够远，推近了画面左边还是网页）
  const W = 1800
  const H = 1300
  const dark = R() < 0.18
  const bg = T(p, dark ? '#202124' : '#FFFFFF')
  const ink = T(p, dark ? '#E3E3E3' : '#202124')
  const sub = T(p, dark ? '#9AA0A6' : '#5F6368')
  const brand = T(p, pick(R, ['#C0392B', '#1A73E8', '#0F9D58', '#E37400', '#7B1FA2']))
  const chrome = T(p, dark ? '#35363A' : '#DEE1E6')
  const bar = T(p, dark ? '#2B2C2F' : '#FFFFFF')
  const pill = T(p, dark ? '#202124' : '#F1F3F4')
  const site = pick(R, SITES)
  const role = R() < 0.35 ? 'title' : 'body'
  const plan = markPlan(p, 'search', dark)
  const url = `https://${pick(R, DOMAINS)}/article/2026/${1000 + Math.floor(R() * 8999)}`
  const AX = 300
  const AW = 960
  const SX = AX + AW + 100
  const titleText = role === 'title' ? pool.headline(R) : pool.headlineOther(R)
  const title = flow(c, p.word, [{ text: titleText, at: role === 'title' ? titleText.indexOf(p.word) : undefined }], {
    font: fontOf(52, 700, F.sans),
    em: 52,
    x: AX,
    y: 316,
    w: AW,
    lh: 72,
    maxLines: 2,
    balance: true
  })
  const metaY = title.bottom + 32
  const em = 30
  const bodyFont = fontOf(em, 400, F.sans)
  const p1 = flow(c, p.word, [role === 'body' ? focusPara(p, R, 0.5, 2) : { text: pool.para(R, 3) }], { font: bodyFont, em, x: AX, y: metaY + 28, w: AW, lh: 54, gap: 18 })
  const imgY = p1.bottom + 10
  const imgH = 380
  const p2 = flow(c, p.word, [{ text: pool.para(R, 3) }, { text: pool.para(R, 3) }], { font: bodyFont, em, x: AX, y: imgY + imgH + 66, w: AW, lh: 54, gap: 18 })
  const side = Array.from({ length: 6 }, () => flow(c, p.word, [{ text: pool.headlineOther(R) + pool.short(R, 8) }], { font: fontOf(22, 400, F.sans), em: 22, x: SX + 140, y: 0, w: 230, lh: 34, maxLines: 2 }))
  const word = title.focus ?? p1.focus
  const seed = seedOf(p)
  const meta = `作者：${pool.name(R)}　2026-${String(1 + Math.floor(R() * 12)).padStart(2, '0')}-${String(1 + Math.floor(R() * 28)).padStart(2, '0')}　阅读 ${(1 + R() * 9).toFixed(1)}万`
  const tabTitle = `${site} - ${pool.headlineOther(R)}`
  return {
    kind: 'web',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: bg,
    dark,
    draw(cc, view, k, phase) {
      // 取景超出窗口（挑页时已经尽量避开）：当成更宽的窗口，界面条拉满画面，不画投影和圆角
      const ext = opened(view, W, H)
      const L = ext ? Math.min(0, view.x0) : 0
      const RW = (ext ? Math.max(W, view.x1) : W) - L
      cc.save()
      if (!ext) {
        sheetShadow(cc, 0, 0, W, H, bg, k, 14, 0.55)
        rr(cc, 0, 0, W, H, 14)
        cc.clip()
      }
      // 标签栏
      cc.fillStyle = chrome
      cc.fillRect(L, 0, RW, 58)
        ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => {
          cc.fillStyle = T(p, col)
          cc.beginPath()
          cc.arc(30 + i * 30, 29, 9, 0, Math.PI * 2)
          cc.fill()
        })
      cc.fillStyle = bar
      rr(cc, 130, 10, 420, 48, [14, 14, 0, 0])
      cc.fill()
      cc.fillStyle = brand
      cc.beginPath()
      cc.arc(160, 34, 10, 0, Math.PI * 2)
      cc.fill()
      line1(cc, tabTitle.slice(0, 18), 182, 42, fontOf(21, 400, F.sans), ink)
      line1(cc, pool.headlineOther(rand(seed)).slice(0, 12), 600, 42, fontOf(21, 400, F.sans), sub)
      // 地址栏
      cc.fillStyle = bar
      cc.fillRect(L, 58, RW, 58)
      icon(cc, 'arrow-left', 34, 87, 28, sub)
      icon(cc, 'arrow-right', 78, 87, 28, alphaOf(sub, 0.5))
      reload(cc, 122, 87, 30, sub)
      cc.fillStyle = pill
      rr(cc, 160, 67, W - 340, 40, 20)
      cc.fill()
      icon(cc, 'lock', 186, 87, 20, sub)
      line1(cc, url, 208, 95, fontOf(22, 400, F.sans), ink)
      icon(cc, 'star', W - 200, 87, 22, sub)
      icon(cc, 'user-circle', W - 140, 87, 30, sub)
      hair(cc, L, 116, L + RW, 116, alphaOf(sub, 0.35), k)
      // 站点头
      line1(cc, site, AX, 178, fontOf(40, 800, F.sans), brand)
        ;['首页', '资讯', '专栏', '视频', '关于'].forEach((s, i) => line1(cc, s, AX + 260 + i * 110, 176, fontOf(24, 400, F.sans), i === 2 ? ink : sub))
      icon(cc, 'search', SX + 330, 166, 30, sub)
      hair(cc, L, 214, L + RW, 214, alphaOf(sub, 0.3), k)
      line1(cc, '首页 › 专栏 › 正文', AX, 290, fontOf(20, 400, F.sans), sub)
      if (word) markUnder(cc, plan, word, p.accent, dark, seed, phase)
      drawFlow(cc, title, ink, view, role === 'title' ? plan.hot : undefined)
      line1(cc, meta, AX, metaY, fontOf(22, 400, F.sans), sub)
      drawFlow(cc, p1, ink, view, role === 'body' ? plan.hot : undefined)
      photo(cc, p, AX, imgY, AW, imgH, rand(seed + 1), 8)
      line1(cc, pool.short(rand(seed + 2), 18), AX + AW / 2, imgY + imgH + 34, fontOf(20, 400, F.sans), sub, 'center')
      drawFlow(cc, p2, ink, view)
      if (word) markOver(cc, plan, word, p.accent, dark, seed, phase)
      // 侧栏
      line1(cc, '相关推荐', SX, 334, fontOf(26, 700, F.sans), ink)
      hair(cc, SX, 352, SX + 370, 352, alphaOf(sub, 0.3), k)
      side.forEach((f, i) => {
        const y = 380 + i * 132
        photo(cc, p, SX, y, 120, 84, rand(seed + 10 + i), 6)
        drawFlow(cc, shift(f, 0, y + 4), ink, null)
      })
      cc.restore()
    }
  }
}

// ── 搜索结果 ────────────────────────────────────────────────────────

export function searchPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  // 顶上一条站点链接、结果栏和搜索框左对齐（离页面左边 270）：关键词在结果标题开头、搜索框里时，画面四周还是这一页
  const W = 1600
  const H = 1580
  const DY = 72
  const RX = 270
  const blue = T(p, '#4E6EF2')
  const titleC = T(p, '#2440B3')
  const red = T(p, '#E8380D')
  const ink = T(p, '#222226')
  const sub = T(p, '#626675')
  const green = T(p, '#1E7A3E')
  const role = pick(R, ['box', 'title', 'title', 'snippet', 'snippet'] as const)
  const plan = markPlan(p, role === 'box' ? 'none' : 'red', false)
  const query = role === 'box' ? pool.query(R) : p.word
  const qFont = fontOf(30, 400, F.sans)
  const qY = 89 + DY
  const q = lineWithWord(c, p.word, query, Math.max(0, query.indexOf(p.word)), 298, qY, qFont, 30)
  type Res = { title: Flow; snip: Flow; url: string; y: number }
  const results: Res[] = []
  const focusRes = 1 + Math.floor(R() * 2)
  let y = 268 + DY
  for (let i = 0; i < 6; i += 1) {
    const hot = i === focusRes
    const tText = hot && role === 'title' ? pool.headline(R) : R() < 0.5 ? `${pool.headlineOther(R)}_${p.word}` : pool.headline(R)
    const title = flow(c, p.word, [{ text: tText, at: hot && role === 'title' ? tText.indexOf(p.word) : undefined }], {
      font: fontOf(30, 400, F.sans),
      em: 30,
      x: RX,
      y,
      w: 900,
      lh: 46,
      maxLines: 1
    })
    // 摘要只有两行：带关键词的那句放在最前面，免得被挤到第三行截掉
    const sPara: Para = hot && role === 'snippet' ? focusPara(p, R, 0, 1) : { text: pool.para(R, 2) }
    const snip = flow(c, p.word, [sPara], { font: fontOf(24, 400, F.sans), em: 24, x: RX, y: title.bottom + 6, w: 900, lh: 40, maxLines: 2 })
    results.push({ title, snip, url: `${pick(R, DOMAINS)} › ${2020 + Math.floor(R() * 7)}-${String(1 + Math.floor(R() * 12)).padStart(2, '0')}`, y })
    y = snip.bottom + 74
  }
  const word = role === 'box' ? q.focus : results[focusRes].title.focus ?? results[focusRes].snip.focus
  const seed = seedOf(p)
  const others = { word: p.word, color: red }
  const related = Array.from({ length: 6 }, () => pool.query(R))
  const white = T(p, '#FFFFFF')
  return {
    kind: 'search',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: white,
    dark: false,
    draw(cc, view, k, phase) {
      const ext = opened(view, W, H)
      if (!ext) sheetShadow(cc, 0, 0, W, H, white, k, 0, 0.25)
      const L = ext ? Math.min(0, view.x0) : 0
      const RW = (ext ? Math.max(W, view.x1) : W) - L
        // 顶上的站点链接
        ;['新闻', '地图', '视频', '贴吧', '学术', '更多'].forEach((s, i) => line1(cc, s, W - 640 + i * 76, 46, fontOf(22, 400, F.sans), ink))
      cc.fillStyle = blue
      rr(cc, W - 170, 18, 96, 40, 10)
      cc.fill()
      line1(cc, '登录', W - 122, 46, fontOf(22, 500, F.sans), white, 'center')
      line1(cc, '搜一下', 70, 102 + DY, fontOf(50, 800, F.sans), blue)
      cc.save()
      rr(cc, 270, 44 + DY, 760, 68, [14, 0, 0, 14])
      cc.strokeStyle = blue
      cc.lineWidth = 2.6
      cc.stroke()
      cc.restore()
      cc.fillStyle = blue
      rr(cc, 1030, 44 + DY, 150, 68, [0, 14, 14, 0])
      cc.fill()
      line1(cc, '搜索', 1105, qY, fontOf(28, 500, F.sans), white, 'center')
      if (word) markUnder(cc, plan, word, p.accent, false, seed, phase)
      drawRuns(cc, q.runs, qY, qFont, ink, role === 'box' ? plan.hot : undefined)
      cc.fillStyle = ink
      cc.fillRect(298 + q.w + 4, 64 + DY, 2, 32)
      SEARCH_TABS.forEach((s, i) => {
        line1(cc, s, RX + i * 96, 176 + DY, fontOf(24, 400, F.sans), i === 0 ? ink : sub)
        if (i === 0) {
          cc.fillStyle = blue
          cc.fillRect(RX, 190 + DY, textW(cc, fontOf(24, 400, F.sans), s), 4)
        }
      })
      hair(cc, L, 200 + DY, L + RW, 200 + DY, T(p, '#E4E6EB'), k)
      line1(cc, `为您找到相关结果约 ${(1 + Math.floor(seed * 13) % 9).toString()},${String(100 + Math.floor(seed * 71) % 900)},000 个`, RX, 240 + DY, fontOf(20, 400, F.sans), sub)
      for (const r of results) {
        drawFlow(cc, r.title, titleC, view, plan.hot, others)
        drawFlow(cc, r.snip, ink, view, plan.hot, others)
        line1(cc, r.url, RX, r.snip.bottom + 30, fontOf(21, 400, F.sans), green)
      }
      if (word) markOver(cc, plan, word, p.accent, false, seed, phase)
      cc.strokeStyle = T(p, '#E4E6EB')
      cc.lineWidth = 2
      rr(cc, 1240, 268 + DY, 300, 420, 12)
      cc.stroke()
      line1(cc, '大家还在搜', 1266, 316 + DY, fontOf(24, 700, F.sans), ink)
      related.forEach((s, i) => line1(cc, s.slice(0, 11), 1266, 370 + DY + i * 52, fontOf(22, 400, F.sans), titleC))
    }
  }
}

// ── 百科词条 ────────────────────────────────────────────────────────

const WIKI_NAV: Array<[string, string[]]> = [
  ['', ['首页', '分类索引', '特色内容', '新闻动态', '最近更改', '随机条目']],
  ['帮助', ['使用指南', '社区专页', '方针与指引', '联系我们']],
  ['工具', ['链入页面', '相关更改', '上传文件', '特殊页面', '打印版本', '固定链接']]
]

export function wikiPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  // 左边一条导航侧栏、正文上面一排「条目 / 讨论 · 阅读 / 编辑」：词条标题（就是这个词，字号大、镜头推得少）
  // 离页面左边和上边都够远，画面四周还是这一页
  const W = 1830
  const H = 1600
  const SB = 330
  const CX = 400
  const CW = 920
  const IX = 1360
  const IW = 420
  const ink = T(p, '#202122')
  const link = T(p, '#3366CC')
  const sub = T(p, '#54595D')
  const line = T(p, '#A2A9B1')
  const pale = T(p, '#F8F9FA')
  const white = T(p, '#FFFFFF')
  const role = pick(R, ['title', 'title', 'info', 'body', 'body'] as const)
  const plan = markPlan(p, role === 'body' ? 'link' : 'none', false)
  const tY = 290
  const tFont = fontOf(66, 400, F.serif)
  const t = lineWithWord(c, p.word, p.word, 0, CX, tY, tFont, 66)
  const sumFont = fontOf(27, 400, F.sans)
  const summary = flow(c, p.word, [{ text: `${p.word}，${pool.definition(R)}${pool.para(R, 2)}` }], { font: sumFont, em: 27, x: CX, y: tY + 54, w: CW, lh: 48 })
  const tocY = summary.bottom + 34
  const secY = tocY + 300
  const bodyFont = fontOf(27, 400, F.sans)
  const body = flow(c, p.word, [role === 'body' ? focusPara(p, R, 0.5, 2) : { text: pool.para(R, 3) }, { text: pool.para(R, 3) }, { text: pool.para(R, 3) }], {
    font: bodyFont,
    em: 27,
    x: CX,
    y: secY + 40,
    w: CW,
    lh: 48,
    gap: 16
  })
  const infoFont = fontOf(22, 400, F.sans)
  const rows = WIKI_LABELS.map((label, i) => [label, i === 0 ? p.word : i === 1 ? p.extra.en || '—' : pick(R, WIKI_VALUES)] as [string, string])
  const infoY = tY + 12
  const infoValX = IX + 150
  const infoRowY = (i: number): number => infoY + 120 + i * 54
  const info = lineWithWord(c, p.word, p.word, 0, infoValX, infoRowY(0), infoFont, 22)
  const word = role === 'title' ? t.focus : role === 'info' ? info.focus : body.focus
  const seed = seedOf(p)
  const others = { word: p.word, color: link }
  return {
    kind: 'wiki',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: white,
    dark: false,
    draw(cc, view, k, phase) {
      const ext = opened(view, W, H)
      if (!ext) sheetShadow(cc, 0, 0, W, H, white, k, 0, 0.2)
      const L = ext ? Math.min(0, view.x0) : 0
      const RW = (ext ? Math.max(W, view.x1) : W) - L
      const bottom = ext ? Math.max(H, view.y1) : H
      // 顶栏
      cc.fillStyle = pale
      cc.fillRect(L, 0, RW, 96)
      cc.fillStyle = T(p, '#C8CCD1')
      cc.beginPath()
      cc.arc(96, 48, 26, 0, Math.PI * 2)
      cc.fill()
      line1(cc, '知', 96, 59, fontOf(30, 700, F.serif), white, 'center')
      line1(cc, '知识百科', 140, 62, fontOf(34, 700, F.serif), ink)
      cc.strokeStyle = line
      cc.lineWidth = 2
      rr(cc, CX, 24, 560, 50, 6)
      cc.stroke()
      icon(cc, 'search', CX + 26, 49, 24, sub)
      line1(cc, '搜索知识百科', CX + 50, 57, fontOf(22, 400, F.sans), alphaOf(sub, 0.8))
      line1(cc, '登录　创建账户', W - 70, 58, fontOf(22, 400, F.sans), link, 'right')
      hair(cc, L, 96, L + RW, 96, line, k)
      // 左侧导航栏
      cc.fillStyle = T(p, '#F6F6F6')
      cc.fillRect(L, 97, SB - L, bottom - 97)
      hair(cc, SB, 166, SB, bottom, line, k)
      let ny = 196
      for (const [head, items] of WIKI_NAV) {
        if (head) {
          ny += 26
          line1(cc, head, 48, ny, fontOf(21, 700, F.sans), sub)
          hair(cc, 48, ny + 14, SB - 40, ny + 14, alphaOf(line, 0.6), k)
          ny += 50
        }
        for (const s of items) {
          line1(cc, s, 48, ny, fontOf(22, 400, F.sans), link)
          ny += 46
        }
      }
      // 条目 / 讨论 · 阅读 / 编辑 / 查看历史
      const tabFont = fontOf(22, 400, F.sans)
      const tabs: Array<[string, number, boolean]> = [
        ['条目', CX, true],
        ['讨论', CX + 84, false],
        ['阅读', W - 330, true],
        ['编辑', W - 246, false],
        ['查看历史', W - 162, false]
      ]
      for (const [s, x, on] of tabs) {
        line1(cc, s, x, 150, tabFont, on ? ink : link)
        if (on) {
          cc.fillStyle = ink
          cc.fillRect(x, 162, textW(cc, tabFont, s), 3)
        }
      }
      hair(cc, SB, 166, L + RW, 166, line, k)
      // 信息框的底先画（关键词在信息框里时，标记要压在底上、字下面）
      const infoH = 60 + rows.length * 54 + 20
      cc.fillStyle = pale
      cc.fillRect(IX, infoY, IW, infoH)
      cc.strokeStyle = line
      cc.lineWidth = 2
      cc.strokeRect(IX, infoY, IW, infoH)
      cc.fillStyle = T(p, '#EAECF0')
      cc.fillRect(IX, infoY, IW, 64)
      if (word) markUnder(cc, plan, word, p.accent, false, seed, phase)
      drawRuns(cc, t.runs, tY, tFont, ink, role === 'title' ? plan.hot : undefined)
      line1(cc, '[编辑]', CX + t.w + 22, tY - 2, fontOf(22, 400, F.sans), link)
      hair(cc, CX, tY + 24, CX + CW, tY + 24, line, k)
      drawFlow(cc, summary, ink, view, undefined, others)
      // 目录
      cc.fillStyle = pale
      cc.fillRect(CX, tocY, 330, 250)
      cc.strokeStyle = line
      cc.lineWidth = 2
      cc.strokeRect(CX, tocY, 330, 250)
      line1(cc, '目录', CX + 165, tocY + 44, fontOf(24, 700, F.sans), ink, 'center')
        ;['1　概述', '2　发展历史', '3　主要特点', '4　相关条目'].forEach((s, i) => line1(cc, s, CX + 26, tocY + 96 + i * 40, fontOf(22, 400, F.sans), link))
      line1(cc, '1　概述', CX, secY, fontOf(36, 400, F.serif), ink)
      hair(cc, CX, secY + 16, CX + CW, secY + 16, line, k)
      drawFlow(cc, body, ink, view, role === 'body' ? plan.hot : undefined, others)
      line1(cc, '基本信息', IX + IW / 2, infoY + 42, fontOf(24, 700, F.sans), ink, 'center')
      rows.forEach(([label, value], i) => {
        line1(cc, label, IX + 22, infoRowY(i), fontOf(22, 700, F.sans), ink)
        if (i === 0) drawRuns(cc, info.runs, infoRowY(0), infoFont, ink, role === 'info' ? plan.hot : undefined)
        else line1(cc, value, infoValX, infoRowY(i), infoFont, i === 1 ? ink : link)
      })
      if (word) markOver(cc, plan, word, p.accent, false, seed, phase)
    }
  }
}

// ── 聊天记录（手机） ────────────────────────────────────────────────

export function chatPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const W = 750
  const H = 1560
  const theme = pick(R, ['green', 'green', 'blue', 'dark'] as const)
  const dark = theme === 'dark'
  const P = {
    green: { bg: '#EDEDED', head: '#EDEDED', right: '#95EC69', rText: '#111111', left: '#FFFFFF', lText: '#111111', sub: '#9A9A9A', input: '#F7F7F7', ink: '#111111' },
    blue: { bg: '#FFFFFF', head: '#F7F7F7', right: '#0A84FF', rText: '#FFFFFF', left: '#E9E9EB', lText: '#111111', sub: '#8E8E93', input: '#F7F7F7', ink: '#111111' },
    dark: { bg: '#111111', head: '#1C1C1E', right: '#2BA471', rText: '#F2F2F2', left: '#2C2C2E', lText: '#E8E8E8', sub: '#7C7C80', input: '#1C1C1E', ink: '#EDEDED' }
  }[theme]
  const col = (k: keyof typeof P): string => T(p, P[k])
  const plan = markPlan(p, 'search', dark)
  const em = 32
  const font = fontOf(em, 400, F.sans)
  const nameFont = fontOf(30, 500, F.sans)
  const contact = pool.name(R)
  const me = pool.name(R)
  const meColor = T(p, pick(R, AVATAR_COLORS))
  const themColor = T(p, pick(R, AVATAR_COLORS))
  type Msg = { side: 'l' | 'r'; f: Flow; bx: number; by: number; bw: number; bh: number; hot: boolean } | { chip: string; y: number }
  const msgs: Msg[] = []
  const focusIdx = 4 + Math.floor(R() * 2)
  const maxW = 430
  const avatarS = 76
  let y = 198
  for (let i = 0; i < 11 && y < H - 200; i += 1) {
    if (i === 0 || (i === 6 && R() < 0.7)) {
      msgs.push({ chip: pick(R, ['昨天 21:14', '上午 9:02', '星期二 18:30', '下午 3:47']), y: y + 26 })
      y += 64
    }
    const side: 'l' | 'r' = i === focusIdx ? (R() < 0.5 ? 'l' : 'r') : R() < 0.5 ? 'l' : 'r'
    const hot = i === focusIdx
    const text = hot ? pool.chat(R) : pool.chatOther(R)
    const para: Para = hot ? { text, at: text.indexOf(p.word) } : { text }
    const f0 = flow(c, p.word, [para], { font, em, x: 0, y: 0, w: maxW, lh: 46 })
    const tw = Math.max(em, widest(c, f0, 0))
    const bw = tw + 48
    const bh = f0.lines.length * 46 + 28
    const bx = side === 'l' ? 24 + avatarS + 20 : W - 24 - avatarS - 20 - bw
    const f = shift(f0, bx + 24, y + 14)
    msgs.push({ side, f, bx, by: y, bw, bh, hot })
    y += Math.max(bh, avatarS) + 30
  }
  const focusMsg = msgs.find((m): m is Extract<Msg, { side: 'l' | 'r' }> => 'side' in m && m.hot)
  const word = focusMsg?.f.focus ?? null
  const seed = seedOf(p)
  return {
    kind: 'chat',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: col('bg'),
    dark,
    draw(cc, view, k, phase) {
      // 取景超出屏幕（挑页时已经尽量避开）：不画机身黑边，聊天界面当成更宽的一块接上去
      const ext = opened(view, W, H)
      const L = ext ? Math.min(0, view.x0) : 0
      const RW = (ext ? Math.max(W, view.x1) : W) - L
      if (!ext) {
        // 机身
        cc.save()
        cc.shadowColor = 'rgba(0,0,0,0.5)'
        cc.shadowBlur = Math.min(160, 40 * k)
        cc.shadowOffsetY = Math.min(60, 12 * k)
        cc.fillStyle = '#0B0B0C'
        rr(cc, -26, -26, W + 52, H + 52, 98)
        cc.fill()
        cc.restore()
      }
      cc.save()
      if (!ext) {
        rr(cc, 0, 0, W, H, 72)
        cc.clip()
      }
      cc.fillStyle = col('bg')
      cc.fillRect(0, 0, W, H)
      // 状态栏 + 标题栏
      cc.fillStyle = col('head')
      cc.fillRect(L, 0, RW, 164)
      line1(cc, '9:41', 70, 48, fontOf(28, 600, F.sans), col('ink'))
      icon(cc, 'antenna-bars-5', W - 150, 38, 30, col('ink'))
      icon(cc, 'wifi', W - 110, 38, 30, col('ink'))
      icon(cc, 'battery-4', W - 62, 38, 34, col('ink'))
      icon(cc, 'chevron-right', 40, 118, 40, col('ink'), { rot: Math.PI })
      line1(cc, contact, W / 2, 130, fontOf(32, 500, F.sans), col('ink'), 'center')
      dots3(cc, W - 52, 118, 4, col('ink'))
      hair(cc, L, 164, L + RW, 164, alphaOf(col('sub'), 0.4), k)
      for (const m of msgs) {
        if ('chip' in m) {
          line1(cc, m.chip, W / 2, m.y, fontOf(22, 400, F.sans), col('sub'), 'center')
          continue
        }
        if (m.by > (view.rows ?? view).y1 + 40 || m.by + m.bh < (view.rows ?? view).y0 - 40) continue
        const right = m.side === 'r'
        avatar(cc, right ? W - 24 - avatarS / 2 : 24 + avatarS / 2, m.by + avatarS / 2, avatarS, right ? me : contact, right ? meColor : themColor, theme === 'blue' ? 'circle' : 'square', nameFont)
        cc.fillStyle = right ? col('right') : col('left')
        rr(cc, m.bx, m.by, m.bw, m.bh, theme === 'blue' ? 30 : 12)
        cc.fill()
        // 气泡的小尾巴
        cc.beginPath()
        const ty = m.by + 36
        if (right) {
          cc.moveTo(m.bx + m.bw - 1, ty - 10)
          cc.lineTo(m.bx + m.bw + 12, ty)
          cc.lineTo(m.bx + m.bw - 1, ty + 10)
        } else {
          cc.moveTo(m.bx + 1, ty - 10)
          cc.lineTo(m.bx - 12, ty)
          cc.lineTo(m.bx + 1, ty + 10)
        }
        cc.fill()
        // 底色标记要画在气泡之后、字之前（先画会被气泡盖住）
        if (m.hot && word) markUnder(cc, plan, word, p.accent, dark, seed, phase)
        drawFlow(cc, m.f, right ? col('rText') : col('lText'), null, m.hot ? plan.hot : undefined)
      }
      if (word) markOver(cc, plan, word, p.accent, dark, seed, phase)
      // 输入栏
      cc.fillStyle = col('input')
      cc.fillRect(L, H - 128, RW, ext ? Math.max(128, view.y1 - H + 128) : 128)
      hair(cc, L, H - 128, L + RW, H - 128, alphaOf(col('sub'), 0.4), k)
      icon(cc, 'microphone', 50, H - 82, 40, col('ink'))
      cc.fillStyle = dark ? '#2C2C2E' : '#FFFFFF'
      rr(cc, 90, H - 108, W - 250, 56, 10)
      cc.fill()
      icon(cc, 'mood-smile', W - 120, H - 82, 40, col('ink'))
      icon(cc, 'plus', W - 52, H - 82, 40, col('ink'))
      cc.restore()
    }
  }
}

// ── 社交动态 ────────────────────────────────────────────────────────

export function socialPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const W = 900
  const H = 1700
  const TX = 150
  const IMG = 226
  const dark = R() < 0.25
  const bg = T(p, dark ? '#000000' : '#F2F2F5')
  const card = T(p, dark ? '#16181C' : '#FFFFFF')
  const ink = T(p, dark ? '#E7E9EA' : '#141414')
  const sub = T(p, dark ? '#71767B' : '#8A8F99')
  const tagC = T(p, dark ? '#FF9E6E' : '#E8663D')
  const role = R() < 0.4 ? 'tag' : 'text'
  const plan = markPlan(p, 'tag', dark)
  const em = 32
  const font = fontOf(em, 400, F.sans)
  type Card = { y: number; h: number; name: string; color: string; f: Flow; imgs: number; counts: [number, number, number]; time: string }
  const cards: Card[] = []
  let y = 128
  for (let i = 0; i < 3; i += 1) {
    const hot = i === 1
    let para: Para
    if (hot && role === 'tag') {
      // 对齐的是话题标签里的那一处：#关键词#
      const text = `${pool.social(R)} #${p.word}#`
      para = { text, at: text.lastIndexOf(`#${p.word}#`) + 1 }
    } else if (hot) {
      const text = pool.social(R)
      para = { text, at: text.indexOf(p.word) }
    } else para = { text: pool.para(R, 2) }
    // 正文和名字对齐、缩在头像右边（不贴卡片左边）：关键词在一行开头时画面左边还是这条动态
    const f = flow(c, p.word, [para], { font, em, x: TX, y: y + 132, w: W - TX - 40, lh: 50, maxLines: 4 })
    const imgs = R() < 0.55 ? 3 : 0
    const h = f.bottom - y + (imgs ? IMG + 22 : 10) + 90
    cards.push({ y, h, name: pool.name(R), color: T(p, pick(R, AVATAR_COLORS)), f, imgs, counts: [Math.floor(R() * 900), Math.floor(R() * 3000), Math.floor(R() * 40000)], time: `${1 + Math.floor(R() * 58)}分钟前 · 来自 手机` })
    y += h + 18
  }
  const word = cards[1].f.focus
  const seed = seedOf(p)
  const fmt = (n: number): string => (n >= 10000 ? `${(n / 10000).toFixed(1)}万` : String(n))
  return {
    kind: 'social',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: bg,
    dark,
    draw(cc, view, k, phase) {
      // 取景超出（极少）：动态流当成更宽的一栏，卡片和顶栏拉满画面
      const ext = opened(view, W, H)
      const L = ext ? Math.min(0, view.x0) : 0
      const RW = (ext ? Math.max(W, view.x1) : W) - L
      if (!ext) sheetShadow(cc, 0, 0, W, H, bg, k, 0, 0.45)
      cc.fillStyle = card
      cc.fillRect(L, 0, RW, 108)
        ;['关注', '推荐', '热门'].forEach((s, i) => {
          const x = W / 2 + (i - 1) * 150
          line1(cc, s, x, 70, fontOf(i === 1 ? 34 : 30, i === 1 ? 700 : 400, F.sans), i === 1 ? ink : sub, 'center')
          if (i === 1) {
            cc.fillStyle = tagC
            cc.fillRect(x - 24, 88, 48, 6)
          }
        })
      cards.forEach((cd, i) => {
        if (cd.y > (view.rows ?? view).y1 || cd.y + cd.h < (view.rows ?? view).y0) return
        cc.fillStyle = card
        cc.fillRect(L, cd.y, RW, cd.h)
        if (i === 1 && word) markUnder(cc, plan, word, p.accent, dark, seed, phase)
        avatar(cc, 36 + 42, cd.y + 36 + 42, 84, cd.name, cd.color, 'circle', fontOf(34, 500, F.sans))
        const nw = line1(cc, cd.name, TX, cd.y + 70, fontOf(30, 600, F.sans), ink)
        icon(cc, 'circle-check', TX + nw + 22, cd.y + 60, 26, T(p, '#1D9BF0'), { fill: true })
        line1(cc, cd.time, TX, cd.y + 106, fontOf(22, 400, F.sans), sub)
        drawFlow(cc, cd.f, ink, view, i === 1 ? plan.hot : undefined, { word: '#', color: tagC })
        if (cd.imgs) for (let j = 0; j < 3; j += 1) photo(cc, p, TX + j * (IMG + 12), cd.f.bottom + 10, IMG, IMG, rand(seed + i * 3 + j), 10)
        const ay = cd.y + cd.h - 40
        const items: Array<[string, number]> = [
          ['arrows-exchange', cd.counts[0]],
          ['message-circle', cd.counts[1]],
          ['thumb-up', cd.counts[2]]
        ]
        items.forEach(([name, n], j) => {
          const x = TX + 14 + j * 238
          icon(cc, name, x, ay - 8, 30, sub)
          line1(cc, fmt(n), x + 28, ay, fontOf(24, 400, F.sans), sub)
        })
      })
      if (word) markOver(cc, plan, word, p.accent, dark, seed, phase)
    }
  }
}

// ── 备忘录 ──────────────────────────────────────────────────────────

export function notesPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  // 横屏画面宽：手机那么窄的一页，关键词在行首时画面两边会露到屏幕外面 → 换成平板备忘录（左栏笔记列表、右边正文）
  const tablet = p.fit.hw > p.fit.up * 1.25
  const SL = tablet ? 460 : 0
  const W = tablet ? 1560 : 820
  const H = tablet ? 1170 : 1560
  const X0 = SL + 40
  const headY = tablet ? 250 : 268
  const lined = R() < 0.35
  const bg = T(p, lined ? '#FFF9E3' : '#FFFFFF')
  const ink = T(p, '#1C1C1E')
  const sub = T(p, '#8E8E93')
  const gold = T(p, '#E2A100')
  const role = R() < 0.3 ? 'head' : 'body'
  const plan = markPlan(p, 'marker', false)
  const headSrc = role === 'head' ? pool.noteTitle(R) : pool.short(R, 10)
  const head = role === 'head' ? fitLine(p, headSrc, X0, headY, F.sans, 700, 50, W - X0 - 40) : null
  const headText = head ? '' : headSrc
  const em = 33
  const font = fontOf(em, 400, F.sans)
  type Item = { kind: 'check' | 'done' | 'text'; f: Flow; y: number }
  const items: Item[] = []
  const focusI = 2 + Math.floor(R() * 2)
  let y = headY + 48
  for (let i = 0; i < 9 && y < H - 120; i += 1) {
    const kind = pick(R, ['check', 'check', 'done', 'text'] as const)
    const hot = role === 'body' && i === focusI
    let para: Para
    if (hot) {
      const text = R() < 0.5 ? pool.noteItem(R) : pool.statement(R)
      para = { text, at: text.indexOf(p.word) }
    } else para = { text: kind === 'text' ? pool.filler(R) : pool.short(R, 14) }
    const x = kind === 'text' ? X0 : X0 + 60
    const f = flow(c, p.word, [para], { font, em, x, y, w: W - x - 40, lh: 54 })
    items.push({ kind: hot && kind === 'done' ? 'check' : kind, f, y })
    y = f.bottom + 14
  }
  const word = head?.focus ?? items.map((it) => it.f.focus).find((f): f is WordBox => Boolean(f)) ?? null
  const seed = seedOf(p)
  const day = (j: number): string => `${1 + ((Math.floor(seed) + j) % 12)}月${1 + ((Math.floor(seed * 3) + j * 5) % 28)}日`
  // 平板左栏：几条别的笔记（第二条是正在看的这条）
  const list = tablet ? Array.from({ length: 7 }, (_, j) => ({ title: j === 1 ? headSrc : pool.short(R, 9), snip: pool.short(R, 11), date: j === 0 ? '09:41' : day(j) })) : []
  return {
    kind: 'notes',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: bg,
    dark: false,
    draw(cc, view, k, phase) {
      const ext = opened(view, W, H)
      const L = ext ? Math.min(0, view.x0) : 0
      const bottom = ext ? Math.max(H, view.y1) : H
      if (!ext) sheetShadow(cc, 0, 0, W, H, bg, k, 28, 0.5)
      if (lined) for (let ly = headY + 102; ly < bottom; ly += 68) hair(cc, SL, ly, ext ? Math.max(W, view.x1) : W, ly, alphaOf(gold, 0.18), k)
      if (tablet) {
        cc.fillStyle = T(p, '#F2F2F7')
        cc.fillRect(L, ext ? Math.min(0, view.y0) : 0, SL - L, bottom - (ext ? Math.min(0, view.y0) : 0))
        hair(cc, SL, 0, SL, bottom, T(p, '#D1D1D6'), k)
        line1(cc, '‹ 文件夹', 30, 70, fontOf(28, 400, F.sans), gold)
        line1(cc, '备忘录', 30, 146, fontOf(44, 700, F.sans), ink)
        cc.fillStyle = T(p, '#E3E3E8')
        rr(cc, 24, 172, SL - 48, 50, 12)
        cc.fill()
        icon(cc, 'search', 52, 197, 24, sub)
        line1(cc, '搜索', 76, 205, fontOf(24, 400, F.sans), sub)
        list.forEach((it, j) => {
          const ly = 248 + j * 112
          if (j === 1) {
            cc.fillStyle = alphaOf(gold, 0.28)
            rr(cc, 14, ly + 6, SL - 28, 100, 14)
            cc.fill()
          }
          line1(cc, it.title, 40, ly + 46, fontOf(26, 700, F.sans), ink)
          line1(cc, `${it.date}　${it.snip}`, 40, ly + 84, fontOf(21, 400, F.sans), sub)
          if (j !== 0 && j !== 1) hair(cc, 40, ly, SL - 20, ly, T(p, '#D1D1D6'), k)
        })
        icon(cc, 'share', W - 120, 70, 34, gold)
        dots3(cc, W - 50, 70, 4.5, gold)
        line1(cc, `2026年${day(1)} 09:41`, (SL + W) / 2, 160, fontOf(22, 400, F.sans), sub, 'center')
      } else {
        line1(cc, '‹ 备忘录', 30, 92, fontOf(34, 400, F.sans), gold)
        icon(cc, 'share', W - 120, 80, 34, gold)
        dots3(cc, W - 50, 80, 4.5, gold)
        line1(cc, `2026年${day(0)} 09:41`, W / 2, 180, fontOf(22, 400, F.sans), sub, 'center')
      }
      if (word) markUnder(cc, plan, word, p.accent, false, seed, phase)
      if (head) drawRuns(cc, head.runs, headY, head.font, ink, plan.hot)
      else line1(cc, headText, X0, headY, fontOf(50, 700, F.sans), ink)
      for (const it of items) {
        const cy = it.f.lines[0] ? it.f.lines[0].y - em * 0.36 : it.y + 27
        if (it.kind !== 'text') {
          cc.lineWidth = 3
          cc.strokeStyle = it.kind === 'done' ? gold : sub
          cc.beginPath()
          cc.arc(X0 + 22, cy, 17, 0, Math.PI * 2)
          if (it.kind === 'done') {
            cc.fillStyle = gold
            cc.fill()
            icon(cc, 'check', X0 + 22, cy, 24, '#FFFFFF', { lw: 3.4 })
          } else cc.stroke()
        }
        const isHot = it.f.focus !== null
        drawFlow(cc, it.f, it.kind === 'done' ? sub : ink, view, isHot ? plan.hot : undefined)
        if (it.kind === 'done') {
          for (const l of it.f.lines) {
            const last = l.runs[l.runs.length - 1]
            if (!last) continue
            const x1 = last.x + textW(cc, it.f.font, last.t)
            hair(cc, l.runs[0].x, l.y - em * 0.32, x1, l.y - em * 0.32, sub, k, 2)
          }
        }
      }
      if (word) markOver(cc, plan, word, p.accent, false, seed, phase)
    }
  }
}

// ── 代码编辑器 ──────────────────────────────────────────────────────

type CRun = Run & { color: string }

const KW = new Set(['import', 'from', 'export', 'function', 'const', 'let', 'var', 'return', 'if', 'else', 'for', 'of', 'in', 'async', 'await', 'def', 'class', 'new', 'while'])
const CODE_TOKEN = /(\/\/.*$|#.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)|(\s+)|(.)/gu

function codeRuns(
  c: C,
  font: string,
  src: string,
  x0: number,
  word: string,
  hotWanted: boolean,
  tone: (color: string) => string
): { runs: CRun[]; focus: { x: number; w: number } | null } {
  const runs: CRun[] = []
  let x = x0
  let focus: { x: number; w: number } | null = null
  const push = (t: string, color: string, hot = false): void => {
    if (!t) return
    runs.push({ t, x, color, hot })
    x += textW(c, font, t)
  }
  CODE_TOKEN.lastIndex = 0
  for (let m = CODE_TOKEN.exec(src); m; m = CODE_TOKEN.exec(src)) {
    const [tok, comment, str, numTok, ident] = m
    // 语法高亮也要跟着整片调色走（黑白片里不能留一屏彩色代码）
    const color = tone(
      comment ? '#6A9955' : str ? '#CE9178' : numTok ? '#B5CEA8' : ident ? (KW.has(ident) ? '#569CD6' : src[m.index + tok.length] === '(' ? '#DCDCAA' : /^[A-Z]/.test(ident) ? '#4EC9B0' : '#9CDCFE') : '#D4D4D4'
    )
    if (hotWanted && !focus && (comment || str) && tok.includes(word)) {
      const at = tok.indexOf(word)
      push(tok.slice(0, at), color)
      focus = { x, w: textW(c, font, word) }
      push(word, color, true)
      push(tok.slice(at + word.length), color)
      continue
    }
    push(tok, color)
  }
  return { runs, focus }
}

export function codePage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const W = 1500
  const H = 1150
  const plan = markPlan(p, 'select', true)
  const em = 26
  const font = fontOf(em, 400, F.mono)
  const lh = 40
  const start = Math.floor(R() * CODE_LINES.length)
  const src: string[] = Array.from({ length: 24 }, (_, i) => CODE_LINES[(start + i) % CODE_LINES.length])
  const focusLine = 9 + Math.floor(R() * 4)
  const focusSrc = pool.code(R)
  src.splice(focusLine, 0, focusSrc)
  const x0 = 150
  const top = 120
  const lines = src.map((s, i) => {
    const y = top + i * lh + lh / 2 + em * 0.36
    const r = codeRuns(c, font, s, x0, p.word, i === focusLine, (col) => T(p, col))
    return { y, runs: r.runs, focus: r.focus }
  })
  const fl = lines[focusLine]
  const ink = { asc: em * 0.8, desc: em * 0.12 }
  const word: WordBox | null = fl.focus ? { x: fl.focus.x, base: fl.y, w: fl.focus.w, asc: ink.asc, desc: ink.desc, em } : null
  const files = ['intro.ts', 'edit.py', 'README.md']
  return {
    kind: 'code',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: T(p, '#1E1E1E'),
    dark: true,
    draw(cc, view, k, phase) {
      sheetShadow(cc, 0, 0, W, H, T(p, '#1E1E1E'), k, 12, 0.6)
      cc.save()
      rr(cc, 0, 0, W, H, 12)
      cc.clip()
      cc.fillStyle = T(p, '#323233')
      cc.fillRect(0, 0, W, 40)
        ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => {
          cc.fillStyle = T(p, col)
          cc.beginPath()
          cc.arc(26 + i * 26, 20, 8, 0, Math.PI * 2)
          cc.fill()
        })
      line1(cc, `project — ${files[0]}`, W / 2, 28, fontOf(20, 400, F.sans), '#CCCCCC', 'center')
      cc.fillStyle = T(p, '#252526')
      cc.fillRect(0, 40, W, 48)
      files.forEach((f, i) => {
        cc.fillStyle = i === 0 ? T(p, '#1E1E1E') : T(p, '#2D2D2D')
        cc.fillRect(60 + i * 200, 40, 198, 48)
        cc.fillStyle = T(p, ['#3178C6', '#F7C843', '#519ABA'][i])
        cc.fillRect(78 + i * 200, 58, 12, 12)
        line1(cc, f, 100 + i * 200, 72, fontOf(20, 400, F.sans), i === 0 ? '#FFFFFF' : '#969696')
      })
      cc.fillStyle = T(p, '#333333')
      cc.fillRect(0, 40, 60, H)
        ;['files', 'search', 'git-branch', 'bug', 'settings'].forEach((name, i) => icon(cc, name === 'files' ? 'file-text' : name, 30, 130 + i * 70, 30, i === 0 ? '#FFFFFF' : '#858585'))
      // 当前行高亮
      cc.fillStyle = 'rgba(255,255,255,0.05)'
      cc.fillRect(60, top + focusLine * lh, W - 60, lh)
      if (word) markUnder(cc, plan, word, p.accent, true, p.i, phase)
      cc.font = font
      cc.textBaseline = 'alphabetic'
      lines.forEach((l, i) => {
        if (l.y < (view.rows ?? view).y0 - lh || l.y - lh > (view.rows ?? view).y1) return
        cc.textAlign = 'right'
        cc.fillStyle = i === focusLine ? '#C6C6C6' : '#858585'
        cc.fillText(String(i + 1), 118, l.y)
        cc.textAlign = 'left'
        for (const r of l.runs) {
          cc.fillStyle = r.color
          pageText(cc, r.t, r.x, l.y)
        }
      })
      if (word) {
        cc.fillStyle = '#AEAFAD'
        cc.fillRect(word.x + word.w + 2, word.base - em * 0.95, 3, em * 1.15)
        markOver(cc, plan, word, p.accent, true, p.i, phase)
      }
      // 小地图
      lines.forEach((l, i) => {
        let x = W - 110
        for (const r of l.runs) {
          const wpx = Array.from(r.t).length * 1.6
          if (r.t.trim()) {
            cc.fillStyle = alphaOf(r.color, 0.6)
            cc.fillRect(x, 110 + i * 5, wpx, 3)
          }
          x += wpx
        }
      })
      cc.fillStyle = T(p, '#007ACC')
      cc.fillRect(0, H - 34, W, 34)
      line1(cc, `main   Ln ${focusLine + 1}, Col ${1 + Math.round(((word?.x ?? x0) - x0) / (em * 0.6))}   UTF-8   TypeScript`, 80, H - 10, fontOf(19, 400, F.sans), '#FFFFFF')
      cc.restore()
    }
  }
}

// ── 电子书 ──────────────────────────────────────────────────────────

export function ereaderPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const W = 1000
  const H = 1500
  const dark = R() < 0.55
  const bg = T(p, dark ? '#1B1B1D' : '#F3E8CF')
  const ink = T(p, dark ? '#C9C9C9' : '#4E3D2B')
  const sub = T(p, dark ? '#77777B' : '#9A8466')
  const plan = markPlan(p, 'underline', dark)
  const em = 36
  const font = fontOf(em, 400, F.serif)
  const paras: Para[] = []
  const focusAt = 1 + Math.floor(R() * 2)
  for (let i = 0; i < 6; i += 1) paras.push(i === focusAt ? focusPara(p, R, 0.5, 1) : { text: pool.para(R, 2 + Math.floor(R() * 2)) })
  // 版心左右各留 110：关键词在行首时画面左边还有一截页边，不会露到屏幕外面
  const MX = 110
  const raw = flow(c, p.word, paras, { font, em, x: MX, y: 128, w: W - MX * 2, lh: 68, indent: 2, justify: true })
  const body: Flow = { ...raw, lines: raw.lines.filter((l) => l.y < H - 150), focus: raw.focus && raw.focus.base < H - 150 ? raw.focus : null }
  const seed = seedOf(p)
  const chapter = 3 + Math.floor(R() * 20)
  const pct = 10 + Math.floor(R() * 80)
  const head = pool.headlineOther(R)
  return {
    kind: 'ereader',
    word: body.focus,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: bg,
    dark,
    draw(cc, view, k, phase) {
      if (!opened(view, W, H)) sheetShadow(cc, 0, 0, W, H, bg, k, 26, 0.6)
      line1(cc, head, W / 2, 80, fontOf(24, 400, F.serif), sub, 'center')
      if (body.focus) markUnder(cc, plan, body.focus, p.accent, dark, seed, phase)
      drawFlow(cc, body, ink, view, plan.hot)
      if (body.focus) markOver(cc, plan, body.focus, p.accent, dark, seed, phase)
      hair(cc, MX, H - 86, W - MX, H - 86, alphaOf(sub, 0.4), k, 3)
      hair(cc, MX, H - 86, MX + (W - MX * 2) * (pct / 100), H - 86, sub, k, 3)
      line1(cc, `第 ${chapter} 章`, MX, H - 40, fontOf(22, 400, F.sans), sub)
      line1(cc, `${pct}%`, W - MX, H - 40, fontOf(22, 400, F.sans), sub, 'right')
    }
  }
}
