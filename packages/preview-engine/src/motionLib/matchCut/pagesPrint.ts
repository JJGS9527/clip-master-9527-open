/**
 * 纸质页面：书页、教材、词典、报纸、杂志、论文（PDF 阅读器）、手写笔记。
 * 每个函数按页面随机数排一页，返回关键词的位置和画这一页的函数（只画落在取景里的行）。
 */
import { DICT, MAGAZINES, MASTHEADS } from './corpus'
import {
  alphaOf,
  darker,
  drawFlow,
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
  type View,
  type WordBox
} from './layout'
import { T, cnNum, fams, fibers, hair, markOver, markPlan, markUnder, photo, roomFor, sheetShadow, type PageIn, type PageModel } from './pageKit'
import { pick, shuffle, type Rand } from './pool'

type Block = { f: Flow; color: string; hot?: string }

/** 一段正文里嵌一句带关键词的话：前面可能有一句、后面跟一两句 */
export function focusPara(p: PageIn, R: Rand, before = 0.65, after = 1): Para {
  const st = p.pool.statement(R)
  const pre = R() < before ? p.pool.filler(R) : ''
  let text = pre + st
  for (let i = 0; i < after; i += 1) text += p.pool.filler(R)
  return { text, at: pre.length + st.indexOf(p.word) }
}

/** 单行标题放进 maxW：放不下按比例缩字号（关键词仍按缩完的字号对齐） */
export function fitLine(
  p: PageIn,
  text: string,
  x: number,
  y: number,
  family: string,
  weight: number,
  em: number,
  maxW: number,
  align: 'left' | 'center' = 'left'
): { runs: Run[]; focus: WordBox; w: number; font: string; em: number } {
  let size = em
  let font = fontOf(size, weight, family)
  const at = Math.max(0, text.indexOf(p.word))
  let lw = lineWithWord(p.c, p.word, text, at, x, y, font, size, align)
  if (lw.w > maxW) {
    size = Math.max(em * 0.45, (size * maxW) / lw.w)
    font = fontOf(size, weight, family)
    lw = lineWithWord(p.c, p.word, text, at, x, y, font, size, align)
  }
  return { ...lw, font, em: size }
}

const seedOf = (p: PageIn): number => p.i * 7.31 + 1.7

function drawBlocks(c: C, blocks: Block[], view: View): void {
  for (const b of blocks) drawFlow(c, b.f, b.color, view, b.hot)
}

/** 页面底边以下的行不要；关键词那一行被切掉了就当这一段没有关键词（页面会被换掉） */
function cutBelow(f: Flow, limit: number): Flow {
  return { ...f, lines: f.lines.filter((l) => l.y <= limit), focus: f.focus && f.focus.base <= limit ? f.focus : null }
}

// ── 书页 ────────────────────────────────────────────────────────────

export function bookPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const style = pick(R, ['novel', 'novel', 'essay', 'old', 'modern'] as const)
  const W = 1000
  const H = 1440
  const paper = T(p, style === 'old' ? pick(R, ['#E8D7B2', '#E3CFA4']) : pick(R, ['#F4EEDF', '#F7F3EA', '#F2EADA', '#FAF7F0']))
  const ink = T(p, style === 'old' ? '#3A2E21' : pick(R, ['#23201C', '#1D1D1D', '#2B2520']))
  const family = style === 'modern' ? F.sans : style === 'old' ? pick(R, [F.serif, F.kai]) : pick(R, [F.serif, F.serif, F.kai])
  const em = 29 + Math.floor(R() * 6)
  const lh = em * (1.66 + R() * 0.24)
  const mx = 96 + Math.floor(R() * 34)
  const recto = R() < 0.5
  const font = fontOf(em, 400, family)
  const chapter = 1 + Math.floor(R() * 12)
  const opening = R() < 0.2
  const plan = markPlan(p, 'marker', false)
  let top = 170
  let title: { runs: Run[]; y: number; font: string } | null = null
  let word: WordBox | null = null
  if (opening) {
    const t = fitLine(p, pool.headline(R), W / 2, 430, family, 600, em * 1.9, W - mx * 2, 'center')
    title = { runs: t.runs, y: 430, font: t.font }
    word = t.focus
    top = 560
  }
  const paras: Para[] = []
  const focusAt = opening ? -1 : 1 + Math.floor(R() * 3)
  for (let k = 0; k < 9; k += 1) paras.push(k === focusAt ? focusPara(p, R, 0.65, 1 + Math.floor(R() * 2)) : { text: pool.para(R, 2 + Math.floor(R() * 3)) })
  const body = cutBelow(flow(c, p.word, paras, { font, em, x: mx, y: top, w: W - mx * 2, lh, indent: 2, justify: true }), H - 150)
  word = word ?? body.focus
  const runHead = recto ? pool.headlineOther(R) : `第${cnNum(chapter)}章`
  const headFont = fontOf(em * 0.6, 400, family)
  const folio = 12 + Math.floor(R() * 260)
  const seed = seedOf(p)
  return {
    kind: 'book',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: darker(paper, 0.08),
    dark: false,
    draw(cc, view, k, phase) {
      sheetShadow(cc, 0, 0, W, H, paper, k)
      // 订口那一侧暗下去（纸往书脊弯），整页右下略暗
      const gx0 = recto ? 0 : W
      const g = cc.createLinearGradient(gx0, 0, recto ? 110 : W - 110, 0)
      g.addColorStop(0, T(p, 'rgba(70,45,20,0.24)'))
      g.addColorStop(1, T(p, 'rgba(70,45,20,0)'))
      cc.fillStyle = g
      cc.fillRect(recto ? 0 : W - 110, 0, 110, H)
      const g2 = cc.createLinearGradient(0, 0, W * 0.4, H)
      g2.addColorStop(0, 'rgba(255,255,255,0.05)')
      g2.addColorStop(1, 'rgba(0,0,0,0.06)')
      cc.fillStyle = g2
      cc.fillRect(0, 0, W, H)
      fibers(cc, 0, 0, W, H, seed, alphaOf(ink, 0.05))
      if (style === 'old') {
        // 旧书的霉斑：边缘发虚的淡褐色小点
        for (let i = 0; i < 9; i += 1) {
          const fx = W * ((Math.sin(seed + i * 3.1) + 1) / 2)
          const fy = H * ((Math.sin(seed * 2 + i * 5.7) + 1) / 2)
          const r = 6 + (i % 4) * 6
          const spot = cc.createRadialGradient(fx, fy, 0, fx, fy, r)
          spot.addColorStop(0, T(p, 'rgba(130,85,35,0.07)'))
          spot.addColorStop(1, T(p, 'rgba(130,85,35,0)'))
          cc.fillStyle = spot
          cc.fillRect(fx - r, fy - r, r * 2, r * 2)
        }
      }
      if (style === 'modern') {
        line1(cc, runHead, recto ? W - mx : mx, 104, headFont, alphaOf(ink, 0.6), recto ? 'right' : 'left')
        hair(cc, mx, 122, W - mx, 122, alphaOf(ink, 0.3), k)
      } else line1(cc, runHead, W / 2, 104, headFont, alphaOf(ink, 0.55), 'center', em * 0.16)
      if (title) {
        line1(cc, `第${cnNum(chapter)}章`, W / 2, 330, fontOf(em * 1.05, 400, family), alphaOf(ink, 0.7), 'center', em * 0.3)
        if (word) markUnder(cc, plan, word, p.accent, false, seed, phase)
        drawRuns(cc, title.runs, title.y, title.font, ink, plan.hot)
        if (word) markOver(cc, plan, word, p.accent, false, seed, phase)
        hair(cc, W / 2 - 40, 492, W / 2 + 40, 492, alphaOf(ink, 0.5), k, 2)
        drawFlow(cc, body, ink, view)
      } else {
        if (word) markUnder(cc, plan, word, p.accent, false, seed, phase)
        drawFlow(cc, body, ink, view, plan.hot)
        if (word) markOver(cc, plan, word, p.accent, false, seed, phase)
      }
      line1(cc, String(folio), W / 2, H - 78, fontOf(em * 0.66, 400, family), alphaOf(ink, 0.6), 'center')
    }
  }
}

// ── 教材 ────────────────────────────────────────────────────────────

export function textbookPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const W = 1100
  const H = 1500
  const theme = T(p, pick(R, ['#1F6FB2', '#D9480F', '#2B8A3E', '#5F3DC4', '#0B7285']))
  const paper = T(p, pick(R, ['#FFFFFF', '#FCFBF7']))
  const ink = T(p, '#1F2328')
  const em = 30
  const family = pick(R, [F.serif, F.sans])
  const font = fontOf(em, 400, family)
  const role = pick(R, ['head', 'box', 'body', 'body'] as const)
  const plan = markPlan(p, 'underline', false)
  const chapter = 1 + Math.floor(R() * 9)
  const section = `${chapter}.${1 + Math.floor(R() * 5)}`
  const M = 96
  const headY = 196
  const headText = role === 'head' ? pool.section(R) : pool.headlineOther(R)
  const head = role === 'head' ? fitLine(p, headText, M + 92, headY, F.sans, 600, 44, W - M * 2 - 92) : null
  const headFont = fontOf(44, 600, F.sans)
  const blocks: Block[] = []
  const body1 = flow(c, p.word, [role === 'body' ? focusPara(p, R, 0.5, 2) : { text: pool.para(R, 3) }, { text: pool.para(R, 2) }], {
    font,
    em,
    x: M,
    y: headY + 52,
    w: W - M * 2,
    lh: em * 1.82,
    indent: 2,
    justify: true
  })
  blocks.push({ f: body1, color: ink, hot: plan.hot })
  // 知识点框
  const boxY = body1.bottom + 26
  const boxFont = fontOf(29, 400, F.sans)
  const boxText = role === 'box' ? focusPara(p, R, 0.3, 1) : { text: pool.para(R, 2) }
  const inBox = flow(c, p.word, [boxText], { font: boxFont, em: 29, x: M + 40, y: boxY + 70, w: W - M * 2 - 70, lh: 50, justify: true })
  const boxH = inBox.bottom - boxY + 26
  blocks.push({ f: inBox, color: ink, hot: plan.hot })
  // 插图
  const figY = boxY + boxH + 36
  const figH = 300
  const capY = figY + figH + 44
  const capFont = fontOf(24, 400, F.sans)
  const caption = `图 ${chapter}-${1 + Math.floor(R() * 6)}　${pool.short(R, 16)}`
  const body2 = cutBelow(flow(c, p.word, [{ text: pool.para(R, 3) }], { font, em, x: M, y: capY + 30, w: W - M * 2, lh: em * 1.82, indent: 2, justify: true }), H - 120)
  blocks.push({ f: body2, color: ink })
  const word = head?.focus ?? body1.focus ?? inBox.focus
  const seed = seedOf(p)
  const runHead = `第${chapter}章　${pool.headlineOther(R)}`
  return {
    kind: 'textbook',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: darker(paper, 0.07),
    dark: false,
    draw(cc, view, k, phase) {
      sheetShadow(cc, 0, 0, W, H, paper, k)
      cc.fillStyle = theme
      cc.fillRect(0, 0, W, 14)
      line1(cc, runHead, M, 66, fontOf(22, 400, F.sans), alphaOf(ink, 0.6))
      hair(cc, M, 84, W - M, 84, alphaOf(theme, 0.6), k, 2)
      // 小节标题：编号色块 + 标题
      cc.fillStyle = theme
      cc.fillRect(M, headY - 46, 76, 60)
      line1(cc, section, M + 38, headY - 4, fontOf(30, 700, F.num), '#FFFFFF', 'center')
      if (head) {
        if (word) markUnder(cc, plan, word, p.accent, false, seed, phase)
        drawRuns(cc, head.runs, headY, head.font, ink, plan.hot)
        if (word) markOver(cc, plan, word, p.accent, false, seed, phase)
      } else line1(cc, headText, M + 92, headY, headFont, ink)
      cc.fillStyle = alphaOf(theme, 0.08)
      cc.fillRect(M, boxY, W - M * 2, boxH)
      cc.fillStyle = theme
      cc.fillRect(M, boxY, 8, boxH)
      line1(cc, '【知识点】', M + 40, boxY + 50, fontOf(28, 700, F.sans), theme)
      if (!head && word) markUnder(cc, plan, word, p.accent, false, seed, phase)
      drawBlocks(cc, blocks, view)
      if (!head && word) markOver(cc, plan, word, p.accent, false, seed, phase)
      cc.fillStyle = T(p, '#EEF1F4')
      cc.fillRect(W / 2 - 330, figY, 660, figH)
      photo(cc, p, W / 2 - 310, figY + 20, 620, figH - 40, mulberry(seed))
      line1(cc, caption, W / 2, capY, capFont, alphaOf(ink, 0.7), 'center')
      line1(cc, String(20 + chapter * 14), W - M, H - 60, fontOf(24, 700, F.num), theme, 'right')
    }
  }
}

/** 画的时候要用的随机数（和排版那份分开，重画几次都一样） */
function mulberry(seed: number): Rand {
  let a = Math.floor(seed * 1000) | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── 词典 ────────────────────────────────────────────────────────────

export function dictionaryPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const W = 1240
  const H = 1640
  const M = 72
  const gap = 56
  const colW = (W - M * 2 - gap) / 2
  const paper = T(p, pick(R, ['#F7F2E6', '#F4EFE2', '#FAF6EC']))
  const ink = T(p, '#1E1B16')
  const red = T(p, '#A61E22')
  const headRole = R() < 0.48
  const plan = markPlan(p, headRole ? 'none' : 'underline', false)
  const defFont = fontOf(28, 400, F.serif)
  const exFont = fontOf(27, 400, F.kai)
  const hwFont = fontOf(40, 700, F.sans)
  // 拼音的三声（ǎ ǐ ǒ ǔ）在拉丁扩展 B 区，Georgia 没有，会混进中文字体的全角字母：用字库全的西文字体打头
  const pyFont = fontOf(25, 400, `"Times New Roman", "Segoe UI", ${F.serif}`, true)
  type Entry = { hw: string; py: string; pos: string; def: string; ex: string; focus?: 'head' | 'ex' }
  const neighbors = shuffle(R, DICT.filter((d) => d[0] !== p.word))
  const colPick = R() < 0.5 ? 0 : 1
  // 大号词头靠左栏贴着页边：画面左边会露出纸外面，左栏放不下就放右栏
  const headW = textW(c, fontOf(56, 700, F.sans), p.word)
  const focusCol = headRole && !roomFor(p, 56, W, H, M + headW / 2, H / 2) ? 1 : colPick
  const cols: Entry[][] = [[], []]
  let ni = 0
  for (let col = 0; col < 2; col += 1) {
    for (let k = 0; k < 6; k += 1) {
      const n = neighbors[ni % neighbors.length]
      ni += 1
      if (col === focusCol && k === 2) {
        if (headRole) {
          const ex = pool.statement(R).split(p.word).join('～')
          cols[col].push({ hw: p.word, py: p.extra.pinyin, pos: '', def: pool.definition(R), ex, focus: 'head' })
        } else cols[col].push({ hw: n[0], py: n[1], pos: n[2], def: n[3], ex: pool.statement(R), focus: 'ex' })
      } else cols[col].push({ hw: n[0], py: n[1], pos: n[2], def: n[3], ex: pool.filler(R) })
    }
  }
  type Placed = { hw: { runs: Run[]; y: number; font: string }; py?: { s: string; x: number; y: number }; blocks: Block[] }
  const placed: Placed[] = []
  let word: WordBox | null = null
  for (let col = 0; col < 2; col += 1) {
    const x = M + col * (colW + gap)
    let y = 190
    for (const e of cols[col]) {
      if (y > H - 200) break
      const big = e.focus === 'head'
      const hwEm = big ? 56 : 40
      const font = big ? fontOf(hwEm, 700, F.sans) : hwFont
      const base = y + hwEm * 0.9
      const hw = big ? lineWithWord(c, p.word, e.hw, 0, x, base, font, hwEm) : { runs: [{ t: e.hw, x, hot: false }], w: textW(c, font, e.hw), focus: null }
      if (big && hw.focus) word = hw.focus
      const pyX = x + hw.w + 16
      const item: Placed = { hw: { runs: hw.runs, y: base, font }, blocks: [] }
      if (e.py) item.py = { s: e.py, x: pyX, y: base }
      const defText = `${e.pos ? `〔${e.pos}〕` : ''}${e.def}`
      const def = flow(c, p.word, [{ text: defText }], { font: defFont, em: 28, x, y: base + 16, w: colW, lh: 46 })
      const exPara: Para = e.focus === 'ex' ? { text: `▷ ${e.ex}`, at: 2 + e.ex.indexOf(p.word) } : { text: `▷ ${e.ex}` }
      const ex = flow(c, p.word, [exPara], { font: exFont, em: 27, x, y: def.bottom + 4, w: colW, lh: 44 })
      if (e.focus === 'ex' && ex.focus) word = ex.focus
      item.blocks.push({ f: def, color: ink }, { f: ex, color: alphaOf(ink, 0.78), hot: e.focus === 'ex' ? plan.hot : undefined })
      placed.push(item)
      y = ex.bottom + 30
    }
  }
  const seed = seedOf(p)
  const guide = `${cols[0][0]?.hw ?? ''} — ${cols[1][cols[1].length - 1]?.hw ?? ''}`
  return {
    kind: 'dictionary',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: darker(paper, 0.08),
    dark: false,
    draw(cc, view, k, phase) {
      sheetShadow(cc, 0, 0, W, H, paper, k)
      fibers(cc, 0, 0, W, H, seed, alphaOf(ink, 0.04))
      line1(cc, guide, M, 100, fontOf(30, 700, F.sans), ink)
      line1(cc, String(300 + Math.floor(seed * 37) % 600), W - M, 100, fontOf(28, 400, F.num), ink, 'right')
      hair(cc, M, 124, W - M, 124, ink, k, 3)
      hair(cc, M + colW + gap / 2, 150, M + colW + gap / 2, H - 120, alphaOf(ink, 0.3), k)
      if (word) markUnder(cc, plan, word, p.accent, false, seed, phase)
      for (const item of placed) {
        if (item.hw.y < (view.rows ?? view).y0 - 80 || item.hw.y - 200 > (view.rows ?? view).y1) {
          drawBlocks(cc, item.blocks, view)
          continue
        }
        // 词头一律黑；聚焦的那个词头没有别的标记时用词典的朱红印（不然旁边的词头反倒比它抢眼）
        const isFocus = item.hw.runs.some((r) => r.hot)
        drawRuns(cc, item.hw.runs, item.hw.y, item.hw.font, isFocus ? (plan.style === 'none' ? red : (plan.hot ?? ink)) : ink)
        if (item.py) line1(cc, item.py.s, item.py.x, item.py.y, pyFont, alphaOf(ink, 0.7))
        drawBlocks(cc, item.blocks, view)
      }
      if (word) markOver(cc, plan, word, p.accent, false, seed, phase)
    }
  }
}

// ── 报纸 ────────────────────────────────────────────────────────────

export function newspaperPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const W = 1720
  const H = 2280
  const M = 64
  const gap = 30
  const cols = 5
  const colW = (W - M * 2 - gap * (cols - 1)) / cols
  const paper = T(p, pick(R, ['#EAE6DC', '#E6E1D3', '#EEEAE1']))
  const ink = T(p, '#1C1B19')
  const em = 25
  const lh = 38
  const bodyFont = fontOf(em, 400, F.serif)
  const headRole = R() < 0.45
  const plan = markPlan(p, 'box', false)
  const mast = pick(R, MASTHEADS)
  const hEm = 76
  // 头条三栏宽、配图两栏宽。关键词在头条大标题里时镜头推得少、画面露出的报纸多：
  // 头条放到右边三栏，标题左边还是报纸（放在最左栏，画面左边就露到纸外面去了）
  const lead = headRole ? 2 : 0
  const leadX = M + lead * (colW + gap)
  const leadW = colW * 3 + gap * 2
  const inLead = (col: number): boolean => col >= lead && col < lead + 3
  const photoX = M + (headRole ? 0 : 3) * (colW + gap)
  // 报头下面一条导读：头条标题离纸的上边远一点（竖屏画面高，标题上面也得是报纸）
  const top = 470
  const teasers = [pool.headlineOther(R), pool.headlineOther(R), pool.headlineOther(R)]
  const headline = headRole ? pool.headline(R) : pool.headlineOther(R)
  const hf = flow(c, p.word, [{ text: headline, at: headRole ? headline.indexOf(p.word) : undefined }], {
    font: fontOf(hEm, 800, F.sans),
    em: hEm,
    x: leadX,
    y: top,
    w: leadW,
    lh: hEm * 1.2,
    maxLines: 2,
    balance: true
  })
  const sub = flow(c, p.word, [{ text: pool.filler(R) }], { font: fontOf(34, 400, F.serif), em: 34, x: leadX, y: hf.bottom + 8, w: leadW, lh: 48, maxLines: 2 })
  const bodyTop = sub.bottom + 26
  const photoY = top
  const photoH = 430
  const blocks: Block[] = [
    { f: hf, color: ink, hot: headRole ? plan.hot : undefined },
    { f: sub, color: alphaOf(ink, 0.82) }
  ]
  const focusCol = headRole ? -1 : 1 + Math.floor(R() * 2)
  const subheads: Array<{ s: string; x: number; y: number }> = []
  const subFont = fontOf(31, 700, F.sans)
  for (let col = 0; col < cols; col += 1) {
    const x = M + col * (colW + gap)
    let y = inLead(col) ? bodyTop : photoY + photoH + 70
    let k = 0
    while (y < H - 140 && k < 8) {
      if (k > 0 && R() < 0.22) {
        subheads.push({ s: pool.short(R, 9), x, y: y + 40 })
        y += 64
      }
      const para = col === focusCol && k === 1 ? focusPara(p, R, 0.4, 1) : { text: pool.para(R, 2 + Math.floor(R() * 2)) }
      const f = cutBelow(flow(c, p.word, [para], { font: bodyFont, em, x, y, w: colW, lh, indent: 2, justify: true }), H - 120)
      blocks.push({ f, color: ink, hot: col === focusCol ? plan.hot : undefined })
      y = f.bottom + 6
      k += 1
    }
  }
  const focus = blocks.map((b) => b.f.focus).find((f): f is WordBox => Boolean(f)) ?? null
  const seed = seedOf(p)
  const date = `2026年${1 + Math.floor(R() * 12)}月${1 + Math.floor(R() * 28)}日　星期${pick(R, ['一', '二', '三', '四', '五', '六', '日'])}　第 ${String(2 + Math.floor(R() * 20)).padStart(2, '0')} 版`
  return {
    kind: 'newspaper',
    word: focus,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: darker(paper, 0.08),
    dark: false,
    draw(cc, view, k, phase) {
      sheetShadow(cc, 0, 0, W, H, paper, k, 0, 0.5)
      fibers(cc, 0, 0, W, H, seed, T(p, 'rgba(60,50,40,0.05)'), 70)
      line1(cc, mast, W / 2, 210, fontOf(150, 900, F.serif), ink, 'center', 10)
      hair(cc, M, 262, W - M, 262, ink, k, 5)
      line1(cc, date, M, 298, fontOf(24, 400, F.sans), ink)
      line1(cc, '要闻', W - M, 298, fontOf(24, 700, F.sans), ink, 'right')
      hair(cc, M, 316, W - M, 316, ink, k, 2)
      // 导读条
      line1(cc, '今日导读', M, 392, fontOf(30, 800, F.sans), ink)
      const tw = (W - M * 2 - 190) / 3
      teasers.forEach((s, j) => {
        const x = M + 190 + j * tw
        line1(cc, s.length > 13 ? `${s.slice(0, 12)}…` : s, x, 378, fontOf(26, 700, F.serif), ink)
        line1(cc, `详见第 ${String(3 + j * 4).padStart(2, '0')} 版`, x, 414, fontOf(20, 400, F.sans), alphaOf(ink, 0.7))
        if (j > 0) hair(cc, x - 18, 352, x - 18, 424, alphaOf(ink, 0.35), k)
      })
      hair(cc, M, 444, W - M, 444, ink, k, 2)
      const pw = colW * 2 + gap
      photo(cc, p, photoX, photoY, pw, photoH, mulberry(seed))
      line1(cc, pool.short(mulberry(seed + 1), 16), photoX, photoY + photoH + 36, fontOf(22, 400, F.sans), alphaOf(ink, 0.75))
      for (let col = 1; col < cols; col += 1) {
        const x = M + col * (colW + gap) - gap / 2
        hair(cc, x, inLead(col) && inLead(col - 1) ? bodyTop : photoY + photoH + 60, x, H - 120, alphaOf(ink, 0.35), k)
      }
      for (const s of subheads) line1(cc, s.s, s.x, s.y, subFont, ink)
      if (focus) markUnder(cc, plan, focus, p.accent, false, seed, phase)
      drawBlocks(cc, blocks, view)
      if (focus) markOver(cc, plan, focus, p.accent, false, seed, phase)
      hair(cc, M, H - 90, W - M, H - 90, ink, k, 2)
    }
  }
}

// ── 杂志 ────────────────────────────────────────────────────────────

export function magazinePage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const W = 1240
  const H = 1640
  const M = 84
  const paper = T(p, pick(R, ['#FBFAF7', '#FFFFFF', '#F6F3EE']))
  const ink = T(p, '#141414')
  const accent = T(p, pick(R, ['#D7263D', '#1B4965', '#F46036', '#2E294E', '#00897B']))
  const hEm = 104
  // 关键词在大标题里时镜头几乎不推（字本来就大），整页都露出来还不够画面宽 / 高：这时只在引语和正文里找它
  const headOk = roomFor(p, hEm, W, H, null, 206)
  const role = pick(R, headOk ? (['head', 'head', 'quote', 'body'] as const) : (['quote', 'body', 'body'] as const))
  const plan = markPlan(p, 'ink', false)
  const mag = pick(R, MAGAZINES)
  const headline = role === 'head' ? pool.headline(R) : pool.headlineOther(R)
  const hf = flow(c, p.word, [{ text: headline, at: role === 'head' ? headline.indexOf(p.word) : undefined }], {
    font: fontOf(hEm, 800, F.sans),
    em: hEm,
    x: M,
    y: 150,
    w: W - M * 2,
    lh: hEm * 1.12,
    maxLines: 2,
    balance: true
  })
  const deck = flow(c, p.word, [{ text: pool.filler(R) }], { font: fontOf(34, 400, F.sans), em: 34, x: M, y: hf.bottom + 14, w: W - M * 2, lh: 50, maxLines: 2 })
  const byY = deck.bottom + 40
  const photoY = byY + 30
  const photoH = 440
  const colW = (W - M * 2 - 50) / 2
  const em = 27
  const font = fontOf(em, 400, F.sans)
  const bodyTop = photoY + photoH + 46
  const col1 = cutBelow(
    flow(c, p.word, [role === 'body' ? focusPara(p, R, 0.5, 2) : { text: pool.para(R, 3) }, { text: pool.para(R, 3) }, { text: pool.para(R, 3) }], {
      font,
      em,
      x: M,
      y: bodyTop,
      w: colW,
      lh: 46,
      indent: 2,
      justify: true,
      gap: 10
    }),
    H - 110
  )
  // 第二栏：引语（大号衬线、强调色引号）+ 正文
  const qx = M + colW + 50
  const quoteText = role === 'quote' ? pool.quote(R) : pool.short(R, 18)
  const quote = flow(c, p.word, [{ text: quoteText, at: role === 'quote' ? quoteText.indexOf(p.word) : undefined }], {
    font: fontOf(46, 500, F.serif),
    em: 46,
    x: qx,
    y: bodyTop + 70,
    w: colW,
    lh: 66,
    maxLines: 3,
    balance: true
  })
  const col2 = cutBelow(flow(c, p.word, [{ text: pool.para(R, 3) }, { text: pool.para(R, 3) }], { font, em, x: qx, y: quote.bottom + 40, w: colW, lh: 46, indent: 2, justify: true, gap: 10 }), H - 110)
  const word = hf.focus ?? quote.focus ?? col1.focus
  const seed = seedOf(p)
  const blocks: Block[] = [
    { f: hf, color: accent, hot: role === 'head' ? plan.hot ?? accent : undefined },
    { f: deck, color: alphaOf(ink, 0.65) },
    { f: col1, color: ink, hot: role === 'body' ? plan.hot : undefined },
    { f: quote, color: ink, hot: role === 'quote' ? plan.hot ?? accent : undefined },
    { f: col2, color: ink }
  ]
  // 标题本身就是强调色时，「变色」换成墨色才看得出来
  if (role === 'head' && plan.style === 'ink') blocks[0].hot = ink
  const byline = `文 / ${pool.name(R)}　摄影 / ${pool.name(R)}`
  return {
    kind: 'magazine',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: darker(paper, 0.07),
    dark: false,
    draw(cc, view, k, phase) {
      sheetShadow(cc, 0, 0, W, H, paper, k)
      line1(cc, mag, M, 96, fontOf(30, 700, F.en), ink, 'left', 6)
      line1(cc, `${2026} / ${String(1 + (Math.floor(seed * 13) % 12)).padStart(2, '0')}`, W - M, 96, fontOf(24, 400, F.num), alphaOf(ink, 0.6), 'right')
      hair(cc, M, 116, W - M, 116, ink, k, 2)
      line1(cc, byline, M, byY, fontOf(22, 400, F.sans), alphaOf(ink, 0.6))
      photo(cc, p, M, photoY, W - M * 2, photoH, mulberry(seed))
      line1(cc, '“', qx - 8, bodyTop + 96, fontOf(140, 400, F.serif), accent)
      if (word) markUnder(cc, plan, word, p.accent, false, seed, phase)
      drawBlocks(cc, blocks, view)
      if (word) markOver(cc, plan, word, p.accent, false, seed, phase)
      line1(cc, String(30 + (Math.floor(seed * 7) % 90)), M, H - 56, fontOf(22, 700, F.num), ink)
    }
  }
}

// ── 论文（PDF 阅读器里） ────────────────────────────────────────────

export function paperPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const W = 1240
  const H = 1754
  const ink = T(p, '#111111')
  const role = pick(R, ['title', 'kw', 'kw', 'body', 'body'] as const)
  const plan = markPlan(p, 'pdf', false)
  const M = 120
  const titleText = role === 'title' ? pool.paperTitle(R) : pool.headlineOther(R)
  const title = flow(c, p.word, [{ text: titleText, at: role === 'title' ? titleText.indexOf(p.word) : undefined }], {
    font: fontOf(48, 700, F.serif),
    em: 48,
    x: M,
    y: 130,
    w: W - M * 2,
    lh: 68,
    maxLines: 2,
    align: 'center',
    balance: true
  })
  const authorsY = title.bottom + 46
  const abs = flow(c, p.word, [{ text: `摘　要：${pool.para(R, 3)}` }], { font: fontOf(24, 400, F.serif), em: 24, x: M, y: authorsY + 70, w: W - M * 2, lh: 40, justify: true })
  const kwY = abs.bottom + 34
  const kwFont = fontOf(24, 400, F.serif)
  const kwText = role === 'kw' ? `关键词：${p.word}；方法；实践；案例研究` : `关键词：${pool.short(R, 6)}；方法；实践；案例研究`
  const kw = role === 'kw' ? lineWithWord(c, p.word, kwText, 4, M, kwY, kwFont, 24) : null
  const colTop = kwY + 90
  const colW = (W - M * 2 - 50) / 2
  const em = 23
  const font = fontOf(em, 400, F.serif)
  const blocks: Block[] = [{ f: title, color: ink, hot: role === 'title' ? plan.hot : undefined }, { f: abs, color: ink }]
  const heads: Array<{ s: string; x: number; y: number }> = []
  for (let col = 0; col < 2; col += 1) {
    const x = M + col * (colW + 50)
    let y = colTop
    let n = col * 2 + 1
    while (y < H - 160) {
      heads.push({ s: `${n}　${pool.short(R, 8)}`, x, y: y + 30 })
      y += 52
      const para = role === 'body' && col === 0 && n === 1 ? focusPara(p, R, 0.5, 2) : { text: pool.para(R, 3) }
      const f = cutBelow(flow(c, p.word, [para, { text: pool.para(R, 2) }], { font, em, x, y, w: colW, lh: 38, indent: 2, justify: true, gap: 6 }), H - 130)
      blocks.push({ f, color: ink, hot: role === 'body' ? plan.hot : undefined })
      y = f.bottom + 20
      n += 1
    }
  }
  const word = kw?.focus ?? title.focus ?? blocks.map((b) => b.f.focus).find((f): f is WordBox => Boolean(f)) ?? null
  const seed = seedOf(p)
  return {
    kind: 'paper',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    // 阅读器的灰底（PDF 阅读器本来就是这样）：挑页时已经让画面落在纸上，几乎露不出来
    under: T(p, '#525659'),
    dark: false,
    draw(cc, view, k, phase) {
      // 阅读器工具栏（页面上方）
      cc.fillStyle = T(p, '#323639')
      cc.fillRect(-900, -150, W + 1800, 84)
      line1(cc, '3 / 12', W / 2, -96, fontOf(26, 400, F.sans), '#E8EAED', 'center')
      line1(cc, '125%', W / 2 + 200, -96, fontOf(26, 400, F.sans), '#E8EAED', 'center')
      sheetShadow(cc, 0, 0, W, H, '#FFFFFF', k, 0, 0.55)
      line1(cc, `第 ${10 + (Math.floor(seed) % 30)} 卷 第 ${1 + (Math.floor(seed * 3) % 12)} 期`, M, 74, fontOf(20, 400, F.serif), alphaOf(ink, 0.6))
      hair(cc, M, 90, W - M, 90, alphaOf(ink, 0.5), k)
      line1(cc, '张明¹，李华²，王芳¹', W / 2, authorsY, fontOf(28, 400, F.kai), ink, 'center')
      line1(cc, '（1. 某某大学 传媒学院，北京 100000；2. 某某研究院，上海 200000）', W / 2, authorsY + 38, fontOf(20, 400, F.serif), alphaOf(ink, 0.7), 'center')
      if (word) markUnder(cc, plan, word, p.accent, false, seed, phase)
      drawBlocks(cc, blocks, view)
      if (kw) drawRuns(cc, kw.runs, kwY, kwFont, ink, plan.hot)
      else line1(cc, kwText, M, kwY, kwFont, ink)
      line1(cc, '中图分类号：G206　文献标识码：A　文章编号：1000-0000（2026）10-0042-06', M, kwY + 36, fontOf(19, 400, F.serif), alphaOf(ink, 0.65))
      hair(cc, M, colTop - 14, W - M, colTop - 14, alphaOf(ink, 0.4), k)
      for (const h of heads) line1(cc, h.s, h.x, h.y, fontOf(26, 700, F.sans), ink)
      if (word) markOver(cc, plan, word, p.accent, false, seed, phase)
      line1(cc, `· ${40 + (Math.floor(seed * 5) % 60)} ·`, W / 2, H - 64, fontOf(22, 400, F.serif), alphaOf(ink, 0.7), 'center')
    }
  }
}

// ── 手写笔记 ────────────────────────────────────────────────────────

export function handPage(p: PageIn): PageModel {
  const { R, pool, c } = p
  const F = fams()
  const W = 1100
  const H = 1500
  const paper = T(p, pick(R, ['#FBFAF3', '#FFFDF6', '#F8F6EE']))
  const rule = T(p, '#B9CBE6')
  const ink = T(p, pick(R, ['#1F3A7A', '#222222', '#24456B']))
  const plan = markPlan(p, 'circle', false)
  const em = 40
  const font = fontOf(em, 400, F.kai)
  const L = 64
  const firstRule = 236
  // 基线落在横线上方 10：行框上沿 = 基线 − 行距 / 2 − 0.36em
  const top = firstRule - 10 - L / 2 - em * 0.36
  const titleText = pool.noteTitle(R)
  const paras: Para[] = [{ text: pool.para(R, 2) }, focusPara(p, R, 0.3, 1), { text: pool.para(R, 2) }, { text: pool.para(R, 3) }]
  // 段首空两格（手写也这么写）：带关键词的那句常常以关键词开头，顶着红线写的话画面左边会露到纸外面
  const body = cutBelow(flow(c, p.word, paras, { font, em, x: 178, y: top + L, w: W - 178 - 70, lh: L, indent: 2 }), H - 80)
  // 手写的行不会排得笔直：每行左右、上下错开一点（关键词那一行跟着一起挪，位置同步改）
  const lines = []
  let word: WordBox | null = null
  for (let i = 0; i < body.lines.length; i += 1) {
    const l = body.lines[i]
    const dx = Math.sin(i * 2.3 + p.i) * 7
    const y = l.y + Math.sin(i * 1.7 + p.i) * 2
    const runs = l.runs.map((r) => ({ ...r, x: r.x + dx }))
    const hot = runs.find((r) => r.hot)
    if (hot && body.focus) word = { ...body.focus, x: hot.x, base: y }
    lines.push({ ...l, y, runs })
  }
  const flowJ: Flow = { ...body, lines }
  const seed = seedOf(p)
  return {
    kind: 'handwritten',
    word,
    sheet: { x: 0, y: 0, w: W, h: H },
    under: darker(paper, 0.07),
    dark: false,
    draw(cc, view, k, phase) {
      sheetShadow(cc, 0, 0, W, H, paper, k)
      for (let y = firstRule; y < H - 40; y += L) hair(cc, 0, y, W, y, rule, k, 2)
      hair(cc, 150, 0, 150, H, T(p, '#E59A9A'), k, 2.5)
      cc.fillStyle = T(p, '#1A1714')
      for (const hy of [300, 750, 1200]) {
        cc.beginPath()
        cc.arc(64, hy, 22, 0, Math.PI * 2)
        cc.fill()
      }
      line1(cc, `${1 + (Math.floor(seed * 3) % 12)}月${1 + (Math.floor(seed * 7) % 28)}日`, W - 80, 120, fontOf(32, 400, F.kai), alphaOf(ink, 0.8), 'right')
      line1(cc, titleText, 178, firstRule - 10, fontOf(46, 400, F.kai), ink)
      const tw = textW(cc, fontOf(46, 400, F.kai), titleText)
      hair(cc, 178, firstRule + 6, 178 + tw, firstRule + 2, alphaOf(ink, 0.8), k, 3)
      const wb = word ?? body.focus
      if (wb) markUnder(cc, plan, wb, p.accent, false, seed, phase)
      drawFlow(cc, flowJ, ink, view, plan.hot)
      if (wb) markOver(cc, plan, wb, p.accent, false, seed, phase)
      // 页边一颗小星星
      cc.strokeStyle = alphaOf(ink, 0.7)
      cc.lineWidth = 3
      cc.beginPath()
      const sx = 110
      const sy = firstRule + L * 4
      for (let i = 0; i <= 5; i += 1) {
        const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5
        const px = sx + Math.cos(a) * 18
        const py = sy + Math.sin(a) * 18
        if (i === 0) cc.moveTo(px, py)
        else cc.lineTo(px, py)
      }
      cc.stroke()
    }
  }
}
