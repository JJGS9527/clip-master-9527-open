/**
 * 元件 · 排版（mtp-）：视频效果「排版」里的版式件拆成单独的全屏动效，叠在任意画面上用——
 * 毛笔 / 粗黑标题、对比标题、口播开场（名片 + 气泡）、名片 + 声波、作者角标 + 内框、REC 取景框、
 * 打勾 / 问题 / 编号清单、时间轴、定位条、字幕框、笔刷色带结语、引号金句、关注结尾、音乐播放器。
 *
 * 画法和「排版」模板是同一份（layoutPb/els*.ts），位置和字号也按模板图量的来：
 * - 尺寸按短边 1%（宽画面按画幅收小一点，和模板一样），「元件大小」整体放大缩小；
 * - 位置跟着画幅走（竖屏按模板图的比例，横屏挪到合适的边），「垂直位置 / 对齐」可以改；
 * - 出场是元件自己收回去（字倒着擦掉、胶囊缩回），不是整体淡出。
 * 参数名避开外层通用控制（x / y / scale / color …）。id / 参数名会存进工程，发布后不能改。
 */
import type { MotionAssetDef } from '../motion'
import type { MotionParamDef } from '../motionParams'
import * as EL from '../layoutPb/els'
import * as UI from '../layoutPb/elsUi'
import { P, clamp, motion, rgba, type M } from './kit'

const { WHITE, INK, YELLOW, SH, FONT, ts } = EL
const NAVY = '#1E3A6E'
const BLUE = '#2F6FE0'
const CORAL = '#F0465A'

// ── 包装 ────────────────────────────────────────────────────────────

/** 排版画笔：u = 短边 1%（宽画面按画幅收小，和视频效果「排版」一样）× 元件大小 */
function gOf(m: M): EL.G {
  const ratio = m.h / Math.max(1, m.w) / (16 / 9)
  const ar = ratio >= 1 ? 1 : Math.max(0.6, Math.pow(ratio, 0.3))
  return { c: m.c, u: m.u * clamp(m.n('decoScale', 1), 0.4, 3) * ar, t: m.t, still: false }
}

/** 这一件的进度：start 秒起、dur 秒走完（缓出），出场时跟着收回去 */
const K = (m: M, start: number, dur: number): number => m.k(start, dur) * (1 - m.X)

/** 组内按单位排：锚点 (ax, ay) 像素，(x, y) 单位 */
const grp =
  (g: EL.G, ax: number, ay: number) =>
    (x: number, y: number): EL.Pt => [ax + x * g.u, ay + y * g.u]

/** 竖屏 / 方屏 / 横屏各取一个值 */
const by3 = (m: M, port: number, square: number, land: number): number => (m.P ? port : m.L ? land : square)

/** 垂直位置（画面高的比例）：0 = 自动 */
const ypos = (): MotionParamDef => P.num('ypos', '垂直位置（0 = 自动）', 0, 0, 0.95, 0.01)
function Y(m: M, port: number, land: number): number {
  const v = m.n('ypos', 0)
  return m.h * (v > 0.02 ? clamp(v, 0.04, 0.96) : m.P ? port : land)
}
const side = (def: string): MotionParamDef =>
  P.pick('side', '对齐', def, [
    ['l', '靠左'],
    ['c', '居中'],
    ['r', '靠右']
  ])
/** 一块宽 w 像素的内容按对齐方式放：左边离画面 left（比例）、右边离画面 1 - right；返回左边 x */
function XL(m: M, w: number, def: string, left: number, right = 1 - left): number {
  const s = m.s('side', def)
  return s === 'c' ? (m.w - w) / 2 : s === 'r' ? m.w * right - w : m.w * left
}
const deco = (): MotionParamDef => P.num('decoScale', '元件大小', 1, 0.6, 1.6, 0.01)

/** 一块渐变压暗（让压在画面上的白字看得清）：dir = 'up' 从下往上淡、'right' 从左往右淡 */
function shadeBand(m: M, dir: 'up' | 'right', from: number, a: number, k: number): void {
  if (k <= 0) return
  const c = m.c
  const gr = dir === 'up' ? c.createLinearGradient(0, m.h, 0, m.h * from) : c.createLinearGradient(0, 0, m.w * from, 0)
  gr.addColorStop(0, `rgba(0,0,0,${(a * k).toFixed(3)})`)
  gr.addColorStop(1, 'rgba(0,0,0,0)')
  c.save()
  c.fillStyle = gr
  if (dir === 'up') c.fillRect(0, m.h * from, m.w, m.h * (1 - from))
  else c.fillRect(0, 0, m.w * from, m.h)
  c.restore()
}

const TPL: MotionAssetDef[] = []
const add = (def: MotionAssetDef): void => {
  TPL.push(def)
}

// ═══════════════════════════════════════════════════════════════════
// 标题
// ═══════════════════════════════════════════════════════════════════

add(
  motion({
    id: 'mtp-brush-title',
    name: '毛笔标题·双股黄笔刷',
    cat: 'template',
    sec: 5,
    build: 1.8,
    exit: 0.5,
    exitMode: 'self',
    note: '左上角白色毛笔字逐行斜着写出，最后一行下面两股黄笔刷一前一后扫过、收笔往上折一小笔（排版「在家也能做」的标题）',
    params: [P.text('t', '标题（换行分行）', '在家也能做\n好吃的！'), P.accent(YELLOW, '笔刷色'), P.color('ink', '字色', WHITE), ypos(), deco()],
    draw(m) {
      const g = gOf(m)
      const text = m.s('t')
      if (!text.trim()) return
      const deg = -12
      const col = m.col('accent', YELLOW)
      const T = grp(g, m.w * by3(m, 0.124, 0.09, 0.07), Y(m, 0.19, 0.22))
      const { rows } = EL.rowsAt(g, text, [T(0, 0), T(1, 15)], [10.6], [deg], ts.brush(10.6, m.col('ink', WHITE), { bold: 0.012, shadow: SH, maxW: m.w * 0.72 }), K(m, 0.1, 1.1))
      const r = rows[rows.length - 1]
      const p1 = EL.onRow(g, r, 0.6, 11.3, true)
      EL.swash2(g, EL.onRow(g, r, -6.25, 12.5), p1, col, K(m, 1.05, 0.5), 1.5, 1.1)
      EL.swashTail(g, p1, deg, col, K(m, 1.45, 0.22), -2.4, -2.2, 0.8)
    }
  })
)

add(
  motion({
    id: 'mtp-hei-title',
    name: '粗黑标题·黄字强调',
    cat: 'template',
    sec: 5,
    build: 1.7,
    exit: 0.5,
    exitMode: 'self',
    note: '左上角两行白色粗黑体逐行写出，*星号*里的字变强调色，最后一行下面一笔白色细笔刷扫过、尾巴回折（排版「如何提升工作效率」的标题）',
    params: [P.text('t', '标题（*强调*，换行分行）', '如何提升\n*工作效率？*'), P.accent(YELLOW, '强调色'), P.color('ink', '字色', WHITE), ypos(), deco()],
    draw(m) {
      const g = gOf(m)
      const text = m.s('t')
      if (!text.trim()) return
      const deg = -10.5
      const line = 'rgba(255,255,255,0.95)'
      const T = grp(g, m.w * by3(m, 0.112, 0.09, 0.07), Y(m, 0.15, 0.2))
      const { rows } = EL.rowsAt(g, text, [T(0, 0), T(0.7, 13.15)], [10.5, 10.4], [deg], ts.hei(10.5, m.col('ink', WHITE), { accent: m.col('accent', YELLOW), shadow: SH, maxW: m.w * 0.72 }), K(m, 0.1, 1))
      const r = rows[rows.length - 1]
      const p1 = EL.onRow(g, r, -9.6, 8.2, true)
      EL.swash(g, ...EL.onRow(g, r, -5, 9.9), ...p1, line, K(m, 1, 0.4), 0.75, 0.2)
      EL.swashTail(g, p1, deg, line, K(m, 1.35, 0.25), 6, 1.6, 0.6)
    }
  })
)

add(
  motion({
    id: 'mtp-vs-title',
    name: '对比标题·前 VS 后',
    cat: 'template',
    sec: 5,
    build: 1.3,
    exit: 0.45,
    exitMode: 'self',
    note: '画面上方左右两段毛笔字依次写出，中间 VS 后面两笔黄笔刷交叉刷过（也可以换成黄色手写 VS）。配对比分屏 / 前后对比用',
    params: [
      P.text('l', '左', '改造前'),
      P.text('r', '右', '改造后'),
      P.pick('look', 'VS 样式', 'splash', [
        ['splash', '黄笔刷交叉'],
        ['hand', '黄色手写']
      ]),
      P.accent(YELLOW, 'VS 色'),
      P.color('ink', '字色', WHITE),
      ypos(),
      deco()
    ],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      const ink = m.col('ink', WHITE)
      const col = m.col('accent', YELLOW)
      const o = ts.brush(11, ink, { stroke: EL.edgeFor(ink), strokeW: 1.1, maxW: m.w * 0.36 })
      const L = m.s('l')
      const R = m.s('r')
      const wl = EL.textW(g, L, { ...o, size: EL.fitSize(g, L, o) })
      const wr = EL.textW(g, R, { ...o, size: EL.fitSize(g, R, o) })
      const gap = 11 * u
      const vx = m.w / 2 + (wl - wr) / 2
      const vy = Y(m, 0.14, 0.15)
      EL.title(g, L, vx - gap, vy + 1.5 * u, { ...o, align: 'right', rot: -4 }, K(m, 0.1, 0.55))
      EL.title(g, R, vx + gap, vy - 1.5 * u, { ...o, align: 'left', rot: -4 }, K(m, 0.4, 0.55))
      const kv = K(m, 0.65, 0.5)
      if (m.s('look', 'splash') === 'hand') {
        EL.title(g, 'VS', vx, vy, { size: 10.8, family: FONT.hand, weight: 700, italic: true, color: col, rot: -4, shadow: 'rgba(0,0,0,0.25)' }, kv)
        return
      }
      EL.swash(g, vx - 8.5 * u, vy - 5.5 * u, vx + 8 * u, vy + 5.5 * u, col, EL.sub(kv, 0, 0.6), 3.4, 0.1)
      EL.swash(g, vx - 7.5 * u, vy + 6 * u, vx + 8 * u, vy - 6 * u, col, EL.sub(kv, 0.3, 0.9), 3, 0.1)
      EL.title(g, 'VS', vx, vy, { size: 10, family: FONT.black, weight: 900, italic: true, color: INK, rot: -5 }, EL.sub(kv, 0.4, 1))
    }
  })
)

// ═══════════════════════════════════════════════════════════════════
// 名片 / 角标
// ═══════════════════════════════════════════════════════════════════

add(
  motion({
    id: 'mtp-talk-open',
    name: '口播开场·名片 + 对话气泡',
    cat: 'template',
    sec: 5,
    build: 1.6,
    exit: 0.5,
    exitMode: 'self',
    note: '左下先弹出作者名片（圆头像 + 名字 + 白胶囊副标），接着下面一个大白气泡弹开、两行字逐行写出（排版「今天想和你聊聊」那套开场）',
    params: [
      P.text('name', '名字', '小鹿'),
      P.text('sub', '副标', '生活分享'),
      P.text('say', '气泡（换行分行）', '最近我发现了一个\n超级好用的小技巧…'),
      P.accent(WHITE, '气泡色'),
      P.color('ink', '气泡字色', INK),
      side('l'),
      ypos(),
      deco()
    ],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      const say = m.s('say')
      const S0 = 5.8 * u
      const rows = say ? say.split('\n') : []
      const bw = rows.length ? EL.widestW(g, rows, { size: 5.8, weight: 700 }) + 2 * 1.34 * S0 : 50 * u
      const bh = rows.length ? S0 + (rows.length - 1) * 1.5 * S0 + 2 * 0.73 * S0 : 0
      const bx = XL(m, bw, 'l', by3(m, 0.0975, 0.08, 0.06))
      const byc = Y(m, 0.86, 0.82)
      // 名片在气泡左上方：头像中心离气泡上沿 17.3 单位、离气泡左边 7.75 单位（参考图量的）
      EL.authorCard(g, m.s('name'), m.s('sub'), bx + 7.75 * u, byc - bh / 2 - 17.3 * u, EL.CARD_STYLES.pill, K(m, 0.15, 0.9), m.w)
      if (rows.length) EL.bubble(g, say, bx + bw / 2, byc, { size: 5.8, color: m.col('ink', INK), bg: m.col('accent', WHITE), weight: 700, radius: 9, padX: 1.34, padY: 0.73, lh: 1.5 }, K(m, 0.6, 0.85))
    }
  })
)

add(
  motion({
    id: 'mtp-voice-card',
    name: '名片 + 声波点线',
    cat: 'template',
    sec: 5,
    build: 1.4,
    exit: 0.45,
    exitMode: 'self',
    note: '左下作者名片弹出，右边一串小圆点连成线、中间两簇竖条随声音跳动（排版「诗和远方」的情感语录角）',
    params: [P.text('name', '名字', '阿远'), P.text('sub', '副标', '情感语录'), P.accent(WHITE, '声波色'), P.flag('shade', '底部压暗', true), ypos(), deco()],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      const cy = Y(m, 0.82, 0.8)
      if (m.b('shade', true)) shadeBand(m, 'up', 0.55, 0.5, K(m, 0, 0.6))
      const n: EL.AuthorCardOpt = { r: 7.25, size: 4, gap: 3.15, dy: -2.25, sub: 3.65, subDy: 3.65, shadow: SH }
      const cx = m.w * by3(m, 0.0575, 0.06, 0.05) + 7.25 * u
      EL.authorCard(g, m.s('name'), m.s('sub'), cx, cy, n, K(m, 0.1, 0.8), m.w)
      const x0 = Math.max(cx + EL.authorCardRight(g, m.s('name'), m.s('sub'), n) + 8 * u, m.w * 0.5)
      const x1 = Math.min(x0 + 44.1 * u, m.w - 4 * u)
      const L = x1 - x0
      if (L < 12 * u) return
      UI.waveLine(g, x0, x1, cy + 9 * u, 6.9 * u, rgba(m.col('accent', WHITE), 0.9), [[x0 + L * 0.068, x0 + L * 0.42], [x0 + L * 0.646, x0 + L * 0.9]], K(m, 0.6, 0.7))
    }
  })
)

add(
  motion({
    id: 'mtp-author-corner',
    name: '作者角标 + 内框',
    cat: 'template',
    sec: 5,
    build: 1,
    exit: 0.4,
    exitMode: 'self',
    note: '整屏内缩一圈细白圆角框，右上角作者名片（头像 + 名字 + 副标）弹出（口播排版的统一角标）',
    params: [P.text('name', '名字', '阿杰'), P.text('sub', '副标', '职场干货'), P.flag('frame', '内框', true), P.accent(WHITE, '颜色'), deco()],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      const col = m.col('accent', WHITE)
      const kf = K(m, 0, 0.6)
      if (m.b('frame', true) && kf > 0) {
        const c = m.c
        const ins = 3.4 * m.u
        c.save()
        c.globalAlpha *= kf
        c.beginPath()
        c.roundRect(ins, ins, m.w - ins * 2, m.h - ins * 2, 2.2 * m.u)
        EL.strokeIt(c, rgba(col, 0.55), Math.max(1, 0.25 * m.u))
        c.restore()
      }
      const name = m.s('name')
      const subText = m.s('sub')
      const n: EL.AuthorCardOpt = { r: 7.75, size: 4.2, gap: 2.4, dy: -2.15, sub: 3.5, subDy: 2.85, ink: col, shadow: SH }
      if (!name && !subText) return
      // 右上角：名片整块（头像 + 字）右边离画面右边 5 单位
      const right = EL.authorCardRight(g, name, subText, n)
      const ax = Math.min(m.w * by3(m, 0.7025, 0.72, 0.8), m.w - 5 * u - right)
      EL.authorCard(g, name, subText, ax, m.h * by3(m, 0.098, 0.12, 0.13), n, K(m, 0.25, 0.8), m.w)
    }
  })
)

add(
  motion({
    id: 'mtp-rec-frame',
    name: 'REC 录制取景框',
    cat: 'template',
    sec: 5,
    build: 0.9,
    exit: 0.4,
    exitMode: 'self',
    note: '四角取景框从角上伸出来，右上 ● REC 红点一秒一闪，左上满格电池，左下时间码跟着片段走（排版「Daily Vlog」的录制界面）',
    params: [P.accent(WHITE, '颜色'), P.flag('battery', '电池', true), P.flag('timecode', '时间码', true), deco()],
    draw(m) {
      const g = gOf(m)
      const mm = 4.4 * g.u
      UI.recUI(g, mm, mm, m.w - mm * 2, m.h - mm * 2, { time: m.b('timecode', true) ? 'auto' : undefined, battery: m.b('battery', true), size: 6.4, len: 8, col: m.col('accent', WHITE) }, K(m, 0, 0.8))
    }
  })
)

// ═══════════════════════════════════════════════════════════════════
// 清单
// ═══════════════════════════════════════════════════════════════════

add(
  motion({
    id: 'mtp-checks',
    name: '干货打勾清单',
    cat: 'template',
    sec: 5,
    build: 1.8,
    exit: 0.5,
    exitMode: 'self',
    note: '画面右侧一条一条打上大号黄勾、字跟着写出（勾可以换成实心方块勾 / 空心圆圈勾），排版「干货清单」那一列',
    params: [
      P.text('list', '清单（/分隔）', '时间管理/工具推荐/实用技巧'),
      P.pick('look', '勾的样式', 'tick', [
        ['tick', '大号黄勾'],
        ['fill', '实心方块勾'],
        ['ring', '空心圆圈勾']
      ]),
      P.accent(YELLOW, '勾的颜色'),
      P.color('ink', '字色', WHITE),
      side('r'),
      ypos(),
      deco()
    ],
    draw(m) {
      const g = gOf(m)
      const items = EL.listOf(m.s('list')).slice(0, 8)
      if (!items.length) return
      const o = UI.checksLook(m.s('look', 'tick'), m.col('accent', YELLOW), m.col('ink', WHITE))
      const tx = UI.checksTextX(o) * g.u
      const W = tx + Math.min(m.w * 0.5, EL.widestW(g, items, o))
      const x = m.s('side', 'r') === 'r' ? Math.min(m.w * by3(m, 0.536, 0.56, 0.6), m.w * 0.95 - W) : XL(m, W, 'r', 0.08)
      UI.checks(g, items, x, Y(m, 0.385, 0.36), { ...o, maxW: m.w * 0.95 - x - tx }, K(m, 0.3, 1.3))
    }
  })
)

add(
  motion({
    id: 'mtp-q-list',
    name: 'Q 问题清单 + 灯泡',
    cat: 'template',
    sec: 5,
    build: 1.8,
    exit: 0.5,
    exitMode: 'self',
    note: '一条条白胶囊从左边滑进来（蓝色圆标 Q + 粗黑问题字），旁边一个亮着的黄灯泡（排版「大家都在问」）',
    params: [
      P.text('list', '问题（/分隔）', '这个方法真的有效吗？/需要准备什么材料？/适合新手吗？/有什么注意事项？'),
      P.accent(BLUE, '圆标色'),
      P.color('bulb', '灯泡色', '#FFC93C'),
      P.flag('showBulb', '灯泡', true),
      side('l'),
      ypos(),
      deco()
    ],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      const items = EL.listOf(m.s('list')).slice(0, 7)
      if (!items.length) return
      const o: UI.PillsOpt = { size: 5, h: 2.62, bg: WHITE, color: INK, weight: 800, badge: 'q', badgeBg: m.col('accent', BLUE), badgeX: 7.5, badgeR: 3.1, badgeSize: 3.6, textX: 15, padR: 9.6, gap: 17, maxW: m.w * 0.62 }
      const W = (15 + 9.6) * u + Math.min(m.w * 0.62, EL.widestW(g, items, o))
      const x = XL(m, W, 'l', by3(m, 0.075, 0.07, 0.07))
      // 参考图：第一条胶囊中线在 0.428 画面高，灯泡在它上面 19.3 单位、靠右（0.88 画面宽）
      const y0 = Y(m, 0.428, 0.38)
      UI.pills(g, items, x, y0, o, K(m, 0.3, 1.3))
      if (m.b('showBulb', true)) {
        const col = m.col('bulb', '#FFC93C')
        const bxc = m.s('side', 'l') === 'r' ? Math.max(x - 9 * u, 8 * u) : Math.min(Math.max(x + W + 10 * u, m.w * 0.82), m.w - 7 * u)
        EL.dBulb(g, bxc, Math.max(y0 - 19.3 * u, 9 * u), 5.6, col, K(m, 0.9, 0.5), rgba(col, 0.35))
      }
    }
  })
)

add(
  motion({
    id: 'mtp-num-list',
    name: '编号胶囊清单 1 2 3',
    cat: 'template',
    sec: 5,
    build: 1.6,
    exit: 0.5,
    exitMode: 'self',
    note: '等宽白胶囊从右边一条条滑进来，左端压一个藏青圆号（1、2、3…），字用同一个藏青色（排版「高效学习法」）',
    params: [P.text('list', '要点（/分隔）', '番茄工作法/费曼学习法/任务清单法'), P.accent('#1F3F7A', '主色'), side('r'), ypos(), deco()],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      const items = EL.listOf(m.s('list')).slice(0, 7)
      if (!items.length) return
      const col = m.col('accent', '#1F3F7A')
      const t0: EL.TS = { size: 4.75, weight: 800 }
      const w = Math.max(46.25, Math.min(m.w * 0.6 / u, EL.widestW(g, items, t0) / u + 17))
      const x = m.s('side', 'r') === 'r' ? Math.min(m.w * by3(m, 0.44, 0.5, 0.56), m.w * 0.96 - w * u) : XL(m, w * u, 'r', 0.08)
      UI.pills(g, items, x, Y(m, 0.526, 0.44), { ...t0, w, h: 2.368, bg: WHITE, color: col, badge: 'num', badgeBg: col, badgeX: 3.4, badgeR: 4, badgeSize: 4.4, textX: 11.9, gap: 15.3, from: 'right' }, K(m, 0.3, 1.2))
    }
  })
)

add(
  motion({
    id: 'mtp-timeline',
    name: '我的一天·时间轴',
    cat: 'template',
    sec: 6,
    build: 2,
    exit: 0.5,
    exitMode: 'self',
    note: '左边一根竖线从上往下长出来，首尾大圆点、第二行小圆点，每行「时间 + 事情」依次写出（排版「我的一天」的日程轴）',
    params: [
      P.text('list', '日程（时间 内容/…）', '07:00 起床早餐/09:00 工作学习/12:30 美食时间/15:00 运动健身/19:00 朋友聚会/22:00 沉浸阅读'),
      P.accent(YELLOW, '圆点色'),
      P.color('ink', '字色', WHITE),
      side('l'),
      ypos(),
      deco()
    ],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      const rows = EL.pairsOf(m.s('list')).slice(0, 9)
      const n = rows.length
      if (!n) return
      const ink = m.col('ink', WHITE)
      const o: EL.TS = { size: 4.7, color: ink, weight: 700, shadow: SH }
      const W = 4.7 * (1 + 3.26) * u + Math.min(m.w * 0.5, EL.widestW(g, rows.map((r) => r[1]), o))
      const top = Y(m, 0.285, 0.2)
      // 每行 16.9 单位（参考图量的），放不下按剩下的高度收
      const per = Math.min(16.9 * u, (m.h - 6 * u - top) / n)
      const dots = rows.map((_, i) => (i === 0 || i === n - 1 ? 1.5 : i === 1 ? 0.8 : 0))
      UI.timeline(g, rows, XL(m, W, 'l', by3(m, 0.0625, 0.07, 0.07)), top, top + per * n, { ...o, dot: m.col('accent', YELLOW), lineCol: rgba(ink, 0.7), lineW: 0.4, timeW: 3.26, timeK: 0.94, dots, maxW: m.w * 0.5 }, K(m, 0.2, 1.6))
    }
  })
)

add(
  motion({
    id: 'mtp-location',
    name: '定位条·这里真的太美了',
    cat: 'template',
    sec: 5,
    build: 1,
    exit: 0.4,
    exitMode: 'self',
    note: '白色圆角条带下沿小尾巴弹出来，左边实心定位标，粗黑地名 / 感叹写在条上（排版「旅行的意义」）',
    params: [P.text('t', '文字', '这里真的太美了！'), P.accent(NAVY, '定位标'), side('r'), ypos(), deco()],
    draw(m) {
      const g = gOf(m)
      const text = m.s('t')
      if (!text) return
      const w = EL.pinBarW(g, text)
      const x = m.s('side', 'r') === 'r' ? Math.min(m.w * by3(m, 0.505, 0.55, 0.6), m.w * 0.96 - w) : XL(m, w, 'r', 0.08)
      EL.pinBar(g, text, x, Y(m, 0.46, 0.42), m.col('accent', NAVY), K(m, 0.2, 0.6))
    }
  })
)

// ═══════════════════════════════════════════════════════════════════
// 字幕 / 结语
// ═══════════════════════════════════════════════════════════════════

add(
  motion({
    id: 'mtp-caption',
    name: '口播字幕框',
    cat: 'template',
    sec: 5,
    build: 1.2,
    exit: 0.45,
    exitMode: 'self',
    note: '画面下方深色半透明圆角框淡入拉开，白字逐行写出；样式可选白描边、四角括号、右下三点（正在说话）',
    params: [
      P.text('say', '字幕（换行分行）', '今天给大家分享几个\n非常实用的方法…'),
      P.pick('look', '样式', 'outline', [
        ['outline', '白描边'],
        ['brackets', '四角括号'],
        ['dots', '三点·正在说']
      ]),
      P.accent(WHITE, '描边色'),
      side('l'),
      ypos(),
      deco()
    ],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      const say = m.s('say')
      if (!say) return
      const look = m.s('look', 'outline')
      const size = look === 'brackets' ? 4.5 : 4.7
      const padX = look === 'brackets' ? 1.2 : 1.255
      const S0 = size * u
      const w = EL.widestW(g, say.split('\n'), { size, weight: 600 }) + padX * 2 * S0 + (look === 'dots' ? S0 * 1.6 : 0)
      const x = XL(m, w, 'l', by3(m, 0.06, 0.07, 0.07)) + w / 2
      const y = Y(m, 0.85, 0.85)
      const k = K(m, 0.15, 0.9)
      if (look === 'brackets') EL.caption(g, say, x, y, { size, brackets: true, align: 'left', radius: 1.2, bg: 'rgba(14,16,22,0.55)', padY: 0.95, lh: 1.45, weight: 600 }, k)
      else if (look === 'dots') EL.caption(g, say, x, y, { size, dots: true, align: 'left', radius: 4, padX, padY: 0.59, lh: 1.54, weight: 600 }, k)
      else EL.caption(g, say, x, y, { size, outline: rgba(m.col('accent', WHITE), 0.85), radius: 4, padX, padY: 0.59, lh: 1.54, align: 'left', weight: 600 }, k)
    }
  })
)

add(
  motion({
    id: 'mtp-band-end',
    name: '笔刷色带结语',
    cat: 'template',
    sec: 5,
    build: 1.2,
    exit: 0.45,
    exitMode: 'self',
    note: '画面下方一块干笔色带从左往右刷开（两头锯齿、带飞白），粗字跟着写出，整条微微往上斜；也可以换成干净的圆角纸条',
    params: [
      P.text('t', '结语（换行分行）', '简单几步，轻松搞定！'),
      P.accent(YELLOW, '色带'),
      P.color('ink', '字色', INK),
      P.pick('look', '样式', 'brush', [
        ['brush', '干笔色带'],
        ['clean', '圆角纸条']
      ]),
      side('l'),
      ypos(),
      deco()
    ],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      const text = m.s('t')
      if (!text) return
      const clean = m.s('look', 'brush') === 'clean'
      const size = 5.4
      const padX = clean ? 0.9 : 1.1
      const w = EL.widestW(g, text.split('\n'), { size, weight: 900 }) + padX * 2 * size * u
      const x = XL(m, w, 'l', by3(m, 0.1, 0.08, 0.08)) + w / 2
      EL.band(g, text, x, Y(m, 0.88, 0.86), { size, bg: m.col('accent', YELLOW), color: m.col('ink', INK), weight: 900, rot: -6, padX, padY: clean ? 0.45 : 0.55, clean, radius: clean ? 1.6 : 0, lift: true, maxW: m.w * 0.86 }, K(m, 0.15, 0.9))
    }
  })
)

add(
  motion({
    id: 'mtp-quote',
    name: '大引号金句',
    cat: 'template',
    sec: 6,
    build: 2,
    exit: 0.5,
    exitMode: 'self',
    note: '画面左侧压暗，大引号弹出，三行白色手写楷体逐行斜着写出，下面一道细笔刷，末尾下引号落下（排版「慢一点」的金句）',
    params: [P.text('t', '金句（换行分行）', '慢一点\n才是生活的\n正确打开方式'), P.accent(WHITE, '引号色'), P.color('ink', '字色', WHITE), P.flag('shade', '左侧压暗', true), ypos(), deco()],
    draw(m) {
      const g = gOf(m)
      const text = m.s('t')
      if (!text.trim()) return
      if (m.b('shade', true)) shadeBand(m, 'right', 0.75, 0.5, K(m, 0, 0.6))
      const n = text.split('\n').length
      const last = (n - 1) * 9.9
      const Q = grp(g, m.w * by3(m, 0.1025, 0.09, 0.08), Y(m, 0.39, 0.34))
      const col = m.col('accent', WHITE)
      EL.quote(g, ...Q(0.75, -13.1), 5.2, col, true, K(m, 0.1, 0.4))
      const rows: EL.Pt[] = Array.from({ length: n }, (_, i) => Q(0, i * 9.9))
      EL.rowsAt(g, text, rows, [6.75], [-7.3], ts.kai(6.75, m.col('ink', WHITE), { weight: 700, bold: 0.03, shadow: SH, maxW: m.w * 0.62 }), K(m, 0.3, 1.1))
      EL.swash(g, ...Q(-2.5, last + 9.3), ...Q(19.25, last + 6.5), rgba(col, 0.92), K(m, 1.35, 0.4), 0.5, 0.1)
      EL.quote(g, ...Q(26.35, last + 8.6), 5.2, col, false, K(m, 1.55, 0.4))
    }
  })
)

add(
  motion({
    id: 'mtp-follow-end',
    name: '感谢观看·关注结尾',
    cat: 'template',
    sec: 6,
    build: 2.2,
    exit: 0.5,
    exitMode: 'self',
    note: '上方白色毛笔「感谢观看 / 下期见！」写出、下面一道细线回勾；中间大头像名片 + 珊瑚红「+ 关注」弹出，最下面点赞 / 评论 / 分享依次跳出（排版的结尾页）',
    params: [
      P.text('t', '标题（换行分行）', '感谢观看\n下期见！'),
      P.text('name', '名字', '阿杰'),
      P.text('sub', '副标', '关注我'),
      // 不能叫 follow：外层通用控制里有「跟随进度」开关叫 follow
      P.text('btn', '关注按钮', '+ 关注'),
      P.text('bar', '互动栏（/分隔）', '点赞/评论/分享'),
      P.accent(CORAL, '按钮色'),
      P.flag('shade', '底部压暗', true),
      deco()
    ],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      if (m.b('shade', true)) shadeBand(m, 'up', 0.5, 0.55, K(m, 0, 0.6))
      const text = m.s('t')
      if (text.trim()) {
        const T = grp(g, m.w * 0.475, m.h * by3(m, 0.155, 0.17, 0.18))
        const line = 'rgba(255,255,255,0.92)'
        const n = text.split('\n').length
        const rows: EL.Pt[] = Array.from({ length: n }, (_, i) => T(1.25 * i, 14.3 * i))
        EL.rowsAt(g, text, rows, [10.6], [-10.5], ts.brush(10.6, WHITE, { bold: 0.012, shadow: SH, maxW: m.w * 0.76 }), K(m, 0.1, 1.1), { center: true })
        const dy = 14.3 * (n - 1) - 14.3
        const p1 = T(20.25, 20.8 + dy)
        EL.swash(g, ...T(-16.6, 28.9 + dy), ...p1, line, K(m, 1.1, 0.4), 0.7, 0.15)
        EL.swashTail(g, p1, -12.4, line, K(m, 1.45, 0.25), 6, 2.6, 0.55)
      }
      // 名片 + 关注一行：竖屏按格宽铺开（头像靠左、按钮靠右），横屏 / 方屏收成居中一组
      const ry = m.h * by3(m, 0.593, 0.6, 0.6)
      const card: EL.AuthorCardOpt = { r: 10.6, ring: 0.75, size: 4.75, gap: 4.65, dy: -2.6, sub: 4.4, subDy: 4, subInk: 'rgba(255,255,255,0.92)', subWt: 600, shadow: SH }
      const [ax, px] = m.P ? [m.w * 0.0815 + 10.6 * u, m.w * 0.921] : [m.w / 2 - 41.95 * u + 10.6 * u, m.w / 2 + 42 * u]
      EL.authorCard(g, m.s('name'), m.s('sub'), ax, ry, card, K(m, 0.9, 0.8), px - 27 * u)
      const btn = m.s('btn')
      if (btn) EL.pill(g, btn, px, ry + 0.3 * u, { size: 4.75, bg: m.col('accent', CORAL), fg: WHITE, weight: 800, w: 25.6, h: 1.98, align: 'right' }, K(m, 1.2, 0.5))
      const labels = EL.listOf(m.s('bar')).slice(0, 5)
      if (!labels.length) return
      const fb: EL.Solid[] = ['heart', 'chat', 'share', 'star', 'bookmark']
      const items = labels.map((l, i): [EL.Solid, string] => [EL.solidByName(l, fb[i]), l])
      UI.socialBar(g, items, m.w / 2, m.h * by3(m, 0.829, 0.83, 0.84), 24 * items.length, { dividers: true, size: 6.67, labelK: 0.66, labelWt: 800 }, K(m, 1.4, 0.9))
    }
  })
)

// ═══════════════════════════════════════════════════════════════════
// 播放器
// ═══════════════════════════════════════════════════════════════════

add(
  motion({
    id: 'mtp-music-bar',
    name: '音乐播放器条',
    cat: 'template',
    sec: 5,
    build: 1.3,
    exit: 0.45,
    exitMode: 'self',
    note: '画面下方一段声波跳起来，细进度条慢慢往前走，再一排「上一首 · 暂停 · 下一首」淡入（排版「短视频海报」的音乐页）',
    params: [P.accent(WHITE, '颜色'), ypos(), deco()],
    draw(m) {
      const g = gOf(m)
      const u = g.u
      const col = m.col('accent', WHITE)
      const W = Math.min(m.w * 0.72, 72 * u)
      UI.musicUI(g, (m.w - W) / 2, Y(m, 0.81, 0.76) - 12.6 * u, W, { lite: true, s: 1.9, ink: col, col }, K(m, 0.2, 1))
    }
  })
)

export const TEMPLATE: MotionAssetDef[] = TPL
