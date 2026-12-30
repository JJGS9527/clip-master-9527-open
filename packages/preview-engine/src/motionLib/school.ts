/**
 * 题材动效 · 学校（sc-）：校园 / 教师 / 学生 / 家长向内容的 30 个包装——上课铃、课程表、成绩单、高考倒计时、
 * 学生证、奖状、公告栏、纸飞机、批改作业、选择题、点名、毕业季、运动会、校园广播……
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  check,
  circle,
  clamp,
  confetti,
  cross,
  dot,
  fillRR,
  glass,
  icon,
  layer,
  lerp,
  lin,
  line,
  lineCount,
  measure,
  mixColor,
  motion,
  onColor,
  paper,
  para,
  photo,
  polyline,
  rgba,
  ripples,
  rng,
  scribbleRing,
  shade,
  sparkle,
  strokeRR,
  text,
  typed,
  zone,
  barcode,
  type Pt
} from './kit'

const RED = '#E53935'
const BLUE = '#2563EB'

const SCHOOL_A: MotionAssetDef[] = [
  motion({
    id: 'sc-bell',
    name: '上课铃响',
    cat: 'school',
    sec: 4.5,
    build: 1.8,
    note: '一只铃铛左右摇晃、荡出一圈圈声波，旁边「叮铃铃——」，下面大字写这节课讲什么。课堂系列开场 / 「上课了」时用',
    params: [P.text('text', '小字', '叮铃铃——上课啦'), P.text('text2', '本节课', '第 3 课 · 一次函数'), P.accent('#FACC15')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FACC15')
      const R = m.P ? u * 8 : u * 7
      const bx = z.cx
      const by = m.P ? z.title - u * 3 : m.h * 0.28
      const k = m.k(0, 0.5, E.outBack)
      ripples(c, bx, by, m.t, 1.1, R * 2.6, acc, u * 0.5, 3)
      c.save()
      c.translate(bx, by - R * 0.9)
      c.rotate(Math.sin(m.t * 11) * 0.32 * Math.exp(-Math.max(0, m.T - 1.4) * 1.5) + Math.sin(m.t * 3) * 0.04)
      c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
      c.translate(0, R * 0.9)
      c.beginPath()
      c.moveTo(-R * 0.75, R * 0.55)
      c.quadraticCurveTo(-R * 0.8, -R * 0.7, 0, -R * 0.78)
      c.quadraticCurveTo(R * 0.8, -R * 0.7, R * 0.75, R * 0.55)
      c.lineTo(R * 0.95, R * 0.72)
      c.lineTo(-R * 0.95, R * 0.72)
      c.closePath()
      c.fillStyle = lin(c, -R, 0, R, 0, [shade(acc, -0.25), shade(acc, 0.25), shade(acc, -0.15)])
      c.shadowColor = HALO
      c.shadowBlur = u * 1.2
      c.fill()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      dot(c, 0, R * 0.86, R * 0.18, shade(acc, -0.4))
      dot(c, 0, -R * 0.86, R * 0.12, shade(acc, -0.3))
      c.restore()
      text(c, m.s('text'), bx, by + R * 1.45, { size: m.P ? u * 3.6 : u * 3.1, weight: 800, color: acc, a: m.k(0.3, 0.4), shadow: HALO, blur: u })
      text(c, m.s('text2'), bx, by + R * 1.45 + u * 6.4, { size: m.P ? u * 6 : u * 5.2, weight: 900, color: '#FFFFFF', a: m.k(0.5, 0.45), maxW: z.W, shadow: HALO, blur: u * 1.2, stroke: 'rgba(0,0,0,0.5)', sw: u * 0.5 })
    }
  }),

  motion({
    id: 'sc-timetable',
    name: '课程表',
    cat: 'school',
    sec: 6,
    build: 2.6,
    note: '一张五天 × 四节的课程表：表头星期，格子按科目上色依次弹出，「今天 / 这节」那一格描边闪烁。讲课表 / 一周安排时用。每天一行用 / 分隔科目',
    params: [
      P.text('text', '标题', '高一（3）班 课程表'),
      P.text('d1', '周一', '语文/数学/英语/物理'),
      P.text('d2', '周二', '数学/化学/语文/体育'),
      P.text('d3', '周三', '英语/物理/数学/美术'),
      P.text('d4', '周四', '化学/语文/生物/英语'),
      P.text('d5', '周五', '数学/英语/历史/班会'),
      P.num('day', '高亮星期几', 3, 1, 5, 1),
      P.num('slot', '高亮第几节', 2, 1, 4, 1),
      P.accent(RED)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const W = m.P ? z.W : m.w * 0.5
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 8 : m.h * 0.15
      const cols = 5
      const rowsN = 4
      const lw = u * 7
      const cw = (W - lw - u * 3) / cols
      const ch = m.P ? u * 7.4 : u * 6.4
      const head = u * 11
      const H = head + ch * (rowsN + 1) + u * 3
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      paper(c, x, y, W, H, u * 1.6, { tone: ['#FFFFFF', '#F3F6FB'], seed: 31 })
      fillRR(c, x, y, W, u * 1.2, [u * 1.6, u * 1.6, 0, 0], acc)
      text(c, m.s('text'), x + W / 2, y + u * 6, { size: m.P ? u * 4 : u * 3.4, weight: 900, color: '#1F2937', maxW: W - u * 4 })
      const days = ['一', '二', '三', '四', '五']
      const palette: Record<string, string> = { 语文: '#F87171', 数学: '#60A5FA', 英语: '#34D399', 物理: '#A78BFA', 化学: '#F59E0B', 生物: '#4ADE80', 历史: '#FB923C', 地理: '#22D3EE', 政治: '#F472B6', 体育: '#2DD4BF', 美术: '#E879F9', 音乐: '#FBBF24', 班会: '#94A3B8' }
      const gx = x + u * 1.5 + lw
      const gy = y + head
      days.forEach((d, j) => text(c, `周${d}`, gx + cw * (j + 0.5), gy + ch / 2, { size: u * 2.4, weight: 800, color: '#374151' }))
      for (let i = 0; i < rowsN; i++) text(c, `第${i + 1}节`, x + u * 1.5 + lw / 2, gy + ch * (i + 1.5), { size: u * 2.1, weight: 700, color: '#6B7280' })
      const hd = Math.round(m.n('day', 3)) - 1
      const hs = Math.round(m.n('slot', 2)) - 1
      for (let j = 0; j < cols; j++) {
        const subs = m.s(`d${j + 1}`).split(/[/／,，、|]+/).map((s) => s.trim())
        for (let i = 0; i < rowsN; i++) {
          const kc = m.k(0.4 + (i + j) * 0.07, 0.35, E.outBack)
          if (kc <= 0) continue
          const s = subs[i] ?? ''
          const col = palette[s] ?? '#CBD5E1'
          const cx0 = gx + cw * j + u * 0.4
          const cy0 = gy + ch * (i + 1) + u * 0.4
          const w = (cw - u * 0.8) * clamp(kc, 0, 1.08)
          const h = (ch - u * 0.8) * clamp(kc, 0, 1.08)
          fillRR(c, cx0 + (cw - u * 0.8 - w) / 2, cy0 + (ch - u * 0.8 - h) / 2, w, h, u * 0.8, rgba(col, 0.22))
          text(c, s, gx + cw * (j + 0.5), gy + ch * (i + 1.5), { size: Math.min(u * 2.7, cw * 0.3), weight: 800, color: shade(col, -0.35), maxW: cw - u })
          if (j === hd && i === hs) {
            const pulse = 0.5 + 0.5 * Math.sin(m.t * 5)
            strokeRR(c, cx0 - u * 0.2, cy0 - u * 0.2, cw - u * 0.4, ch - u * 0.4, u * 0.9, rgba(acc, 0.6 + pulse * 0.4), u * 0.45)
          }
        }
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'sc-report-card',
    name: '成绩单',
    cat: 'school',
    sec: 6.5,
    build: 3,
    note: '一张成绩单：各科分数从 0 滚到目标分，后面一根细进度条按满分比例长出来，最下面总分 + 名次，最后红色「优秀」印章盖下。考试成绩 / 晒分 / 学习成果用。每科写 `科目:分数`',
    params: [P.text('text', '标题', '期中考试成绩单'), P.text('data', '各科（科目:分数）', '语文:126, 数学:142, 英语:138, 物理:91, 化学:88'), P.text('full', '满分（逗号对应各科，留空按 150 / 100 猜）', ''), P.text('rank', '名次', '年级第 12 名'), P.text('stamp', '印章字', '优秀'), P.accent(RED)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const rows = m.s('data').split(/[,，;；\n]+/).map((s) => s.trim()).filter(Boolean).map((s) => {
        const mm = s.match(/^(.*?)[:：]\s*(\d+(?:\.\d+)?)/)
        return mm ? { name: mm[1], v: Number(mm[2]) } : { name: s, v: 0 }
      }).slice(0, 7)
      const fulls = m.s('full').split(/[,，\s]+/).map(Number).filter((v) => v > 0)
      const n = rows.length
      const W = m.P ? z.W * 0.9 : m.w * 0.38
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.12
      const rh = m.P ? u * 6.6 : u * 5.6
      const H = u * 13 + rh * n + u * 12
      const k = m.k(0, 0.55, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 5)
      m.alpha(k)
      paper(c, x, y, W, H, u * 1, { tone: ['#FFFFFF', '#F6F4EF'], seed: 37 })
      text(c, m.s('text'), x + W / 2, y + u * 6, { size: m.P ? u * 4.2 : u * 3.6, weight: 900, fam: 'serif', color: '#1F2430' })
      line(c, x + u * 3, y + u * 10, x + W - u * 3, y + u * 10, 'rgba(30,34,44,0.25)', Math.max(1, u * 0.14))
      let total = 0
      rows.forEach((r, i) => {
        const full = fulls[i] ?? (r.v > 100 || /语|数|英/.test(r.name) ? 150 : 100)
        const ry = y + u * 13 + rh * (i + 0.5)
        const kr = m.k(0.5 + i * 0.22, 0.9, E.out3)
        const shown = r.v * kr
        total += shown
        text(c, r.name, x + u * 4, ry, { size: u * 2.9, weight: 700, color: '#374151', align: 'left' })
        const bx = x + u * 13
        const bw = W - u * 27
        fillRR(c, bx, ry - u * 0.5, bw, u * 1, u * 0.5, 'rgba(30,34,44,0.08)')
        const ratio = clamp(shown / full)
        fillRR(c, bx, ry - u * 0.5, bw * ratio, u * 1, u * 0.5, ratio >= 0.9 ? acc : ratio >= 0.6 ? BLUE : '#9CA3AF')
        text(c, `${Math.round(shown)}`, x + W - u * 4, ry, { size: u * 3.4, weight: 900, fam: 'num', color: ratio >= 0.9 ? acc : '#1F2430', align: 'right' })
      })
      const ty = y + u * 13 + rh * n + u * 4
      line(c, x + u * 3, ty - u * 2.6, x + W - u * 3, ty - u * 2.6, 'rgba(30,34,44,0.25)', Math.max(1, u * 0.14))
      text(c, '总分', x + u * 4, ty + u * 1, { size: u * 3, weight: 800, color: '#374151', align: 'left' })
      const tw = text(c, `${Math.round(total)}`, x + u * 13, ty + u * 1, { size: u * 5, weight: 900, fam: 'num', color: '#1F2430', align: 'left' })
      text(c, m.s('rank'), x + u * 15 + tw, ty + u * 1.3, { size: u * 2.6, weight: 800, color: acc, align: 'left', a: m.k(1.6 + n * 0.22, 0.4) })
      // 印章盖在总分行右侧的空白处，不压住任何一科的分数
      const ks = m.k(1.9 + n * 0.22, 0.22, E.in2)
      if (ks > 0) {
        const r = Math.min(W * 0.11, u * 7)
        c.save()
        c.translate(x + W - r * 1.5, ty + u * 0.6)
        c.rotate(-0.25)
        c.scale(lerp(1.7, 1, ks), lerp(1.7, 1, ks))
        c.globalAlpha = m.A * k * clamp(ks) * 0.85
        c.strokeStyle = acc
        c.lineWidth = r * 0.08
        circle(c, 0, 0, r)
        c.stroke()
        circle(c, 0, 0, r * 0.84)
        c.lineWidth = r * 0.03
        c.stroke()
        text(c, m.s('stamp'), 0, r * 0.05, { size: r * 0.62, weight: 900, fam: 'kai', color: acc, maxW: r * 1.6 })
        c.restore()
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'sc-exam-countdown',
    name: '高考倒计时',
    cat: 'school',
    sec: 5,
    build: 2,
    note: '撕页台历：红色台历头写「距离高考还有」，数字页从上一天翻下来露出今天的天数（翻页带阴影），下面一句口号。高考 / 中考 / 考研冲刺倒计时用',
    params: [P.text('text', '台历头', '距离高考还有'), P.num('days', '天数', 100, 0, 999, 1), P.text('unit', '单位', '天'), P.text('text2', '口号', '不负韶华，金榜题名'), P.accent(RED)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const W = m.P ? u * 50 : u * 42
      const H = W * 0.9
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 10 : m.h * 0.14
      const k = m.k(0, 0.5, E.outBack)
      if (k <= 0) return
      c.save()
      c.translate(z.cx, y + H / 2)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      c.translate(-z.cx, -(y + H / 2))
      const hh = H * 0.24
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x, y, W, H, u * 2, '#FFFFFF')
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      fillRR(c, x, y, W, hh, [u * 2, u * 2, 0, 0], lin(c, 0, y, 0, y + hh, [acc, shade(acc, -0.2)]))
      for (const rx of [x + W * 0.25, x + W * 0.75]) {
        dot(c, rx, y + u * 0.2, u * 1.4, '#3A3F4B')
        fillRR(c, rx - u * 0.5, y - u * 2.4, u * 1, u * 3.2, u * 0.5, '#9AA1AD')
      }
      text(c, m.s('text'), z.cx, y + hh * 0.55, { size: hh * 0.38, weight: 900, color: '#FFFFFF', maxW: W - u * 4 })
      const days = Math.max(0, Math.round(m.n('days', 100)))
      const flip = clamp((m.T - 0.6) / 0.55)
      const bodyY = y + hh
      const bodyH = H - hh
      const numS = bodyH * 0.58
      const unit = m.s('unit', '天')
      const drawNum = (v: number): void => {
        const s = String(v)
        const nw = measure(c, s, { size: numS, weight: 900, fam: 'num' })
        text(c, s, z.cx - u * 2.5, bodyY + bodyH * 0.48, { size: numS, weight: 900, fam: 'num', color: '#1F2430', maxW: W * 0.72 })
        text(c, unit, z.cx - u * 2.5 + Math.min(nw, W * 0.72) / 2 + u * 1.2, bodyY + bodyH * 0.62, { size: numS * 0.28, weight: 800, color: acc, align: 'left' })
      }
      drawNum(days)
      if (flip < 1) {
        c.save()
        c.beginPath()
        c.rect(x, bodyY, W, bodyH)
        c.clip()
        const ang = flip * Math.PI * 0.5
        c.translate(0, bodyY)
        c.scale(1, Math.cos(ang))
        c.translate(0, -bodyY)
        fillRR(c, x, bodyY, W, bodyH, [0, 0, u * 2, u * 2], '#FFFFFF')
        drawNum(days + 1)
        c.fillStyle = `rgba(0,0,0,${(flip * 0.35).toFixed(3)})`
        c.fillRect(x, bodyY, W, bodyH)
        c.restore()
      }
      line(c, x + u * 2, bodyY + u * 0.2, x + W - u * 2, bodyY + u * 0.2, 'rgba(0,0,0,0.12)', Math.max(1, u * 0.2), [u * 0.6, u * 0.5])
      c.restore()
      text(c, m.s('text2'), z.cx, y + H + u * 6, { size: m.P ? u * 4.4 : u * 3.8, weight: 900, color: '#FFFFFF', a: m.k(1.3, 0.5), maxW: z.W, shadow: HALO, blur: u, stroke: rgba(acc, 0.7), sw: u * 0.4 })
    }
  }),

  motion({
    id: 'sc-whiteboard',
    name: '白板板书',
    cat: 'school',
    sec: 6.5,
    build: 3.2,
    note: '一块铝框白板（角上两枚磁铁）滑进来，蓝色马克笔字一行行写出来，最后红笔把第 2 行圈起来。讲题 / 记重点 / 列步骤时用（和「黑板划重点」是两种风格）',
    params: [P.text('text', '标题', '解题思路'), P.text('l1', '第 1 行', '① 先画出受力分析图'), P.text('l2', '第 2 行（会被圈出）', '② 列出 F = ma'), P.text('l3', '第 3 行', '③ 代入数据求加速度'), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const W = m.P ? z.W : m.w * 0.44
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 8 : m.h * 0.15
      const ls = m.P ? u * 4.6 : u * 3.9
      const H = u * 10 + ls * 1.6 * 4
      const k = m.k(0, 0.55, E.out4)
      if (k <= 0) return
      c.save()
      c.translate((1 - k) * u * 12, 0)
      m.alpha(k)
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 3
      fillRR(c, x - u * 1.2, y - u * 1.2, W + u * 2.4, H + u * 2.4, u * 1.4, lin(c, 0, y, 0, y + H, ['#E5E7EB', '#9CA3AF']))
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      fillRR(c, x, y, W, H, u * 0.6, lin(c, x, y, x + W, y + H, ['#FFFFFF', '#F1F5F9']))
      c.fillStyle = 'rgba(255,255,255,0.7)'
      c.beginPath()
      c.moveTo(x + W * 0.55, y)
      c.lineTo(x + W * 0.75, y)
      c.lineTo(x + W * 0.45, y + H)
      c.lineTo(x + W * 0.25, y + H)
      c.closePath()
      c.fill()
      dot(c, x + u * 4, y + u * 3, u * 1.6, '#3B82F6')
      dot(c, x + W - u * 4, y + u * 3, u * 1.6, '#F59E0B')
      const ink = '#1E40AF'
      text(c, m.s('text'), x + u * 9, y + u * 5, { size: ls * 1.05, weight: 700, fam: 'hand', color: ink, align: 'left', maxW: W - u * 16 })
      const lines = [m.s('l1'), m.s('l2'), m.s('l3')]
      lines.forEach((s, i) => {
        const kw = m.k(0.6 + i * 0.75, 0.7, E.lin)
        const ly = y + u * 6 + ls * 1.6 * (i + 1)
        text(c, typed(s, kw), x + u * 5, ly, { size: ls, weight: 700, fam: 'hand', color: ink, align: 'left', maxW: W - u * 9 })
        if (i === 1) {
          const lw = Math.min(W - u * 9, measure(c, s, { size: ls, weight: 700, fam: 'hand' }))
          scribbleRing(c, x + u * 5 + lw / 2, ly, lw / 2 + u * 2.4, ls * 0.85, m.k(2.9, 0.5, E.io2), acc, u * 0.5, 4)
        }
      })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'sc-student-id',
    name: '学生证',
    cat: 'school',
    sec: 5.5,
    build: 2,
    note: '学生证翻过来：先看到背面校徽，卡片一翻露出正面——彩色抬头、照片位（可换图）、姓名 / 班级 / 学号，底部条形码。自我介绍 / 「我是 XX 学校的」开场用',
    params: [P.text('school', '学校', '某某市第一中学'), P.text('text', '姓名', '林小满'), P.text('class', '班级', '高二（5）班'), P.text('no', '学号', '2023 0517'), P.image('img', '照片'), P.accent(BLUE)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', BLUE)
      const W = m.P ? z.W * 0.82 : m.w * 0.34
      const H = W * 0.62
      const cx = m.P ? z.cx : z.R - W / 2
      const cy = m.P ? z.title + u * 4 : m.h * 0.34
      const k = m.k(0, 0.4, E.out3)
      const flip = clamp((m.T - 0.35) / 0.6)
      const sx = Math.abs(Math.cos(flip * Math.PI))
      const front = flip > 0.5
      c.save()
      c.translate(cx, cy + (1 - k) * u * 8)
      c.scale(Math.max(0.02, sx), 1)
      m.alpha(k)
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, -W / 2, -H / 2, W, H, u * 1.6, front ? '#FFFFFF' : lin(c, 0, -H / 2, 0, H / 2, [acc, shade(acc, -0.35)]))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      if (!front) {
        icon(c, 'school', 0, -H * 0.06, H * 0.42, 'rgba(255,255,255,0.92)', { lw: 1.6 })
        text(c, m.s('school'), 0, H * 0.3, { size: H * 0.085, weight: 800, color: '#FFFFFF', maxW: W * 0.8 })
      } else {
        fillRR(c, -W / 2, -H / 2, W, H * 0.24, [u * 1.6, u * 1.6, 0, 0], acc)
        text(c, m.s('school'), -W / 2 + u * 3, -H / 2 + H * 0.12, { size: H * 0.085, weight: 900, color: '#FFFFFF', align: 'left', maxW: W * 0.6 })
        text(c, '学 生 证', W / 2 - u * 3, -H / 2 + H * 0.12, { size: H * 0.075, weight: 800, color: 'rgba(255,255,255,0.9)', align: 'right' })
        const pw = H * 0.46
        const ph = pw * 1.28
        photo(c, m.s('img'), -W / 2 + u * 3, -H / 2 + H * 0.31, pw, ph, u * 0.8, 205)
        const fx = -W / 2 + u * 5 + pw
        const rows: Array<[string, string]> = [
          ['姓名', m.s('text')],
          ['班级', m.s('class')],
          ['学号', m.s('no')]
        ]
        rows.forEach(([kk, v], i) => {
          const ry = -H / 2 + H * 0.38 + i * H * 0.14
          text(c, kk, fx, ry, { size: H * 0.06, weight: 600, color: '#6B7280', align: 'left' })
          text(c, v, fx + H * 0.18, ry, { size: H * (i === 0 ? 0.085 : 0.068), weight: i === 0 ? 900 : 700, fam: i === 2 ? 'num' : 'sans', color: '#111827', align: 'left', maxW: W / 2 - fx - u * 2 + W / 2 - H * 0.2 })
        })
        barcode(c, fx, H / 2 - H * 0.18, W / 2 - fx - u * 3, H * 0.1, 77, '#111827')
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'sc-certificate',
    name: '奖状',
    cat: 'school',
    sec: 6,
    build: 2.6,
    note: '红金边框的奖状像卷轴一样从上往下展开：大字「奖 状」、获奖人和荣誉称号、落款日期，最后盖红章、四周闪光。表彰 / 获奖 / 「我拿奖了」时用',
    params: [P.text('text', '获奖人', '林小满 同学'), P.text('honor', '荣誉', '在 2024 年度被评为「三好学生」'), P.text('org', '落款', '某某市第一中学'), P.text('date', '日期', '二〇二四年七月'), P.accent('#D4A017')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#D4A017')
      const W = m.P ? z.W : m.w * 0.48
      const H = W * 0.7
      const x = m.P ? z.L : z.cx - W / 2
      const y = m.P ? z.title - u * 8 : m.h * 0.16
      const ku = m.k(0, 0.9, E.io3)
      if (ku <= 0) return
      c.save()
      c.beginPath()
      c.rect(x - u * 2, y - u * 2, W + u * 4, (H + u * 4) * ku)
      c.clip()
      paper(c, x, y, W, H, u * 0.6, { tone: ['#FFF8E7', '#F7E9C6'], seed: 41 })
      strokeRR(c, x + u * 1.6, y + u * 1.6, W - u * 3.2, H - u * 3.2, u * 0.4, RED, u * 0.9)
      strokeRR(c, x + u * 3, y + u * 3, W - u * 6, H - u * 6, u * 0.2, acc, u * 0.3)
      for (const [qx, qy] of [[x + u * 3, y + u * 3], [x + W - u * 3, y + u * 3], [x + u * 3, y + H - u * 3], [x + W - u * 3, y + H - u * 3]] as Pt[]) {
        dot(c, qx, qy, u * 1.4, acc)
        dot(c, qx, qy, u * 0.6, RED)
      }
      text(c, '奖  状', x + W / 2, y + H * 0.2, { size: H * 0.15, weight: 900, fam: 'serif', color: RED, ls: u * 0.6 })
      text(c, m.s('text'), x + W * 0.12, y + H * 0.42, { size: H * 0.065, weight: 800, fam: 'kai', color: '#2B1D0E', align: 'left', maxW: W * 0.76 })
      para(c, m.s('honor'), x + W * 0.16, y + H * 0.56, { size: H * 0.06, weight: 700, fam: 'kai', color: '#2B1D0E', align: 'left', maxW: W * 0.72, lines: 2, lh: 1.5 })
      text(c, '特发此状，以资鼓励。', x + W * 0.16, y + H * 0.7, { size: H * 0.05, weight: 600, fam: 'kai', color: '#4A3415', align: 'left' })
      text(c, m.s('org'), x + W * 0.86, y + H * 0.8, { size: H * 0.05, weight: 700, fam: 'kai', color: '#2B1D0E', align: 'right' })
      text(c, m.s('date'), x + W * 0.86, y + H * 0.88, { size: H * 0.045, weight: 600, fam: 'kai', color: '#2B1D0E', align: 'right' })
      c.restore()
      fillRR(c, x - u * 1.5, y + (H + u * 2) * ku - u * 1.6, W + u * 3, u * 3.2, u * 1.6, lin(c, 0, 0, 0, u * 3, ['#8B5A2B', '#5A3618']))
      const ks = m.k(1.4, 0.22, E.in2)
      if (ks > 0) {
        const r = H * 0.12
        c.save()
        c.translate(x + W * 0.74, y + H * 0.83)
        c.rotate(0.15)
        c.scale(lerp(1.7, 1, ks), lerp(1.7, 1, ks))
        c.globalAlpha = m.A * clamp(ks) * 0.85
        c.strokeStyle = RED
        c.lineWidth = r * 0.08
        circle(c, 0, 0, r)
        c.stroke()
        c.fillStyle = RED
        c.beginPath()
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5
          const rr0 = i % 2 ? r * 0.16 : r * 0.38
          if (i) c.lineTo(Math.cos(a) * rr0, Math.sin(a) * rr0)
          else c.moveTo(Math.cos(a) * rr0, Math.sin(a) * rr0)
        }
        c.closePath()
        c.fill()
        c.restore()
      }
      if (m.T > 1.6) {
        for (let i = 0; i < 8; i++) {
          const f = (m.t * 0.8 + i / 8) % 1
          sparkle(c, x + W * (0.05 + ((i * 0.37) % 0.9)), y + H * (0.05 + ((i * 0.53) % 0.9)), u * 1.4 * Math.sin(f * Math.PI), acc, Math.sin(f * Math.PI))
        }
      }
    }
  }),

  motion({
    id: 'sc-banner',
    name: '校园红横幅',
    cat: 'school',
    sec: 5,
    build: 1.6,
    note: '一条红底黄字的横幅从上面挂下来（两根挂绳），挂好后像被风吹着一样轻轻波动。「热烈祝贺 / 欢迎新同学 / 高考加油」这类校园口号用',
    params: [P.text('text', '横幅文字', '热烈祝贺我校高考再创佳绩'), P.accent('#FDE047'), P.color('cloth', '横幅颜色', '#D7261E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDE047')
      const cloth = m.col('cloth', '#D7261E')
      const W = m.P ? z.W : m.w * 0.7
      const Hb = m.P ? u * 11 : u * 10
      const x = z.cx - W / 2
      const kd = m.k(0, 0.6, E.outBounce)
      const y = (m.P ? z.title - u * 4 : m.h * 0.14) - (1 - kd) * u * 24
      const lay = layer('sc-banner', W, Hb + 2)
      if (!lay) return
      lay.fillStyle = lin(lay, 0, 0, 0, Hb, [shade(cloth, 0.08), cloth, shade(cloth, -0.25)])
      lay.fillRect(0, 0, W, Hb)
      lay.fillStyle = 'rgba(255,255,255,0.08)'
      lay.fillRect(0, Hb * 0.12, W, Hb * 0.06)
      text(lay, m.s('text'), W / 2, Hb * 0.54, { size: Hb * 0.5, weight: 900, color: acc, maxW: W - u * 6, shadow: 'rgba(0,0,0,0.25)', blur: u * 0.6 })
      const amp = clamp((m.T - 0.5) / 0.6) * u * 0.9
      const strip = Math.max(2, Math.round(u * 0.8))
      for (let sx = 0; sx < W; sx += strip) {
        const dy = Math.sin(sx * 0.012 + m.t * 4.2) * amp * (0.4 + (sx / W) * 0.6)
        c.drawImage(lay.canvas, sx, 0, Math.min(strip, W - sx), Hb, x + sx, y + dy, Math.min(strip, W - sx), Hb)
      }
      const ry = y - u * 10
      line(c, x + u * 1.5, y + u * 0.5, x + u * 4, ry, 'rgba(240,240,240,0.85)', u * 0.3)
      line(c, x + W - u * 1.5, y + u * 0.5, x + W - u * 4, ry, 'rgba(240,240,240,0.85)', u * 0.3)
    }
  }),

  motion({
    id: 'sc-corkboard',
    name: '软木公告栏',
    cat: 'school',
    sec: 6,
    build: 2.6,
    note: '木框软木板「公告栏」，三张彩色便条一张张钉上去（图钉先按下、纸片带一点歪斜），每张写标题 + 一句话。班级通知 / 活动安排 / 校园公告用',
    params: [P.text('text', '标题', '班级公告栏'), P.text('n1', '便条 1', '周五：秋季运动会报名截止'), P.text('n2', '便条 2', '下周一：第三单元测验'), P.text('n3', '便条 3', '本周值日：第 4 小组'), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const W = m.P ? z.W : m.w * 0.48
      const H = W * (m.P ? 0.86 : 0.72)
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.14
      const k = m.k(0, 0.5, E.out3)
      if (k <= 0) return
      m.alpha(k)
      const fw = u * 1.8
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 3
      fillRR(c, x - fw, y - fw, W + fw * 2, H + fw * 2, u * 1, lin(c, x, y, x + W, y + H, ['#A9784A', '#7A4E28']))
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      fillRR(c, x, y, W, H, u * 0.4, '#C69A6B')
      const R = rng(53)
      c.fillStyle = 'rgba(90,55,25,0.25)'
      for (let i = 0; i < 260; i++) c.fillRect(x + R() * W, y + R() * H, u * 0.25, u * 0.25)
      text(c, m.s('text'), x + W / 2, y + u * 5, { size: m.P ? u * 4.2 : u * 3.6, weight: 900, color: '#3B2412', shadow: 'rgba(255,255,255,0.2)', blur: u * 0.3 })
      const notes = [m.s('n1'), m.s('n2'), m.s('n3')]
      const cols = ['#FEF08A', '#BAE6FD', '#FBCFE8']
      const pins = [m.col('accent', '#EF4444'), '#3B82F6', '#22C55E']
      const nw = m.P ? W * 0.44 : W * 0.42
      const nh = nw * 0.62
      const spots: Pt[] = [
        [x + W * 0.06, y + H * 0.2],
        [x + W * 0.5, y + H * 0.24],
        [x + W * 0.22, y + H * 0.58]
      ]
      notes.forEach((s, i) => {
        const kn = m.k(0.5 + i * 0.5, 0.4, E.outBack)
        if (kn <= 0) return
        const [nx, ny] = spots[i]
        c.save()
        c.translate(nx + nw / 2, ny + nh / 2)
        c.rotate([-0.05, 0.04, -0.02][i])
        c.scale(clamp(kn, 0, 1.08), clamp(kn, 0, 1.08))
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = u * 1.4
        c.shadowOffsetY = u * 0.6
        fillRR(c, -nw / 2, -nh / 2, nw, nh, u * 0.3, cols[i])
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        para(c, s, -nw / 2 + u * 2, -nh / 2 + u * 5, { size: Math.min(u * 3, nw * 0.085), weight: 700, fam: 'kai', color: '#1F2937', align: 'left', maxW: nw - u * 4, lines: 3, lh: 1.4 })
        c.restore()
        const kp = m.k(0.62 + i * 0.5, 0.25, E.outBack)
        if (kp > 0) {
          const px = nx + nw / 2
          const py = ny + u * 1
          dot(c, px + u * 0.4, py + u * 0.6, u * 1.3 * kp, 'rgba(0,0,0,0.3)')
          dot(c, px, py, u * 1.3 * kp, pins[i])
          dot(c, px - u * 0.4, py - u * 0.4, u * 0.45 * kp, 'rgba(255,255,255,0.7)')
        }
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'sc-paper-plane',
    name: '纸飞机起航',
    cat: 'school',
    sec: 5,
    build: 2.4,
    note: '一架纸飞机从左下角沿弧线飞上来，身后拖着虚线航迹，绕个小弯停在标题旁，标题和副标题随后浮现。开学 / 毕业 / 梦想 / 「出发吧」这类主题用',
    params: [P.text('text', '标题', '梦想起航'), P.text('text2', '副标题', '2024 届毕业生，前程似锦'), P.accent('#38BDF8')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const ty = m.P ? z.title : h * 0.36
      const pts: Pt[] = []
      for (let i = 0; i <= 60; i++) {
        const t = i / 60
        const px = lerp(-w * 0.05, z.cx + (m.P ? w * 0.22 : w * 0.16), t) + Math.sin(t * Math.PI * 1.3) * w * 0.08
        const py = lerp(h * 0.92, ty - u * 9, E.out2(t)) - Math.sin(t * Math.PI) * h * 0.06
        pts.push([px, py])
      }
      const kp = m.k(0, 1.5, E.io2)
      c.save()
      c.setLineDash([u * 1.2, u * 1.2])
      polyline(c, pts, kp, rgba('#FFFFFF', 0.75), u * 0.35, true)
      c.restore()
      const idx = Math.min(pts.length - 2, Math.floor(kp * (pts.length - 1)))
      const p0 = pts[idx]
      const p1 = pts[idx + 1]
      const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0])
      const head = pts[Math.round(kp * (pts.length - 1))]
      const s = u * 4.2
      c.save()
      c.translate(head[0], head[1] + Math.sin(m.t * 3) * u * 0.4 * clamp(m.T - 1.5))
      c.rotate(ang)
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u
      c.beginPath()
      c.moveTo(s * 1.4, 0)
      c.lineTo(-s, -s * 0.8)
      c.lineTo(-s * 0.45, 0)
      c.closePath()
      c.fillStyle = '#FFFFFF'
      c.fill()
      c.beginPath()
      c.moveTo(s * 1.4, 0)
      c.lineTo(-s * 0.45, 0)
      c.lineTo(-s * 0.8, s * 0.55)
      c.closePath()
      c.fillStyle = '#CBD5E1'
      c.fill()
      c.restore()
      const kt = m.k(1.4, 0.6, E.out3)
      text(c, m.s('text'), z.cx, ty + (1 - kt) * u * 3, { size: m.P ? u * 9 : u * 8, weight: 900, color: '#FFFFFF', a: kt, maxW: z.W, shadow: HALO, blur: u * 1.5, stroke: rgba(shade(acc, -0.5), 0.7), sw: u * 0.6 })
      text(c, m.s('text2'), z.cx, ty + (m.P ? u * 8 : u * 7), { size: m.P ? u * 3.6 : u * 3.1, weight: 700, color: acc, a: m.k(1.7, 0.5), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'sc-pencil',
    name: '铅笔写字',
    cat: 'school',
    sec: 5,
    build: 2.6,
    note: '一支黄色六棱铅笔沿着横线写过去，笔尖走到哪里字就出现到哪里（石墨灰的楷体），写完铅笔抬起离开。写一句话 / 一个题目 / 作文标题时用',
    params: [P.text('text', '要写的字', '我的理想是当一名科学家'), P.accent('#FACC15')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FACC15')
      const s = m.s('text')
      const size = m.P ? u * 6 : u * 5.2
      const y = m.P ? z.title + u * 2 : z.mid - u * 4
      const tw = Math.min(z.W, measure(c, s, { size, weight: 700, fam: 'kai' }))
      const x0 = z.cx - tw / 2
      const kl = m.k(0, 0.4, E.out3)
      line(c, x0 - u * 2, y + size * 0.72, x0 - u * 2 + (tw + u * 4) * kl, y + size * 0.72, 'rgba(255,255,255,0.55)', Math.max(1, u * 0.16))
      const kw = m.k(0.3, 1.9, E.io2)
      const px = x0 + tw * kw
      c.save()
      c.beginPath()
      c.rect(x0 - u, y - size, tw * kw + u, size * 2.2)
      c.clip()
      text(c, s, z.cx, y, { size, weight: 700, fam: 'kai', color: '#F3F4F6', maxW: z.W, shadow: HALO, blur: u * 1.2 })
      c.restore()
      const lift = clamp((m.T - 2.25) / 0.5)
      const bob = Math.sin(m.t * 26) * u * 0.5 * (kw < 1 ? 1 : 0)
      c.save()
      c.translate(px + lift * u * 8, y + size * 0.4 + bob - lift * u * 8)
      c.rotate(-0.85)
      c.globalAlpha *= 1 - clamp((m.T - 2.5) / 0.4)
      const L = u * 30
      const t = u * 2.4
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(t * 1.6, -t / 2)
      c.lineTo(t * 1.6, t / 2)
      c.closePath()
      c.fillStyle = '#E8C49A'
      c.fill()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(t * 0.55, -t * 0.17)
      c.lineTo(t * 0.55, t * 0.17)
      c.closePath()
      c.fillStyle = '#374151'
      c.fill()
      c.fillStyle = lin(c, 0, -t / 2, 0, t / 2, [shade(acc, 0.2), acc, shade(acc, -0.3)])
      c.fillRect(t * 1.6, -t / 2, L, t)
      c.fillStyle = '#C0C4CC'
      c.fillRect(t * 1.6 + L, -t / 2, t * 1.2, t)
      fillRR(c, t * 2.8 + L, -t / 2, t * 1.4, t, [0, t * 0.3, t * 0.3, 0], '#F9A8D4')
      c.restore()
    }
  }),

  motion({
    id: 'sc-ruler',
    name: '进步刻度尺',
    cat: 'school',
    sec: 5.5,
    build: 2.6,
    note: '一把木尺滑进来（刻度按设定的最低–最高分），游标从「之前」滑到「现在」，中间进步的那一段亮起强调色，上方写「+36 分」。讲成绩进步 / 提分效果时用',
    params: [P.text('text', '标题', '一学期提分'), P.num('from', '之前', 92, 0, 1000, 1), P.num('to', '现在', 128, 0, 1000, 1), P.num('lo', '刻度最低', 60, 0, 1000, 1), P.num('hi', '刻度最高', 150, 1, 1000, 1), P.text('unit', '单位', '分'), P.accent('#22C55E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const W = m.P ? z.W : m.w * 0.6
      const x = z.cx - W / 2
      const y = m.P ? z.title + u * 4 : z.mid
      const rh = u * 9
      const lo = m.n('lo', 60)
      const hi = Math.max(lo + 1, m.n('hi', 150))
      const a = clamp(m.n('from', 92), lo, hi)
      const b = clamp(m.n('to', 128), lo, hi)
      const X = (v: number): number => x + u * 2 + ((v - lo) / (hi - lo)) * (W - u * 4)
      const k = m.k(0, 0.55, E.out4)
      c.save()
      c.translate((1 - k) * -W, 0)
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 2
      fillRR(c, x, y, W, rh, u * 0.8, lin(c, 0, y, 0, y + rh, ['#F2D59B', '#D9B26C']))
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const step = (hi - lo) / 30
      for (let i = 0; i <= 30; i++) {
        const v = lo + step * i
        const tx = X(v)
        const major = i % 5 === 0
        line(c, tx, y, tx, y + (major ? rh * 0.45 : rh * 0.25), '#5B4220', Math.max(1, u * 0.18))
        if (major) text(c, `${Math.round(v)}`, tx, y + rh * 0.72, { size: u * 2, weight: 700, fam: 'num', color: '#5B4220' })
      }
      c.restore()
      const kb = m.k(0.8, 1.0, E.io3)
      const cur = lerp(a, b, kb)
      if (m.T > 0.6) {
        fillRR(c, X(a), y - u * 1.6, X(cur) - X(a), u * 1.2, u * 0.6, acc)
        for (const [v, col] of [[a, '#9CA3AF'], [cur, acc]] as Array<[number, string]>) {
          const px = X(v)
          c.beginPath()
          c.moveTo(px, y - u * 0.4)
          c.lineTo(px - u * 1.4, y - u * 2.8)
          c.lineTo(px + u * 1.4, y - u * 2.8)
          c.closePath()
          c.fillStyle = col
          c.fill()
        }
        text(c, `${Math.round(a)}`, X(a), y - u * 5, { size: u * 3, weight: 800, fam: 'num', color: 'rgba(255,255,255,0.8)', shadow: HALO, blur: u })
        text(c, `${Math.round(cur)}`, X(cur), y - u * 5, { size: u * 3.6, weight: 900, fam: 'num', color: '#FFFFFF', shadow: HALO, blur: u })
      }
      const kg = m.k(1.9, 0.45, E.outBack)
      if (kg > 0) {
        const s = `+${Math.round(b - a)} ${m.s('unit')}`
        const gs = m.P ? u * 7 : u * 6
        c.save()
        c.translate((X(a) + X(b)) / 2, y - u * 12)
        c.scale(clamp(kg, 0, 1.1), clamp(kg, 0, 1.1))
        text(c, s, 0, 0, { size: gs, weight: 900, fam: 'num', color: acc, stroke: '#0B2E17', sw: u * 0.6, shadow: HALO, blur: u })
        c.restore()
      }
      text(c, m.s('text'), z.cx, y + rh + u * 5, { size: m.P ? u * 4.4 : u * 3.8, weight: 900, color: '#FFFFFF', a: m.k(0.3, 0.4), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'sc-homework',
    name: '红笔批改',
    cat: 'school',
    sec: 6,
    build: 3,
    note: '一页练习题：红笔一题一题批过去（对的打勾、错的打叉），最后右上角红色大分数写出来并画两道下划线。讲题 / 批作业 / 「这道题错在哪」时用。每题写 `题目|对` 或 `题目|错`',
    params: [P.text('text', '标题', '课后练习'), P.text('q1', '第 1 题', '1. 3x + 5 = 20，x = 5|对'), P.text('q2', '第 2 题', '2. (a+b)² = a² + b²|错'), P.text('q3', '第 3 题', '3. 0.5 × 0.4 = 0.2|对'), P.text('q4', '第 4 题', '4. 1 千克 = 1000 克|对'), P.text('score', '分数', '75'), P.accent('#DC2626')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#DC2626')
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.14
      const rh = m.P ? u * 7.4 : u * 6.4
      const qs = [m.s('q1'), m.s('q2'), m.s('q3'), m.s('q4')].filter((s) => s.trim())
      const H = u * 12 + rh * qs.length + u * 3
      const k = m.k(0, 0.5, E.out3)
      if (k <= 0) return
      m.alpha(k)
      paper(c, x, y, W, H, u * 0.8, { tone: ['#FFFFFF', '#F7F7F2'], seed: 61 })
      for (let i = 0; i < qs.length + 1; i++) line(c, x + u * 2, y + u * 10 + rh * i, x + W - u * 2, y + u * 10 + rh * i, 'rgba(59,130,246,0.18)', Math.max(1, u * 0.12))
      text(c, m.s('text'), x + u * 3, y + u * 5.5, { size: m.P ? u * 4 : u * 3.4, weight: 900, color: '#1F2937', align: 'left' })
      qs.forEach((q, i) => {
        const [body, mark] = q.split(/[|｜]/)
        const ry = y + u * 10 + rh * (i + 0.55)
        text(c, body.trim(), x + u * 3, ry, { size: m.P ? u * 3.3 : u * 2.8, weight: 600, fam: 'num', color: '#1F2937', align: 'left', maxW: W - u * 14 })
        const km = m.k(0.6 + i * 0.5, 0.35, E.io2)
        const ok = !/错|×|x|X|wrong/.test(mark ?? '')
        if (ok) check(c, x + W - u * 6, ry, u * 4.4, km, acc, u * 0.7)
        else cross(c, x + W - u * 6, ry, u * 3.8, km, acc, u * 0.7)
      })
      const ks = m.k(0.8 + qs.length * 0.5, 0.5, E.outBack)
      if (ks > 0) {
        c.save()
        c.translate(x + W - u * 10, y + u * 5.6)
        c.rotate(-0.12)
        c.scale(clamp(ks, 0, 1.1), clamp(ks, 0, 1.1))
        const sw = text(c, m.s('score'), 0, 0, { size: u * 8, weight: 900, fam: 'hand', color: acc })
        polyline(c, [[-sw / 2 - u, u * 4.2], [sw / 2 + u, u * 3.8]], m.k(1.2 + qs.length * 0.5, 0.25), acc, u * 0.5)
        polyline(c, [[-sw / 2 - u * 0.6, u * 5.4], [sw / 2 + u * 1.4, u * 5]], m.k(1.35 + qs.length * 0.5, 0.25), acc, u * 0.5)
        c.restore()
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'sc-flower-wall',
    name: '小红花打卡墙',
    cat: 'school',
    sec: 6,
    build: 2.8,
    note: '幼儿园 / 小学风格的打卡表：圆角格子一格一天，小红花一朵朵「啵」地贴上去（转着弹出），旁边统计「已坚持 N 天」。习惯养成 / 阅读打卡 / 表扬栏用',
    params: [P.text('text', '标题', '小满的阅读打卡'), P.num('done', '已打卡格数', 14, 0, 40, 1), P.num('total', '总格数', 20, 4, 40, 1), P.accent('#F43F5E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F43F5E')
      const total = Math.round(clamp(m.n('total', 20), 4, 40))
      const done = Math.round(clamp(m.n('done', 14), 0, total))
      const cols = total <= 20 ? 5 : 8
      const rowsN = Math.ceil(total / cols)
      const W = m.P ? z.W : m.w * 0.42
      const cell = (W - u * 6) / cols
      const H = u * 14 + cell * rowsN + u * 3
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.14
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      fillRR(c, x, y, W, H, u * 2.4, '#FFF7ED')
      strokeRR(c, x + u * 1, y + u * 1, W - u * 2, H - u * 2, u * 1.8, '#FDBA74', u * 0.4)
      text(c, m.s('text'), x + W / 2, y + u * 6, { size: m.P ? u * 4.2 : u * 3.6, weight: 900, fam: 'round', color: '#9A3412', maxW: W - u * 6 })
      for (let i = 0; i < total; i++) {
        const cx = x + u * 3 + cell * ((i % cols) + 0.5)
        const cy = y + u * 12 + cell * (Math.floor(i / cols) + 0.5)
        fillRR(c, cx - cell * 0.42, cy - cell * 0.42, cell * 0.84, cell * 0.84, cell * 0.2, 'rgba(251,146,60,0.14)')
        text(c, String(i + 1), cx - cell * 0.3, cy - cell * 0.3, { size: cell * 0.16, weight: 700, fam: 'num', color: 'rgba(154,52,18,0.5)', align: 'left' })
        if (i >= done) continue
        const kf = m.k(0.5 + i * (1.6 / Math.max(1, done)), 0.35, E.outBack)
        if (kf <= 0) continue
        c.save()
        c.translate(cx, cy)
        c.rotate((1 - clamp(kf)) * 1.5)
        c.scale(clamp(kf, 0, 1.15), clamp(kf, 0, 1.15))
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * TAU - Math.PI / 2
          dot(c, Math.cos(a) * cell * 0.17, Math.sin(a) * cell * 0.17, cell * 0.15, acc)
        }
        dot(c, 0, 0, cell * 0.12, '#FDE047')
        c.restore()
      }
      m.alpha(1)
      const ks = m.k(2.2, 0.45, E.outBack)
      if (ks > 0) {
        const s = `已坚持 ${done} 天`
        const ps = m.P ? u * 3.4 : u * 3
        const pw = measure(c, s, { size: ps, weight: 900 }) + u * 4
        c.save()
        c.translate(x + W / 2, y + H + u * 3.6)
        c.scale(clamp(ks, 0, 1.1), clamp(ks, 0, 1.1))
        fillRR(c, -pw / 2, -ps, pw, ps * 2, ps, acc)
        text(c, s, 0, u * 0.1, { size: ps, weight: 900, color: onColor(acc) })
        c.restore()
      }
    }
  }),

  motion({
    id: 'sc-campus-map',
    name: '校园导览图',
    cat: 'school',
    sec: 6.5,
    build: 3,
    note: '扁平插画风校园平面图：操场跑道、几栋楼块、绿地依次出现，一个小圆点沿虚线路线走过去，经过的地点弹出定位标签。新生攻略 / 校园探店 / 「带你逛学校」用',
    params: [P.text('text', '标题', '新生校园导览'), P.text('p1', '地点 1', '教学楼'), P.text('p2', '地点 2', '图书馆'), P.text('p3', '地点 3', '食堂'), P.text('p4', '地点 4', '宿舍'), P.accent('#F97316')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F97316')
      const W = m.P ? z.W : m.w * 0.48
      const H = W * 0.78
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 6 : m.h * 0.16
      const k = m.k(0, 0.5, E.out3)
      if (k <= 0) return
      m.alpha(k)
      fillRR(c, x, y, W, H, u * 2, '#E8F3E1')
      text(c, m.s('text'), x + u * 3, y + u * 4.4, { size: m.P ? u * 3.6 : u * 3.1, weight: 900, color: '#1F3A1F', align: 'left' })
      const kt = m.k(0.2, 0.5, E.outBack)
      c.save()
      c.translate(x + W * 0.7, y + H * 0.66)
      c.scale(clamp(kt, 0, 1.08), clamp(kt, 0, 1.08))
      fillRR(c, -W * 0.22, -H * 0.18, W * 0.44, H * 0.36, H * 0.18, '#D9644A')
      fillRR(c, -W * 0.17, -H * 0.12, W * 0.34, H * 0.24, H * 0.12, '#7BC47F')
      c.restore()
      const blocks: Array<[number, number, number, number, string]> = [
        [0.08, 0.2, 0.28, 0.22, '#93C5FD'],
        [0.44, 0.18, 0.22, 0.2, '#FCD34D'],
        [0.08, 0.58, 0.22, 0.26, '#FCA5A5'],
        [0.36, 0.56, 0.16, 0.3, '#C4B5FD']
      ]
      const centers: Pt[] = []
      blocks.forEach(([bx, by, bw, bh, col], i) => {
        const kb = m.k(0.3 + i * 0.15, 0.45, E.outBack)
        const px = x + W * bx
        const py = y + H * by
        centers.push([px + (W * bw) / 2, py + (H * bh) / 2])
        if (kb <= 0) return
        c.save()
        c.translate(px + (W * bw) / 2, py + H * bh)
        c.scale(1, clamp(kb, 0, 1.08))
        fillRR(c, -(W * bw) / 2, -H * bh, W * bw, H * bh, u * 0.8, col)
        fillRR(c, -(W * bw) / 2, -H * bh, W * bw, H * bh * 0.18, [u * 0.8, u * 0.8, 0, 0], shade(col, -0.18))
        for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) fillRR(c, -(W * bw) / 2 + (W * bw * (q + 0.5)) / 3 - u * 0.7, -H * bh * (0.66 - r * 0.2), u * 1.4, u * 1.2, u * 0.2, 'rgba(255,255,255,0.75)')
        c.restore()
      })
      const route: Pt[] = [centers[0], [centers[0][0] + W * 0.12, centers[0][1] + H * 0.08], centers[1], [centers[1][0], centers[1][1] + H * 0.26], centers[3], centers[2]]
      const kr = m.k(1.0, 2.2, E.io2)
      c.save()
      c.setLineDash([u * 1, u * 0.9])
      polyline(c, route, kr, rgba(acc, 0.9), u * 0.45)
      c.restore()
      const head = polyline(c, route, kr, 'rgba(0,0,0,0)', 0.01)
      dot(c, head[0], head[1], u * 1.5, '#FFFFFF')
      dot(c, head[0], head[1], u * 1, acc)
      const order = [0, 1, 3, 2]
      order.forEach((bi, j) => {
        const kp = m.k(1.0 + j * 0.55, 0.4, E.outBack)
        if (kp <= 0) return
        const [px, py] = centers[bi]
        const label = m.s(`p${bi + 1}`)
        const ls = u * 2.4
        const lw = measure(c, label, { size: ls, weight: 800 }) + u * 2.4
        c.save()
        c.translate(px, py - u * 5)
        c.scale(clamp(kp, 0, 1.1), clamp(kp, 0, 1.1))
        fillRR(c, -lw / 2, -ls * 0.9, lw, ls * 1.8, ls * 0.9, '#1F2937')
        c.beginPath()
        c.moveTo(-u * 0.8, ls * 0.85)
        c.lineTo(u * 0.8, ls * 0.85)
        c.lineTo(0, ls * 0.85 + u * 1.2)
        c.closePath()
        c.fillStyle = '#1F2937'
        c.fill()
        text(c, label, 0, u * 0.05, { size: ls, weight: 800, color: '#FFFFFF' })
        c.restore()
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'sc-menu',
    name: '食堂今日菜单',
    cat: 'school',
    sec: 6,
    build: 2.6,
    note: '餐盘造型的菜单卡：顶部「今日菜单」+ 窗口号，每道菜一行（碗的小图标 + 菜名 + 价格虚线对齐），最上面一道贴着「今日推荐」小飘带。食堂探店 / 学校伙食测评用。每道写 `菜名:价格`',
    params: [P.text('text', '标题', '二食堂 · 今日菜单'), P.text('d1', '菜 1', '红烧排骨:12'), P.text('d2', '菜 2', '番茄炒蛋:4'), P.text('d3', '菜 3', '麻婆豆腐:5'), P.text('d4', '菜 4', '紫菜蛋花汤:1'), P.text('cur', '货币符号', '¥'), P.accent('#EA580C')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EA580C')
      const dishes = [m.s('d1'), m.s('d2'), m.s('d3'), m.s('d4')].filter((s) => s.trim()).map((s) => {
        const mm = s.match(/^(.*?)[:：]\s*(.+)$/)
        return mm ? [mm[1].trim(), mm[2].trim()] : [s, '']
      })
      const W = m.P ? z.W * 0.92 : m.w * 0.38
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 8 : m.h * 0.16
      const rh = m.P ? u * 7.4 : u * 6.4
      const H = u * 13 + rh * dishes.length + u * 2
      const k = m.k(0, 0.5, E.outBack)
      if (k <= 0) return
      c.save()
      c.translate(x + W / 2, y + H / 2)
      c.scale(clamp(k, 0, 1.06), clamp(k, 0, 1.06))
      c.translate(-(x + W / 2), -(y + H / 2))
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 3
      fillRR(c, x, y, W, H, u * 3, '#FFFFFF')
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      strokeRR(c, x + u * 1.2, y + u * 1.2, W - u * 2.4, H - u * 2.4, u * 2.2, 'rgba(234,88,12,0.25)', u * 0.3)
      text(c, m.s('text'), x + W / 2, y + u * 6.4, { size: m.P ? u * 4 : u * 3.4, weight: 900, color: '#1F2937', maxW: W - u * 6 })
      dishes.forEach(([name, price], i) => {
        const kd = m.k(0.4 + i * 0.3, 0.35, E.out3)
        if (kd <= 0) return
        const ry = y + u * 12.5 + rh * (i + 0.5)
        m.alpha(kd)
        icon(c, i === dishes.length - 1 && /汤/.test(name) ? 'soup' : 'bowl', x + u * 5.5, ry, u * 4, acc, { lw: 2 })
        const ns = m.P ? u * 3.4 : u * 2.9
        const nw = text(c, name, x + u * 9, ry, { size: ns, weight: 800, color: '#1F2937', align: 'left', maxW: W * 0.5 })
        const ps = `${m.s('cur', '¥')}${price}`
        const pw = measure(c, ps, { size: ns, weight: 900, fam: 'num' })
        c.save()
        c.setLineDash([u * 0.4, u * 0.6])
        line(c, x + u * 10 + nw, ry + u * 0.6, x + W - u * 5 - pw, ry + u * 0.6, 'rgba(31,41,55,0.3)', Math.max(1, u * 0.15))
        c.restore()
        text(c, ps, x + W - u * 4, ry, { size: ns, weight: 900, fam: 'num', color: acc, align: 'right' })
        if (i === 0) {
          const kr = m.k(1.2, 0.4, E.outBack)
          if (kr > 0) {
            const rs = u * 2
            const rw = measure(c, '今日推荐', { size: rs, weight: 900 }) + u * 2
            c.save()
            c.translate(x + u * 9 + nw + u * 1.4 + rw / 2, ry - u * 3.6)
            c.rotate(-0.08)
            c.scale(clamp(kr, 0, 1.1), clamp(kr, 0, 1.1))
            fillRR(c, -rw / 2, -rs * 0.8, rw, rs * 1.6, u * 0.4, acc)
            text(c, '今日推荐', 0, u * 0.05, { size: rs, weight: 900, color: '#FFFFFF' })
            c.restore()
          }
        }
        m.alpha(1)
      })
      c.restore()
    }
  }),

  motion({
    id: 'sc-sports-day',
    name: '运动会跑道',
    cat: 'school',
    sec: 5.5,
    build: 3.2,
    note: '俯视的红色塑胶跑道：几条跑道上的小圆点（选手）一起起跑，你追我赶冲过终点线，第一名头上弹出金牌，上方大字「校运会」。运动会 / 比赛 / 「冲刺」话题用',
    params: [P.text('text', '标题', '第 32 届校运会'), P.text('lanes', '选手（/ 分隔，第一个夺冠）', '高二 5 班/高二 1 班/高二 3 班/高二 8 班'), P.accent('#FACC15')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FACC15')
      const names = m.s('lanes').split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 6)
      const n = Math.max(2, names.length)
      const W = m.P ? z.W : m.w * 0.6
      const lh = m.P ? u * 6.4 : u * 5.6
      const H = lh * n
      const x = z.cx - W / 2
      const y = m.P ? z.title + u * 2 : m.h * 0.36
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      fillRR(c, x, y, W, H, u * 1.2, '#C2412F')
      for (let i = 1; i < n; i++) line(c, x, y + lh * i, x + W, y + lh * i, 'rgba(255,255,255,0.8)', Math.max(1, u * 0.2))
      const fx = x + W * 0.86
      c.fillStyle = '#111827'
      for (let j = 0; j < 8; j++) for (let i = 0; i < Math.ceil(H / (u * 1.2)); i++) if ((i + j) % 2 === 0) c.fillRect(fx + j * u * 0.6, Math.min(y + H - u * 1.2, y + i * u * 1.2), u * 0.6, u * 1.2)
      c.fillStyle = '#FFFFFF'
      for (let j = 0; j < 8; j++) for (let i = 0; i < Math.ceil(H / (u * 1.2)); i++) if ((i + j) % 2 === 1) c.fillRect(fx + j * u * 0.6, Math.min(y + H - u * 1.2, y + i * u * 1.2), u * 0.6, u * 1.2)
      m.alpha(1)
      text(c, m.s('text'), z.cx, y - u * 6, { size: m.P ? u * 6.4 : u * 5.4, weight: 900, color: '#FFFFFF', a: m.k(0, 0.45), maxW: z.W, shadow: HALO, blur: u * 1.2, stroke: 'rgba(120,20,10,0.8)', sw: u * 0.6 })
      const race = clamp((m.T - 0.6) / 2.2)
      names.forEach((nm, i) => {
        const speed = i === 0 ? 1 : 0.86 - i * 0.04 + Math.sin(i * 3) * 0.03
        const prog = clamp(E.io2(race) * speed + Math.sin(race * 9 + i) * 0.02 * race)
        const px = x + u * 4 + (fx - x - u * 2) * prog
        const py = y + lh * (i + 0.5)
        text(c, nm, x + u * 1.2, py, { size: Math.min(u * 2.2, lh * 0.36), weight: 700, color: 'rgba(255,255,255,0.75)', align: 'left', maxW: W * 0.2 })
        dot(c, px, py, lh * 0.28, i === 0 ? acc : '#FFFFFF')
        dot(c, px - lh * 0.5, py, lh * 0.12, 'rgba(255,255,255,0.35)')
        if (i === 0 && race >= 1) {
          const km = E.outBack(clamp((m.T - 2.85) / 0.4))
          c.save()
          c.translate(px, py - lh * 1.1)
          c.scale(km, km)
          icon(c, 'medal', 0, 0, lh * 1.1, acc, { lw: 2.4 })
          c.restore()
        }
      })
    }
  }),

  motion({
    id: 'sc-graduation',
    name: '毕业抛帽',
    cat: 'school',
    sec: 5,
    build: 2.4,
    note: '一顶顶学士帽被抛向空中（各自旋转、有高有低、再落下），彩带纷飞，中间大字「毕业快乐」和届别。毕业季 / 毕业典礼 / 青春回忆用',
    params: [P.text('text', '大字', '毕业快乐'), P.text('text2', '小字', 'Class of 2024'), P.accent('#FBBF24')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FBBF24')
      const R = rng(71)
      for (let i = 0; i < 9; i++) {
        const t0 = 0.1 + R() * 0.4
        const t = m.T - t0
        if (t <= 0) continue
        // 重力放小一点：帽子在空中停留 2–3 秒，片段中段也能看到在飞
        const x0 = w * (0.12 + R() * 0.76)
        const vy = -(h * (0.72 + R() * 0.32))
        const g = h * 0.62
        const px = x0 + (R() - 0.5) * w * 0.3 * t
        const py = h * 0.95 + vy * t + 0.5 * g * t * t
        if (py > h * 1.1) continue
        const s = u * (6 + R() * 3)
        const rot = (R() - 0.5) * 8 * t
        c.save()
        c.translate(px, py)
        c.rotate(rot)
        c.beginPath()
        c.moveTo(-s, 0)
        c.lineTo(0, -s * 0.45)
        c.lineTo(s, 0)
        c.lineTo(0, s * 0.45)
        c.closePath()
        c.fillStyle = '#111827'
        c.fill()
        fillRR(c, -s * 0.45, s * 0.1, s * 0.9, s * 0.42, s * 0.1, '#1F2937')
        line(c, 0, 0, s * 0.62, s * 0.38, acc, s * 0.06)
        dot(c, s * 0.62, s * 0.5, s * 0.1, acc)
        c.restore()
      }
      confetti(c, { seed: 72, n: 70, t: Math.max(0, m.T - 0.5), x: 0, y: -h * 0.05, w, mode: 'rain', speed: h * 0.35, g: 0, colors: [acc, '#FFFFFF', '#60A5FA', '#F472B6'], size: u * 1.4, life: 6 })
      const kt = m.k(0.7, 0.5, E.outBack)
      c.save()
      c.translate(z.cx, m.P ? z.title + u * 4 : h * 0.4)
      c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
      text(c, m.s('text'), 0, 0, { size: m.P ? u * 11 : u * 9.6, weight: 900, color: '#FFFFFF', maxW: z.W, shadow: HALO, blur: u * 2, stroke: rgba(shade(acc, -0.6), 0.9), sw: u * 0.8 })
      text(c, m.s('text2'), 0, m.P ? u * 9 : u * 8, { size: m.P ? u * 4 : u * 3.4, weight: 700, fam: 'en', italic: true, color: acc, maxW: z.W, shadow: HALO, blur: u })
      c.restore()
    }
  }),

  motion({
    id: 'sc-teacher',
    name: '老师书签条',
    cat: 'school',
    sec: 5,
    build: 1.6,
    note: '书签页签造型的老师介绍：彩色书签从左边插进来（尾巴剪成燕尾），学科图标 + 姓名 + 「X 年级 · 学科」，右侧一排小星星点亮代表教龄 / 好评。老师出镜 / 讲师介绍用',
    params: [P.text('text', '姓名', '王老师'), P.text('text2', '学科', '高三 · 物理'), P.text('icon', '学科图标（Tabler 名）', 'atom'), P.num('stars', '星星数', 5, 0, 5, 1), P.accent('#0EA5E9')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#0EA5E9')
      const ns = m.P ? u * 4.8 : u * 4
      const H = ns * 2.9
      const W = Math.min(m.P ? z.W * 0.86 : m.w * 0.36, Math.max(measure(c, m.s('text'), { size: ns, weight: 900 }), measure(c, m.s('text2'), { size: ns * 0.55, weight: 700 }) + u * 16) + H * 1.4 + u * 8)
      const k = m.k(0, 0.55, E.out4)
      const x = z.L - (1 - k) * (W + u * 4)
      const y = z.low - H / 2
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 2
      c.beginPath()
      c.moveTo(x, y)
      c.lineTo(x + W, y)
      c.lineTo(x + W - H * 0.28, y + H / 2)
      c.lineTo(x + W, y + H)
      c.lineTo(x, y + H)
      c.closePath()
      c.fillStyle = lin(c, x, y, x + W, y, [shade(acc, -0.25), acc])
      c.fill()
      c.restore()
      fillRR(c, x + u * 1.4, y + u * 1.4, H - u * 2.8, H - u * 2.8, u * 1.2, 'rgba(255,255,255,0.95)')
      icon(c, m.s('icon', 'book'), x + H / 2, y + H / 2, H * 0.48, acc, { lw: 2, k: m.k(0.4, 0.6, E.io2) })
      const tx = x + H + u * 1.4
      text(c, m.s('text'), tx, y + H * 0.36, { size: ns, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - H - u * 6, a: m.k(0.35, 0.4) })
      text(c, m.s('text2'), tx, y + H * 0.74, { size: ns * 0.55, weight: 700, color: 'rgba(255,255,255,0.88)', align: 'left', a: m.k(0.45, 0.4) })
      const sw = measure(c, m.s('text2'), { size: ns * 0.55, weight: 700 })
      const nStar = Math.round(clamp(m.n('stars', 5), 0, 5))
      for (let i = 0; i < nStar; i++) {
        const ks = m.k(0.7 + i * 0.1, 0.3, E.outBack)
        icon(c, 'star', tx + sw + u * 3 + i * u * 2.8, y + H * 0.74, u * 2.4 * clamp(ks, 0, 1.2), '#FDE047', { fill: true })
      }
    }
  }),

  motion({
    id: 'sc-quiz',
    name: '选择题',
    cat: 'school',
    sec: 7,
    build: 3.8,
    note: '一道选择题：题干卡片 + ABCD 四个选项依次出现，停顿思考后（选项轻微呼吸）正确答案亮绿打勾、其它变灰。随堂小测 / 「你知道吗」/ 考考观众用',
    params: [P.text('text', '题干', '光在真空中的传播速度约为？'), P.text('a', 'A', '3 × 10⁵ km/s'), P.text('b', 'B', '3 × 10⁸ km/s'), P.text('c', 'C', '340 m/s'), P.text('d', 'D', '3 × 10⁸ m/s'), P.pick('ans', '正确答案', 'D', [['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D']]), P.accent('#22C55E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const W = m.P ? z.W : m.w * 0.44
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.14
      const qs = m.P ? u * 4 : u * 3.4
      const qLines = Math.min(3, lineCount(c, m.s('text'), { size: qs, weight: 800, maxW: W - u * 6 }))
      const qh = u * 5 + qLines * qs * 1.4
      const k = m.k(0, 0.45, E.out3)
      m.alpha(k)
      glass(c, x, y, W, qh, u * 1.6, { a: 0.9 })
      fillRR(c, x + u * 2.4, y - u * 1.6, u * 9, u * 3.2, u * 1.6, BLUE)
      text(c, '选择题', x + u * 6.9, y, { size: u * 2.1, weight: 900, color: '#FFFFFF' })
      para(c, m.s('text'), x + u * 3, y + u * 3.2 + qs * 0.7, { size: qs, weight: 800, color: '#FFFFFF', align: 'left', maxW: W - u * 6, lines: 3, lh: 1.4 })
      m.alpha(1)
      const keys = ['A', 'B', 'C', 'D']
      const ans = keys.indexOf(m.s('ans', 'D'))
      const reveal = m.k(2.6, 0.4, E.out3)
      const oh = m.P ? u * 7.4 : u * 6.4
      keys.forEach((kk, i) => {
        const ko = m.k(0.5 + i * 0.25, 0.35, E.out3)
        if (ko <= 0) return
        const oy = y + qh + u * 2 + i * (oh + u * 1.4)
        const right = i === ans
        const breath = reveal <= 0 ? 1 + Math.sin(m.t * 4 + i) * 0.008 : 1
        c.save()
        c.translate(x + W / 2, oy + oh / 2)
        c.scale(breath, breath)
        c.translate(-(x + W / 2), -(oy + oh / 2))
        m.alpha(ko * (right ? 1 : 1 - reveal * 0.55))
        fillRR(c, x + (1 - ko) * u * 4, oy, W, oh, oh / 2, right && reveal > 0 ? mixColor('rgba(255,255,255,0.14)', acc, reveal) : 'rgba(255,255,255,0.14)')
        dot(c, x + oh / 2, oy + oh / 2, oh * 0.34, right && reveal > 0 ? '#FFFFFF' : 'rgba(255,255,255,0.9)')
        text(c, kk, x + oh / 2, oy + oh / 2 + u * 0.1, { size: oh * 0.4, weight: 900, fam: 'num', color: right && reveal > 0 ? acc : '#1F2937' })
        text(c, m.s(kk.toLowerCase()), x + oh * 1.05, oy + oh / 2, { size: m.P ? u * 3.4 : u * 2.9, weight: 700, color: '#FFFFFF', align: 'left', maxW: W - oh * 2 })
        if (right && reveal > 0) check(c, x + W - oh * 0.6, oy + oh / 2, oh * 0.5, reveal, '#FFFFFF', u * 0.6)
        c.restore()
      })
      m.alpha(1)
    }
  }),

  motion({
    id: 'sc-rollcall',
    name: '课堂点名',
    cat: 'school',
    sec: 6,
    build: 3,
    note: '点名册：名单一行行出现，每个名字后面依次被勾上「到」（缺席的画红圈），右上角统计「实到 / 应到」跟着跳。班级日常 / 「点到谁谁回答」/ 名单公布用。缺席的名字后面加 *',
    params: [P.text('text', '标题', '高二（5）班 · 晨读点名'), P.text('list', '名单（/ 分隔，缺席加 *）', '陈一鸣/李思远/王可欣/赵子涵*/周雨桐/孙浩然'), P.accent('#22C55E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const names = m.s('list').split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 8)
      const n = names.length
      const W = m.P ? z.W * 0.9 : m.w * 0.36
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.12
      const rh = m.P ? u * 6.4 : u * 5.6
      const H = u * 12 + rh * n
      const k = m.k(0, 0.5, E.out3)
      if (k <= 0) return
      m.alpha(k)
      paper(c, x, y, W, H, u * 1, { tone: ['#FFFFFF', '#F4F6F9'], seed: 83 })
      text(c, m.s('text'), x + u * 3, y + u * 5, { size: m.P ? u * 3.4 : u * 2.9, weight: 900, color: '#1F2937', align: 'left', maxW: W * 0.62 })
      let present = 0
      const total = n
      names.forEach((raw, i) => {
        const absent = raw.endsWith('*')
        const nm = raw.replace(/\*+$/, '')
        const ry = y + u * 11 + rh * (i + 0.5)
        const kn = m.k(0.3 + i * 0.12, 0.3)
        line(c, x + u * 3, ry + rh / 2, x + W - u * 3, ry + rh / 2, 'rgba(30,41,59,0.08)', Math.max(1, u * 0.12))
        text(c, `${String(i + 1).padStart(2, '0')}`, x + u * 3, ry, { size: u * 2.2, weight: 700, fam: 'num', color: '#9CA3AF', align: 'left', a: kn })
        text(c, nm, x + u * 8, ry, { size: m.P ? u * 3.2 : u * 2.8, weight: 700, color: '#1F2937', align: 'left', a: kn, maxW: W * 0.5 })
        const km = m.k(1.0 + i * 0.3, 0.3, E.io2)
        if (km > 0) {
          if (absent) {
            const s = '缺'
            scribbleRing(c, x + W - u * 6, ry, u * 2.4, u * 2, km, '#EF4444', u * 0.4, i)
            text(c, s, x + W - u * 6, ry, { size: u * 2.4, weight: 900, color: '#EF4444', a: km })
          } else {
            present += km >= 1 ? 1 : 0
            check(c, x + W - u * 6, ry, u * 3.4, km, acc, u * 0.55)
          }
        }
      })
      text(c, `实到 ${present} / 应到 ${total}`, x + W - u * 3, y + u * 5, { size: m.P ? u * 2.8 : u * 2.4, weight: 900, fam: 'num', color: acc, align: 'right', a: m.k(0.9, 0.4) })
      m.alpha(1)
    }
  }),

  motion({
    id: 'sc-clock',
    name: '作息时钟',
    cat: 'school',
    sec: 5,
    build: 2.2,
    note: '一个圆形挂钟：指针从 12 点转到设定的时间（分针转得快、时针慢），表盘外弹出时间标签，旁边写这个时间要做什么。作息表 / 「早上 6:30 起床」/ 时间管理用',
    params: [P.text('time', '时间（时:分）', '06:30'), P.text('text', '做什么', '起床晨读'), P.text('text2', '补充', '高三的一天，从这里开始'), P.accent('#F97316')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F97316')
      const R = m.P ? u * 13 : u * 11.5
      const cx = m.P ? z.cx : z.L + R + u * 6
      const cy = m.P ? z.title + u * 2 : z.mid
      const [hh, mm] = m.s('time', '06:30').split(/[:：]/).map((s) => Number(s) || 0)
      const k = m.k(0, 0.5, E.outBack)
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      dot(c, 0, 0, R * 1.08, acc)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      dot(c, 0, 0, R, '#FFFFFF')
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU
        const major = i % 5 === 0
        line(c, Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, Math.cos(a) * R * (major ? 0.78 : 0.85), Math.sin(a) * R * (major ? 0.78 : 0.85), major ? '#1F2937' : '#9CA3AF', Math.max(1, u * (major ? 0.4 : 0.15)))
      }
      for (let i = 1; i <= 12; i++) {
        const a = (i / 12) * TAU - Math.PI / 2
        text(c, String(i), Math.cos(a) * R * 0.64, Math.sin(a) * R * 0.64, { size: R * 0.14, weight: 800, fam: 'num', color: '#1F2937' })
      }
      const kr = m.k(0.4, 1.4, E.io3)
      const totalMin = (hh % 12) * 60 + mm
      const curMin = totalMin * kr
      const ma = (curMin / 60) * TAU - Math.PI / 2
      const ha = (curMin / 720) * TAU - Math.PI / 2
      c.lineCap = 'round'
      line(c, 0, 0, Math.cos(ha) * R * 0.45, Math.sin(ha) * R * 0.45, '#1F2937', R * 0.06)
      line(c, 0, 0, Math.cos(ma) * R * 0.7, Math.sin(ma) * R * 0.7, '#1F2937', R * 0.035)
      c.lineCap = 'butt'
      dot(c, 0, 0, R * 0.06, acc)
      c.restore()
      const kt = m.k(1.6, 0.45, E.outBack)
      if (kt > 0) {
        const ts = m.s('time')
        const ps = u * 3.4
        const pw = measure(c, ts, { size: ps, weight: 900, fam: 'num' }) + u * 3
        c.save()
        c.translate(cx + R * 0.82, cy - R * 0.92)
        c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
        fillRR(c, -pw / 2, -ps * 0.9, pw, ps * 1.8, ps * 0.9, '#1F2937')
        text(c, ts, 0, u * 0.1, { size: ps, weight: 900, fam: 'num', color: '#FFFFFF' })
        c.restore()
      }
      const tx = m.P ? z.cx : cx + R + u * 6
      const ty = m.P ? cy + R + u * 7 : cy - u * 2
      text(c, m.s('text'), tx, ty, { size: m.P ? u * 6.4 : u * 5.4, weight: 900, color: '#FFFFFF', align: m.P ? 'center' : 'left', a: m.k(1.2, 0.5), maxW: m.P ? z.W : z.R - tx, shadow: HALO, blur: u * 1.2 })
      text(c, m.s('text2'), tx, ty + (m.P ? u * 6 : u * 5.4), { size: m.P ? u * 3.2 : u * 2.8, weight: 700, color: acc, align: m.P ? 'center' : 'left', a: m.k(1.4, 0.5), maxW: m.P ? z.W : z.R - tx, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'sc-note-pass',
    name: '传小纸条',
    cat: 'school',
    sec: 5.5,
    build: 2.4,
    note: '一张对折的小纸条滑过来、展开（折痕从中间打开），上面歪歪扭扭的手写字，角落画个笑脸。讲校园回忆 / 同学之间的小秘密 / 「当年你写给我的话」时用',
    params: [P.text('text', '纸条内容', '放学一起去吃麻辣烫？\n我请客！'), P.text('sign', '落款', '—— 同桌'), P.accent('#3B82F6')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#3B82F6')
      const W = m.P ? z.W * 0.78 : m.w * 0.32
      const H = W * 0.62
      const cx = m.P ? z.cx : z.R - W / 2
      const cy = m.P ? z.title + u * 4 : m.h * 0.36
      const ks = m.k(0, 0.5, E.out4)
      const ko = m.k(0.55, 0.6, E.io3)
      c.save()
      c.translate(cx + (1 - ks) * u * 30, cy)
      c.rotate(-0.06 + (1 - ks) * 0.4)
      m.alpha(ks)
      const half = H / 2
      paper(c, -W / 2, -half * ko, W, half * (1 + ko), u * 0.4, { tone: ['#FFFFFF', '#F1F5F9'], seed: 91 })
      if (ko > 0.15) {
        line(c, -W / 2, 0, W / 2, 0, 'rgba(0,0,0,0.08)', Math.max(1, u * 0.2))
        for (let i = 0; i < 5; i++) line(c, -W / 2 + u * 2, -half + (i + 1) * (H / 6), W / 2 - u * 2, -half + (i + 1) * (H / 6), rgba(acc, 0.12 * ko), Math.max(1, u * 0.1))
        c.save()
        c.beginPath()
        c.rect(-W / 2, -half * ko, W, half * (1 + ko))
        c.clip()
        const lines2 = m.s('text').split('\n')
        lines2.forEach((ln, i) => text(c, ln, -W / 2 + u * 3, -half + H * (0.22 + i * 0.2), { size: H * 0.12, weight: 700, fam: 'hand', color: '#1E3A8A', align: 'left', maxW: W - u * 6, a: m.k(1.0 + i * 0.2, 0.4), italic: false }))
        text(c, m.s('sign'), W / 2 - u * 3, half - H * 0.14, { size: H * 0.09, weight: 700, fam: 'hand', color: '#1E3A8A', align: 'right', a: m.k(1.5, 0.4) })
        const fk = m.k(1.6, 0.5, E.io2)
        if (fk > 0) {
          c.strokeStyle = '#F59E0B'
          c.lineWidth = u * 0.4
          c.beginPath()
          c.arc(-W / 2 + u * 7, half - H * 0.16, H * 0.07, 0, TAU * fk)
          c.stroke()
          if (fk >= 1) {
            dot(c, -W / 2 + u * 6.2, half - H * 0.18, u * 0.35, '#F59E0B')
            dot(c, -W / 2 + u * 7.8, half - H * 0.18, u * 0.35, '#F59E0B')
            c.beginPath()
            c.arc(-W / 2 + u * 7, half - H * 0.15, H * 0.035, 0.2, Math.PI - 0.2)
            c.stroke()
          }
        }
        c.restore()
      }
      if (ko < 1) {
        c.save()
        c.translate(0, 0)
        c.scale(1, 1 - ko * 2 < 0 ? -(ko * 2 - 1) : 1 - ko * 2)
        fillRR(c, -W / 2, -half, W, half, u * 0.4, ko < 0.5 ? '#E2E8F0' : '#FFFFFF')
        c.restore()
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'sc-class-badge',
    name: '班级徽章',
    cat: 'school',
    sec: 4.5,
    build: 1.8,
    note: '六边形班徽：外框先描出来，内部填色，中间大字班级名，下方一条飘带写班级口号，两侧月桂枝和三颗星依次点亮。班级介绍 / 班级活动开场用',
    params: [P.text('text', '班级', '高二 5 班'), P.text('text2', '口号', '团结 · 拼搏 · 超越'), P.accent('#2563EB')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#2563EB')
      const R = m.P ? u * 15 : u * 13
      const cx = z.cx
      const cy = m.P ? z.title + u * 2 : z.mid - u * 3
      const kd = m.k(0, 0.7, E.io2)
      const hex: Pt[] = []
      for (let i = 0; i <= 6; i++) {
        const a = -Math.PI / 2 + (i / 6) * TAU
        hex.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R])
      }
      const kf = m.k(0.5, 0.5)
      if (kf > 0) {
        c.beginPath()
        hex.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
        c.closePath()
        c.fillStyle = lin(c, cx, cy - R, cx, cy + R, [rgba(shade(acc, 0.1), kf), rgba(shade(acc, -0.45), kf)])
        c.fill()
      }
      c.shadowColor = HALO
      c.shadowBlur = u
      polyline(c, hex, kd, '#FDE68A', u * 0.9)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      for (let side = -1; side <= 1; side += 2) {
        const kl = m.k(0.8, 0.6, E.out3)
        for (let i = 0; i < 6; i++) {
          if (i / 6 > kl) break
          const a = Math.PI / 2 + side * (0.5 + i * 0.28)
          const lx = cx + Math.cos(a) * R * 1.22
          const ly = cy + Math.sin(a) * R * 1.22 * 0.9
          c.save()
          c.translate(lx, ly)
          c.rotate(a + (side > 0 ? -0.6 : 0.6))
          c.beginPath()
          c.ellipse(0, 0, R * 0.16, R * 0.06, 0, 0, TAU)
          c.fillStyle = '#FDE68A'
          c.fill()
          c.restore()
        }
      }
      for (let i = 0; i < 3; i++) {
        const ks = m.k(1.1 + i * 0.12, 0.35, E.outBack)
        icon(c, 'star', cx + (i - 1) * R * 0.32, cy - R * 0.5, R * 0.2 * clamp(ks, 0, 1.2), '#FDE68A', { fill: true })
      }
      text(c, m.s('text'), cx, cy + R * 0.04, { size: R * 0.3, weight: 900, color: '#FFFFFF', maxW: R * 1.5, a: m.k(0.7, 0.4) })
      const kr = m.k(1.0, 0.5, E.out4)
      const rs = R * 0.13
      const rw = Math.max(R * 1.5, measure(c, m.s('text2'), { size: rs, weight: 800 }) + R * 0.5)
      const ry = cy + R * 0.82
      c.save()
      c.beginPath()
      c.rect(cx - rw / 2 - R * 0.3, ry - rs * 2, (rw + R * 0.6) * kr, rs * 4)
      c.clip()
      c.beginPath()
      c.moveTo(cx - rw / 2 - R * 0.25, ry - rs * 0.6)
      c.lineTo(cx - rw / 2, ry - rs * 1.1)
      c.lineTo(cx + rw / 2, ry - rs * 1.1)
      c.lineTo(cx + rw / 2 + R * 0.25, ry - rs * 0.6)
      c.lineTo(cx + rw / 2 + R * 0.12, ry + rs * 0.1)
      c.lineTo(cx + rw / 2 + R * 0.25, ry + rs * 0.8)
      c.lineTo(cx - rw / 2 - R * 0.25, ry + rs * 0.8)
      c.lineTo(cx - rw / 2 - R * 0.12, ry + rs * 0.1)
      c.closePath()
      c.fillStyle = '#DC2626'
      c.fill()
      text(c, m.s('text2'), cx, ry - rs * 0.12, { size: rs, weight: 800, color: '#FFFFFF', maxW: rw - R * 0.1 })
      c.restore()
    }
  }),

  motion({
    id: 'sc-library-card',
    name: '借书卡',
    cat: 'school',
    sec: 5.5,
    build: 2.4,
    note: '老式图书馆借书卡：牛皮纸卡片带插袋，书名 / 作者，下面借阅记录表格，日期戳一行行「咚」地盖上蓝色印。读书分享 / 书单推荐 / 校园怀旧用',
    params: [P.text('text', '书名', '《平凡的世界》'), P.text('author', '作者', '路遥 著'), P.text('dates', '借阅日期（/ 分隔）', '2019.03.02/2020.11.15/2022.05.20/2024.09.01'), P.accent('#1D4ED8')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#1D4ED8')
      const W = m.P ? z.W * 0.84 : m.w * 0.32
      const H = W * 1.05
      const x = m.P ? z.cx - W / 2 : z.R - W
      const y = m.P ? z.title - u * 8 : m.h * 0.12
      const k = m.k(0, 0.5, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 14)
      m.alpha(k)
      paper(c, x, y, W, H, u * 0.6, { tone: ['#F1E2C3', '#E3CC9E'], seed: 97 })
      text(c, '借 书 卡', x + W / 2, y + H * 0.08, { size: H * 0.05, weight: 800, fam: 'serif', color: '#6B4E1E', ls: u * 0.4 })
      text(c, m.s('text'), x + u * 3, y + H * 0.18, { size: H * 0.065, weight: 900, fam: 'serif', color: '#3A2A0E', align: 'left', maxW: W - u * 6 })
      text(c, m.s('author'), x + u * 3, y + H * 0.26, { size: H * 0.04, weight: 600, fam: 'serif', color: '#6B4E1E', align: 'left' })
      const ty = y + H * 0.33
      const rh = H * 0.1
      const dates = m.s('dates').split(/[/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 5)
      line(c, x + u * 2, ty, x + W - u * 2, ty, 'rgba(90,60,20,0.4)', Math.max(1, u * 0.14))
      for (let i = 0; i < 5; i++) line(c, x + u * 2, ty + rh * (i + 1), x + W - u * 2, ty + rh * (i + 1), 'rgba(90,60,20,0.25)', Math.max(1, u * 0.12))
      line(c, x + W * 0.55, ty, x + W * 0.55, ty + rh * 5, 'rgba(90,60,20,0.25)', Math.max(1, u * 0.12))
      dates.forEach((d, i) => {
        const ks = m.k(0.6 + i * 0.35, 0.18, E.in2)
        if (ks <= 0) return
        c.save()
        c.translate(x + W * 0.3, ty + rh * (i + 0.5))
        c.rotate(-0.06 + (i % 2) * 0.05)
        c.scale(lerp(1.5, 1, ks), lerp(1.5, 1, ks))
        c.globalAlpha = m.A * k * clamp(ks) * 0.8
        strokeRR(c, -W * 0.2, -rh * 0.34, W * 0.4, rh * 0.68, u * 0.4, acc, u * 0.25)
        text(c, d, 0, u * 0.05, { size: rh * 0.36, weight: 800, fam: 'mono', color: acc })
        c.restore()
        text(c, '已还', x + W * 0.77, ty + rh * (i + 0.5), { size: rh * 0.34, weight: 700, fam: 'kai', color: '#3A2A0E', a: m.k(0.75 + i * 0.35, 0.3) })
      })
      fillRR(c, x, y + H * 0.88, W, H * 0.12, [0, 0, u * 0.6, u * 0.6], 'rgba(120,80,30,0.25)')
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'sc-parent-meeting',
    name: '家长会通知',
    cat: 'school',
    sec: 6,
    build: 2.6,
    note: '通知卡：顶部铃铛图标 + 「家长会通知」，下面时间 / 地点 / 主题 / 携带物品四行，每行一个图标依次滑入，底部「请准时参加」。学校通知 / 活动安排 / 开会提醒用',
    params: [P.text('text', '标题', '期中家长会通知'), P.text('time', '时间', '11 月 8 日（周五）19:00'), P.text('place', '地点', '高二（5）班教室'), P.text('topic', '主题', '期中成绩分析与升学规划'), P.text('bring', '携带', '学生成绩单、笔记本'), P.text('foot', '底部提示', '请家长准时参加'), P.accent('#7C3AED')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#7C3AED')
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 8 : m.h * 0.15
      const rh = m.P ? u * 7.6 : u * 6.6
      const rows: Array<[string, string, string]> = [
        ['clock', '时间', m.s('time')],
        ['map-pin', '地点', m.s('place')],
        ['bookmark', '主题', m.s('topic')],
        ['backpack', '携带', m.s('bring')]
      ]
      const H = u * 13 + rh * rows.length + u * 8
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      fillRR(c, x, y, W, H, u * 2, '#FFFFFF')
      fillRR(c, x, y, W, u * 11, [u * 2, u * 2, 0, 0], lin(c, x, y, x + W, y, [acc, shade(acc, 0.25)]))
      c.save()
      c.translate(x + u * 5.5, y + u * 5.5)
      c.rotate(Math.sin(m.t * 10) * 0.2 * Math.exp(-m.T * 1.5))
      icon(c, 'bell-ringing', 0, 0, u * 5, '#FFFFFF', { lw: 2 })
      c.restore()
      text(c, m.s('text'), x + u * 10, y + u * 5.5, { size: m.P ? u * 4.2 : u * 3.6, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - u * 13 })
      rows.forEach(([ic, label, v], i) => {
        const kr = m.k(0.45 + i * 0.25, 0.4, E.out3)
        if (kr <= 0) return
        const ry = y + u * 14 + rh * (i + 0.5)
        m.alpha(k * kr)
        const dx = (1 - kr) * u * 5
        dot(c, x + u * 5.5 + dx, ry, u * 2.4, rgba(acc, 0.12))
        icon(c, ic, x + u * 5.5 + dx, ry, u * 2.8, acc, { lw: 2 })
        text(c, label, x + u * 9.5 + dx, ry, { size: u * 2.4, weight: 700, color: '#6B7280', align: 'left' })
        text(c, v, x + u * 16 + dx, ry, { size: m.P ? u * 3.1 : u * 2.7, weight: 800, color: '#111827', align: 'left', maxW: W - u * 19 })
      })
      m.alpha(k * m.k(1.6, 0.4))
      fillRR(c, x + u * 3, y + H - u * 7, W - u * 6, u * 4.6, u * 2.3, rgba(acc, 0.1))
      text(c, m.s('foot'), x + W / 2, y + H - u * 4.7, { size: u * 2.6, weight: 800, color: acc })
      m.alpha(1)
    }
  }),

  motion({
    id: 'sc-polaroid',
    name: '班级合影拍立得',
    cat: 'school',
    sec: 5.5,
    build: 2,
    note: '两张叠着的拍立得照片落下来（后面一张歪着垫底），前面一张贴着胶带、下面白边手写日期和一句话，角上橙色日期水印。毕业合影 / 校园回忆 / 「那年我们」用（可换照片）',
    params: [P.image('img', '照片'), P.image('img2', '垫底照片'), P.text('text', '手写字', '高三（5）班 · 永远的青春'), P.text('stamp', '日期水印', "'24 06 18"), P.accent('#F97316')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F97316')
      const W = m.P ? z.W * 0.72 : m.w * 0.3
      const H = W * 1.18
      const cx = m.P ? z.cx : z.R - W * 0.6
      const cy = m.P ? z.mid - u * 6 : m.h * 0.46
      const frame = (rot: number, dx: number, dy: number, img: string, k: number, front: boolean): void => {
        if (k <= 0) return
        c.save()
        c.translate(cx + dx, cy + dy - (1 - k) * u * 30)
        c.rotate(rot * (0.5 + 0.5 * k))
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = u * 3
        c.shadowOffsetY = u
        fillRR(c, -W / 2, -H / 2, W, H, u * 0.4, '#FCFCF9')
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        const pad = W * 0.06
        photo(c, img, -W / 2 + pad, -H / 2 + pad, W - pad * 2, W - pad * 2, 0, front ? 200 : 30)
        if (front) {
          text(c, m.s('stamp'), W / 2 - pad * 1.6, -H / 2 + W - pad * 2.2, { size: W * 0.05, weight: 700, fam: 'mono', color: acc, align: 'right', shadow: 'rgba(255,120,0,0.6)', blur: u * 0.6 })
          text(c, m.s('text'), 0, H / 2 - (H - W) / 2 + pad * 0.2, { size: W * 0.065, weight: 700, fam: 'hand', color: '#1F2937', maxW: W - pad * 2, a: m.k(1.2, 0.5) })
          c.save()
          c.translate(0, -H / 2)
          c.rotate(-0.04)
          fillRR(c, -W * 0.16, -W * 0.04, W * 0.32, W * 0.09, u * 0.2, 'rgba(250,240,200,0.75)')
          c.restore()
        }
        c.restore()
      }
      frame(0.12, W * 0.12, -u * 2, m.s('img2'), m.k(0, 0.5, E.out3), false)
      frame(-0.05, 0, 0, m.s('img'), m.k(0.25, 0.6, E.outBack), true)
    }
  }),

  motion({
    id: 'sc-exam-paper',
    name: '试卷抬头',
    cat: 'school',
    sec: 5.5,
    build: 2.4,
    note: '一张试卷的抬头：学校学期考试名称、大号「数 学 试 卷」，姓名 / 班级 / 学号的下划线一条条画出来，右边得分表格，左边装订线虚线。讲考试 / 出题 / 「这张卷子」时用',
    params: [P.text('exam', '考试名称', '某某中学 2024—2025 学年第一学期期中考试'), P.text('text', '科目', '数 学 试 卷'), P.text('meta', '说明', '（满分 150 分，考试时间 120 分钟）'), P.accent('#111827')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const ink = m.col('accent', '#111827')
      const W = m.P ? z.W : m.w * 0.5
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 8 : m.h * 0.14
      const H = W * 0.62
      const k = m.k(0, 0.5, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 6)
      m.alpha(k)
      paper(c, x, y, W, H, u * 0.4, { tone: ['#FFFFFF', '#F5F5F0'], seed: 103 })
      c.save()
      c.setLineDash([u * 0.6, u * 0.6])
      line(c, x + W * 0.06, y + u * 2, x + W * 0.06, y + H - u * 2, 'rgba(17,24,39,0.35)', Math.max(1, u * 0.12))
      c.restore()
      text(c, '装订线', x + W * 0.03, y + H / 2, { size: W * 0.022, weight: 600, color: 'rgba(17,24,39,0.45)' })
      const cx = x + W * 0.53
      text(c, m.s('exam'), cx, y + H * 0.1, { size: W * 0.028, weight: 700, fam: 'serif', color: ink, maxW: W * 0.84 })
      text(c, m.s('text'), cx, y + H * 0.24, { size: W * 0.07, weight: 900, fam: 'serif', color: ink, a: m.k(0.3, 0.4) })
      text(c, m.s('meta'), cx, y + H * 0.36, { size: W * 0.024, weight: 500, fam: 'serif', color: '#4B5563' })
      const fields = ['姓名', '班级', '学号']
      fields.forEach((f, i) => {
        const fx = x + W * (0.12 + i * 0.27)
        const fy = y + H * 0.5
        text(c, `${f}：`, fx, fy, { size: W * 0.03, weight: 700, fam: 'serif', color: ink, align: 'left' })
        const kl = m.k(0.6 + i * 0.25, 0.4, E.io2)
        line(c, fx + W * 0.07, fy + W * 0.015, fx + W * 0.07 + W * 0.15 * kl, fy + W * 0.015, ink, Math.max(1, u * 0.16))
      })
      const tx = x + W * 0.12
      const ty = y + H * 0.62
      const cols = ['题号', '一', '二', '三', '四', '总分']
      const cw = (W * 0.8) / cols.length
      const kt = m.k(1.3, 0.5, E.io2)
      for (let r = 0; r <= 2; r++) line(c, tx, ty + r * H * 0.12, tx + W * 0.8 * kt, ty + r * H * 0.12, ink, Math.max(1, u * 0.14))
      for (let i = 0; i <= cols.length; i++) line(c, tx + cw * i, ty, tx + cw * i, ty + H * 0.24 * kt, ink, Math.max(1, u * 0.14))
      cols.forEach((s, i) => text(c, s, tx + cw * (i + 0.5), ty + H * 0.06, { size: W * 0.026, weight: 700, fam: 'serif', color: ink, a: m.k(1.6, 0.3) }))
      text(c, '得分', tx + cw * 0.5, ty + H * 0.18, { size: W * 0.026, weight: 700, fam: 'serif', color: ink, a: m.k(1.6, 0.3) })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'sc-cheer-sign',
    name: '加油举牌',
    cat: 'school',
    sec: 4.5,
    build: 1.4,
    note: '一块手举应援牌从下面升起，牌子左右来回摇（以手柄为轴），四周甩出运动线和小星星，牌上大字口号。考前加油 / 比赛应援 / 给自己打气用',
    params: [P.text('text', '牌子上的字', '高三加油！'), P.text('text2', '小字', '必胜 · 2025'), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const W = m.P ? z.W * 0.74 : m.w * 0.3
      const H = W * 0.52
      const px = m.P ? z.cx : z.R - W / 2
      const k = m.k(0, 0.5, E.outBack)
      const baseY = (m.P ? z.mid + u * 4 : m.h * 0.78) + (1 - k) * u * 40
      const swing = Math.sin(m.t * 5) * 0.16 * clamp((m.T - 0.4) / 0.4)
      c.save()
      c.translate(px, baseY)
      c.rotate(swing)
      fillRR(c, -u * 1, -H * 0.2, u * 2, H * 0.9, u * 0.6, lin(c, 0, 0, 0, H, ['#B07A45', '#7A4A22']))
      const sy = -H * 0.2 - H
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 2.4
      fillRR(c, -W / 2, sy, W, H, u * 1.6, acc)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      strokeRR(c, -W / 2 + u * 1.2, sy + u * 1.2, W - u * 2.4, H - u * 2.4, u * 1, 'rgba(255,255,255,0.75)', u * 0.4)
      text(c, m.s('text'), 0, sy + H * 0.44, { size: H * 0.32, weight: 900, color: '#FFFFFF', maxW: W - u * 6, shadow: 'rgba(0,0,0,0.25)', blur: u * 0.6 })
      text(c, m.s('text2'), 0, sy + H * 0.78, { size: H * 0.12, weight: 800, color: '#FDE68A', maxW: W - u * 6 })
      c.restore()
      const side = Math.sign(Math.cos(m.t * 5)) || 1
      for (let i = 0; i < 3; i++) {
        const lx = px + side * (W / 2 + u * 3 + i * u * 1.6)
        const ly = baseY - H * 0.7 - H * 0.2 + i * u * 3
        line(c, lx, ly, lx + side * u * 3.4, ly - u * 0.8, 'rgba(255,255,255,0.75)', u * 0.4)
      }
      for (let i = 0; i < 6; i++) {
        const f = (m.t * 0.9 + i / 6) % 1
        sparkle(c, px + Math.cos(i * 2.1) * W * 0.7, baseY - H * 1.3 + Math.sin(i * 1.7) * H * 0.7, u * 1.6 * Math.sin(f * Math.PI), '#FDE68A', Math.sin(f * Math.PI))
      }
    }
  }),

  motion({
    id: 'sc-radio',
    name: '校园广播站',
    cat: 'school',
    sec: 7,
    build: 1.2,
    note: '左上角广播站角标：喇叭图标一直往外发声波，「校园之声」胶囊 + 频率，下面一条滚动字幕播报内容。校园新闻 / 通知播报 / 广播站节目用',
    params: [P.text('tag', '栏目名', '校园之声'), P.text('freq', '频率 / 时段', 'FM 87.6 · 午间档'), P.text('text', '滚动播报', '本周五下午举行秋季运动会开幕式，请各班于 13:30 前到操场集合……'), P.accent('#0EA5E9')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#0EA5E9')
      const x = z.L
      const y = m.P ? m.h * 0.135 : m.h * 0.08
      const R = u * 3.6
      const k = m.k(0, 0.45, E.outBack)
      c.save()
      c.translate(x + R, y + R)
      c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
      dot(c, 0, 0, R, acc)
      icon(c, 'speakerphone', 0, 0, R * 1.15, '#FFFFFF', { lw: 2 })
      c.restore()
      for (let i = 0; i < 3; i++) {
        const f = (m.t * 1.2 + i / 3) % 1
        c.strokeStyle = rgba(acc, (1 - f) * 0.9)
        c.lineWidth = u * 0.4
        c.beginPath()
        c.arc(x + R, y + R, R * (1.2 + f * 1.1), -0.6, 0.6)
        c.stroke()
      }
      const ts = m.P ? u * 2.8 : u * 2.4
      const tx = x + R * 3.2
      const tag = m.s('tag')
      const tw = measure(c, tag, { size: ts, weight: 900 }) + u * 3
      const kt = m.k(0.2, 0.4)
      fillRR(c, tx, y + R - ts * 1.2, tw * kt, ts * 2.4 * 0 + ts * 1.7, ts * 0.85, acc)
      if (kt > 0.6) text(c, tag, tx + tw / 2, y + R - ts * 0.35, { size: ts, weight: 900, color: '#FFFFFF' })
      text(c, m.s('freq'), tx + tw + u * 1.4, y + R - ts * 0.35, { size: ts * 0.78, weight: 700, fam: 'num', color: '#FFFFFF', align: 'left', a: m.k(0.35, 0.4), shadow: HALO, blur: u })
      const bw = Math.min(z.W * 0.86, m.P ? z.W : m.w * 0.5)
      const by = y + R * 2 + u * 1.6
      const bh = ts * 2
      const kb = m.k(0.4, 0.5, E.out3)
      fillRR(c, x, by, bw * kb, bh, bh / 2, 'rgba(8,12,20,0.62)')
      const s = m.s('text')
      const sw = measure(c, s, { size: ts * 0.9, weight: 600 })
      c.save()
      c.beginPath()
      c.rect(x + u * 2, by, bw - u * 4, bh)
      c.clip()
      const off = (m.t * u * 7) % (sw + u * 14)
      const start = x + bw - u * 2 - off
      text(c, s, start, by + bh / 2, { size: ts * 0.9, weight: 600, color: 'rgba(240,246,255,0.92)', align: 'left', a: kb })
      text(c, s, start + sw + u * 14, by + bh / 2, { size: ts * 0.9, weight: 600, color: 'rgba(240,246,255,0.92)', align: 'left', a: kb })
      c.restore()
    }
  })
]

export const SCHOOL: MotionAssetDef[] = SCHOOL_A
