/**
 * 三维动效 风格16「青柠手绘」· MG 演示类（15 款），专讲「AI 剪辑 / 视频即代码」，也能拿去讲别的：
 * 代码窗、代码变视频、剪辑时间线、仓库卡、星数柱状图、增长曲线、流程、智能体循环、一句话指令、命令行、按文字剪、许可证、对比表、图层、功能三连。
 * 画法同一套：奶油黄块面 + 错开的玫红描边、薄荷线稿、深墨小字，线一笔笔画出来、卡片「啪」地贴上来；
 * 结尾整体「缩一下 + 淡掉」（注册层统一做）。
 */
import { B, Sel, T } from './fxWgKit'
import { H, TAU, c01, count, lerp, type Pt } from './fxEb7SaasKit'
import { kIcon } from './fxEb7KeyKit'
import {
  BIG,
  H_ICONS,
  artIcon,
  bendPts,
  blob,
  blockWords,
  bk,
  confetti,
  cross,
  dot,
  hatch,
  inkArrow,
  inkLine,
  kin,
  linesOf,
  list,
  misreg,
  note,
  noteW,
  ovalPts,
  pair,
  para,
  plate,
  setH,
  smooth,
  sparkle,
  stick,
  tick,
  tiltOf,
  win,
  wob,
  type HSx,
  type HandDesign
} from './fxEb7HandKit'
import { inkWord, tape } from './fxEb7HandText'

// ── 小工具 ───────────────────────────────────────────────────────────

/** 主窗口的框：横屏居中 72% × 70%，竖屏 90% × 52% */
function mainBox(sx: HSx, fw = 0.72, fh = 0.7): { x: number; y: number; w: number; h: number } {
  const w = sx.P ? sx.w * 0.9 : sx.w * fw
  const h = sx.P ? sx.h * 0.52 : sx.h * fh
  return { x: (sx.w - w) / 2, y: (sx.h - h) / 2 - (sx.P ? sx.h * 0.02 : 0), w, h }
}

/** 整块贴上来（窗口、卡片）：中心弹一下 */
function stickBox(sx: HSx, b: { x: number; y: number; w: number; h: number }, at: number, fn: () => void, rot = 0.06): void {
  stick(sx, b.x + b.w / 2, b.y + b.h / 2, kin(sx, at, 0.55), fn, { rot, from: 0.6 })
}

/** 「icon:标题:说明」 */
function triple(s: string): [string, string, string] {
  const p = s.split(/[：:]/).map((x) => x.trim())
  if (p.length >= 3) return [p[0], p[1], p.slice(2).join('：')]
  if (p.length === 2) return ['', p[0], p[1]]
  return ['', p[0] ?? '', '']
}

/** 代码着色：关键字玫红、字符串 / 标签深薄荷、注释浅墨、数字玫红，其余深墨 */
const KW = new Set([
  'import', 'export', 'from', 'const', 'let', 'var', 'return', 'function', 'async', 'await', 'new', 'class', 'extends', 'if', 'else', 'for', 'while', 'def', 'self', 'yield', 'default', 'true', 'false', 'null', 'None', 'True', 'False', 'with', 'as', 'in', 'of', 'type', 'interface'
])
type CodeTok = { s: string; kind: 'kw' | 'str' | 'num' | 'com' | 'tag' | 'fn' | 'txt' }
function codeToks(line: string): CodeTok[] {
  const out: CodeTok[] = []
  const re = /(\/\/.*$|#(?![\w-]*["'=]).*$|<!--.*$)|("[^"]*"?|'[^']*'?|`[^`]*`?)|(<\/?[A-Za-z][\w.-]*|\/?>)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)(?=\s*\()|([A-Za-z_$][\w$-]*)|(\s+|.)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(line))) {
    if (m[1]) out.push({ s: m[1], kind: 'com' })
    else if (m[2]) out.push({ s: m[2], kind: 'str' })
    else if (m[3]) out.push({ s: m[3], kind: 'tag' })
    else if (m[4]) out.push({ s: m[4], kind: 'num' })
    else if (m[5]) out.push({ s: m[5], kind: KW.has(m[5]) ? 'kw' : 'fn' })
    else if (m[6]) out.push({ s: m[6], kind: KW.has(m[6]) ? 'kw' : 'txt' })
    else out.push({ s: m[0], kind: 'txt' })
    if (!m[0]) re.lastIndex += 1
  }
  return out
}

/** 一行代码画前 n 个字（等宽），返回画到的 x */
function codeLine(sx: HSx, line: string, x: number, y: number, fs: number, n: number, dark = false): number {
  const { c, pal } = sx
  setH(c, fs, 'mono')
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  const col = (k: CodeTok['kind']): string =>
    k === 'kw' ? pal.pop : k === 'str' || k === 'tag' ? (dark ? pal.art : pal.artInk) : k === 'num' ? pal.pop : k === 'com' ? (dark ? pal.inkSoft : pal.inkSoft) : k === 'fn' ? (dark ? pal.paper : pal.ink) : dark ? pal.slabFg : pal.ink
  let px = x
  let left = n
  for (const t of codeToks(line)) {
    if (left <= 0) break
    const s = left >= t.s.length ? t.s : t.s.slice(0, left)
    left -= t.s.length
    c.fillStyle = col(t.kind)
    c.fillText(s, px, y)
    px += c.measureText(s).width
  }
  return px
}

/** 把几行字按每秒 cps 个字打出来：返回每一行已经打出的字数、正在打哪一行 */
function typed(lines: string[], T: number, at: number, cps: number): { shown: number[]; cur: number; done: boolean } {
  let left = Math.max(0, (T - at) * cps)
  const shown: number[] = []
  let cur = -1
  for (let i = 0; i < lines.length; i++) {
    const n = Math.min(lines[i].length, Math.floor(left))
    shown.push(n)
    if (cur < 0 && left < lines[i].length + 1) cur = i
    left -= lines[i].length + 1
    if (left < 0) left = 0
  }
  return { shown, cur, done: cur < 0 }
}

/** Catmull-Rom 过点的平滑曲线 */
function through(pts: Pt[], per = 10): Pt[] {
  if (pts.length < 3) return pts
  const out: Pt[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    for (let j = 0; j < per; j++) {
      const t = j / per
      const t2 = t * t
      const t3 = t2 * t
      const f = (a: number, b: number, c2: number, d: number): number => 0.5 * (2 * b + (-a + c2) * t + (2 * a - 5 * b + 4 * c2 - d) * t2 + (-a + 3 * b - 3 * c2 + d) * t3)
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

/** 沿折线走到 k 处的点 */
function along(pts: Pt[], k: number): Pt {
  if (pts.length < 2) return pts[0] ?? [0, 0]
  const seg: number[] = []
  let total = 0
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    seg.push(d)
    total += d
  }
  let want = c01(k) * total
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const r = seg[i] > 0 ? Math.min(1, want / seg[i]) : 0
      return [lerp(pts[i][0], pts[i + 1][0], r), lerp(pts[i][1], pts[i + 1][1], r)]
    }
    want -= seg[i]
  }
  return pts[pts.length - 1]
}

/** 输入光标（玫红方块，一闪一闪） */
function caret(sx: HSx, x: number, y: number, fs: number, on = true): void {
  if (!on || Math.floor(sx.t * 2.4) % 2) return
  sx.c.fillStyle = sx.pal.pop
  sx.c.fillRect(x + fs * 0.06, y - fs * 0.55, fs * 0.5, fs * 1.1)
}

/** 气泡（块面 + 错开描边 + 一个小尾巴） */
function bubble(sx: HSx, x: number, y: number, w: number, h: number, fill: string, right: boolean, seed: number): void {
  const { c, u, pal } = sx
  const tx = right ? x + w - u * 3 : x + u * 3
  c.save()
  c.beginPath()
  c.moveTo(tx - u * 1.2, y + h - u * 0.5)
  c.lineTo(tx + (right ? u * 2.2 : -u * 2.2), y + h + u * 2)
  c.lineTo(tx + u * 1.2, y + h - u * 0.5)
  c.closePath()
  c.fillStyle = fill
  c.fill()
  c.restore()
  plate(sx, x, y, w, h, Math.min(h / 2, u * 2.4), { fill, seed, line: pal.line })
}

const sepRows = (raw: string): string[] => raw.split(/\s*[|｜\n]\s*/).map((s) => s.trim()).filter(Boolean)
const sepCells = (raw: string): string[] => raw.split(/\s*\/\s*/).map((s) => s.trim())

// ── 零件 ─────────────────────────────────────────────────────────────

export const HAND_DEMO: HandDesign[] = [
  {
    id: 'code',
    cn: '代码窗',
    note: '一扇手画的代码编辑器窗口贴上来，代码一个字一个字打出来（关键字玫红、字符串薄荷），打完给要讲的那几行刷一道荧光笔，旁边贴一张便签写这几行在干什么',
    cat: 'demo',
    sec: 6,
    still: 3.4,
    params: [
      T('title', '文件名', 'MyVideo.tsx'),
      T('code', '代码（换行分行）', 'export const MyVideo = () => {\n  const frame = useCurrentFrame()\n  const x = interpolate(frame, [0, 60], [0, 600])\n  return <Ball style={{ left: x }} />\n}'),
      T('hi', '刷荧光笔的行（第几行，逗号分开，空 = 不刷）', '2,3'),
      T('note', '便签上的字（空 = 不要）', '第几帧 → 球在哪')
    ],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -16 },
      { at: 0.4, sfx: 'keyboard', gain: -16 },
      { at: 3.0, sfx: 'swipe-text', gain: -17 }
    ],
    draw: (sx) => {
      const { c, u, pal } = sx
      const lines = linesOf(sx.s('code')).slice(0, 10)
      const bw0 = sx.P ? sx.w * 0.92 : sx.w * 0.8
      const maxLen = Math.max(12, ...lines.map((l) => l.length))
      const FS = Math.min(u * 3.2, (bw0 - u * 8.6) / (maxLen * 0.61))
      const bh0 = Math.min(sx.h * (sx.P ? 0.6 : 0.8), Math.max(sx.h * (sx.P ? 0.3 : 0.42), lines.length * FS * 1.5 + u * 11))
      const b = { x: (sx.w - bw0) / 2, y: (sx.h - bh0) / 2, w: bw0, h: bh0 }
      const total = lines.reduce((a, l) => a + l.length + 1, 0)
      const cps = Math.max(18, total / 2.3)
      const ty = typed(lines, sx.T, 0.45, cps)
      const tEnd = 0.45 + total / cps
      const his = sx
        .s('hi')
        .split(/[,，\s]+/)
        .map((s) => Number(s) - 1)
        .filter((i) => Number.isInteger(i) && i >= 0 && i < lines.length)
      stickBox(sx, b, 0, () => {
        const inner = win(sx, b.x, b.y, b.w, b.h, { title: sx.s('title'), seed: 101 })
        const gut = u * 3.8
        const fs = Math.min(FS, inner.h / (Math.max(3, lines.length) * 1.5))
        const lh = fs * 1.5
        const y0 = inner.y + Math.max(u * 1.2, (inner.h - lines.length * lh) / 2) + lh / 2
        // 荧光笔：打完以后从左往右刷过去
        his.forEach((li, j) => {
          const k = kin(sx, tEnd + 0.15 + j * 0.2, 0.45)
          if (k <= 0.002) return
          setH(c, fs, 'mono')
          const lw = c.measureText(lines[li]).width + fs
          const y = y0 + li * lh
          plate(sx, inner.x + gut - fs * 0.4, y - lh * 0.46, lw * k, lh * 0.92, fs * 0.25, { fill: pal.bg, line: null, seed: 110 + j, amp: 0.6 })
        })
        lines.forEach((line, i) => {
          const y = y0 + i * lh
          if (ty.shown[i] > 0 || ty.cur === i) note(sx, String(i + 1), inner.x + gut - u * 1.2, y, { size: fs * 0.8, color: pal.inkSoft, align: 'right', font: 'mono' })
          const end = codeLine(sx, line, inner.x + gut, y, fs, ty.shown[i])
          if (ty.cur === i) caret(sx, end, y, fs)
        })
        const nt = sx.s('note')
        if (nt && his.length) {
          const kk = kin(sx, tEnd + 0.55, 0.5)
          const nw = Math.min(b.w * 0.42, noteW(c, nt, u * 2.3) + u * 4)
          const nh = u * 5.6
          const nx = b.x + b.w - nw * 0.75
          const ny = b.y + b.h - nh * 0.55
          stick(sx, nx + nw / 2, ny + nh / 2, kk, () => {
            c.save()
            c.translate(nx + nw / 2, ny + nh / 2)
            c.rotate(0.04)
            plate(sx, -nw / 2, -nh / 2, nw, nh, u * 0.6, { fill: pal.pop, line: pal.paper, seed: 120 })
            note(sx, nt, 0, u * 0.1, { size: u * 2.3, color: pal.paper, align: 'center', maxW: nw - u * 2 })
            c.restore()
          }, { rot: 0.3 })
          const ly = y0 + his[0] * lh
          setH(c, fs, 'mono')
          const lx = inner.x + gut + c.measureText(lines[his[0]]).width + fs * 1.2
          inkArrow(sx, bendPts([nx + nw * 0.3, ny], [Math.min(lx, nx + nw * 0.2), ly + lh * 0.3], -0.2), pal.pop, u * 0.5, kin(sx, tEnd + 0.8, 0.45), 121)
        }
      })
    }
  },
  {
    id: 'render',
    cn: '代码变视频',
    note: '左边一小扇代码窗，中间一支手画箭头写着「逐帧截图」，右边一格一格出现视频帧（帧号 0、1、2…，里面的小球一帧挪一点），最后拍上一张「MP4」贴纸：讲「代码怎么变成视频」',
    cat: 'demo',
    sec: 6,
    still: 3.4,
    params: [
      T('left', '代码窗标题', 'video.html'),
      T('code', '代码窗里的几行（换行分行）', '<div class="ball"\n  data-start="0"\n  data-duration="2">\n</div>'),
      T('mid', '箭头上的字', '逐帧截图'),
      T('right', '最后的贴纸', 'MP4'),
      T('frames', '画几帧（3–8）', '6')
    ],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -16 },
      { at: 0.9, sfx: 'whoosh-soft', gain: -17 },
      { at: 1.3, sfx: 'tick', gain: -18 },
      { at: 2.9, sfx: 'stamp', gain: -13 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const P = sx.P
      const N = Math.round(Math.min(8, Math.max(3, sx.n('frames', 6))))
      const cw = P ? w * 0.7 : w * 0.3
      const chh = P ? h * 0.26 : h * 0.44
      const cb = P ? { x: (w - cw) / 2, y: h * 0.06, w: cw, h: chh } : { x: w * 0.06, y: (h - chh) / 2, w: cw, h: chh }
      const lines = linesOf(sx.s('code')).slice(0, 5)
      stickBox(sx, cb, 0, () => {
        const inner = win(sx, cb.x, cb.y, cb.w, cb.h, { title: sx.s('left'), seed: 131 })
        const maxLen = Math.max(10, ...lines.map((l) => l.length))
        const fs = Math.min(u * 2.7, inner.w / (maxLen * 0.62), inner.h / (lines.length * 1.6))
        lines.forEach((l, i) => codeLine(sx, l, inner.x + u * 0.6, inner.y + fs * 1.1 + i * fs * 1.6, fs, l.length))
      })
      // 箭头
      const a0: Pt = P ? [w / 2, cb.y + cb.h + u * 2] : [cb.x + cb.w + u * 2, h / 2]
      const a1: Pt = P ? [w / 2, cb.y + cb.h + u * 11] : [cb.x + cb.w + u * 13, h / 2]
      inkArrow(sx, bendPts(a0, a1, 0.15), pal.pop, u * 0.75, kin(sx, 0.7, 0.5), 132)
      const km = kin(sx, 0.85, 0.4)
      if (P) note(sx, sx.s('mid'), w / 2 + u * 4, (a0[1] + a1[1]) / 2, { size: u * 2.9, color: pal.onBg, a: km, maxW: w * 0.4 })
      else note(sx, sx.s('mid'), (a0[0] + a1[0]) / 2, h / 2 - u * 3.8, { size: u * 2.9, color: pal.onBg, align: 'center', a: km, maxW: u * 16 })
      // 帧
      const cols = P ? 2 : Math.ceil(N / 2)
      const rows = Math.ceil(N / cols)
      const areaX = P ? w * 0.06 : a1[0] + u * 2
      const areaW = P ? w * 0.88 : w * 0.94 - areaX
      const areaY = P ? a1[1] + u * 3 : h * 0.2
      const areaH = P ? h * 0.94 - areaY - u * 2 : h * 0.6
      const gap = u * 1.6
      const fw = Math.min((areaW - gap * (cols - 1)) / cols, ((areaH - gap * (rows - 1)) / rows) * 1.5)
      const fh = fw / 1.5
      const gx = areaX + (areaW - (fw * cols + gap * (cols - 1))) / 2
      const gy = areaY + (areaH - (fh * rows + gap * (rows - 1))) / 2
      for (let i = 0; i < N; i++) {
        const k = kin(sx, 1.2 + i * 0.22, 0.4)
        if (k <= 0.002) continue
        const x = gx + (i % cols) * (fw + gap)
        const y = gy + Math.floor(i / cols) * (fh + gap)
        stick(sx, x + fw / 2, y + fh / 2, k, () => {
          plate(sx, x, y, fw, fh, u * 0.8, { fill: pal.paper, seed: 140 + i, lw: u * 0.32 })
          // 地平线 + 小球（一帧挪一点、弹一下）
          inkLine(sx, [[x + fw * 0.08, y + fh * 0.78], [x + fw * 0.92, y + fh * 0.78]], pal.art, u * 0.35, { seed: 150 + i })
          const f = i / Math.max(1, N - 1)
          const bx = x + fw * lerp(0.18, 0.82, f)
          const by = y + fh * (0.78 - 0.5 * Math.abs(Math.sin(f * Math.PI * 1.5))) - fh * 0.1
          blob(sx, bx, by, fh * 0.12, { fill: pal.pop, line: null, seed: 160 + i })
          note(sx, `#${i}`, x + u * 1, y + u * 1.6, { size: u * 1.6, color: pal.inkSoft, font: 'mono' })
        }, { rot: 0.15 })
      }
      const ks = kin(sx, 1.2 + N * 0.22 + 0.25, 0.5)
      const sx0 = gx + fw * cols + gap * (cols - 1) - u * 2
      const sy0 = gy + fh * rows + gap * (rows - 1) - u * 1
      stick(sx, sx0, sy0, ks, () => {
        blob(sx, sx0, sy0, u * 5, { fill: pal.pop, line: pal.paper, seed: 170 })
        kIcon(c, 'player-play', sx0, sy0 - u * 1.3, u * 3, pal.paper, { lw: 2.6 })
        note(sx, sx.s('right', 'MP4'), sx0, sy0 + u * 2, { size: u * 2, color: pal.paper, align: 'center', font: 'wide', maxW: u * 8.5 })
      }, { rot: 0.5, from: 0.2 })
    }
  },
  {
    id: 'timeline',
    cn: '剪辑时间线',
    note: '手画的剪辑软件：上面一块预览画面，下面三条轨（画面 / 字幕 / 音乐）的片段贴上来，播放头往右走；走到一段「停顿」时剪刀落下、这一段被剪掉、后面的片段往左合拢',
    cat: 'demo',
    sec: 6,
    still: 3.6,
    params: [T('title', '窗口标题', 'OpenCut'), T('tracks', '三条轨的名字（/ 分开）', '画面/字幕/音乐'), T('gap', '被剪掉那一段写什么', '停顿'), T('label', '下面胶带上的字（空 = 不要）', 'AI 粗剪：自动去掉停顿'), B('cut', '演示剪掉一段', 'anim', true)],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -16 },
      { at: 1.9, sfx: 'snap', gain: -13 },
      { at: 2.3, sfx: 'whoosh-soft', gain: -17 }
    ],
    draw: (sx) => {
      const { c, u, pal, T } = sx
      const b = mainBox(sx, 0.76, 0.74)
      const tracks = list(sx.s('tracks')).slice(0, 3)
      while (tracks.length < 3) tracks.push(['画面', '字幕', '音乐'][tracks.length])
      const doCut = sx.b('cut', true)
      const label = sx.s('label')
      stickBox(sx, b, 0, () => {
        const inner = win(sx, b.x, b.y, b.w, b.h, { title: sx.s('title'), seed: 181 })
        const pvH = inner.h * 0.42
        const pvW = Math.min(inner.w * 0.5, pvH * 1.78)
        const pvX = inner.x + (inner.w - pvW) / 2
        const pvY = inner.y
        plate(sx, pvX, pvY, pvW, pvH, u * 0.8, { fill: pal.artFill, line: pal.ink, lw: u * 0.25, off: 0.5, seed: 182 })
        blob(sx, pvX + pvW * 0.72, pvY + pvH * 0.36, pvH * 0.14, { fill: pal.paper, line: null, seed: 183 })
        const hill: Pt[] = []
        for (let i = 0; i <= 10; i++) hill.push([pvX + (pvW * i) / 10, pvY + pvH * (0.78 - 0.16 * Math.sin(i * 0.7 + 1))])
        inkLine(sx, hill, pal.artInk, u * 0.4, { seed: 184 })
        kIcon(c, 'player-play', pvX + pvW * 0.3, pvY + pvH * 0.45, pvH * 0.3, pal.ink, { lw: 2.4 })
        // 轨道
        const gut = u * 7.5
        const ty0 = pvY + pvH + u * 2.4
        const th = (inner.y + inner.h - ty0) / 3
        const tx0 = inner.x + gut
        const tw = inner.w - gut
        const cutK = doCut ? c01((T - 1.9) / 0.15) : 0
        const close = doCut ? 1 - Math.pow(1 - c01((T - 2.25) / 0.5), 3) : 0
        const gx0 = 0.38
        const gw = 0.14
        tracks.forEach((name, r) => {
          const y = ty0 + th * r
          note(sx, name, inner.x + gut - u * 1.2, y + th / 2, { size: Math.min(u * 2.6, th * 0.42), color: pal.ink, align: 'right', maxW: gut - u * 1.6 })
          inkLine(sx, [[tx0, y + th - u * 0.2], [tx0 + tw, y + th - u * 0.2]], pal.inkSoft, Math.max(1, u * 0.12), { seed: 190 + r, a: 0.6 })
          // 片段：按种子切几段，r=0 画面、1 字幕、2 音乐
          const segs: Array<[number, number]> = []
          let p = 0.01
          let i = 0
          while (p < 0.98) {
            const len = r === 2 ? 0.97 : 0.1 + 0.16 * H(i + r * 9, 191)
            const e = Math.min(0.99, p + len)
            segs.push([p, e])
            p = e + (r === 1 ? 0.03 : 0.012)
            i += 1
          }
          segs.forEach(([s0, s1], j) => {
            const kk = kin(sx, 0.35 + r * 0.18 + j * 0.06, 0.4)
            if (kk <= 0.002) return
            // 被剪掉的那一段（gx0..gx0+gw）和它后面的往左合拢
            let a = s0
            let e = s1
            if (doCut) {
              const shift = gw * close
              const inGap = (v: number): number => (v <= gx0 ? v : v >= gx0 + gw ? v - shift : lerp(v, gx0, close))
              a = inGap(s0)
              e = inGap(s1)
              if (e - a < 0.003) return
            }
            const fill = r === 0 ? pal.bg : r === 1 ? pal.artFill : pal.pop
            stick(sx, tx0 + tw * (a + e) / 2, y + th / 2, kk, () => {
              plate(sx, tx0 + tw * a, y + th * 0.16, tw * (e - a), th * 0.64, u * 0.5, { fill, line: r === 2 ? null : pal.line, lw: u * 0.22, seed: 200 + r * 20 + j, hatch: r === 2 ? pal.paper : undefined, hatchGap: u * 0.9 })
            }, { rot: 0, from: 0.8 })
          })
        })
        // 停顿那一段：先标出来，剪刀落下，再合拢
        if (doCut && close < 0.999) {
          const ka = kin(sx, 1.2, 0.3) * (1 - close)
          const gx = tx0 + tw * gx0
          const gwPx = tw * gw * (1 - close)
          c.save()
          c.globalAlpha *= ka
          plate(sx, gx, ty0, gwPx, th * 3 - u * 0.4, u * 0.6, { fill: null, line: pal.pop, lw: u * 0.4, off: 0, seed: 220 })
          if (gwPx > u * 3) note(sx, sx.s('gap', '停顿'), gx + gwPx / 2, ty0 - u * 1.2, { size: u * 1.9, color: pal.pop, align: 'center', font: 'dy' })
          c.restore()
          const kd = kin(sx, 1.55, 0.35)
          const sy = lerp(ty0 - u * 8, ty0 + th * 1.5, bk(kd))
          if (kd > 0.002 && close < 0.6) {
            c.save()
            c.globalAlpha *= c01(kd * 3) * (1 - c01(close * 2))
            blob(sx, gx + gwPx / 2, sy, u * 3, { fill: pal.paper, line: pal.pop, seed: 221 })
            kIcon(c, 'scissors', gx + gwPx / 2, sy, u * 3.4, pal.pop, { lw: 2.4, rot: cutK * 0.6 - 0.3 })
            c.restore()
          }
        }
        // 播放头
        const pk = c01((T - 0.6) / Math.max(1, sx.D - 1))
        const px = tx0 + tw * lerp(0.05, 0.95, pk)
        if (kin(sx, 0.6, 0.2) > 0) {
          inkLine(sx, [[px, ty0 - u * 1.2], [px, inner.y + inner.h]], pal.pop, u * 0.36, { seed: 230 })
          c.save()
          c.beginPath()
          c.moveTo(px - u * 1, ty0 - u * 2.4)
          c.lineTo(px + u * 1, ty0 - u * 2.4)
          c.lineTo(px, ty0 - u * 1)
          c.closePath()
          c.fillStyle = pal.pop
          c.fill()
          c.restore()
        }
      })
      if (label) stick(sx, sx.w / 2, b.y + b.h + u * 3.4, kin(sx, 2.6, 0.5), () => tape(sx, label, sx.w / 2, b.y + b.h + u * 3.4, { size: u * 2.9, rot: -0.02, seed: 231, maxW: sx.w * 0.8 }))
    }
  },
  {
    id: 'repo',
    cn: '仓库卡',
    note: '一张手画的开源仓库卡贴上来：书本图标 + 作者 / 仓库名（仓库名玫红），一句介绍、几个话题标签，底下语言 / 许可；右上角一枚玫红大星章，星数从 0 数上去，数完弹出星星',
    cat: 'demo',
    sec: 5.5,
    still: 2.8,
    params: [
      T('owner', '作者 / 组织', 'remotion-dev'),
      T('name', '仓库名', 'remotion'),
      T('desc', '一句介绍', '用 React 组件写视频，按帧算出每一个画面'),
      T('topics', '话题标签（/ 分开）', 'video/react/animation'),
      T('lang', '主要语言', 'TypeScript'),
      T('license', '许可', '按公司人数授权'),
      T('stars', '星数', '38,000'),
      T('starLabel', '星数下面的小字', 'stars')
    ],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -15 },
      { at: 0.9, sfx: 'number-roll', gain: -16 },
      { at: 2.2, sfx: 'sparkle', gain: -14 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const P = sx.P
      const bw = P ? w * 0.88 : Math.min(w * 0.64, u * 92)
      const bh = P ? h * 0.42 : h * 0.56
      const b = { x: (w - bw) / 2 - (P ? 0 : u * 3), y: (h - bh) / 2, w: bw, h: bh }
      const owner = sx.s('owner')
      const name = sx.s('name')
      stickBox(sx, b, 0, () => {
        c.save()
        c.translate(b.x + bw / 2, b.y + bh / 2)
        c.rotate(-0.012)
        c.translate(-(b.x + bw / 2), -(b.y + bh / 2))
        plate(sx, b.x, b.y, bw, bh, u * 2, { seed: 241, lw: u * 0.5 })
        const px = b.x + u * 4
        const hy = b.y + u * 5.4
        artIcon(sx, 'book', px + u * 2, hy, u * 4, { seed: 242 })
        const fs = Math.min(u * 4.2, (bw - u * 22) / Math.max(6, (owner.length + name.length + 3) * 0.56))
        setH(c, fs, 'dy')
        const ow = c.measureText(`${owner} / `).width
        note(sx, `${owner} / `, px + u * 5.6, hy, { size: fs, color: pal.inkSoft, font: 'dy' })
        inkWord(sx, name, px + u * 5.6 + ow, hy, fs, { color: pal.pop, shadow: pal.artFill, align: 'left', font: 'dy' })
        para(sx, sx.s('desc'), px, hy + u * 6.4, { size: u * 2.9, maxW: bw - u * 12, color: pal.ink, lines: 2, n: (sx.T - 0.5) * 40 })
        let tx = px
        list(sx.s('topics'))
          .slice(0, 4)
          .forEach((tp, i) => {
            const k = kin(sx, 0.8 + i * 0.12, 0.4)
            const tw = noteW(c, tp, u * 2.3) + u * 3
            const ty = b.y + bh - u * 11
            stick(sx, tx + tw / 2, ty, k, () => {
              plate(sx, tx, ty - u * 2, tw, u * 4, u * 2, { fill: pal.artFill, line: null, seed: 250 + i })
              note(sx, tp, tx + tw / 2, ty + u * 0.1, { size: u * 2.3, color: pal.artInk, align: 'center' })
            })
            tx += tw + u * 1.2
          })
        const fy = b.y + bh - u * 4.4
        inkLine(sx, [[b.x + u * 2, fy - u * 3.2], [b.x + bw - u * 2, fy - u * 3.2]], pal.inkSoft, Math.max(1, u * 0.14), { seed: 260, a: 0.5 })
        dot(c, px + u * 0.8, fy, u * 0.9, pal.art)
        const lw = note(sx, sx.s('lang'), px + u * 2.6, fy, { size: u * 2.5, color: pal.ink })
        kIcon(c, 'license', px + u * 5.8 + lw, fy, u * 2.4, pal.inkSoft, { lw: 2 })
        note(sx, sx.s('license'), px + u * 7.6 + lw, fy, { size: u * 2.5, color: pal.ink, maxW: bw * 0.5 })
        c.restore()
      }, 0.04)
      // 星章
      const scx = b.x + bw - (P ? u * 8 : -u * 1)
      const scy = b.y + (P ? -u * 7 : u * 4)
      const ks = kin(sx, 0.55, 0.5)
      const kc = c01((sx.T - 0.9) / 1.3)
      stick(sx, scx, scy, ks, () => {
        blob(sx, scx, scy, u * 8, { fill: pal.pop, line: pal.paper, seed: 270, lw: u * 0.5 })
        kIcon(c, 'star', scx, scy - u * 3.4, u * 3.6, pal.paper, { lw: 2.4, fill: true })
        const s = count(sx.s('stars', '0'), 1 - Math.pow(1 - kc, 3))
        note(sx, s, scx, scy + u * 0.6, { size: u * 3.2, color: pal.paper, align: 'center', font: 'wide', maxW: u * 13 })
        note(sx, sx.s('starLabel'), scx, scy + u * 4, { size: u * 1.7, color: pal.paper, align: 'center', maxW: u * 12 })
      }, { rot: 0.5, from: 0.3 })
      confetti(sx, scx, scy, u * 11, u * 11, 5, kin(sx, 2.2, 0.8), 271)
    }
  },
  {
    id: 'stars',
    cn: '星数柱状图',
    note: '横向柱状图：左边项目名，柱子是奶油黄 / 薄荷 / 玫红的手画块面（里面带斜网线）一根根长出来，柱头数字数上去，最长那根旁边弹一颗星；比星数、比速度、比价格都行',
    cat: 'demo',
    sec: 5.5,
    still: 3,
    params: [T('title', '标题（空 = 不要）', 'GitHub 星数（千）'), T('labels', '名字（/ 分开，最多 6 个）', 'OpenCut/HyperFrames/Remotion/Motion Canvas'), T('values', '数值（/ 分开）', '97.8/71/38/17'), T('unit', '数值后面的单位', 'k')],
    sounds: [
      { at: 0.4, sfx: 'whoosh-soft', gain: -17 },
      { at: 2.4, sfx: 'sparkle', gain: -15 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const labels = list(sx.s('labels')).slice(0, 6)
      const vals = list(sx.s('values')).map((s) => Number(s.replace(/[^\d.\-]/g, '')) || 0)
      const n = labels.length
      if (!n) return
      const unit = sx.s('unit')
      const title = sx.s('title')
      const max = Math.max(1e-6, ...vals.slice(0, n))
      const top = h * (title ? 0.27 : 0.16)
      const bot = h * 0.86
      const rowH = Math.min(u * (sx.P ? 14 : 11), (bot - top) / n)
      const y0 = (top + bot) / 2 - (rowH * n) / 2
      const fs = Math.min(u * 3.3, rowH * 0.36)
      const gut = Math.min(w * 0.34, Math.max(...labels.map((s) => noteW(c, s, fs))) + u * 3)
      const x0 = sx.P ? w * 0.06 + gut : w * 0.12 + gut
      setH(c, fs * 1.05, 'wide')
      const valW = Math.max(...list(sx.s('values')).map((s) => c.measureText(`${s}${unit}`).width)) + u * 3
      const maxW = (sx.P ? w * 0.94 : w * 0.86) - x0 - valW
      if (title) blockWords(sx, title, w / 2, h * 0.14, { size: BIG(sx, 0.66), maxW: w * 0.86, lines: 1, tone: 'ink', at: 0, outAt: 'none' })
      const fills = [pal.paper, pal.artFill, pal.pop]
      inkLine(sx, [[x0, y0 - u], [x0, y0 + rowH * n + u * 0.5]], pal.ink, u * 0.4, { k: kin(sx, 0.2, 0.4), seed: 280 })
      labels.forEach((lab, i) => {
        const y = y0 + rowH * (i + 0.5)
        const k = kin(sx, 0.45 + i * 0.3, 0.9)
        const ke = 1 - Math.pow(1 - k, 3)
        const v = vals[i] ?? 0
        const bw = Math.max(u * 1.5, (maxW * v) / max) * ke
        note(sx, lab, x0 - u * 1.6, y + u * 0.1, { size: fs, color: pal.onBg, align: 'right', a: c01(k * 3), maxW: gut - u * 2 })
        if (k <= 0.002) return
        const fill = fills[i % 3]
        plate(sx, x0 + u * 0.4, y - rowH * 0.3, bw, rowH * 0.6, u * 0.7, { fill, seed: 290 + i, lw: u * 0.36, hatch: fill === pal.pop ? pal.paper : pal.art, hatchGap: u * 1.3 })
        note(sx, `${count(list(sx.s('values'))[i] ?? '0', ke)}${unit}`, x0 + u * 2 + bw, y + u * 0.2, { size: fs * 1.05, color: pal.onBg, font: 'wide', a: c01(k * 3) })
      })
      const best = vals.slice(0, n).indexOf(max)
      if (best >= 0) {
        const kb = kin(sx, 0.45 + n * 0.3 + 0.5, 0.5)
        setH(c, fs * 1.05, 'wide')
        const vw = c.measureText(`${list(sx.s('values'))[best] ?? ''}${unit}`).width
        sparkle(sx, x0 + u * 4.5 + maxW + vw * 0 + Math.min(vw, u * 10) - u * 1, y0 + rowH * (best + 0.5) - rowH * 0.42, u * 2.4, pal.pop, { k: kb, seed: 299, line: pal.paper })
      }
    }
  },
  {
    id: 'trend',
    cn: '增长曲线',
    note: '手画坐标轴，一条玫红曲线一笔画上去（下面薄荷斜线铺满），经过的点一个个弹出来，最后一个点贴一张标签写数；讲「涨得多快」',
    cat: 'demo',
    sec: 5.5,
    still: 3,
    params: [T('title', '标题（空 = 不要）', 'HyperFrames 的星数'), T('points', '数值（/ 分开，按时间顺序）', '0/9/24/45/71'), T('labels', '横轴标签（/ 分开，和数值一一对应）', '3月/5月/7月/9月/10月'), T('tag', '最后一个点的标签（空 = 用最后一个数）', '71k ★')],
    sounds: [
      { at: 0.5, sfx: 'whoosh-up', gain: -17 },
      { at: 2.5, sfx: 'pop', gain: -15 }
    ],
    draw: (sx) => {
      const { w, h, u, pal } = sx
      const vals = list(sx.s('points')).map((s) => Number(s.replace(/[^\d.\-]/g, '')) || 0)
      const labs = list(sx.s('labels'))
      const n = vals.length
      if (n < 2) return
      const title = sx.s('title')
      if (title) blockWords(sx, title, w / 2, h * 0.13, { size: BIG(sx, 0.66), maxW: w * 0.86, lines: 1, tone: 'ink', at: 0, outAt: 'none' })
      const x0 = w * (sx.P ? 0.12 : 0.16)
      const x1 = w * (sx.P ? 0.9 : 0.84)
      const y0 = h * (title ? 0.26 : 0.16)
      const y1 = h * 0.8
      const max = Math.max(1e-6, ...vals)
      const min = Math.min(0, ...vals)
      const ka = kin(sx, 0.1, 0.5)
      inkArrow(sx, [[x0, y1], [x0, y0 - u]], pal.ink, u * 0.42, ka, 300)
      inkArrow(sx, [[x0, y1], [x1 + u * 2, y1]], pal.ink, u * 0.42, ka, 301)
      const pts: Pt[] = vals.map((v, i) => [lerp(x0 + u * 3, x1 - u * 2, i / (n - 1)), lerp(y1 - u * 1.5, y0 + u * 3, (v - min) / (max - min))])
      const curve = through(pts, 12)
      const kc = kin(sx, 0.55, 1.6)
      // 曲线下面铺薄荷斜线
      if (kc > 0.01) {
        const { c } = sx
        const head = curve.slice(0, Math.max(2, Math.ceil(curve.length * kc)))
        c.save()
        c.beginPath()
        c.moveTo(head[0][0], y1)
        for (const p of head) c.lineTo(p[0], p[1])
        c.lineTo(head[head.length - 1][0], y1)
        c.closePath()
        c.clip()
        hatch(c, x0, y0, x1 - x0, y1 - y0, u * 1.3, pal.art, Math.max(1, u * 0.3))
        c.restore()
      }
      inkLine(sx, curve, pal.pop, u * 0.75, { k: kc, seed: 302 })
      pts.forEach((p, i) => {
        const k = kin(sx, 0.55 + (1.6 * i) / (n - 1) - 0.05, 0.35)
        blob(sx, p[0], p[1], u * 1.1 * bk(k), { fill: pal.paper, line: pal.pop, lw: u * 0.3, seed: 310 + i, a: c01(k * 3) })
        if (labs[i]) note(sx, labs[i], p[0], y1 + u * 3, { size: u * 2.5, color: pal.onBg, align: 'center', a: kin(sx, 0.3 + i * 0.1, 0.4) })
      })
      const last = pts[n - 1]
      const tag = sx.s('tag') || String(vals[n - 1])
      stick(sx, last[0] - u * 2, last[1] - u * 5, kin(sx, 2.3, 0.5), () => tape(sx, tag, last[0] - u * 2, last[1] - u * 5, { size: u * 2.9, rot: -0.05, seed: 320, font: 'wide' }), { rot: 0.4 })
    }
  },
  {
    id: 'flow',
    cn: '流程',
    note: '三到五个奶油黄圆形节点（里面薄荷线稿图标、下面一行字）依次贴上来，节点之间手画箭头一支支画出来，画完一颗玫红小点沿着整条流程跑；讲工作流、管线',
    cat: 'demo',
    sec: 6,
    still: 3.2,
    params: [T('steps', '步骤（/ 分开，3–5 个）', '写一句需求/AI 写代码/预览检查/渲染出片'), T('icons', '每步的图标（/ 分开，和上面一一对应）', 'pencil/code/eye/movie'), T('label', '下面胶带上的字（空 = 不要）', '')],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -16 },
      { at: 0.5, sfx: 'pop', gain: -17 },
      { at: 0.95, sfx: 'pop', gain: -17 },
      { at: 1.4, sfx: 'pop', gain: -17 }
    ],
    draw: (sx) => {
      const { w, h, u, pal } = sx
      const steps = list(sx.s('steps')).slice(0, 5)
      const icons = list(sx.s('icons'))
      const n = steps.length
      if (!n) return
      const P = sx.P
      const r = Math.min(u * (P ? 7.4 : 8.2), (P ? h * 0.8 : w * 0.8) / n / 2.5)
      const pos: Pt[] = steps.map((_, i) => (P ? [w * (i % 2 ? 0.66 : 0.34), lerp(h * 0.14, h * 0.8, n > 1 ? i / (n - 1) : 0.5)] : [lerp(w * 0.15, w * 0.85, n > 1 ? i / (n - 1) : 0.5), h * 0.42 + (i % 2 ? u * 3 : -u * 2)]))
      const label = sx.s('label')
      const step = 0.45
      for (let i = 0; i + 1 < n; i++) {
        const a = pos[i]
        const b = pos[i + 1]
        const d = Math.hypot(b[0] - a[0], b[1] - a[1])
        const ux = (b[0] - a[0]) / d
        const uy = (b[1] - a[1]) / d
        inkArrow(sx, bendPts([a[0] + ux * r * 1.25, a[1] + uy * r * 1.25], [b[0] - ux * r * 1.3, b[1] - uy * r * 1.3], i % 2 ? 0.12 : -0.12), pal.ink, u * 0.5, kin(sx, i * step + 0.3, 0.4), 330 + i)
      }
      steps.forEach((s, i) => {
        const [x, y] = pos[i]
        const k = kin(sx, i * step, 0.5)
        stick(sx, x, y, k, () => {
          blob(sx, x, y, r, { fill: i === n - 1 ? pal.pop : pal.paper, seed: 340 + i, lw: u * 0.45, line: i === n - 1 ? pal.paper : pal.line })
          artIcon(sx, icons[i] || 'sparkles', x, y, r * 0.95, { blob: i !== n - 1, color: i === n - 1 ? pal.paper : pal.artInk, seed: 345 + i })
          blob(sx, x - r * 0.72, y - r * 0.72, u * 1.6, { fill: pal.ink, line: null, seed: 350 + i })
          note(sx, String(i + 1), x - r * 0.72, y - r * 0.72 + u * 0.1, { size: u * 1.8, color: pal.paper, align: 'center', font: 'wide' })
        }, { rot: 0.3 })
        const kt = kin(sx, i * step + 0.2, 0.4)
        const ny = P ? y : y + r + u * 3.9
        const nx = P ? (i % 2 ? x - r - u * 2 : x + r + u * 2) : x
        note(sx, s, nx, ny + (1 - kt) * u, { size: u * 3, color: pal.onBg, align: P ? (i % 2 ? 'right' : 'left') : 'center', a: c01(kt * 2), maxW: P ? w * 0.3 : (w * 0.82) / n })
      })
      // 跑动的小点
      const kr = c01((sx.T - n * step - 0.3) / 1.6)
      if (kr > 0 && n > 1) {
        const path = through(pos, 14)
        const p = along(path, (kr * 1.0) % 1)
        blob(sx, p[0], p[1], u * 1.2, { fill: pal.pop, line: pal.paper, lw: u * 0.25, seed: 360 })
      }
      if (label) stick(sx, w / 2, h * 0.9, kin(sx, n * step + 0.3, 0.5), () => tape(sx, label, w / 2, h * 0.9, { size: u * 2.9, rot: -0.02, seed: 361, maxW: w * 0.8 }))
    }
  },
  {
    id: 'loop',
    cn: '智能体循环',
    note: '中间一团薄荷（机器人线稿 + 名字），外面一圈手画的环和四个步骤节点，箭头沿着环一节节转，当前那一步被玫红圈出来；下面「第 N 轮」一直往上数：讲 AI 自己检查、自己改',
    cat: 'demo',
    sec: 6,
    still: 3,
    params: [T('center', '中间的字', 'AI 智能体'), T('steps', '环上的步骤（/ 分开，3–6 个）', '写代码/lint 检查/截图看效果/自己修改'), Sel('icon', '中间的图标', 'look', 'robot', H_ICONS), T('round', '下面的字（{n} = 第几轮，空 = 不要）', '第 {n} 轮')],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -15 },
      { at: 1.2, sfx: 'gears', gain: -18 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const steps = list(sx.s('steps')).slice(0, 6)
      const n = Math.max(3, steps.length)
      const cx = w / 2
      const cy = h * (sx.P ? 0.44 : 0.46)
      const R = sx.S * (sx.P ? 0.32 : 0.33)
      const ry = sx.P ? R : R * 0.86
      const kr = kin(sx, 0.3, 0.9)
      inkLine(sx, ovalPts(cx, cy, R, ry, 64, { turns: 1.02, a0: -Math.PI / 2, seed: 370 }), pal.art, u * 0.6, { k: kr, seed: 371 })
      const kc = kin(sx, 0, 0.55)
      stick(sx, cx, cy, kc, () => {
        blob(sx, cx, cy, R * 0.42, { fill: pal.artFill, seed: 372 })
        kIcon(c, sx.s('icon', 'robot'), cx, cy - R * 0.1, R * 0.36, pal.artInk, { lw: 2.4 })
        note(sx, sx.s('center'), cx, cy + R * 0.2, { size: Math.min(u * 3.2, R * 0.13), color: pal.ink, align: 'center', font: 'dy', maxW: R * 0.75 })
      }, { rot: 0.3 })
      const period = 0.75
      const live = sx.T - 1.3
      const cur = live > 0 ? Math.floor(live / period) % n : -1
      const angOf = (i: number): number => -Math.PI / 2 + (i / n) * TAU
      for (let i = 0; i < n; i++) {
        const a = angOf(i)
        const x = cx + Math.cos(a) * R
        const y = cy + Math.sin(a) * ry
        const k = kin(sx, 0.4 + i * 0.18, 0.45)
        const on = i === cur
        stick(sx, x, y, k, () => {
          const s = steps[i] ?? ''
          const fs = u * 2.8
          const bw = Math.min(w * 0.32, noteW(c, s, fs) + u * 3.6)
          plate(sx, x - bw / 2, y - u * 2.8, bw, u * 5.6, u * 2.6, { fill: on ? pal.pop : pal.paper, line: on ? pal.paper : pal.line, seed: 380 + i })
          note(sx, s, x, y + u * 0.15, { size: fs, color: on ? pal.paper : pal.ink, align: 'center', maxW: bw - u * 2 })
        })
        // 环上两个节点之间的小箭头
        const am = a + (TAU / n) * 0.5
        const ka = kin(sx, 0.9 + i * 0.1, 0.35)
        if (ka > 0.002) {
          const p0: Pt = [cx + Math.cos(am - 0.12) * R, cy + Math.sin(am - 0.12) * ry]
          const p1: Pt = [cx + Math.cos(am + 0.12) * R, cy + Math.sin(am + 0.12) * ry]
          inkArrow(sx, [p0, p1], pal.artInk, u * 0.5, ka, 390 + i)
        }
      }
      // 转动的小点
      if (live > 0) {
        const a = angOf(0) + ((live / period) / n) * TAU
        blob(sx, cx + Math.cos(a) * R, cy + Math.sin(a) * ry, u * 1.1, { fill: pal.pop, line: pal.paper, lw: u * 0.25, seed: 399 })
      }
      const rl = sx.s('round')
      if (rl) {
        const nRound = live > 0 ? Math.floor(live / (period * n)) + 1 : 1
        stick(sx, cx, cy + ry + u * (sx.P ? 7 : 5.4), kin(sx, 1.2, 0.4), () => tape(sx, rl.replace('{n}', String(nRound)), cx, cy + ry + u * (sx.P ? 7 : 5.4), { size: u * 2.8, rot: -0.03, seed: 400 }))
      }
    }
  },
  {
    id: 'chat',
    cn: '一句话指令',
    note: '手画的聊天窗口：右边玫红气泡一个字一个字打出你的要求，左边薄荷气泡先冒三个点再打出 AI 的回答，最后底下拍一张打勾的结果条：讲「说一句话就能剪」',
    cat: 'demo',
    sec: 6,
    still: 3.8,
    params: [T('title', '窗口标题', 'AI 剪辑助手'), T('prompt', '你说的话', '把这段口播剪成 30 秒竖屏短视频'), T('reply', 'AI 的回答', '好的：去掉停顿和口癖，加字幕、配乐，导出 1080×1920'), T('result', '最后的结果条（空 = 不要）', '已生成 30 秒视频')],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -16 },
      { at: 0.4, sfx: 'type', gain: -17 },
      { at: 1.6, sfx: 'message-in', gain: -15 },
      { at: 3.4, sfx: 'success', gain: -15 }
    ],
    draw: (sx) => {
      const { c, u, pal } = sx
      const b = mainBox(sx, 0.66, 0.74)
      const prompt = sx.s('prompt')
      const reply = sx.s('reply')
      const result = sx.s('result')
      const cps1 = Math.max(12, prompt.length / 1.0)
      const t1 = 0.4 + prompt.length / cps1
      const tr = t1 + 0.75
      const cps2 = Math.max(16, reply.length / 1.3)
      const t2 = tr + reply.length / cps2
      stickBox(sx, b, 0, () => {
        const inner = win(sx, b.x, b.y, b.w, b.h, { title: sx.s('title'), seed: 411 })
        const fs = Math.min(u * 3.1, inner.h * 0.085)
        const maxBw = inner.w * 0.78
        // 你的话
        const n1 = Math.max(0, Math.floor((sx.T - 0.4) * cps1))
        if (sx.T > 0.3) {
          setH(c, fs, 'mk')
          const rows = Math.ceil(c.measureText(prompt).width / (maxBw - u * 4)) || 1
          const bw = Math.min(maxBw, c.measureText(prompt).width + u * 4)
          const bh = rows * fs * 1.45 + u * 2.4
          const x = inner.x + inner.w - bw - u * 0.5
          const y = inner.y + u * 1
          stick(sx, x + bw, y + bh, kin(sx, 0.3, 0.4), () => {
            bubble(sx, x, y, bw, bh, pal.pop, true, 412)
            para(sx, prompt, x + u * 2, y + u * 1.2 + fs * 0.7, { size: fs, maxW: bw - u * 4, color: pal.paper, lines: 3, n: n1 })
          })
        }
        // AI 的回答
        if (sx.T > t1 + 0.2) {
          setH(c, fs, 'mk')
          const rows = Math.min(3, Math.ceil(c.measureText(reply).width / (maxBw - u * 6)) || 1)
          const bw = Math.min(maxBw, c.measureText(reply).width + u * 6)
          const bh = rows * fs * 1.45 + u * 2.4
          const x = inner.x + u * 0.5
          const y = inner.y + inner.h * 0.38
          stick(sx, x, y + bh, kin(sx, t1 + 0.2, 0.4), () => {
            bubble(sx, x, y, bw, bh, pal.artFill, false, 413)
            sparkle(sx, x + u * 2, y + u * 1.6, u * 1.2, pal.pop, { line: null, seed: 414 })
            if (sx.T < tr) {
              for (let i = 0; i < 3; i++) dot(c, x + u * 5 + i * u * 2, y + bh / 2, u * 0.6 * (0.7 + 0.3 * Math.sin(sx.t * 9 - i)), pal.artInk)
            } else para(sx, reply, x + u * 4, y + u * 1.2 + fs * 0.7, { size: fs, maxW: bw - u * 6, color: pal.ink, lines: 3, n: (sx.T - tr) * cps2 })
          })
        }
        if (result) {
          const kk = kin(sx, t2 + 0.25, 0.5)
          const rw = Math.min(inner.w * 0.8, noteW(c, result, fs * 1.1, 'dy') + u * 9)
          const rx = inner.x + (inner.w - rw) / 2
          const ry = inner.y + inner.h - u * 6.2
          stick(sx, rx + rw / 2, ry + u * 2.6, kk, () => {
            plate(sx, rx, ry, rw, u * 5.2, u * 2.6, { fill: pal.bg, line: pal.ink, seed: 415, lw: u * 0.32 })
            tick(sx, rx + u * 3.2, ry + u * 2.6, u * 3, pal.pop, kin(sx, t2 + 0.5, 0.3), 416)
            note(sx, result, rx + u * 5.8, ry + u * 2.7, { size: fs * 1.1, color: pal.ink, font: 'dy', maxW: rw - u * 7 })
          }, { rot: 0.2 })
          confetti(sx, rx + rw / 2, ry + u * 2.6, rw / 2 + u * 3, u * 5, 5, kin(sx, t2 + 0.5, 0.8), 417)
        }
      })
    }
  },
  {
    id: 'terminal',
    cn: '命令行',
    note: '一扇深墨色的命令行窗口：「$」后面一个字一个字敲出命令，回车后输出一行行冒出来（打勾的行是薄荷色），最后光标闪着；讲装工具、跑渲染',
    cat: 'demo',
    sec: 5.5,
    still: 3.4,
    params: [T('title', '窗口标题', 'Terminal'), T('cmd', '命令（换行分行）', 'npx remotion skills add'), T('out', '输出（换行分行，✓ 开头的行变成薄荷色）', '正在下载技能包…\n✓ remotion-best-practices\n✓ remotion-create\n✓ 装好了，去跟 AI 说话吧')],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -16 },
      { at: 0.35, sfx: 'keyboard', gain: -15 },
      { at: 1.5, sfx: 'click', gain: -16 }
    ],
    draw: (sx) => {
      const { u, pal } = sx
      const b = mainBox(sx, 0.74, 0.7)
      const cmds = linesOf(sx.s('cmd')).filter(Boolean).slice(0, 3)
      const outs = linesOf(sx.s('out')).filter(Boolean).slice(0, 6)
      const total = cmds.reduce((a, l) => a + l.length + 1, 0)
      const cps = Math.max(14, total / 1.1)
      const ty = typed(cmds, sx.T, 0.35, cps)
      const tEnd = 0.35 + total / cps
      stickBox(sx, b, 0, () => {
        const inner = win(sx, b.x, b.y, b.w, b.h, { title: sx.s('title'), dark: true, seed: 421 })
        const rowsN = cmds.length + outs.length
        const maxLen = Math.max(16, ...cmds.map((l) => l.length + 2), ...outs.map((l) => l.length))
        const fs = Math.min(u * 3.4, inner.w / (maxLen * 0.62), inner.h / (Math.max(5, rowsN) * 1.5))
        const lh = fs * 1.5
        let y = inner.y + lh * 0.7
        cmds.forEach((cmd, i) => {
          if (ty.shown[i] <= 0 && ty.cur !== i && !ty.done && ty.cur < i) return
          note(sx, '$', inner.x + u * 0.4, y, { size: fs, color: pal.pop, font: 'mono' })
          const end = codeLine(sx, cmd, inner.x + u * 0.4 + fs * 1.3, y, fs, ty.shown[i], true)
          if (ty.cur === i) caret(sx, end, y, fs)
          y += lh
        })
        outs.forEach((line, i) => {
          const k = kin(sx, tEnd + 0.25 + i * 0.32, 0.2)
          if (k <= 0.002) return
          const ok = /^[✓✔√]/.test(line)
          note(sx, line, inner.x + u * 0.4, y, { size: fs, color: ok ? pal.art : pal.slabFg, font: 'mono', a: k, maxW: inner.w - u })
          y += lh
        })
        if (ty.done && kin(sx, tEnd + 0.25 + outs.length * 0.32, 0.1) > 0) {
          note(sx, '$', inner.x + u * 0.4, y, { size: fs, color: pal.pop, font: 'mono' })
          caret(sx, inner.x + u * 0.4 + fs * 1.2, y, fs)
        }
      }, 0.05)
    }
  },
  {
    id: 'wave',
    cn: '按文字剪',
    note: '上面一排字卡（转写出来的一句话），下面对齐着一条声音波形；口癖那几个字被玫红笔划掉，剪刀落下，字卡和下面那截波形一起缩没、后面的往左合拢：讲「删字 = 剪视频」',
    cat: 'demo',
    sec: 6,
    still: 3.4,
    params: [T('title', '窗口标题', '转写剪辑'), T('text', '一句话（空格分词）', '大家好 嗯 今天 那个 我们 聊聊 AI 剪辑'), T('cut', '要删掉的词（/ 分开）', '嗯/那个'), T('label', '下面胶带上的字（空 = 不要）', '删掉文字 = 剪掉这段声音')],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -16 },
      { at: 1.3, sfx: 'swipe', gain: -16 },
      { at: 1.9, sfx: 'snap', gain: -13 }
    ],
    draw: (sx) => {
      const { c, u, pal, T } = sx
      const b = mainBox(sx, 0.78, 0.62)
      const words = sx.s('text').split(/\s+/).filter(Boolean).slice(0, 12)
      const cut = new Set(list(sx.s('cut')))
      const label = sx.s('label')
      const n = words.length
      if (!n) return
      const close = 1 - Math.pow(1 - c01((T - 1.95) / 0.55), 3)
      stickBox(sx, b, 0, () => {
        const inner = win(sx, b.x, b.y, b.w, b.h, { title: sx.s('title'), seed: 431 })
        const lens = words.map((x) => Math.max(1.4, Array.from(x).length + 0.8))
        const widthOf = (i: number): number => lens[i] * (cut.has(words[i]) ? 1 - close : 1)
        const tot0 = lens.reduce((a, x) => a + x, 0)
        const scale = inner.w / tot0
        const fs = Math.min(u * 3.3, scale * 0.82, inner.h * 0.16)
        const chipY = inner.y + inner.h * 0.24
        const waveY = inner.y + inner.h * 0.68
        const waveH = inner.h * 0.24
        let x = inner.x
        words.forEach((wd, i) => {
          const ww = widthOf(i) * scale
          const isCut = cut.has(wd)
          const k = kin(sx, 0.25 + i * 0.07, 0.35)
          if (ww > u * 0.5 && k > 0.002) {
            const cw = ww - u * 0.8
            stick(sx, x + ww / 2, chipY, k, () => {
              plate(sx, x + u * 0.4, chipY - fs * 0.95, cw, fs * 1.9, u * 0.8, { fill: isCut ? pal.paper : pal.artFill, line: isCut ? pal.pop : null, lw: u * 0.3, seed: 440 + i })
              c.save()
              c.beginPath()
              c.rect(x + u * 0.4, chipY - fs, cw, fs * 2)
              c.clip()
              note(sx, wd, x + ww / 2, chipY + u * 0.1, { size: fs, color: pal.ink, align: 'center', font: 'dy' })
              c.restore()
              if (isCut) {
                const ks = kin(sx, 1.3 + [...cut].indexOf(wd) * 0.15, 0.3)
                const zz: Pt[] = []
                for (let j = 0; j <= 6; j++) zz.push([x + u * 0.4 + (cw * j) / 6, chipY + (j % 2 ? -fs * 0.25 : fs * 0.25)])
                inkLine(sx, zz, pal.pop, u * 0.5, { k: ks, seed: 450 + i })
              }
            }, { rot: 0, from: 0.7 })
          }
          // 波形：这一截的竖条
          if (ww > 0.5) {
            const bars = Math.max(2, Math.round(ww / (u * 1.1)))
            const kw = kin(sx, 0.5 + i * 0.05, 0.4)
            for (let j = 0; j < bars; j++) {
              const bx = x + ((j + 0.5) / bars) * ww
              const amp = (0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + j * 0.9) * H(i * 13 + j, 460))) * (isCut ? 0.45 : 1)
              const bh = waveH * amp * kw
              if (bh > 0.5) inkLine(sx, [[bx, waveY - bh / 2], [bx, waveY + bh / 2]], isCut ? pal.pop : pal.artInk, Math.max(1.5, u * 0.42), { seed: 470 + i * 7 + j, taper: 0.3 })
            }
          }
          x += ww
        })
        // 剪刀
        const ki = kin(sx, 1.7, 0.3)
        if (ki > 0.002 && close < 0.9) {
          let cx = inner.x
          for (let i = 0; i < n; i++) {
            if (cut.has(words[i])) break
            cx += widthOf(i) * scale
          }
          c.save()
          c.globalAlpha *= c01(ki * 3) * (1 - close)
          kIcon(c, 'scissors', cx, lerp(inner.y, waveY, bk(ki)), u * 4, pal.pop, { lw: 2.6, rot: Math.PI / 2 })
          c.restore()
        }
      })
      if (label) stick(sx, sx.w / 2, b.y + b.h + u * 3.4, kin(sx, 2.5, 0.5), () => tape(sx, label, sx.w / 2, b.y + b.h + u * 3.4, { size: u * 2.9, rot: 0.02, seed: 480, maxW: sx.w * 0.8 }))
    }
  },
  {
    id: 'license',
    cn: '许可证',
    note: '左边一枚手画的盾形徽章（许可名字），右边几条规则一条条出来：能做的打薄荷勾、不能做的画玫红叉；讲开源协议、收费规则',
    cat: 'demo',
    sec: 5.5,
    still: 3,
    params: [T('name', '许可名字', 'Remotion 许可'), T('note', '徽章下面的小字', '看公司人数'), T('ok', '可以（/ 分开）', '个人用免费/3 人以内的公司免费/非营利组织免费'), T('no', '不行 / 要付费（/ 分开）', '4 人以上的公司要买授权')],
    sounds: [
      { at: 0.05, sfx: 'stamp', gain: -13 },
      { at: 0.9, sfx: 'correct', gain: -17 },
      { at: 2.1, sfx: 'tap', gain: -15 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const P = sx.P
      const oks = list(sx.s('ok')).slice(0, 4)
      const nos = list(sx.s('no')).slice(0, 3)
      const rows = [...oks.map((s) => ({ s, ok: true })), ...nos.map((s) => ({ s, ok: false }))]
      const bx = P ? w / 2 : w * 0.26
      const by = P ? h * 0.26 : h * 0.47
      const R = u * (P ? 12 : 15)
      // 盾：上边微微拱起、两边直下、下面收成尖
      const shield = (ox: number, oy: number): Pt[] => {
        const s: Pt[] = [
          [ox - R * 0.85, oy - R * 0.9],
          [ox, oy - R * 1.02],
          [ox + R * 0.85, oy - R * 0.9],
          [ox + R * 0.85, oy + R * 0.05],
          [ox + R * 0.55, oy + R * 0.6],
          [ox, oy + R * 1.02],
          [ox - R * 0.55, oy + R * 0.6],
          [ox - R * 0.85, oy + R * 0.05]
        ]
        return s
      }
      const k0 = kin(sx, 0, 0.55)
      stick(sx, bx, by, k0, () => {
        smooth(c, wob(shield(bx, by), sx.amp, 491, sx.bo), true)
        c.fillStyle = pal.paper
        c.fill()
        const [dx, dy] = misreg(sx, 1.2)
        const sh = shield(bx + dx, by + dy)
        inkLine(sx, [...sh, sh[0], sh[1]], pal.line, u * 0.55, { seed: 492, taper: 0.5 })
        artIcon(sx, 'license', bx, by - R * 0.38, R * 0.5, { seed: 493 })
        note(sx, sx.s('name'), bx, by + R * 0.12, { size: Math.min(u * 3.4, R * 0.21), color: pal.ink, align: 'center', font: 'dy', maxW: R * 1.45 })
        note(sx, sx.s('note'), bx, by + R * 0.45, { size: Math.min(u * 2.4, R * 0.15), color: pal.inkSoft, align: 'center', maxW: R * 1.3 })
      }, { rot: -0.3 })
      const rx = P ? w * 0.1 : w * 0.46
      const rw = P ? w * 0.8 : w * 0.46
      const top = P ? h * 0.5 : h * 0.5 - (rows.length * u * 8.5) / 2
      const rh = Math.min(u * 8.5, (P ? h * 0.44 : h * 0.8) / Math.max(1, rows.length))
      rows.forEach((r, i) => {
        const at = 0.7 + i * 0.35
        const k = kin(sx, at, 0.45)
        const y = top + rh * (i + 0.5)
        stick(sx, rx + rw / 2, y, k, () => {
          plate(sx, rx, y - rh * 0.38, rw, rh * 0.76, u * 1, { fill: r.ok ? pal.paper : pal.artFill, line: r.ok ? pal.line : pal.pop, lw: u * 0.32, seed: 500 + i })
          if (r.ok) tick(sx, rx + u * 3, y, u * 3, pal.artInk, kin(sx, at + 0.25, 0.3), 510 + i)
          else cross(sx, rx + u * 3, y, u * 2.6, pal.pop, kin(sx, at + 0.25, 0.3), 510 + i)
          note(sx, r.s, rx + u * 6, y + u * 0.15, { size: Math.min(u * 3, rh * 0.38), color: pal.ink, maxW: rw - u * 7.5 })
        }, { rot: 0.06, from: 0.7 })
      })
    }
  },
  {
    id: 'table',
    cn: '对比表',
    note: '一张手画的对比表：表头一条薄荷色，列名是几个项目，左边一列是比较项，格子一行行填出来（写 ✓ / ✗ 的格子画成手绘勾叉），线条手抖；横着比几个方案',
    cat: 'demo',
    sec: 6,
    still: 3.4,
    params: [
      T('cols', '列名（/ 分开，2–4 个）', 'Remotion/HyperFrames/Motion Canvas'),
      T('rows', '比较项（/ 分开，2–5 个）', '写法/预览/许可'),
      T('cells', '格子（每行用 | 分开，行内用 / 分开；✓ ✗ 画成勾叉）', 'React/HTML + GSAP/TypeScript|Studio/Studio/编辑器|按人数授权/Apache-2.0/MIT')
    ],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -16 },
      { at: 0.8, sfx: 'tick', gain: -17 },
      { at: 1.5, sfx: 'tick', gain: -17 },
      { at: 2.2, sfx: 'tick', gain: -17 }
    ],
    draw: (sx) => {
      const { u, pal } = sx
      const cols = sepCells(sx.s('cols')).filter(Boolean).slice(0, 4)
      const rows = sepCells(sx.s('rows')).filter(Boolean).slice(0, 5)
      const cells = sepRows(sx.s('cells')).map(sepCells)
      const nc = cols.length
      const nr = rows.length
      if (!nc || !nr) return
      const b = mainBox(sx, 0.8, 0.72)
      stickBox(sx, b, 0, () => {
        plate(sx, b.x, b.y, b.w, b.h, u * 1.6, { seed: 521, lw: u * 0.5 })
        const pad = u * 1.6
        const x0 = b.x + pad
        const y0 = b.y + pad
        const W = b.w - pad * 2
        const Hh = b.h - pad * 2
        const lab = W * (sx.P ? 0.24 : 0.2)
        const cw = (W - lab) / nc
        const hh = Math.min(u * 7, Hh * 0.22)
        const rh = (Hh - hh) / nr
        plate(sx, x0, y0, W, hh, u * 1, { fill: pal.artFill, line: null, seed: 522 })
        const fsH = Math.min(u * 3.2, cw / 6.5, hh * 0.44)
        cols.forEach((name, j) => note(sx, name, x0 + lab + cw * (j + 0.5), y0 + hh / 2 + u * 0.1, { size: fsH, color: pal.ink, align: 'center', font: 'dy', maxW: cw - u * 1.2, a: kin(sx, 0.2 + j * 0.1, 0.4) }))
        const lk = kin(sx, 0.3, 0.6)
        for (let j = 1; j <= nc; j++) inkLine(sx, [[x0 + lab + cw * (j - 1), y0 + u * 0.5], [x0 + lab + cw * (j - 1), y0 + Hh - u * 0.5]], pal.ink, Math.max(1, u * 0.18), { k: lk, seed: 530 + j, a: 0.55 })
        for (let i = 0; i < nr; i++) inkLine(sx, [[x0 + u * 0.5, y0 + hh + rh * i], [x0 + W - u * 0.5, y0 + hh + rh * i]], pal.ink, Math.max(1, u * 0.18), { k: lk, seed: 540 + i, a: 0.55 })
        const fs = Math.min(u * 3, cw / 7, rh * 0.34)
        rows.forEach((r, i) => {
          const at = 0.6 + i * 0.5
          const y = y0 + hh + rh * (i + 0.5)
          note(sx, r, x0 + u * 1, y + u * 0.1, { size: fs, color: pal.inkSoft, maxW: lab - u * 1.6, a: kin(sx, at, 0.3) })
          for (let j = 0; j < nc; j++) {
            const v = cells[i]?.[j] ?? ''
            const k = kin(sx, at + 0.08 * (j + 1), 0.35)
            const x = x0 + lab + cw * (j + 0.5)
            if (/^[✓✔√]$/.test(v)) tick(sx, x, y, Math.min(rh * 0.6, u * 3.4), pal.artInk, k, 550 + i * 5 + j)
            else if (/^[✗✘×xX]$/.test(v)) cross(sx, x, y, Math.min(rh * 0.5, u * 3), pal.pop, k, 550 + i * 5 + j)
            else para(sx, v, x, y - (v.length * fs * 0.95 > cw - u * 1.6 ? fs * 0.65 : 0) + u * 0.1, { size: fs, maxW: cw - u * 1.6, color: pal.ink, align: 'center', lines: 2, a: c01(k * 2), lh: 1.3 })
          }
        })
      })
    }
  },
  {
    id: 'stack',
    cn: '图层',
    note: '几块斜着放的方形图层（奶油黄 / 薄荷 / 玫红）从下往上叠起来，然后上下拉开，每层右边一条引线写名字和说明，下面一张代码胶带：讲「一层结构、一层样式、一层动画」',
    cat: 'demo',
    sec: 6,
    still: 3.2,
    params: [T('layers', '图层（从下往上，/ 分开，名字：说明）', 'HTML：画面里有什么/CSS：长什么样/GSAP：什么时候动'), T('code', '下面的代码胶带（空 = 不要）', 'data-start="2" data-duration="4"')],
    sounds: [
      { at: 0.05, sfx: 'pop', gain: -16 },
      { at: 0.4, sfx: 'pop', gain: -17 },
      { at: 0.75, sfx: 'pop', gain: -17 },
      { at: 1.3, sfx: 'whoosh-up', gain: -17 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const layers = list(sx.s('layers')).slice(0, 4)
      const n = layers.length
      if (!n) return
      const P = sx.P
      const cx = P ? w * 0.5 : w * 0.33
      const size = Math.min(P ? w * 0.42 : w * 0.24, h * 0.36)
      const spread = 1 - Math.pow(1 - kin(sx, 1.2, 0.9), 3)
      const gap = lerp(u * 2.2, P ? h * 0.1 : h * 0.15, spread)
      const midY = h * (P ? 0.34 : 0.5)
      const fills = [pal.paper, pal.artFill, pal.pop, pal.bg]
      const yOf = (i: number): number => midY + ((n - 1) / 2 - i) * gap
      for (let i = 0; i < n; i++) {
        const k = kin(sx, i * 0.35, 0.5)
        if (k <= 0.002) continue
        const y = yOf(i) - (1 - bk(k)) * u * 8
        c.save()
        c.globalAlpha *= c01(k * 3)
        c.translate(cx, y)
        c.scale(1, 0.52)
        c.rotate(Math.PI / 4)
        plate(sx, -size / 2, -size / 2, size, size, u * 1.5, { fill: fills[i % fills.length], seed: 560 + i, lw: u * 0.6, line: i % 3 === 2 ? pal.paper : pal.line })
        c.restore()
      }
      layers.forEach((s, i) => {
        const [name, desc] = pair(s)
        const k = kin(sx, 1.5 + i * 0.25, 0.45)
        if (k <= 0.002) return
        const y = yOf(i)
        const ax = cx + size * 0.72
        const tx = P ? w * 0.94 : w * 0.6
        if (!P) inkLine(sx, [[ax, y], [tx - u * 1.5, y]], pal.ink, u * 0.3, { k, seed: 570 + i })
        const lx = P ? cx + size * 0.75 : tx
        const align: CanvasTextAlign = 'left'
        if (P) {
          note(sx, name, lx, y - u * 1.7, { size: u * 3.2, color: pal.onBg, font: 'dy', a: k, maxW: w * 0.94 - lx })
          note(sx, desc, lx, y + u * 1.9, { size: u * 2.5, color: pal.onBg, a: k, maxW: w * 0.94 - lx })
        } else {
          note(sx, name, lx, y - u * 2, { size: u * 3.8, color: pal.onBg, font: 'dy', align, a: k, maxW: w * 0.36 })
          note(sx, desc, lx, y + u * 2.3, { size: u * 2.9, color: pal.onBg, align, a: k, maxW: w * 0.36 })
        }
      })
      const code = sx.s('code')
      if (code) {
        const ty = P ? h * 0.76 : h * 0.88
        stick(sx, w / 2, ty, kin(sx, 1.5 + n * 0.25 + 0.2, 0.5), () => {
          const tw = Math.min(w * 0.84, noteW(c, code, u * 2.2, 'mono') + u * 4)
          plate(sx, w / 2 - tw / 2, ty - u * 2.4, tw, u * 4.8, u * 0.8, { fill: pal.slab, line: pal.line, seed: 580 })
          codeLine(sx, code, w / 2 - tw / 2 + u * 2, ty + u * 0.1, Math.min(u * 2.2, (tw - u * 4) / (code.length * 0.6)), code.length, true)
        }, { rot: 0.1 })
      }
    }
  },
  {
    id: 'cards',
    cn: '功能三连',
    note: '三张略歪的纸卡依次贴上来（横屏并排、竖屏上下）：每张上面一个薄荷线稿图标、一个标题、一行说明；列功能、列项目、列步骤都行',
    cat: 'demo',
    sec: 5.5,
    still: 2.6,
    params: [T('items', '三张卡（/ 分开，图标:标题:说明）', 'scissors:自动粗剪:去停顿、去口癖/captions:自动字幕:逐字对齐/music:自动配乐:跟着节奏卡点'), T('title', '上面的标题（空 = 不要）', '')],
    sounds: [
      { at: 0.1, sfx: 'pop', gain: -15 },
      { at: 0.5, sfx: 'pop', gain: -16 },
      { at: 0.9, sfx: 'pop', gain: -16 }
    ],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const its = list(sx.s('items')).slice(0, 4).map(triple)
      const n = its.length
      if (!n) return
      const P = sx.P
      const title = sx.s('title')
      if (title) blockWords(sx, title, w / 2, h * 0.13, { size: BIG(sx, 0.66), maxW: w * 0.86, lines: 1, tone: 'ink', at: 0, outAt: 'none' })
      const top = title ? h * 0.26 : h * 0.17
      const gap = u * 2.4
      const cw = P ? w * 0.84 : (w * 0.86 - gap * (n - 1)) / n
      const ch = P ? (h * 0.83 - top - gap * (n - 1)) / n : h * 0.83 - top
      const fills = [pal.paper, pal.artFill, pal.paper, pal.artFill]
      its.forEach(([icon, ttl, desc], i) => {
        const x = P ? (w - cw) / 2 : w * 0.07 + i * (cw + gap)
        const y = P ? top + i * (ch + gap) : top
        const k = kin(sx, 0.1 + i * 0.4, 0.55)
        const rot = tiltOf(i * 5 + 2, 0.03)
        stick(sx, x + cw / 2, y + ch / 2, k, () => {
          c.save()
          c.translate(x + cw / 2, y + ch / 2)
          c.rotate(rot)
          c.translate(-(x + cw / 2), -(y + ch / 2))
          plate(sx, x, y, cw, ch, u * 2, { fill: fills[i], seed: 590 + i, lw: u * 0.45 })
          if (P) {
            const ic = Math.min(ch * 0.5, u * 8)
            artIcon(sx, icon || 'sparkles', x + u * 3 + ic / 2, y + ch / 2, ic, { fill: i % 2 ? pal.paper : pal.artFill, seed: 595 + i })
            note(sx, ttl, x + u * 5 + ic, y + ch * 0.36, { size: Math.min(u * 4, ch * 0.22), color: pal.ink, font: 'dy', maxW: cw - ic - u * 7 })
            para(sx, desc, x + u * 5 + ic, y + ch * 0.66, { size: Math.min(u * 2.8, ch * 0.15), maxW: cw - ic - u * 7, color: pal.inkSoft, lines: 2 })
          } else {
            const ic = Math.min(cw * 0.36, ch * 0.3)
            artIcon(sx, icon || 'sparkles', x + cw / 2, y + ch * 0.3, ic, { fill: i % 2 ? pal.paper : pal.artFill, seed: 595 + i })
            note(sx, ttl, x + cw / 2, y + ch * 0.58, { size: Math.min(u * 4.4, cw * 0.13), color: pal.ink, align: 'center', font: 'dy', maxW: cw - u * 3 })
            para(sx, desc, x + cw / 2, y + ch * 0.74, { size: Math.min(u * 2.9, cw * 0.085), maxW: cw - u * 4, color: pal.inkSoft, align: 'center', lines: 3 })
          }
          sparkle(sx, x + cw - u * 2.2, y + u * 2.2, u * 1.6, i % 2 ? pal.pop : pal.art, { k: kin(sx, 0.4 + i * 0.4, 0.4), seed: 599 + i, line: null })
          c.restore()
        }, { rot: 0.25 })
      })
    }
  }
]
