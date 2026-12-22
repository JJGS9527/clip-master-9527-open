/**
 * 元件 · 互动（soc-）：点赞 / 关注 / 收藏 / 转发 / 评论 / 投票 / 直播礼物 / 扫码等「求互动」元件。
 * 不画任何平台的商标，按钮、图标都是通用造型；文案全部可改。
 * 横屏默认在画面中下部，竖屏默认在字幕区上方（≈ 0.58），都可以用 ypos 改；角落类的用 pos 选位置。
 * 每个是独立设计，文字一律压在底板 / 暗晕 / HALO 上；参数名避开外层通用控制。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  card,
  clamp,
  clipRect,
  countUp,
  dot,
  fillRR,
  fract,
  glass,
  hash,
  icon,
  lerp,
  lin,
  measure,
  mixColor,
  motion,
  onColor,
  photoCircle,
  pill,
  polyline,
  radial,
  rgba,
  shade,
  sheen,
  spring,
  strokeRR,
  text,
  typed,
  zone,
  type C,
  type M
} from './kit'

const INK = '#12141A'

const ypos = (def = 0): ReturnType<typeof P.num> => P.num('ypos', '垂直位置（0 = 自动）', def, 0, 0.92, 0.01)

/** 中心高度：默认横屏 0.62、竖屏 0.56 */
function SY(m: M, land = 0.62, port = 0.56): number {
  const v = m.n('ypos', 0)
  return m.h * (v > 0.05 ? clamp(v, 0.08, 0.92) : m.P ? port : land)
}

/** 圆头像：有图用图，没图用强调色渐变 + 首字（或人像图标） */
function avatar(c: C, src: string, x: number, y: number, r: number, acc: string, initial = ''): void {
  if (src) {
    photoCircle(c, src, x, y, r)
    return
  }
  dot(c, x, y, r, lin(c, x - r, y - r, x + r, y + r, [mixColor(acc, '#FFFFFF', 0.3), shade(acc, -0.4)]))
  if (initial) text(c, Array.from(initial)[0], x, y + r * 0.04, { size: r * 1.0, weight: 800, fam: 'sans', color: '#FFFFFF' })
  else icon(c, 'user', x, y, r * 1.1, rgba('#FFFFFF', 0.92), { fill: true })
}

/** 一圈向外炸开的小粒子（点 + 小短线），k 0..1；颜色轮流取 */
function burst(c: C, x: number, y: number, k: number, n: number, r0: number, r1: number, cols: string[], seed: number): void {
  if (k <= 0 || k >= 1) return
  const e = E.out3(k)
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash(i, seed) * 0.5
    const d = lerp(r0, r1 * (0.75 + hash(i, seed + 1) * 0.35), e)
    const px = x + Math.cos(a) * d
    const py = y + Math.sin(a) * d
    const col = cols[i % cols.length]
    const s = (r1 - r0) * 0.06 * (1 - k)
    if (i % 2) dot(c, px, py, Math.max(0.5, s), col)
    else {
      c.strokeStyle = col
      c.lineWidth = Math.max(1, s * 0.9)
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(px - Math.cos(a) * s * 2.4, py - Math.sin(a) * s * 2.4)
      c.lineTo(px, py)
      c.stroke()
    }
  }
}

/** 进度圆环（从 12 点顺时针） */
function ring(c: C, x: number, y: number, r: number, k: number, col: string, lw: number): void {
  if (k <= 0) return
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineCap = 'round'
  c.beginPath()
  c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(k))
  c.stroke()
}

const SOCIAL_A: MotionAssetDef[] = [
  motion({
    id: 'soc-triple-tap',
    name: '一键三连',
    cat: 'social',
    sec: 4,
    build: 2.4,
    note: '暗玻璃底上并排三个圆按钮（点赞 / 投币 / 收藏）：一根手指按住中间，三个按钮外圈的进度环一起慢慢转满，图标从灰色逐渐亮起；转满那一刻三个同时「炸」开——粒子四散、图标弹一下变成彩色、下面的数字各 +1，上方弹出「一键三连」。求点赞收藏、视频结尾、知识类口播、教程收尾',
    params: [
      P.text('text', '标题', '一键三连 支持一下'),
      P.text('a', '点赞数', '2.1万'),
      P.text('b', '投币数', '8964'),
      P.text('c', '收藏数', '1.3万'),
      P.accent('#FF4D8D'),
      ypos()
    ],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF4D8D')
      const y = SY(m)
      const r = m.P ? u * 7.6 : u * 7
      const gap = r * 3.1
      const pw = gap * 2 + r * 3
      const ph = r * 3.9
      const ka = m.k(0, 0.45, E.outBack)
      if (ka <= 0) return
      c.save()
      c.translate(z.cx, y)
      c.scale(lerp(0.85, 1, ka), lerp(0.85, 1, ka))
      c.globalAlpha *= clamp(ka * 2)
      glass(c, -pw / 2, -ph * 0.42, pw, ph, ph * 0.22, { a: 0.78 })
      const kh = m.k(0.6, 1.3, E.io2)
      const tB = 1.95
      const kb = clamp((T - tB) / 0.6)
      const items: Array<[string, string, string, string]> = [
        ['thumb-up', '点赞', m.s('a', '2.1万'), acc],
        ['coin', '投币', m.s('b', '8964'), '#FFC53D'],
        ['star', '收藏', m.s('c', '1.3万'), '#FFB020']
      ]
      items.forEach(([ic, lab, cnt, col], i) => {
        const bx = (i - 1) * gap
        const by = 0
        const on = T >= tB
        const pop = on ? 1 + Math.sin(clamp((T - tB) / 0.35) * Math.PI) * 0.22 : 1 - kh * 0.06
        dot(c, bx, by, r, rgba('#FFFFFF', 0.08))
        c.strokeStyle = rgba('#FFFFFF', 0.12)
        c.lineWidth = r * 0.1
        c.beginPath()
        c.arc(bx, by, r * 1.12, 0, Math.PI * 2)
        c.stroke()
        if (!on) ring(c, bx, by, r * 1.12, kh, col, r * 0.1)
        if (on) burst(c, bx, by, kb, 14, r * 1.1, r * 2.3, [col, '#FFFFFF', mixColor(col, '#FFFFFF', 0.5)], i * 7)
        const ic0 = on ? col : mixColor('#9AA0AA', col, kh * 0.7)
        icon(c, ic, bx, by, r * 1.05 * pop, ic0, { fill: true })
        text(c, lab, bx, by + r * 1.72, { size: r * 0.48, weight: 700, fam: 'sans', color: rgba('#FFFFFF', 0.8) })
        const k2 = clamp((T - tB - 0.15) / 0.4)
        text(c, cnt, bx, by + r * 2.32, { size: r * 0.46, weight: 800, fam: 'num', color: on ? col : rgba('#FFFFFF', 0.55), a: 0.6 + k2 * 0.4 })
      })
      // 手指按住中间
      if (T < tB + 0.3) {
        const kf = m.k(0.35, 0.3, E.out3) * (1 - clamp((T - tB) / 0.3))
        icon(c, 'hand-finger', r * 0.55, r * 0.85 - kh * r * 0.08, r * 1.3, '#FFFFFF', { a: kf, lw: 1.6 })
      }
      // 标题
      const kt = clamp((T - tB - 0.1) / 0.4)
      const title = m.s('text')
      if (title && kt > 0) {
        const sp = spring(T - tB - 0.1, 16, 0.5)
        c.save()
        c.translate(0, -ph * 0.42 - r * 0.9)
        c.scale(sp, sp)
        pill(c, title, 0, 0, { size: r * 0.5, bg: acc, color: onColor(acc), weight: 900, padX: r * 0.5, h: r * 1.05, align: 'center' })
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'soc-follow-avatar',
    name: '头像关注按钮',
    cat: 'social',
    sec: 4,
    build: 2.0,
    note: '一个大圆头像弹出，外面一圈缓缓旋转的渐变「动态环」，头像底部挂着强调色的「+」小圆钮；一会儿「+」被点下——小钮转半圈变成白底对勾，头像向外扩一道波纹，名字下方的「关注」胶囊变成「已关注」。博主自我介绍后求关注、片尾关注引导、合作账号推荐',
    params: [P.text('text', '名字', '@小鹿的日常'), P.text('text2', '一句话', '每周三更新 · 关注不迷路'), P.image('avatar', '头像'), P.accent('#FF3B5C'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF3B5C')
      const y = SY(m, 0.5, 0.45)
      const R = m.P ? u * 14 : u * 12.5
      const sp = spring(T, 13, 0.45)
      if (sp <= 0) return
      const tP = 1.3
      const pressed = T >= tP
      c.save()
      c.globalAlpha *= clamp(T * 4)
      // 暗晕
      c.save()
      c.translate(z.cx, y + R * 0.6)
      c.scale(1, 0.85)
      c.fillStyle = radial(c, 0, 0, 0, R * 2.6, [rgba('#000000', 0.45), rgba('#000000', 0)])
      c.fillRect(-R * 3, -R * 3, R * 6, R * 6)
      c.restore()
      c.save()
      c.translate(z.cx, y)
      c.scale(sp, sp)
      // 旋转渐变环
      c.save()
      c.rotate(t * 0.9)
      c.strokeStyle = lin(c, -R, -R, R, R, [acc, '#FFB020', '#A855F7', acc])
      c.lineWidth = R * 0.1
      c.beginPath()
      c.arc(0, 0, R * 1.12, 0, Math.PI * 2)
      c.stroke()
      c.restore()
      dot(c, 0, 0, R * 1.04, '#FFFFFF')
      avatar(c, m.s('avatar'), 0, 0, R * 0.98, acc, m.s('text').replace('@', ''))
      // 波纹
      if (pressed) {
        const kr = clamp((T - tP) / 0.9)
        if (kr < 1) {
          c.strokeStyle = rgba(acc, (1 - kr) * 0.8)
          c.lineWidth = R * 0.06 * (1 - kr) + 1
          c.beginPath()
          c.arc(0, 0, R * (1.15 + kr * 0.8), 0, Math.PI * 2)
          c.stroke()
        }
      }
      // + / ✓ 小钮
      const br = R * 0.3
      const kp = clamp((T - tP) / 0.35)
      const press = pressed ? 1 - Math.sin(clamp((T - tP) / 0.2) * Math.PI) * 0.18 : 1
      c.save()
      c.translate(0, R * 1.02)
      c.rotate(E.out3(kp) * Math.PI)
      c.scale(press, press)
      dot(c, 0, 0, br * 1.15, '#FFFFFF')
      dot(c, 0, 0, br, kp > 0.5 ? '#FFFFFF' : acc)
      if (kp <= 0.5) {
        c.fillStyle = '#FFFFFF'
        c.fillRect(-br * 0.5, -br * 0.09, br, br * 0.18)
        c.fillRect(-br * 0.09, -br * 0.5, br * 0.18, br)
      } else {
        c.rotate(-Math.PI)
        icon(c, 'check', 0, 0, br * 1.3, acc, { lw: 3.2 })
      }
      c.restore()
      c.restore()
      // 名字 + 一句话 + 关注胶囊
      const kt = m.k(0.45, 0.5, E.out3)
      const ny = y + R * 1.75
      text(c, m.s('text'), z.cx, ny, { size: R * 0.3, weight: 900, fam: 'sans', color: '#FFFFFF', a: kt, maxW: z.W * 0.8, shadow: HALO, blur: R * 0.1 })
      text(c, m.s('text2'), z.cx, ny + R * 0.42, { size: R * 0.18, weight: 600, fam: 'sans', color: rgba('#FFFFFF', 0.85), a: kt, maxW: z.W * 0.8, shadow: HALO, blur: R * 0.08 })
      const kq = m.k(0.7, 0.4, E.outBack)
      if (kq > 0) {
        const lab = pressed ? '已关注' : '+ 关注'
        const ps = R * 0.2
        c.save()
        c.translate(z.cx, ny + R * 0.95)
        c.scale(kq, kq)
        if (pressed) pill(c, lab, 0, 0, { size: ps, bg: rgba('#000000', 0.45), color: '#FFFFFF', weight: 800, padX: ps * 1.4, h: ps * 2.1, stroke: rgba('#FFFFFF', 0.5), align: 'center' })
        else pill(c, lab, 0, 0, { size: ps, bg: acc, color: onColor(acc), weight: 800, padX: ps * 1.4, h: ps * 2.1, align: 'center' })
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'soc-like-burst',
    name: '点赞爆心',
    cat: 'social',
    sec: 3.5,
    build: 1.4,
    note: '一颗饱满的立体红心从无到有「嘭」地弹出来（过冲回弹），背后一团粉色光晕和一圈冲击波，八颗小爱心向四周飞散、碎屑炸开；之后大心像心跳一样轻轻搏动，旁边浮起「+1」，下面是点赞数和一句求赞文案。求点赞、高光时刻、观点被认同、甜蜜 / 心动瞬间',
    params: [P.text('text', '文案', '觉得有用就点个赞吧'), P.text('count', '点赞数', '12.6万'), P.accent('#FF2E63'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF2E63')
      const y = SY(m, 0.5, 0.45)
      const S = m.P ? u * 30 : u * 27
      const sp = spring(T - 0.05, 11, 0.38)
      if (sp <= 0) return
      const beat = T > 1 ? 1 + Math.pow(Math.max(0, Math.sin(t * 5.2)), 6) * 0.06 : 1
      // 光晕
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = radial(c, z.cx, y, 0, S * 1.1, [rgba(acc, 0.32 * clamp(T * 3)), rgba(acc, 0.1), rgba(acc, 0)])
      c.fillRect(z.cx - S * 1.2, y - S * 1.2, S * 2.4, S * 2.4)
      c.restore()
      // 冲击波
      const ks = clamp((T - 0.12) / 0.55)
      if (ks > 0 && ks < 1) {
        c.strokeStyle = rgba(acc, (1 - ks) * 0.7)
        c.lineWidth = S * 0.05 * (1 - ks) + 1
        c.beginPath()
        c.arc(z.cx, y, S * (0.4 + ks * 0.75), 0, Math.PI * 2)
        c.stroke()
      }
      burst(c, z.cx, y, clamp((T - 0.1) / 0.7), 22, S * 0.35, S * 1.05, [acc, '#FFD166', '#FFFFFF'], 3)
      // 小爱心飞散
      const kh = clamp((T - 0.12) / 0.9)
      if (kh > 0 && kh < 1) {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 - Math.PI / 2 + 0.2
          const d = S * (0.5 + E.out3(kh) * (0.55 + hash(i, 4) * 0.25))
          icon(c, 'heart', z.cx + Math.cos(a) * d, y + Math.sin(a) * d - kh * S * 0.1, S * (0.12 + hash(i, 5) * 0.06) * (1 - kh * 0.5), i % 2 ? mixColor(acc, '#FFFFFF', 0.4) : acc, { fill: true, a: 1 - kh })
        }
      }
      // 大心（底色 + 高光）
      c.save()
      c.translate(z.cx, y)
      c.scale(sp * beat, sp * beat)
      c.shadowColor = rgba(shade(acc, -0.5), 0.6)
      c.shadowBlur = S * 0.12
      c.shadowOffsetY = S * 0.04
      icon(c, 'heart', 0, 0, S * 0.86, acc, { fill: true })
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      c.save()
      c.globalCompositeOperation = 'lighter'
      icon(c, 'heart', -S * 0.03, -S * 0.04, S * 0.68, rgba(mixColor(acc, '#FFFFFF', 0.4), 0.35), { fill: true })
      c.restore()
      c.fillStyle = rgba('#FFFFFF', 0.75)
      c.beginPath()
      c.ellipse(-S * 0.17, -S * 0.14, S * 0.08, S * 0.045, -0.6, 0, Math.PI * 2)
      c.fill()
      c.restore()
      // +1
      const kp = clamp((T - 0.35) / 1.0)
      if (kp > 0 && kp < 1) text(c, '+1', z.cx + S * 0.42, y - S * 0.3 - E.out3(kp) * S * 0.25, { size: S * 0.16, weight: 900, fam: 'num', color: '#FFFFFF', a: 1 - kp * kp, shadow: HALO, blur: S * 0.05 })
      // 数字 + 文案
      const kt = m.k(0.5, 0.5, E.out3)
      text(c, m.s('count'), z.cx, y + S * 0.56, { size: S * 0.13, weight: 900, fam: 'num', color: '#FFFFFF', a: kt, shadow: HALO, blur: S * 0.05 })
      const tx = m.s('text')
      if (tx) {
        const ts = S * 0.105
        const tw = Math.min(z.W * 0.9, measure(c, tx, { size: ts, weight: 800, fam: 'sans' }) + ts * 1.6)
        fillRR(c, z.cx - tw / 2, y + S * 0.68, tw, ts * 1.9, ts * 0.95, rgba('#000000', 0.5 * kt))
        text(c, tx, z.cx, y + S * 0.68 + ts * 0.95, { size: ts, weight: 800, fam: 'sans', color: '#FFFFFF', a: kt, maxW: tw - ts })
      }
    }
  }),
  motion({
    id: 'soc-bell-subscribe',
    name: '打开小铃铛',
    cat: 'social',
    sec: 4,
    build: 2.0,
    note: '一张圆角暗玻璃条：左边圆底里一只铃铛，右边是一个手机设置里那种拨动开关；开关「啪」地拨到开，底色变成强调色，铃铛立刻实心亮起、带着阻尼大幅摇摆，两侧冒出一圈圈声波，右上角跳出红色未读小圆点。提醒开启通知、更新提醒、直播预约、系列节目追更',
    params: [P.text('text', '主文案', '打开小铃铛'), P.text('text2', '副文案', '更新第一时间通知你'), P.accent('#FFB020'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFB020')
      const y = SY(m)
      const fs = m.P ? u * 5 : u * 4.6
      const ph = fs * 4
      const t1 = m.s('text')
      const t2 = m.s('text2')
      const tw = Math.max(measure(c, t1, { size: fs * 1.15, weight: 900, fam: 'sans' }), measure(c, t2, { size: fs * 0.75, weight: 600, fam: 'sans' }))
      const sw = fs * 3.2
      const pw = Math.min(z.W, ph + fs * 0.8 + tw + fs * 1.4 + sw + fs * 1.2)
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - pw / 2
      const y0 = y - ph / 2 + (1 - ka) * u * 6
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      glass(c, x0, y0, pw, ph, ph / 2, { a: 0.82 })
      const tOn = 1.0
      const on = T >= tOn
      const kon = clamp((T - tOn) / 0.25)
      // 铃铛
      const bx = x0 + ph / 2
      const by = y0 + ph / 2
      dot(c, bx, by, ph * 0.36, on ? rgba(acc, 0.22) : rgba('#FFFFFF', 0.1))
      const swing = on ? Math.sin((T - tOn) * 16) * 0.5 * Math.exp(-(T - tOn) * 1.6) + Math.sin(T * 3) * 0.03 : Math.sin(T * 3) * 0.05
      c.save()
      c.translate(bx, by - ph * 0.2)
      c.rotate(swing)
      c.translate(-bx, -(by - ph * 0.2))
      icon(c, 'bell', bx, by, ph * 0.42, on ? acc : rgba('#FFFFFF', 0.85), { fill: on, lw: 2 })
      c.restore()
      if (on) {
        // 声波
        for (let i = 0; i < 2; i++) {
          const kw = ((T - tOn) * 1.3 + i * 0.5) % 1
          const a = (1 - kw) * clamp((T - tOn) * 3)
          c.strokeStyle = rgba(acc, a * 0.8)
          c.lineWidth = Math.max(1.5, fs * 0.12)
          c.lineCap = 'round'
          const rr = ph * (0.24 + kw * 0.16)
          c.beginPath()
          c.arc(bx, by, rr, -Math.PI * 0.2, Math.PI * 0.2)
          c.stroke()
          c.beginPath()
          c.arc(bx, by, rr, Math.PI * 0.8, Math.PI * 1.2)
          c.stroke()
        }
        const kd = spring(T - tOn - 0.15, 18, 0.45)
        if (kd > 0) {
          dot(c, bx + ph * 0.2, by - ph * 0.2, ph * 0.1 * kd, '#FF3B30')
          text(c, '1', bx + ph * 0.2, by - ph * 0.2, { size: ph * 0.12 * kd, weight: 900, fam: 'num', color: '#FFFFFF' })
        }
      }
      // 文案
      const tx = bx + ph * 0.5 + fs * 0.3
      const kt = m.k(0.3, 0.5, E.out3)
      text(c, t1, tx, y0 + ph * 0.38, { size: fs * 1.15, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', a: kt, maxW: tw })
      text(c, t2, tx, y0 + ph * 0.7, { size: fs * 0.75, weight: 600, fam: 'sans', color: rgba('#FFFFFF', 0.7), align: 'left', a: kt, maxW: tw })
      // 拨动开关
      const sx = x0 + pw - fs * 1.2 - sw
      const sh = sw * 0.56
      const sy = by - sh / 2
      fillRR(c, sx, sy, sw, sh, sh / 2, on ? mixColor('#3A3D45', acc, kon) : '#3A3D45')
      const kx = on ? E.outBack(kon) : 0
      const knob = sh * 0.42
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = knob * 0.4
      c.shadowOffsetY = knob * 0.1
      dot(c, lerp(sx + sh / 2, sx + sw - sh / 2, kx), by, knob, '#FFFFFF')
      c.restore()
      c.restore()
    }
  }),
  motion({
    id: 'soc-comment-bubble',
    name: '评论区告诉我',
    cat: 'social',
    sec: 5,
    build: 2.8,
    note: '先冒出一个只有「···」在跳的白色对话气泡（像对方正在输入），气泡撑大变成你的提问；随后下面从左到右弹出三条带小头像的深色回复气泡（「A！」「我选 B」「小孩子才做选择」），最后一个强调色胶囊「评论区告诉我」带着向下跳的箭头出现。抛问题、二选一、征集意见、结尾互动',
    params: [
      P.text('text', '提问', '你会选 A 还是 B？'),
      P.text('r1', '回复 1', 'A！毫不犹豫'),
      P.text('r2', '回复 2', '我选 B'),
      P.text('r3', '回复 3', '小孩子才做选择'),
      P.text('cta', '引导语', '评论区告诉我'),
      P.accent('#22C55E'),
      ypos()
    ],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const y = SY(m, 0.5, 0.46)
      const fs = m.P ? u * 4.6 : u * 4.4
      const q = m.s('text')
      const qw = Math.min(z.W * 0.86, measure(c, q, { size: fs * 1.2, weight: 900, fam: 'sans' }) + fs * 2.4)
      const qh = fs * 3
      const ka = spring(T, 14, 0.5)
      if (ka <= 0) return
      const kx = m.k(0.7, 0.45, E.out4)
      const bw = lerp(fs * 4.4, qw, kx)
      const bh = lerp(fs * 2.4, qh, kx)
      const bx = z.cx - bw / 2
      const by = y - qh * 1.2 - bh / 2
      c.save()
      c.translate(z.cx, by + bh)
      c.scale(ka, ka)
      c.translate(-z.cx, -(by + bh))
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 2.4
      c.shadowOffsetY = u * 0.6
      fillRR(c, bx, by, bw, bh, bh * 0.45, '#FFFFFF')
      c.beginPath()
      c.moveTo(bx + bw * 0.2, by + bh - 1)
      c.lineTo(bx + bw * 0.2 - fs * 0.5, by + bh + fs * 0.75)
      c.lineTo(bx + bw * 0.2 + fs * 0.7, by + bh - 1)
      c.closePath()
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      if (kx < 0.3) {
        for (let i = 0; i < 3; i++) {
          const j = Math.max(0, Math.sin(t * 9 - i * 0.9))
          dot(c, z.cx + (i - 1) * fs * 0.9, by + bh / 2 - j * fs * 0.25, fs * 0.28, rgba('#6B7280', 1 - kx * 3))
        }
      } else text(c, q, z.cx, by + bh / 2, { size: fs * 1.2, weight: 900, fam: 'sans', color: INK, a: clamp((kx - 0.3) * 2), maxW: bw - fs * 1.6 })
      c.restore()
      // 回复气泡
      const reps = [m.s('r1'), m.s('r2'), m.s('r3')].filter(Boolean)
      const rs = fs * 0.78
      const rws = reps.map((s) => measure(c, s, { size: rs, weight: 700, fam: 'sans' }) + rs * 3.6)
      const lanes = m.P ? reps.map((_, i) => [z.cx - z.W * 0.42 + (i % 2) * z.W * 0.12, y - qh * 0.25 + i * rs * 2.5]) : reps.map(() => [0, y - qh * 0.25])
      let accX = 0
      const totalW = rws.reduce((a, b) => a + b, 0) + rs * (reps.length - 1)
      reps.forEach((s, i) => {
        const ki = spring(T - 1.35 - i * 0.28, 15, 0.55)
        if (ki <= 0) return
        let rx: number
        let ry: number
        if (m.P) {
          rx = lanes[i][0]
          ry = lanes[i][1]
        } else {
          rx = z.cx - totalW / 2 + accX
          ry = lanes[i][1]
        }
        accX += rws[i] + rs
        const rw = Math.min(rws[i], z.W * 0.84)
        const rh = rs * 2
        c.save()
        c.translate(rx + rh / 2, ry + rh / 2)
        c.scale(ki, ki)
        c.translate(-(rx + rh / 2), -(ry + rh / 2))
        glass(c, rx, ry, rw, rh, rh / 2, { a: 0.82 })
        avatar(c, '', rx + rh / 2, ry + rh / 2, rh * 0.36, [acc, '#60A5FA', '#F472B6'][i % 3], '')
        text(c, s, rx + rh + rs * 0.2, ry + rh / 2, { size: rs, weight: 700, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: rw - rh - rs * 0.8 })
        c.restore()
      })
      // CTA
      const kc = spring(T - 2.3, 14, 0.5)
      const cta = m.s('cta')
      if (cta && kc > 0) {
        const cy = m.P ? y - qh * 0.25 + reps.length * rs * 2.5 + fs * 1.2 : y + qh * 0.75
        c.save()
        c.translate(z.cx, cy)
        c.scale(kc, kc)
        // 胶囊居中：左边留出图标位，文字整体右移半个图标
        const cw = pill(c, `${cta}`, 0, 0, { size: fs * 0.95, bg: acc, color: 'rgba(0,0,0,0)', weight: 900, padX: fs * 1.7, h: fs * 2.1, align: 'center' })
        text(c, cta, fs * 0.45, fs * 0.03, { size: fs * 0.95, weight: 900, fam: 'sans', color: onColor(acc) })
        icon(c, 'message-circle', -cw / 2 + fs * 1.05, 0, fs * 1.05, onColor(acc), { lw: 2.4 })
        const ay = Math.abs(Math.sin(t * 4)) * fs * 0.3
        icon(c, 'arrow-down', cw / 2 + fs * 0.9, ay - fs * 0.1, fs * 1.3, '#FFFFFF', { lw: 2.6 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'soc-share-plane',
    name: '转发纸飞机',
    cat: 'social',
    sec: 4.5,
    build: 2.4,
    note: '暗玻璃卡片上写着「转发给需要的人」，下面一只折纸飞机从左边起飞，沿着弯弯的虚线航迹飞向右边叠在一起的三个好友头像，身后虚线一路被画实；飞机撞进头像那一刻三个头像依次弹跳，冒出绿色「已发送」对勾。求转发、干货分享、「发给你那个朋友」、种草推荐',
    params: [P.text('text', '标题', '转发给需要的人'), P.text('text2', '副标题', '说不定正好帮到 TA'), P.accent('#38BDF8'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#38BDF8')
      const y = SY(m)
      const PW = Math.min(z.W * (m.P ? 0.92 : 0.58), u * 100)
      const PH = PW * 0.54
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - PW / 2
      const y0 = y - PH / 2 + (1 - ka) * u * 6
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      glass(c, x0, y0, PW, PH, PW * 0.05, { a: 0.82 })
      const fs = PW * 0.06
      icon(c, 'share', x0 + PW * 0.09, y0 + PH * 0.2, fs * 1.3, acc, { lw: 2.4 })
      text(c, m.s('text'), x0 + PW * 0.16, y0 + PH * 0.2, { size: fs * 1.15, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: PW * 0.78 })
      text(c, m.s('text2'), x0 + PW * 0.16, y0 + PH * 0.36, { size: fs * 0.72, weight: 600, fam: 'sans', color: rgba('#FFFFFF', 0.7), align: 'left', maxW: PW * 0.78 })
      // 航迹
      const ax = x0 + PW * 0.1
      const ay = y0 + PH * 0.72
      const ex = x0 + PW * 0.66
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 40; i++) {
        const s = i / 40
        pts.push([lerp(ax, ex, s), ay - Math.sin(s * Math.PI) * PH * 0.16 + Math.sin(s * Math.PI * 3) * PH * 0.04])
      }
      const kp = m.k(0.6, 1.3, E.io2)
      c.save()
      c.setLineDash([fs * 0.25, fs * 0.3])
      c.strokeStyle = rgba('#FFFFFF', 0.25)
      c.lineWidth = Math.max(1, fs * 0.08)
      c.beginPath()
      pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
      c.stroke()
      c.strokeStyle = acc
      c.lineWidth = Math.max(1.5, fs * 0.1)
      c.beginPath()
      const nk = Math.max(1, Math.floor(kp * 40))
      for (let i = 0; i <= nk; i++) (i ? c.lineTo(pts[i][0], pts[i][1]) : c.moveTo(pts[i][0], pts[i][1]))
      c.stroke()
      c.restore()
      // 纸飞机
      const tArr = 1.9
      if (T < tArr + 0.05) {
        const i0 = Math.min(39, Math.floor(kp * 40))
        const [px, py] = pts[Math.min(40, Math.round(kp * 40))]
        const ang = Math.atan2(pts[i0 + 1][1] - pts[i0][1], pts[i0 + 1][0] - pts[i0][0])
        const s = fs * 1.2
        c.save()
        c.translate(px, py)
        c.rotate(ang)
        c.fillStyle = '#FFFFFF'
        c.beginPath()
        c.moveTo(s, 0)
        c.lineTo(-s * 0.8, -s * 0.55)
        c.lineTo(-s * 0.35, 0)
        c.closePath()
        c.fill()
        c.fillStyle = '#C7D2E0'
        c.beginPath()
        c.moveTo(s, 0)
        c.lineTo(-s * 0.35, 0)
        c.lineTo(-s * 0.55, s * 0.5)
        c.closePath()
        c.fill()
        c.restore()
      }
      // 好友头像
      const fr = PH * 0.12
      const cols = ['#F472B6', '#FBBF24', '#34D399']
      for (let i = 2; i >= 0; i--) {
        const hx = ex + fr * 1.1 + i * fr * 1.25
        const jump = T > tArr ? Math.sin(clamp((T - tArr - i * 0.1) / 0.35) * Math.PI) * fr * 0.5 : 0
        dot(c, hx, ay - jump, fr * 1.1, '#1E2230')
        avatar(c, '', hx, ay - jump, fr, cols[i], '')
      }
      const kc = spring(T - tArr - 0.35, 16, 0.5)
      if (kc > 0) {
        const cx = ex + fr * 2.35
        const cy = ay + fr * 1.85
        c.save()
        c.translate(cx, cy)
        c.scale(kc, kc)
        pill(c, '✓ 已发送', 0, 0, { size: fr * 0.62, bg: '#22C55E', color: '#FFFFFF', weight: 800, padX: fr * 0.6, h: fr * 1.3, align: 'center' })
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'soc-collect-star',
    name: '收藏进文件夹',
    cat: 'social',
    sec: 4,
    build: 2.2,
    note: '一个立体的文件夹（后片 + 露出的几张纸 + 前片）落在画面里，一颗金色星星在空中弹出来、转着圈划一道弧线飞进文件夹，前片被压得一沉再弹回，冒出几颗小火花和「+1」，下方滑出「已加入收藏夹」提示条，上方大字「干货太多，先收藏」。求收藏、干货清单、教程合集、资料分享',
    params: [P.text('text', '标题', '干货太多，先收藏'), P.text('toast', '提示条', '已加入收藏夹'), P.color('folder', '文件夹色', '#4F8BFF'), P.accent('#FFC53D'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const fc = m.col('folder', '#4F8BFF')
      const acc = m.col('accent', '#FFC53D')
      const y = SY(m, 0.55, 0.5)
      const F = m.P ? u * 34 : u * 30
      const kd = spring(T, 12, 0.5)
      if (kd <= 0) return
      const fx = z.cx
      const fy = y + F * 0.12
      const tLand = 1.45
      const squash = T > tLand ? 1 - Math.sin(clamp((T - tLand) / 0.3) * Math.PI) * 0.08 : 1
      // 标题
      const kt = m.k(0.2, 0.5, E.out3)
      const title = m.s('text')
      if (title) {
        const ts = F * 0.15
        text(c, title, z.cx, y - F * 0.78, { size: ts, weight: 900, fam: 'sans', color: '#FFFFFF', a: kt, maxW: z.W * 0.92, shadow: HALO, blur: ts * 0.3 })
      }
      c.save()
      c.globalAlpha *= clamp(T * 4)
      c.translate(fx, fy + F * 0.32)
      c.scale(kd, kd * squash)
      c.translate(-fx, -(fy + F * 0.32))
      const W = F
      const H = F * 0.64
      const x0 = fx - W / 2
      const y0 = fy - H / 2
      // 后片 + 标签页
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = F * 0.08
      c.shadowOffsetY = F * 0.03
      fillRR(c, x0, y0 - H * 0.12, W * 0.4, H * 0.3, F * 0.04, shade(fc, -0.25))
      fillRR(c, x0, y0, W, H, F * 0.05, shade(fc, -0.22))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      // 纸
      fillRR(c, x0 + W * 0.1, y0 + H * 0.06, W * 0.8, H * 0.6, F * 0.02, '#E9EEF6')
      fillRR(c, x0 + W * 0.14, y0 + H * 0.0, W * 0.72, H * 0.6, F * 0.02, '#FFFFFF')
      for (let i = 0; i < 3; i++) fillRR(c, x0 + W * 0.22, y0 + H * (0.12 + i * 0.1), W * (0.5 - i * 0.1), H * 0.035, H * 0.02, '#C9D3E3')
      // 星星（飞入）
      const ks = m.k(0.55, 0.9, E.io2)
      if (T < tLand + 0.02) {
        const sp = spring(T - 0.35, 15, 0.45)
        const sx0 = fx - W * 0.55
        const sy0 = y0 - H * 0.75
        const px = lerp(sx0, fx, ks)
        const py = lerp(sy0, y0 + H * 0.3, ks) - Math.sin(ks * Math.PI) * H * 0.5
        icon(c, 'star', px, py, F * 0.32 * sp * lerp(1, 0.55, ks), acc, { fill: true, rot: ks * Math.PI * 2 })
      }
      // 前片（微微前倾的梯形）
      c.beginPath()
      c.moveTo(x0 - W * 0.02, y0 + H * 0.32)
      c.lineTo(x0 + W * 1.02, y0 + H * 0.32)
      c.lineTo(x0 + W * 0.98, y0 + H)
      c.lineTo(x0 + W * 0.02, y0 + H)
      c.closePath()
      c.fillStyle = lin(c, 0, y0 + H * 0.32, 0, y0 + H, [mixColor(fc, '#FFFFFF', 0.18), fc, shade(fc, -0.1)])
      c.fill()
      c.fillStyle = rgba('#FFFFFF', 0.3)
      c.fillRect(x0, y0 + H * 0.32, W, Math.max(1, F * 0.006))
      icon(c, 'star', fx, y0 + H * 0.66, F * 0.16, T > tLand ? acc : rgba('#FFFFFF', 0.35), { fill: true })
      c.restore()
      // 火花 + +1
      if (T > tLand) {
        burst(c, fx, y0 + H * 0.3, clamp((T - tLand) / 0.6), 12, F * 0.1, F * 0.5, [acc, '#FFFFFF'], 9)
        const kp = clamp((T - tLand) / 0.9)
        if (kp < 1) text(c, '+1', fx + W * 0.36, y0 - E.out3(kp) * F * 0.18, { size: F * 0.12, weight: 900, fam: 'num', color: acc, a: 1 - kp * kp, shadow: HALO, blur: F * 0.04 })
        const kq = m.k(tLand + 0.2, 0.45, E.out4)
        const toast = m.s('toast')
        if (toast && kq > 0) {
          const qs = F * 0.085
          c.save()
          c.globalAlpha *= kq
          c.translate(0, (1 - kq) * F * 0.08)
          const qw = measure(c, toast, { size: qs, weight: 700, fam: 'sans' }) + qs * 4.4
          glass(c, z.cx - qw / 2, y0 + H + F * 0.14, qw, qs * 2.4, qs * 1.2, { a: 0.85 })
          icon(c, 'circle-check', z.cx - qw / 2 + qs * 1.6, y0 + H + F * 0.14 + qs * 1.2, qs * 1.4, '#22C55E', { fill: true })
          text(c, toast, z.cx + qs * 0.6, y0 + H + F * 0.14 + qs * 1.2, { size: qs, weight: 700, fam: 'sans', color: '#FFFFFF' })
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'soc-cursor-click',
    name: '鼠标点关注',
    cat: 'social',
    sec: 4.5,
    build: 2.4,
    note: '一条频道信息栏（头像 + 名字 + 粉丝数）右边是红色「关注」按钮；一只白色鼠标指针沿着弧线从画面右下滑过来，停在按钮上（按钮变亮），「咔哒」点下去——指针缩一下、点击处荡开一圈涟漪，按钮缩放着变成灰色「已关注 ✓」，粉丝数 +1。横屏长视频片头 / 片尾、教程、电脑录屏类口播的关注引导',
    params: [P.text('text', '频道名', '小鹿的数码笔记'), P.text('fans', '粉丝数', '36.8 万粉丝'), P.image('avatar', '头像'), P.accent('#FF3B3B'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF3B3B')
      const y = SY(m, 0.72, 0.58)
      const fs = m.P ? u * 4.2 : u * 3.6
      const bh = fs * 4.2
      const name = m.s('text')
      const nw = Math.max(measure(c, name, { size: fs * 1.1, weight: 800, fam: 'sans' }), measure(c, m.s('fans'), { size: fs * 0.8, weight: 600, fam: 'sans' }))
      const btnW0 = fs * 6
      const BW = Math.min(z.W, bh + fs * 0.6 + nw + fs * 1.6 + btnW0 + fs * 1.2)
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - BW / 2
      const y0 = y - bh / 2 + (1 - ka) * u * 5
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      glass(c, x0, y0, BW, bh, bh * 0.22, { a: 0.85 })
      avatar(c, m.s('avatar'), x0 + bh / 2, y0 + bh / 2, bh * 0.32, acc, name)
      text(c, name, x0 + bh + fs * 0.1, y0 + bh * 0.38, { size: fs * 1.1, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: nw })
      const tC = 1.75
      const clicked = T >= tC
      text(c, m.s('fans'), x0 + bh + fs * 0.1, y0 + bh * 0.68, { size: fs * 0.8, weight: 600, fam: 'sans', color: rgba('#FFFFFF', 0.65), align: 'left', maxW: nw })
      // 按钮
      const kb = clamp((T - tC) / 0.3)
      const btnW = lerp(btnW0, fs * 7, E.out3(kb))
      const btnH = fs * 2.3
      const bx = x0 + BW - fs * 0.9 - btnW
      const by = y0 + bh / 2 - btnH / 2
      const hover = clamp((T - 1.35) / 0.2)
      const pressS = clicked ? 1 - Math.sin(clamp((T - tC) / 0.18) * Math.PI) * 0.08 : 1
      c.save()
      c.translate(bx + btnW / 2, by + btnH / 2)
      c.scale(pressS, pressS)
      const bg = clicked ? mixColor(mixColor(acc, '#FFFFFF', hover * 0.15), '#3F434C', kb) : mixColor(acc, '#FFFFFF', hover * 0.15)
      fillRR(c, -btnW / 2, -btnH / 2, btnW, btnH, btnH * 0.22, bg)
      const lab = clicked && kb > 0.5 ? '已关注 ✓' : '关注'
      text(c, lab, 0, fs * 0.03, { size: fs * 0.95, weight: 800, fam: 'sans', color: '#FFFFFF' })
      c.restore()
      // 涟漪
      const cx = bx + btnW0 * 0.62
      const cy = by + btnH * 0.6
      if (clicked) {
        const kr = clamp((T - tC) / 0.6)
        if (kr < 1) {
          c.strokeStyle = rgba('#FFFFFF', (1 - kr) * 0.8)
          c.lineWidth = Math.max(1.5, fs * 0.12)
          c.beginPath()
          c.arc(cx, cy, fs * (0.3 + kr * 1.6), 0, Math.PI * 2)
          c.stroke()
        }
      }
      c.restore()
      // 指针：弧线滑入 → 悬停 → 点击 → 停一会儿后淡出
      const km = m.k(0.6, 0.8, E.io3)
      if (km > 0) {
        const sx = z.R + fs * 2
        const sy = m.h * 0.98
        const px = lerp(sx, cx, km) + Math.sin(km * Math.PI) * fs * 2
        const py = lerp(sy, cy, km)
        const ps = (clicked ? 1 - Math.sin(clamp((T - tC) / 0.18) * Math.PI) * 0.15 : 1) * fs * 2.1
        const fade = 1 - clamp((T - tC - 1.2) / 0.4)
        if (fade > 0) {
          c.save()
          c.globalAlpha *= fade
          c.translate(px, py)
          c.scale(ps / 20, ps / 20)
          c.beginPath()
          c.moveTo(0, 0)
          c.lineTo(0, 17)
          c.lineTo(4.5, 13)
          c.lineTo(7.5, 20)
          c.lineTo(10, 19)
          c.lineTo(7, 12.2)
          c.lineTo(12.8, 12.2)
          c.closePath()
          c.shadowColor = 'rgba(0,0,0,0.4)'
          c.shadowBlur = 3
          c.shadowOffsetY = 1
          c.fillStyle = '#FFFFFF'
          c.fill()
          c.shadowColor = 'rgba(0,0,0,0)'
          c.shadowBlur = 0
          c.shadowOffsetY = 0
          c.strokeStyle = '#111318'
          c.lineWidth = 1.2
          c.lineJoin = 'round'
          c.stroke()
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'soc-fan-milestone',
    name: '粉丝里程碑',
    cat: 'social',
    sec: 5,
    build: 2.6,
    note: '粉丝数从 9,8xx 开始飞快地往上跳，越接近目标越慢，最后「咚」地停在 10,000：数字放大回弹、变成金色渐变，两侧金色月桂枝一片片长出来，背后一圈放射光芒慢慢转，顶上金色彩带纸屑往下飘，下方缎带写着「感谢 1 万位家人」。涨粉庆祝、周年纪念、播放量破百万、成就达成',
    params: [P.text('count', '目标数字', '10000'), P.text('label', '小标', '粉丝突破'), P.text('text', '缎带文案', '感谢 1 万位家人'), P.accent('#F5C451'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const gold = m.col('accent', '#F5C451')
      const y = SY(m, 0.48, 0.44)
      const target = Math.max(1, Math.round(Number(m.s('count', '10000').replace(/[^\d]/g, '')) || 10000))
      const S = m.P ? u * 15 : u * 13
      const ka = m.k(0, 0.4, E.out3)
      if (ka <= 0) return
      const tEnd = 1.9
      const kc = m.k(0.2, tEnd - 0.2, E.out4)
      const done = T >= tEnd
      const cur = Math.round(lerp(target * 0.982, target, kc))
      const str = cur.toLocaleString('en-US')
      // 放射光
      if (done) {
        const kr = clamp((T - tEnd) / 0.5)
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.translate(z.cx, y)
        c.rotate(t * 0.15)
        for (let i = 0; i < 16; i++) {
          c.rotate((Math.PI * 2) / 16)
          c.beginPath()
          c.moveTo(0, 0)
          c.lineTo(-S * 0.18, -S * 2.6)
          c.lineTo(S * 0.18, -S * 2.6)
          c.closePath()
          c.fillStyle = lin(c, 0, 0, 0, -S * 2.6, [rgba(gold, 0.16 * kr), rgba(gold, 0)])
          c.fill()
        }
        c.restore()
      }
      c.save()
      c.translate(z.cx, y)
      c.scale(1, 0.75)
      c.fillStyle = radial(c, 0, 0, 0, S * 3, [rgba('#000000', 0.5 * ka), rgba('#000000', 0)])
      c.fillRect(-S * 3, -S * 3, S * 6, S * 6)
      c.restore()
      // 月桂枝
      const kl = clamp((T - tEnd + 0.1) / 0.8)
      if (kl > 0) {
        for (const sd of [-1, 1]) {
          for (let i = 0; i < 9; i++) {
            const ki = clamp(kl * 9 - i)
            if (ki <= 0) continue
            const a = Math.PI / 2 + sd * (0.35 + i * 0.27)
            const R = S * 2.05
            const lx = z.cx + Math.cos(a) * R
            const ly = y + S * 0.15 + Math.sin(a) * R * 0.7
            c.save()
            c.translate(lx, ly)
            // 叶片沿圆弧切线方向，再朝外侧偏一点
            c.rotate(a + sd * 0.35)
            c.scale(ki, ki)
            c.fillStyle = lin(c, 0, -S * 0.2, 0, S * 0.2, [mixColor(gold, '#FFFFFF', 0.35), shade(gold, -0.25)])
            c.beginPath()
            c.ellipse(0, 0, S * 0.08, S * 0.22, 0, 0, Math.PI * 2)
            c.fill()
            c.restore()
          }
        }
      }
      // 数字
      const pop = done ? 1 + Math.sin(clamp((T - tEnd) / 0.3) * Math.PI) * 0.14 : 1
      const kg = done ? clamp((T - tEnd) / 0.3) : 0
      c.save()
      c.translate(z.cx, y)
      c.scale(pop, pop)
      const ns0 = S * 1.25
      const nw = measure(c, str, { size: ns0, weight: 900, fam: 'num' })
      const ns = Math.min(ns0, (ns0 * S * 3.2) / Math.max(1, nw))
      text(c, str, 0, 0, { size: ns, weight: 900, fam: 'num', color: kg > 0 ? lin(c, 0, -ns * 0.5, 0, ns * 0.5, [mixColor('#FFFFFF', '#FFF3C4', kg), mixColor('#FFFFFF', gold, kg), mixColor('#FFFFFF', shade(gold, -0.3), kg)]) : '#FFFFFF', shadow: 'rgba(0,0,0,0.45)', blur: ns * 0.12 })
      c.restore()
      text(c, m.s('label'), z.cx, y - S * 0.95, { size: S * 0.26, weight: 800, fam: 'sans', ls: S * 0.06, color: rgba('#FFFFFF', 0.9), a: ka, shadow: HALO, blur: S * 0.1 })
      // 缎带
      const kb = m.k(tEnd + 0.25, 0.5, E.outBack)
      const rib = m.s('text')
      if (rib && kb > 0) {
        const rs = S * 0.26
        const rw = measure(c, rib, { size: rs, weight: 900, fam: 'sans' }) + rs * 3
        const ry = y + S * 1.05
        const rh = rs * 2
        c.save()
        c.translate(z.cx, ry)
        c.scale(kb, kb)
        for (const sd of [-1, 1]) {
          c.beginPath()
          c.moveTo(sd * rw * 0.42, -rh * 0.3)
          c.lineTo(sd * (rw * 0.5 + rh * 0.7), -rh * 0.3)
          c.lineTo(sd * (rw * 0.5 + rh * 0.4), rh * 0.2)
          c.lineTo(sd * (rw * 0.5 + rh * 0.7), rh * 0.7)
          c.lineTo(sd * rw * 0.42, rh * 0.7)
          c.closePath()
          c.fillStyle = shade(gold, -0.4)
          c.fill()
        }
        fillRR(c, -rw / 2, -rh / 2, rw, rh, rh * 0.12, lin(c, 0, -rh / 2, 0, rh / 2, [mixColor(gold, '#FFFFFF', 0.25), shade(gold, -0.15)]))
        text(c, rib, 0, rs * 0.04, { size: rs, weight: 900, fam: 'sans', color: '#3B2A05' })
        c.restore()
      }
      // 彩带纸屑
      if (done) {
        const kf = T - tEnd
        for (let i = 0; i < 46; i++) {
          const fall = kf * (0.25 + hash(i, 2) * 0.25) * m.h - hash(i, 3) * m.h * 0.3
          if (fall < -m.h * 0.05) continue
          const px = z.cx + (hash(i, 1) - 0.5) * z.W * 1.05 + Math.sin(kf * 2 + i) * u * 2
          const py = fall
          if (py > m.h) continue
          c.save()
          c.translate(px, py)
          c.rotate(kf * (2 + hash(i, 4) * 4) + i)
          c.scale(1, Math.cos(kf * 6 + i))
          c.fillStyle = [gold, '#FFFFFF', mixColor(gold, '#FF8A3D', 0.5)][i % 3]
          c.fillRect(-u * 0.5, -u * 0.25, u, u * 0.5)
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'soc-quiz-choice',
    name: '选择题互动',
    cat: 'social',
    sec: 6,
    build: 3.2,
    note: '一道带「Q」标的题目卡，下面 A / B / C / D 四个选项格依次弹出；一束高光像抽奖转盘一样在四个选项间跳来跳去、越跳越慢，最后停在一个上——可设置为直接揭晓（正确项变绿打勾、其他变暗），或者不揭晓、只停在「？」上，底部弹出「评论区打出你的答案」。知识竞答、冷知识、测一测、留悬念',
    params: [
      P.text('text', '题目', '下面哪种动物睡眠时间最长？'),
      P.text('a', '选项 A', '考拉'),
      P.text('b', '选项 B', '猫'),
      P.text('c', '选项 C', '蝙蝠'),
      P.text('d', '选项 D', '树懒'),
      P.pick('answer', '揭晓答案', 'none', [
        ['none', '不揭晓'],
        ['a', 'A'],
        ['b', 'B'],
        ['c', 'C'],
        ['d', 'D']
      ]),
      P.text('cta', '引导语', '评论区打出你的答案'),
      P.accent('#7C5CFF'),
      ypos()
    ],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#7C5CFF')
      const y = SY(m, 0.5, 0.47)
      const PW = Math.min(z.W * (m.P ? 0.94 : 0.6), u * 100)
      const fs = PW * 0.045
      const qh = fs * 3.4
      const oh = fs * 2.8
      const gap = fs * 0.6
      const PH = qh + gap + oh * 2 + gap + fs * 0.4
      const ka = m.k(0, 0.45, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - PW / 2
      const y0 = y - PH / 2
      const ans = m.s('answer', 'none')
      const ansI = ['a', 'b', 'c', 'd'].indexOf(ans)
      // 题目卡
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(0, (1 - ka) * u * 4)
      card(c, x0, y0, PW, qh, fs * 0.6, '#FFFFFF')
      dot(c, x0 + qh * 0.5, y0 + qh / 2, qh * 0.3, acc)
      text(c, 'Q', x0 + qh * 0.5, y0 + qh / 2, { size: qh * 0.34, weight: 900, fam: 'en', color: onColor(acc) })
      text(c, m.s('text'), x0 + qh * 0.95, y0 + qh / 2, { size: fs * 1.15, weight: 900, fam: 'sans', color: INK, align: 'left', maxW: PW - qh * 1.15 })
      c.restore()
      // 选项
      const opts = [m.s('a'), m.s('b'), m.s('c'), m.s('d')]
      const ow = (PW - gap) / 2
      // 转盘高光：间隔越来越长，最后停住
      const hopStart = 1.4
      const hops = 9 + (ansI >= 0 ? ansI : 1)
      let land = -1
      let hl = -1
      if (T > hopStart) {
        let acc0 = hopStart
        for (let i = 0; i < hops; i++) {
          const d = 0.05 + i * i * 0.004
          if (T < acc0 + d) {
            hl = i % 4
            break
          }
          acc0 += d
          if (i === hops - 1) land = (hops - 1) % 4
        }
        if (land >= 0) hl = land
      }
      const tLand = (() => {
        let a = hopStart
        for (let i = 0; i < hops; i++) a += 0.05 + i * i * 0.004
        return a
      })()
      const reveal = land >= 0 && ansI >= 0
      opts.forEach((s, i) => {
        const ki = spring(T - 0.5 - i * 0.12, 15, 0.55)
        if (ki <= 0) return
        const ox = x0 + (i % 2) * (ow + gap)
        const oy = y0 + qh + gap + Math.floor(i / 2) * (oh + gap)
        const isHL = hl === i
        const right = reveal && i === ansI
        const dim = reveal && i !== ansI
        c.save()
        c.translate(ox + ow / 2, oy + oh / 2)
        c.scale(ki * (isHL ? 1.03 : 1), ki * (isHL ? 1.03 : 1))
        c.translate(-(ox + ow / 2), -(oy + oh / 2))
        c.globalAlpha *= dim ? 0.45 : 1
        const bg = right ? '#22C55E' : isHL ? acc : rgba('#14161C', 0.82)
        fillRR(c, ox, oy, ow, oh, oh * 0.28, bg)
        strokeRR(c, ox, oy, ow, oh, oh * 0.28, isHL || right ? rgba('#FFFFFF', 0.7) : rgba('#FFFFFF', 0.16), Math.max(1, fs * 0.08))
        const L = 'ABCD'[i]
        dot(c, ox + oh * 0.5, oy + oh / 2, oh * 0.28, isHL || right ? '#FFFFFF' : rgba('#FFFFFF', 0.14))
        text(c, L, ox + oh * 0.5, oy + oh / 2, { size: oh * 0.32, weight: 900, fam: 'en', color: isHL || right ? (right ? '#16A34A' : acc) : '#FFFFFF' })
        text(c, s, ox + oh * 0.95, oy + oh / 2, { size: fs * 1.05, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: ow - oh * 1.3 })
        if (right) icon(c, 'circle-check', ox + ow - oh * 0.5, oy + oh / 2, oh * 0.5, '#FFFFFF', { fill: true })
        else if (land === i && ansI < 0) text(c, '?', ox + ow - oh * 0.5, oy + oh / 2, { size: oh * 0.5, weight: 900, fam: 'en', color: '#FFFFFF' })
        c.restore()
      })
      // CTA
      const kc = spring(T - tLand - 0.3, 14, 0.5)
      const cta = m.s('cta')
      if (cta && kc > 0) {
        c.save()
        c.translate(z.cx, y0 + PH + fs * 1.6)
        c.scale(kc, kc)
        pill(c, cta, 0, 0, { size: fs * 1.0, bg: '#FFFFFF', color: INK, weight: 900, padX: fs * 1.4, h: fs * 2.2, align: 'center' })
        c.restore()
      }
    }
  })
  // A-NEXT
]

/** 画一个示意二维码（确定性图案 + 三个定位角 + 中间留出 logo 位）；不是真码，只做视觉 */
function qrArt(c: C, x: number, y: number, s: number, ink: string, seed: number): void {
  const N = 25
  const q = s / N
  const inFinder = (r: number, cc: number): boolean => (r < 8 && cc < 8) || (r < 8 && cc >= N - 8) || (r >= N - 8 && cc < 8)
  const inLogo = (r: number, cc: number): boolean => Math.abs(r - 12) <= 3 && Math.abs(cc - 12) <= 3
  c.fillStyle = ink
  c.beginPath()
  for (let r = 0; r < N; r++)
    for (let cc = 0; cc < N; cc++) {
      if (inFinder(r, cc) || inLogo(r, cc)) continue
      if (hash(r * N + cc, seed) > 0.52) c.rect(x + cc * q, y + r * q, q + 0.4, q + 0.4)
    }
  c.fill()
  for (const [fr, fc] of [
    [0, 0],
    [0, N - 7],
    [N - 7, 0]
  ]) {
    fillRR(c, x + fc * q, y + fr * q, q * 7, q * 7, q * 1.4, ink)
    fillRR(c, x + (fc + 1) * q, y + (fr + 1) * q, q * 5, q * 5, q * 1, '#FFFFFF')
    fillRR(c, x + (fc + 2) * q, y + (fr + 2) * q, q * 3, q * 3, q * 0.7, ink)
  }
}

const SOCIAL_B: MotionAssetDef[] = [
  motion({
    id: 'soc-qr-follow',
    name: '扫码关注卡',
    cat: 'social',
    sec: 5,
    build: 1.8,
    note: '一张白色圆角卡片翻转着立起来：上面是「扫码关注」标题，中间一个二维码（示意图案，中心嵌着圆头像），四个强调色取景角从外面收拢卡住二维码，一道带辉光的扫描线上下来回扫，底部写着福利文案。引导加私域 / 公众号 / 社群、领资料、线下活动报名（二维码图案仅为示意，可换图层盖上真码）',
    params: [P.text('text', '标题', '扫码关注'), P.text('text2', '底部文案', '回复「资料」免费领取'), P.image('avatar', '中心头像'), P.accent('#10B981'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#10B981')
      const y = SY(m, 0.5, 0.45)
      const CW = Math.min(z.W * (m.P ? 0.62 : 0.3), u * 50)
      const CH = CW * 1.32
      const kf = m.k(0, 0.7, E.out4)
      if (kf <= 0) return
      const x0 = z.cx - CW / 2
      const y0 = y - CH / 2
      c.save()
      c.translate(z.cx, y)
      c.scale(Math.max(0.02, Math.abs(Math.cos((1 - kf) * Math.PI * 0.5))), 1)
      c.translate(-z.cx, -y)
      card(c, x0, y0, CW, CH, CW * 0.07, '#FFFFFF')
      fillRR(c, x0, y0, CW, CH * 0.16, [CW * 0.07, CW * 0.07, 0, 0], lin(c, x0, 0, x0 + CW, 0, [acc, shade(acc, -0.2)]))
      text(c, m.s('text'), z.cx, y0 + CH * 0.08, { size: CW * 0.09, weight: 900, fam: 'sans', ls: CW * 0.01, color: onColor(acc), maxW: CW * 0.86 })
      const qs = CW * 0.7
      const qx = z.cx - qs / 2
      const qy = y0 + CH * 0.22
      qrArt(c, qx, qy, qs, INK, 21)
      dot(c, z.cx, qy + qs / 2, qs * 0.13, '#FFFFFF')
      avatar(c, m.s('avatar'), z.cx, qy + qs / 2, qs * 0.11, acc, '')
      text(c, m.s('text2'), z.cx, y0 + CH * 0.9, { size: CW * 0.062, weight: 700, fam: 'sans', color: rgba(INK, 0.75), maxW: CW * 0.88 })
      // 取景角
      const kb = m.k(0.6, 0.5, E.outBack)
      if (kb > 0) {
        const pad = lerp(qs * 0.3, qs * 0.06, kb)
        const L = qs * 0.16
        c.strokeStyle = acc
        c.lineWidth = Math.max(2, CW * 0.018)
        c.lineCap = 'round'
        for (const [sx, sy] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1]
        ]) {
          const cx = z.cx + sx * (qs / 2 + pad)
          const cy = qy + qs / 2 + sy * (qs / 2 + pad)
          c.beginPath()
          c.moveTo(cx, cy - sy * L)
          c.lineTo(cx, cy)
          c.lineTo(cx - sx * L, cy)
          c.stroke()
        }
      }
      // 扫描线
      if (T > 1.0) {
        const ph = (t * 0.6) % 1
        const k = ph < 0.5 ? ph * 2 : 2 - ph * 2
        const sy = qy + qs * E.io2(k)
        const dir = ph < 0.5 ? -1 : 1
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = lin(c, 0, sy, 0, sy + dir * qs * 0.18, [rgba(acc, 0.35), rgba(acc, 0)])
        c.fillRect(qx - qs * 0.04, Math.min(sy, sy + dir * qs * 0.18), qs * 1.08, qs * 0.18)
        c.restore()
        c.fillStyle = acc
        c.fillRect(qx - qs * 0.04, sy - CW * 0.004, qs * 1.08, Math.max(2, CW * 0.008))
      }
      c.restore()
    }
  }),
  motion({
    id: 'soc-live-gift',
    name: '直播礼物连击',
    cat: 'social',
    sec: 4.5,
    build: 1.2,
    note: '直播间左侧的礼物通知条：一条渐变胶囊从左边甩进来，里面是送礼人头像、名字和「送出 嘉年华」，右端一个大礼物盒图标冒出来压在胶囊上；接着右侧金黄色描边斜体「x1 → x66」连击数一下下往上跳，每跳一下都猛地放大再回弹，跳得越来越快。直播切片、感谢打赏、综艺效果、整活、模拟直播间',
    params: [P.text('text', '送礼人', '路过的小王'), P.text('gift', '礼物名', '嘉年华'), P.text('combo', '连击数', '66'), P.image('avatar', '头像'), P.accent('#FF5DA2'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5DA2')
      const y = SY(m, 0.6, 0.55)
      const fs = m.P ? u * 4.4 : u * 4
      const bh = fs * 3.6
      const name = m.s('text')
      const line2 = `送出 ${m.s('gift')}`
      const tw = Math.max(measure(c, name, { size: fs, weight: 800, fam: 'sans' }), measure(c, line2, { size: fs * 0.85, weight: 600, fam: 'sans' }))
      const bw = bh + fs * 0.4 + tw + bh * 1.5
      const ks = m.k(0, 0.45, E.outBack)
      if (ks <= 0) return
      const x0 = z.L + (ks - 1) * (bw + z.L)
      const y0 = y - bh / 2
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 1.6
      fillRR(c, x0, y0, bw, bh, bh / 2, lin(c, x0, 0, x0 + bw, 0, [rgba(shade(acc, -0.1), 0.95), rgba(mixColor(acc, '#FF9A3D', 0.6), 0.88), rgba('#FF9A3D', 0)]))
      c.restore()
      dot(c, x0 + bh / 2, y0 + bh / 2, bh * 0.42, '#FFFFFF')
      avatar(c, m.s('avatar'), x0 + bh / 2, y0 + bh / 2, bh * 0.38, '#7C5CFF', name)
      text(c, name, x0 + bh + fs * 0.2, y0 + bh * 0.36, { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', shadow: 'rgba(0,0,0,0.3)', blur: fs * 0.2 })
      text(c, line2, x0 + bh + fs * 0.2, y0 + bh * 0.68, { size: fs * 0.85, weight: 600, fam: 'sans', color: '#FFF4B8', align: 'left' })
      // 礼物盒
      const kg = spring(T - 0.3, 14, 0.4)
      const gx = x0 + bw - bh * 0.6
      if (kg > 0) {
        const bob = Math.sin(T * 5) * bh * 0.04
        c.save()
        c.translate(gx, y0 + bh * 0.42 + bob)
        c.scale(kg, kg)
        c.rotate(-0.12)
        icon(c, 'gift', 0, 0, bh * 1.25, '#FFD34D', { fill: true })
        c.restore()
      }
      // 连击数
      const target = Math.max(1, Math.round(Number(m.s('combo', '66')) || 66))
      const kc = m.k(0.6, 2.2, (v) => 1 - Math.pow(1 - v, 1.6))
      if (kc > 0) {
        const n = Math.max(1, Math.round(target * kc))
        const stepT = ((T - 0.6) * (6 + kc * 14)) % 1
        const pump = n >= target ? 1 + Math.max(0, 0.25 - (T - 0.6 - 2.2) * 0.8) * Math.sin(Math.min(1, (T - 2.8) * 4) * Math.PI) : 1 + (1 - stepT) * 0.2
        const cx = Math.min(gx + bh * 0.95, z.R - bh * 2.1)
        const cy = y0 + bh * 0.5
        c.save()
        c.translate(cx, cy)
        c.scale(pump, pump)
        c.transform(1, 0, -0.22, 1, 0, 0)
        const s = bh * 0.95
        text(c, 'x', 0, s * 0.08, { size: s * 0.55, weight: 900, fam: 'impact', color: '#FFE066', align: 'left', stroke: '#8A2B00', sw: s * 0.12 })
        text(c, String(n), s * 0.38, 0, { size: s, weight: 900, fam: 'impact', color: lin(c, 0, -s / 2, 0, s / 2, ['#FFF6B0', '#FFC21A', '#FF8A00']), align: 'left', stroke: '#8A2B00', sw: s * 0.12 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'soc-heart-stream',
    name: '直播飘心',
    cat: 'social',
    sec: 6,
    build: 0.8,
    note: '直播间右下角那种连绵不断的点赞飘心：底部一个圆形爱心按钮在轻轻跳，五颜六色的小爱心不断从按钮里冒出来，一边左右摇摆一边往上飘、先放大后缩小淡出；按钮上方挂着实时点赞数胶囊。整段常驻，适合直播切片、高能时刻、甜蜜互动、粉丝热情的氛围衬托',
    params: [
      P.text('count', '点赞数', '3.2万 赞'),
      P.pick('side', '位置', 'r', [
        ['r', '右下'],
        ['l', '左下']
      ]),
      P.num('rate', '密度', 6, 2, 14, 1, '个/秒'),
      P.accent('#FF4D8D')
    ],
    draw(m) {
      const { c, u, h, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF4D8D')
      const right = m.s('side', 'r') !== 'l'
      const br = m.P ? u * 5.2 : u * 4.4
      const bx = right ? z.R - br * 1.2 : z.L + br * 1.2
      const by = m.P ? h * 0.66 : h * 0.84
      const ka = m.k(0, 0.4, E.outBack)
      if (ka <= 0) return
      const H = m.P ? h * 0.38 : h * 0.55
      const rate = m.n('rate', 6)
      const life = 2.6
      const cols = [acc, '#FFB020', '#7C5CFF', '#22D3EE', '#34D399', '#FF7A45']
      const N = Math.ceil(rate * life)
      // 飘心：每颗按「出生时间」确定性计算
      const tNow = t
      for (let i = 0; i < N; i++) {
        const born = Math.floor((tNow - i / rate) * rate) / rate
        const age = tNow - born
        if (born < 0.25 || age < 0 || age > life) continue
        const seed = Math.round(born * rate)
        const k = age / life
        const sway = Math.sin(age * (2.2 + hash(seed, 1) * 1.5) + hash(seed, 2) * 6) * br * (1.0 + hash(seed, 3) * 1.1) * Math.min(1, k * 3)
        const px = bx + sway + (right ? -1 : 1) * k * br * 0.8 * hash(seed, 4)
        const py = by - br * 0.6 - E.out2(k) * H
        const sc = (k < 0.15 ? E.outBack(k / 0.15) : 1 - (k - 0.15) * 0.45) * br * (1.1 + hash(seed, 5) * 0.5)
        const a = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1
        icon(c, 'heart', px, py, sc, cols[seed % cols.length], { fill: true, a, rot: sway / (br * 8) })
      }
      // 按钮
      const beat = 1 + Math.pow(Math.max(0, Math.sin(T * 6)), 8) * 0.08
      c.save()
      c.translate(bx, by)
      c.scale(ka * beat, ka * beat)
      c.shadowColor = rgba(shade(acc, -0.4), 0.55)
      c.shadowBlur = br * 0.5
      c.shadowOffsetY = br * 0.12
      dot(c, 0, 0, br, lin(c, 0, -br, 0, br, [mixColor(acc, '#FFFFFF', 0.25), shade(acc, -0.15)]))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      icon(c, 'heart', 0, br * 0.04, br * 1.05, '#FFFFFF', { fill: true })
      c.restore()
      const cnt = m.s('count')
      if (cnt) pill(c, cnt, bx, by + br * 1.75, { size: br * 0.42, bg: rgba('#000000', 0.55), color: '#FFFFFF', weight: 800, padX: br * 0.4, h: br * 0.85, align: 'center', a: ka })
    }
  }),
  motion({
    id: 'soc-rating-stars',
    name: '五星评分卡',
    cat: 'social',
    sec: 5,
    build: 2.4,
    note: '应用商店风格的评分卡：左边一个大大的「4.8」从 0.0 数上来，下面一排小星星；右边是 5★ 到 1★ 的分布条依次长出来；卡片下方五颗大星星一颗颗「蹦」亮（最后一颗按小数部分只亮一部分），每颗亮起时都会闪一下光。测评打分、好物推荐、探店评分、观众打分互动',
    params: [P.text('score', '评分', '4.8'), P.text('text', '标题', '给这期视频打个分'), P.text('dist', '分布 %（5→1 星）', '78,14,5,2,1'), P.text('votes', '评分人数', '2,316 人评分'), P.accent('#FFB800'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFB800')
      const y = SY(m, 0.5, 0.46)
      const score = clamp(Number(m.s('score', '4.8')) || 0, 0, 5)
      const PW = Math.min(z.W * (m.P ? 0.92 : 0.5), u * 88)
      const PH = PW * 0.62
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - PW / 2
      const y0 = y - PH / 2 + (1 - ka) * u * 5
      const fs = PW * 0.045
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      glass(c, x0, y0, PW, PH, PW * 0.05, { a: 0.86 })
      text(c, m.s('text'), x0 + PW * 0.06, y0 + PH * 0.13, { size: fs * 1.15, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: PW * 0.88 })
      // 大分数
      const kn = m.k(0.4, 1.2, E.out3)
      text(c, (score * kn).toFixed(1), x0 + PW * 0.2, y0 + PH * 0.43, { size: PH * 0.3, weight: 900, fam: 'num', color: '#FFFFFF' })
      for (let i = 0; i < 5; i++) {
        const sx = x0 + PW * 0.2 + (i - 2) * fs * 1.15
        const sy = y0 + PH * 0.62
        icon(c, 'star', sx, sy, fs * 1.0, rgba('#FFFFFF', 0.2), { fill: true })
        const f = clamp(score * kn - i)
        if (f > 0) {
          c.save()
          c.beginPath()
          c.rect(sx - fs * 0.5, sy - fs * 0.6, fs * f, fs * 1.2)
          c.clip()
          icon(c, 'star', sx, sy, fs * 1.0, acc, { fill: true })
          c.restore()
        }
      }
      text(c, m.s('votes'), x0 + PW * 0.2, y0 + PH * 0.74, { size: fs * 0.72, weight: 600, fam: 'sans', color: rgba('#FFFFFF', 0.6), maxW: PW * 0.34 })
      // 分布条
      const dist = m
        .s('dist', '78,14,5,2,1')
        .split(/[,，\s]+/)
        .map((v) => clamp((Number(v) || 0) / 100))
      const bx = x0 + PW * 0.44
      const bw = PW * 0.5
      for (let i = 0; i < 5; i++) {
        const ry = y0 + PH * (0.28 + i * 0.1)
        const kb = m.k(0.6 + i * 0.08, 0.7, E.out3)
        text(c, `${5 - i}`, bx, ry, { size: fs * 0.75, weight: 800, fam: 'num', color: rgba('#FFFFFF', 0.7), align: 'left' })
        icon(c, 'star', bx + fs * 0.95, ry, fs * 0.65, rgba('#FFFFFF', 0.5), { fill: true })
        const lx = bx + fs * 1.6
        const lw = bw - fs * 1.6
        const lh = fs * 0.42
        fillRR(c, lx, ry - lh / 2, lw, lh, lh / 2, rgba('#FFFFFF', 0.12))
        const v = dist[i] ?? 0
        if (v > 0 && kb > 0) fillRR(c, lx, ry - lh / 2, Math.max(lh, lw * v * kb), lh, lh / 2, i === 0 ? acc : mixColor(acc, '#FFFFFF', 0.35))
      }
      // 底部大星
      const S = PW * 0.11
      for (let i = 0; i < 5; i++) {
        const sx = z.cx + (i - 2) * S * 1.25
        const sy = y0 + PH * 0.88
        const tI = 1.2 + i * 0.22
        const f = clamp(score - i)
        const kp = clamp((T - tI) / 0.3)
        const hop = Math.sin(kp * Math.PI) * S * 0.25
        const sc = 1 + Math.sin(kp * Math.PI) * 0.2
        icon(c, 'star', sx, sy, S * 0.95, rgba('#FFFFFF', 0.18), { fill: true })
        if (kp > 0 && f > 0) {
          c.save()
          c.translate(sx, sy - hop)
          c.scale(sc, sc)
          c.beginPath()
          c.rect(-S * 0.5, -S * 0.6, S * f, S * 1.2)
          c.clip()
          icon(c, 'star', 0, 0, S * 0.95, acc, { fill: true })
          c.restore()
          if (kp < 1) {
            c.save()
            c.globalCompositeOperation = 'lighter'
            c.fillStyle = radial(c, sx, sy - hop, 0, S, [rgba(acc, 0.5 * (1 - kp)), rgba(acc, 0)])
            c.fillRect(sx - S, sy - hop - S, S * 2, S * 2)
            c.restore()
          }
        }
      }
      c.restore()
    }
  }),
  motion({
    id: 'soc-swipe-up',
    name: '上滑看下集',
    cat: 'social',
    sec: 4.5,
    build: 1.2,
    note: '画面下方一张半透明的「下一集」预告卡从底下探出头（缩略图位 + 集数 + 标题），上面三层 V 形箭头像波浪一样从下往上依次亮起；一只手指图标反复按住往上划，身后拖着一道渐隐的轨迹，顶上写着「上滑看下集」。系列连载、合集引导、剧情反转留悬念、短剧',
    params: [P.text('text', '引导语', '上滑看下集'), P.text('ep', '集数', '第 2 集'), P.text('text2', '下集标题', '她到底有没有说谎？'), P.image('thumb', '缩略图'), P.accent('#FFFFFF'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFFFFF')
      const y = SY(m, 0.66, 0.58)
      const fs = m.P ? u * 4.2 : u * 3.6
      const ka = m.k(0, 0.5, E.out3)
      if (ka <= 0) return
      // 预告卡
      const cw = Math.min(z.W * (m.P ? 0.86 : 0.4), u * 72)
      const ch = cw * 0.3
      const cx0 = z.cx - cw / 2
      const kc = m.k(0.2, 0.6, E.out4)
      const cy0 = y + fs * 3.2 + (1 - kc) * ch
      c.save()
      c.globalAlpha *= kc
      glass(c, cx0, cy0, cw, ch, ch * 0.18, { a: 0.8 })
      const tw = ch * 1.5
      const src = m.s('thumb')
      if (src) photoCircle(c, src, cx0 + ch * 0.12 + ch * 0.38, cy0 + ch / 2, ch * 0.38)
      else {
        fillRR(c, cx0 + ch * 0.12, cy0 + ch * 0.12, tw, ch * 0.76, ch * 0.1, lin(c, cx0, cy0, cx0 + tw, cy0 + ch, ['#3B4252', '#1E222B']))
        icon(c, 'player-play', cx0 + ch * 0.12 + tw / 2, cy0 + ch / 2, ch * 0.34, rgba('#FFFFFF', 0.85), { fill: true })
      }
      const tx = cx0 + ch * 0.12 + (src ? ch * 0.9 : tw + ch * 0.18)
      pill(c, m.s('ep'), tx, cy0 + ch * 0.32, { size: fs * 0.7, bg: '#FF3B5C', color: '#FFFFFF', weight: 800, padX: fs * 0.45, h: fs * 1.3 })
      text(c, m.s('text2'), tx, cy0 + ch * 0.68, { size: fs * 0.9, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: cx0 + cw - tx - ch * 0.12 })
      c.restore()
      // V 形箭头波浪
      const aw = fs * 2.2
      for (let i = 0; i < 3; i++) {
        const ph = fract(t * 1.4 - i * 0.22)
        const a = 0.25 + Math.max(0, Math.sin(ph * Math.PI)) * 0.75
        const ay = y + fs * 1.6 - i * fs * 1.0
        c.strokeStyle = rgba(acc, a * ka)
        c.lineWidth = Math.max(2, fs * 0.28)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(z.cx - aw / 2, ay + aw * 0.22)
        c.lineTo(z.cx, ay - aw * 0.18)
        c.lineTo(z.cx + aw / 2, ay + aw * 0.22)
        c.stroke()
      }
      // 手指上划
      const cyc = fract((T - 0.4) / 1.4)
      if (T > 0.4) {
        const kk = clamp(cyc / 0.7)
        const hx = z.cx + aw * 1.15
        const hy = y + fs * 3 - E.io2(kk) * fs * 3.2
        const fa = cyc < 0.08 ? cyc / 0.08 : cyc > 0.75 ? 1 - (cyc - 0.75) / 0.25 : 1
        c.fillStyle = lin(c, 0, hy, 0, y + fs * 3, [rgba(acc, 0.4 * fa * ka), rgba(acc, 0)])
        fillRR(c, hx - fs * 0.25, hy, fs * 0.5, Math.max(0, y + fs * 3 - hy), fs * 0.25, c.fillStyle)
        icon(c, 'hand-finger', hx + fs * 0.35, hy + fs * 0.9, fs * 2.2, acc, { a: fa * ka, lw: 1.8 })
      }
      // 引导语
      const txt = m.s('text')
      if (txt) text(c, txt, z.cx, y - fs * 1.9, { size: fs * 1.25, weight: 900, fam: 'sans', color: '#FFFFFF', a: ka, shadow: HALO, blur: fs * 0.45 })
    }
  }),
  motion({
    id: 'soc-link-bio',
    name: '主页链接地址栏',
    cat: 'social',
    sec: 5,
    build: 2.6,
    note: '一个浏览器地址栏造型的暗玻璃卡：左边小锁图标，网址一个字一个字打出来（光标在闪），打完后右侧「打开」按钮亮起并呼吸，卡片上方一条小提示「链接放在主页简介」，一根箭头弯弯地指向画面上方（主页位置）。资料下载、课程报名、商品链接、活动页、作品集',
    params: [P.text('url', '网址', 'xiaolu.link/ziliao'), P.text('text', '提示', '链接放在主页简介'), P.text('btn', '按钮', '打开'), P.accent('#3B82F6'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#3B82F6')
      const y = SY(m)
      const fs = m.P ? u * 4.2 : u * 3.5
      const url = m.s('url')
      const btn = m.s('btn')
      const bw0 = measure(c, btn, { size: fs, weight: 800, fam: 'sans' }) + fs * 2
      const uw = measure(c, url, { size: fs * 1.05, weight: 600, fam: 'mono' })
      const BW = Math.min(z.W, fs * 3 + uw + fs * 1.4 + bw0 + fs * 0.8)
      const BH = fs * 3.2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - BW / 2
      const y0 = y - BH / 2
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate(z.cx, y)
      c.scale(lerp(0.9, 1, ka), lerp(0.9, 1, ka))
      c.translate(-z.cx, -y)
      glass(c, x0, y0, BW, BH, BH / 2, { a: 0.88 })
      strokeRR(c, x0, y0, BW, BH, BH / 2, rgba(acc, 0.5), Math.max(1, fs * 0.07))
      icon(c, 'lock', x0 + fs * 1.5, y, fs * 1.15, '#34D399', { lw: 2.2 })
      const ku = m.k(0.5, 1.4, E.lin)
      const shown = typed(url, ku)
      const ux = x0 + fs * 2.6
      const sw = text(c, shown, ux, y, { size: fs * 1.05, weight: 600, fam: 'mono', color: '#FFFFFF', align: 'left', maxW: BW - fs * 4.4 - bw0 })
      if (ku < 1 || Math.floor(t * 2) % 2 === 0) fillRR(c, ux + sw + fs * 0.12, y - fs * 0.65, Math.max(1.5, fs * 0.1), fs * 1.3, 0, acc)
      // 按钮
      const kb = m.k(2.0, 0.35, E.outBack)
      const bx = x0 + BW - fs * 0.45 - bw0
      const bh = BH - fs * 0.9
      const breath = T > 2.4 ? 1 + Math.sin((T - 2.4) * 4) * 0.035 : 1
      c.save()
      c.translate(bx + bw0 / 2, y)
      c.scale(breath, breath)
      fillRR(c, -bw0 / 2, -bh / 2, bw0, bh, bh / 2, kb > 0 ? mixColor('#3A3E48', acc, kb) : '#3A3E48')
      text(c, btn, 0, fs * 0.03, { size: fs, weight: 800, fam: 'sans', color: '#FFFFFF', a: 0.5 + kb * 0.5 })
      c.restore()
      c.restore()
      // 提示 + 弯箭头
      const kt = m.k(0.3, 0.5, E.out3)
      const tip = m.s('text')
      if (tip) {
        const ty = y0 - fs * 1.4
        const tw = text(c, tip, z.cx, ty, { size: fs * 0.95, weight: 800, fam: 'sans', color: '#FFFFFF', a: kt, shadow: HALO, blur: fs * 0.4 })
        const kar = m.k(0.6, 0.6, E.out3)
        if (kar > 0) {
          const sx = z.cx + tw / 2 + fs * 0.6
          const pts: Array<[number, number]> = []
          for (let i = 0; i <= 20; i++) {
            const s = i / 20
            pts.push([sx + Math.sin(s * Math.PI * 0.5) * fs * 2.4, ty - s * s * fs * 3.2])
          }
          const bob = Math.sin(t * 4) * fs * 0.15
          c.save()
          c.translate(0, bob)
          const tip2 = polyline(c, pts, kar, rgba('#FFFFFF', 0.9), Math.max(2, fs * 0.16))
          if (kar >= 1) {
            c.save()
            c.translate(tip2[0], tip2[1])
            c.rotate(-Math.PI / 2 + 0.25)
            c.strokeStyle = '#FFFFFF'
            c.lineWidth = Math.max(2, fs * 0.16)
            c.lineCap = 'round'
            c.beginPath()
            c.moveTo(-fs * 0.5, -fs * 0.5)
            c.lineTo(0, 0)
            c.lineTo(-fs * 0.5, fs * 0.5)
            c.stroke()
            c.restore()
          }
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'soc-pinned-comment',
    name: '置顶评论卡',
    cat: 'social',
    sec: 5,
    build: 1.8,
    note: '一张白色评论卡斜着滑进来摆正，左上角一枚红色图钉从上方掉下来「钉」住（落下、轻微回弹）；卡里是头像 + 昵称 +「作者」小标签、两三行评论正文，底部一排时间、点赞心形（数字往上数）和「236 条回复」。展示观众神评论、回应质疑、精选留言、作者补充说明',
    params: [P.text('text', '昵称', '今天也要早睡'), P.text('body', '评论内容', '看完立刻去试了，真的有用！之前踩的坑全都对上了，建议收藏反复看'), P.text('likes', '点赞数', '1.2万'), P.text('replies', '回复', '236 条回复'), P.image('avatar', '头像'), P.accent('#FF3B5C'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF3B5C')
      const y = SY(m, 0.5, 0.48)
      const CW = Math.min(z.W * (m.P ? 0.92 : 0.52), u * 92)
      const fs = CW * 0.042
      const lh = fs * 1.55
      const body = m.s('body')
      const ka = m.k(0, 0.55, E.out4)
      if (ka <= 0) return
      c.save()
      // 先量正文行数确定卡高
      const tmp = measure(c, body, { size: fs * 1.05, weight: 500, fam: 'sans' })
      const lines = clamp(Math.ceil(tmp / (CW * 0.84)), 1, 4)
      const CH = fs * 4.6 + lines * lh + fs * 3.2
      const x0 = z.cx - CW / 2
      const y0 = y - CH / 2
      c.globalAlpha *= clamp(ka * 2)
      c.translate(z.cx + (1 - ka) * CW * 0.3, y)
      c.rotate((1 - ka) * 0.12)
      c.translate(-z.cx, -y)
      card(c, x0, y0, CW, CH, fs * 0.9, '#FFFFFF')
      // 头部
      const ar = fs * 1.35
      avatar(c, m.s('avatar'), x0 + fs * 1.3 + ar, y0 + fs * 1.2 + ar, ar, '#7C5CFF', m.s('text'))
      const nx = x0 + fs * 1.3 + ar * 2 + fs * 0.6
      const nw = text(c, m.s('text'), nx, y0 + fs * 1.2 + ar * 0.62, { size: fs * 1.0, weight: 800, fam: 'sans', color: rgba(INK, 0.85), align: 'left', maxW: CW * 0.5 })
      pill(c, '作者赞过', nx + nw + fs * 0.4, y0 + fs * 1.2 + ar * 0.62, { size: fs * 0.62, bg: rgba(acc, 0.12), color: acc, weight: 800, padX: fs * 0.4, h: fs * 1.1 })
      pill(c, '置顶', nx, y0 + fs * 1.2 + ar * 1.45, { size: fs * 0.62, bg: rgba(INK, 0.08), color: rgba(INK, 0.6), weight: 800, padX: fs * 0.4, h: fs * 1.1 })
      // 正文（逐行淡入）
      const by = y0 + fs * 4.6
      const chars = Array.from(body)
      let line = ''
      let li = 0
      const maxW = CW - fs * 2.6
      const out: string[] = []
      for (const ch of chars) {
        if (measure(c, line + ch, { size: fs * 1.05, weight: 500, fam: 'sans' }) > maxW && li < 3) {
          out.push(line)
          line = ch
          li++
        } else line += ch
      }
      out.push(line)
      out.forEach((s, i) => {
        const kl = m.k(0.45 + i * 0.12, 0.4, E.out3)
        text(c, s, x0 + fs * 1.3, by + i * lh + lh / 2 + (1 - kl) * fs * 0.4, { size: fs * 1.05, weight: 500, fam: 'sans', color: INK, align: 'left', a: kl })
      })
      // 底部
      const fy = by + out.length * lh + fs * 1.6
      text(c, '2 小时前', x0 + fs * 1.3, fy, { size: fs * 0.78, weight: 500, fam: 'sans', color: rgba(INK, 0.45), align: 'left' })
      text(c, m.s('replies'), x0 + fs * 6.2, fy, { size: fs * 0.78, weight: 700, fam: 'sans', color: '#3B82F6', align: 'left' })
      const kL = m.k(1.0, 0.9, E.out3)
      const likeX = x0 + CW - fs * 1.3
      const lw = text(c, countUp(m.s('likes'), kL), likeX, fy, { size: fs * 0.85, weight: 800, fam: 'num', color: rgba(INK, 0.7), align: 'right' })
      const hp = T > 1.0 ? 1 + Math.sin(clamp((T - 1.0) / 0.3) * Math.PI) * 0.3 : 1
      icon(c, 'heart', likeX - lw - fs * 0.85, fy, fs * 1.15 * hp, T > 1.0 ? acc : rgba(INK, 0.35), { fill: T > 1.0, lw: 2 })
      c.restore()
      // 图钉
      const kp = m.k(0.55, 0.45, E.in2)
      if (kp > 0) {
        const bounce = T > 1.0 ? Math.sin(clamp((T - 1.0) / 0.25) * Math.PI) * fs * 0.35 : 0
        const px = x0 + fs * 0.9
        const py = y0 + fs * 0.4 - (1 - kp) * fs * 8 - bounce
        c.save()
        c.translate(px, py)
        c.rotate(-0.5)
        c.fillStyle = rgba('#000000', 0.25 * kp)
        c.beginPath()
        c.ellipse(fs * 0.4, fs * 1.4 + bounce, fs * 0.6, fs * 0.25, 0, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = '#9CA3AF'
        c.fillRect(-fs * 0.07, 0, fs * 0.14, fs * 1.3)
        dot(c, 0, -fs * 0.2, fs * 0.75, lin(c, -fs * 0.6, -fs, fs * 0.6, fs * 0.4, [mixColor(acc, '#FFFFFF', 0.35), shade(acc, -0.3)]))
        fillRR(c, -fs * 0.5, fs * 0.25, fs, fs * 0.25, fs * 0.1, shade(acc, -0.35))
        dot(c, -fs * 0.25, -fs * 0.45, fs * 0.18, rgba('#FFFFFF', 0.7))
        c.restore()
      }
    }
  }),
  motion({
    id: 'soc-reaction-bar',
    name: '表情反应条',
    cat: 'social',
    sec: 5,
    build: 2.4,
    note: '一条白色圆角反应条从下方弹出，六个圆脸表情（大笑 / 笑哭 / 爱了 / 震惊 / 难过 / 生气）一个接一个波浪式蹦上来；随后高亮像手指划过一样在表情间移动，停在其中一个上——它放大浮起、头顶冒出名字气泡，然后一串同款小表情从它身上往上飘。上方一行「你的第一反应是？」。观点抛出、反转剧情、话题讨论、测评结论',
    params: [
      P.text('text', '提问', '你的第一反应是？'),
      P.pick('pickF', '最终选中', '1', [
        ['0', '大笑'],
        ['1', '笑哭'],
        ['2', '爱了'],
        ['3', '震惊'],
        ['4', '难过'],
        ['5', '生气']
      ]),
      ypos()
    ],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const y = SY(m)
      const R = m.P ? u * 5 : u * 4.4
      const faces: Array<[string, string, string]> = [
        ['mood-happy', '大笑', '#FFC93C'],
        ['mood-crazy-happy', '笑哭', '#FFB020'],
        ['mood-heart', '爱了', '#FF5D8F'],
        ['mood-surprised', '震惊', '#FFC93C'],
        ['mood-sad', '难过', '#7DB6FF'],
        ['mood-angry', '生气', '#FF6B3D']
      ]
      const gap = R * 2.6
      const BW = gap * 5 + R * 3
      const BH = R * 3
      const kb = spring(T, 14, 0.55)
      if (kb <= 0) return
      const x0 = z.cx - BW / 2
      const sel = clamp(Math.round(Number(m.s('pickF', '1')) || 0), 0, 5)
      // 高光移动：0→sel 再回来一点，最后停在 sel
      const kh = m.k(1.2, 0.9, E.io3)
      const path = [0, 5, sel]
      const seg = kh * 2
      const i0 = Math.min(1, Math.floor(seg))
      const hpos = lerp(path[i0], path[i0 + 1], E.io2(seg - i0))
      const landed = kh >= 1
      const tL = 2.1
      c.save()
      c.translate(z.cx, y)
      c.scale(kb, kb)
      c.translate(-z.cx, -y)
      card(c, x0, y - BH / 2, BW, BH, BH / 2, '#FFFFFF')
      faces.forEach(([ic, lab, col], i) => {
        const fx = x0 + R * 1.5 + i * gap
        const ki = spring(T - 0.25 - i * 0.07, 16, 0.45)
        if (ki <= 0) return
        const near = T > 1.2 ? Math.max(0, 1 - Math.abs(hpos - i)) : 0
        const isSel = landed && i === sel
        const lift = (isSel ? 1 : near) * R * 0.9
        const sc = ki * (1 + (isSel ? 0.55 : near * 0.45))
        c.save()
        c.translate(fx, y - lift)
        c.scale(sc, sc)
        dot(c, 0, 0, R, lin(c, 0, -R, 0, R, [mixColor(col, '#FFFFFF', 0.3), col]))
        icon(c, ic, 0, 0, R * 1.7, '#3B2A05', { lw: 1.9 })
        c.restore()
        if (isSel || near > 0.6) {
          const ly = y - lift - R * sc - R * 0.55
          pill(c, lab, fx, ly, { size: R * 0.42, bg: 'rgba(20,22,28,0.85)', color: '#FFFFFF', weight: 800, padX: R * 0.35, h: R * 0.8, align: 'center' })
        }
        // 小表情往上飘
        if (isSel && T > tL) {
          for (let j = 0; j < 7; j++) {
            const kj = clamp((T - tL - j * 0.18) / 1.3)
            if (kj <= 0 || kj >= 1) continue
            const sx = fx + Math.sin(kj * 6 + j * 2) * R * 0.8
            const sy = y - lift - R * 1.6 - kj * R * 6
            const s2 = R * 0.45 * (1 - kj * 0.4)
            dot(c, sx, sy, s2, rgba(col, 1 - kj))
            icon(c, ic, sx, sy, s2 * 1.7, rgba('#3B2A05', 1 - kj), { lw: 1.6 })
          }
        }
      })
      c.restore()
      const q = m.s('text')
      if (q) text(c, q, z.cx, y + BH * 1.05, { size: R * 0.75, weight: 900, fam: 'sans', color: '#FFFFFF', a: clamp(T * 3), shadow: HALO, blur: R * 0.3, maxW: z.W })
    }
  }),
  motion({
    id: 'soc-giveaway',
    name: '评论抽奖倒计时',
    cat: 'social',
    sec: 6,
    build: 1.6,
    note: '一个系着缎带的礼盒弹进画面，盖子隔一会儿就「咯噔」跳一下，缝里漏出放射金光；礼盒右边写着「评论抽 3 位」和奖品名，下面一排深色小方块里的开奖倒计时「时 : 分 : 秒」真的在一秒秒往下走，秒位换数字时上下滚动。粉丝福利、抽奖活动、新品送礼、直播预告',
    params: [P.text('text', '标题', '评论抽 3 位'), P.text('prize', '奖品', '送出同款降噪耳机'), P.text('left', '剩余时间', '02:59:58'), P.color('box', '礼盒色', '#E8364F'), P.accent('#FFD34D'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const box = m.col('box', '#E8364F')
      const gold = m.col('accent', '#FFD34D')
      const y = SY(m, 0.55, 0.5)
      const G = m.P ? u * 26 : u * 22
      const sp = spring(T, 12, 0.45)
      if (sp <= 0) return
      const port = m.P
      const gx = port ? z.cx : z.cx - G * 1.35
      const gy = port ? y - G * 0.55 : y
      // 盖子周期性跳动
      const cyc = (t % 2.2) / 2.2
      const jump = cyc < 0.12 ? Math.sin((cyc / 0.12) * Math.PI) * G * 0.12 : 0
      const tilt = cyc < 0.12 ? Math.sin((cyc / 0.12) * Math.PI) * 0.1 : 0
      // 金光
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.translate(gx, gy - G * 0.12)
      c.rotate(t * 0.2)
      for (let i = 0; i < 12; i++) {
        c.rotate((Math.PI * 2) / 12)
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(-G * 0.09, -G * 1.1)
        c.lineTo(G * 0.09, -G * 1.1)
        c.closePath()
        c.fillStyle = lin(c, 0, 0, 0, -G * 1.1, [rgba(gold, (0.14 + jump / G) * sp), rgba(gold, 0)])
        c.fill()
      }
      c.restore()
      c.save()
      c.translate(gx, gy + G * 0.4)
      c.scale(sp, sp)
      c.translate(-gx, -(gy + G * 0.4))
      // 盒身
      const bw = G * 0.8
      const bh = G * 0.55
      const bx = gx - bw / 2
      const by = gy - G * 0.12
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = G * 0.08
      c.shadowOffsetY = G * 0.03
      fillRR(c, bx, by, bw, bh, G * 0.04, lin(c, bx, 0, bx + bw, 0, [shade(box, -0.15), box, shade(box, -0.3)]))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      fillRR(c, gx - G * 0.06, by, G * 0.12, bh, 0, lin(c, 0, by, 0, by + bh, [gold, shade(gold, -0.25)]))
      // 盖子 + 蝴蝶结
      c.save()
      c.translate(gx, by - jump)
      c.rotate(tilt)
      fillRR(c, -bw * 0.56, -G * 0.15, bw * 1.12, G * 0.17, G * 0.03, lin(c, 0, -G * 0.15, 0, G * 0.02, [mixColor(box, '#FFFFFF', 0.15), shade(box, -0.1)]))
      fillRR(c, -G * 0.065, -G * 0.15, G * 0.13, G * 0.17, 0, gold)
      for (const sd of [-1, 1]) {
        c.save()
        c.translate(0, -G * 0.16)
        c.rotate(sd * 0.5)
        c.fillStyle = shade(gold, -0.1)
        c.beginPath()
        c.ellipse(sd * G * 0.12, -G * 0.05, G * 0.13, G * 0.07, 0, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = rgba('#000000', 0.15)
        c.beginPath()
        c.ellipse(sd * G * 0.12, -G * 0.05, G * 0.06, G * 0.03, 0, 0, Math.PI * 2)
        c.fill()
        c.restore()
      }
      dot(c, 0, -G * 0.17, G * 0.05, gold)
      c.restore()
      c.restore()
      // 文案 + 倒计时
      const kt = m.k(0.35, 0.5, E.out3)
      const tx = port ? z.cx : gx + G * 0.75
      const al = port ? 'center' : 'left'
      const ty = port ? gy + G * 0.75 : gy - G * 0.3
      const fs = G * 0.17
      c.save()
      c.globalAlpha *= kt
      text(c, m.s('text'), tx, ty, { size: fs * 1.25, weight: 900, fam: 'sans', color: '#FFFFFF', align: al, shadow: HALO, blur: fs * 0.4, maxW: z.W * 0.9 })
      text(c, m.s('prize'), tx, ty + fs * 1.35, { size: fs * 0.72, weight: 700, fam: 'sans', color: gold, align: al, shadow: HALO, blur: fs * 0.3, maxW: z.W * 0.9 })
      // 倒计时：从参数时间往下走
      const mm = m.s('left', '02:59:58').match(/(\d+):(\d+):(\d+)/)
      const total0 = mm ? Number(mm[1]) * 3600 + Number(mm[2]) * 60 + Number(mm[3]) : 10799
      const rem = Math.max(0, total0 - Math.floor(Math.max(0, T - 0.5)))
      const frac = Math.max(0, T - 0.5) % 1
      const parts = [Math.floor(rem / 3600), Math.floor((rem % 3600) / 60), rem % 60].map((v) => String(v).padStart(2, '0'))
      const cw = fs * 1.1
      const chh = fs * 1.5
      const gp = fs * 0.15
      const totalW = cw * 6 + gp * 3 + fs * 0.7 * 2
      let cx = port ? z.cx - totalW / 2 : tx
      const cy = ty + fs * 3.9
      text(c, '开奖倒计时', port ? z.cx : tx, ty + fs * 2.45, { size: fs * 0.5, weight: 700, fam: 'sans', ls: fs * 0.08, color: rgba('#FFFFFF', 0.8), align: al })
      parts.forEach((p, pi) => {
        for (let d = 0; d < 2; d++) {
          fillRR(c, cx, cy - chh / 2, cw, chh, fs * 0.16, lin(c, 0, cy - chh / 2, 0, cy + chh / 2, ['#3A3E48', '#1A1C22']))
          strokeRR(c, cx, cy - chh / 2, cw, chh, fs * 0.16, rgba('#FFFFFF', 0.18), Math.max(1, fs * 0.05))
          const isSec = pi === 2 && d === 1
          clipRect(c, cx, cy - chh / 2, cw, chh)
          if (isSec && frac < 0.25) {
            const kk = E.out3(frac / 0.25)
            const prev = String((Number(p[d]) + 1) % 10)
            text(c, prev, cx + cw / 2, cy - kk * chh, { size: fs * 1.05, weight: 800, fam: 'num', color: '#FFFFFF' })
            text(c, p[d], cx + cw / 2, cy + (1 - kk) * chh, { size: fs * 1.05, weight: 800, fam: 'num', color: '#FFFFFF' })
          } else text(c, p[d], cx + cw / 2, cy, { size: fs * 1.05, weight: 800, fam: 'num', color: '#FFFFFF' })
          c.restore()
          c.fillStyle = rgba('#000000', 0.35)
          c.fillRect(cx, cy - 0.5, cw, 1)
          cx += cw + gp
        }
        if (pi < 2) {
          text(c, ':', cx + fs * 0.35 - gp / 2, cy - fs * 0.05, { size: fs * 0.9, weight: 900, fam: 'num', color: gold })
          cx += fs * 0.7
        }
      })
      c.restore()
    }
  }),
  motion({
    id: 'soc-push-notification',
    name: '手机推送通知',
    cat: 'social',
    sec: 5,
    build: 1.8,
    note: '像手机锁屏收到推送：一条半透明白色磨砂通知从画面顶上弹下来（带回弹），左边是圆角 App 图标（铃铛），一行小字 App 名和「现在」，加粗标题「你关注的 @小鹿 更新了」和一行正文；紧接着第二条通知从后面叠上来、略小略暗，形成一摞。更新提醒、开播通知、剧情里的「消息来了」、营造紧迫感',
    params: [P.text('app', 'App 名', '关注提醒'), P.text('text', '标题', '你关注的 @小鹿 更新了'), P.text('body', '正文', '《一个人去冰岛》第 3 集已上线，点击观看'), P.text('text2', '第二条', '还有 2 条新消息'), P.accent('#FF4D4F'), ypos()],
    draw(m) {
      const { c, u, h, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF4D4F')
      const v = m.n('ypos', 0)
      const NW = Math.min(z.W * (m.P ? 0.96 : 0.52), u * 96)
      const fs = NW * 0.04
      const NH = fs * 5.4
      const top = v > 0.05 ? h * v : m.P ? h * 0.13 : h * 0.06
      const k1 = spring(T, 11, 0.6)
      if (k1 <= 0) return
      const x0 = z.cx - NW / 2
      const drawOne = (yy: number, scale: number, dim: number, full: boolean): void => {
        c.save()
        c.translate(z.cx, yy)
        c.scale(scale, scale)
        c.translate(-z.cx, -yy)
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = fs * 1.4
        c.shadowOffsetY = fs * 0.3
        fillRR(c, x0, yy, NW, NH, fs * 1.3, rgba(mixColor('#F4F5F7', '#C9CCD2', dim), 0.92))
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        if (full) {
          const is = fs * 2.6
          const ix = x0 + fs * 1.0
          const iy = yy + fs * 0.9
          fillRR(c, ix, iy, is, is, is * 0.24, lin(c, ix, iy, ix, iy + is, [mixColor(acc, '#FFFFFF', 0.2), shade(acc, -0.15)]))
          icon(c, 'bell', ix + is / 2, iy + is / 2, is * 0.62, '#FFFFFF', { fill: true })
          const tx = ix + is + fs * 0.8
          text(c, m.s('app').toUpperCase(), tx, yy + fs * 1.45, { size: fs * 0.78, weight: 600, fam: 'sans', color: rgba(INK, 0.55), align: 'left' })
          text(c, '现在', x0 + NW - fs * 1.1, yy + fs * 1.45, { size: fs * 0.78, weight: 500, fam: 'sans', color: rgba(INK, 0.45), align: 'right' })
          text(c, m.s('text'), tx, yy + fs * 2.85, { size: fs * 1.02, weight: 800, fam: 'sans', color: INK, align: 'left', maxW: x0 + NW - tx - fs })
          text(c, m.s('body'), tx, yy + fs * 4.2, { size: fs * 0.92, weight: 500, fam: 'sans', color: rgba(INK, 0.75), align: 'left', maxW: x0 + NW - tx - fs })
        } else {
          text(c, m.s('text2'), z.cx, yy + NH - fs * 0.75, { size: fs * 0.75, weight: 600, fam: 'sans', color: rgba(INK, 0.5) })
        }
        c.restore()
      }
      // 第二条（在后面，略小）
      const k2 = spring(T - 0.7, 12, 0.6)
      if (k2 > 0 && m.s('text2')) drawOne(top + fs * 2.2 * k2, 0.93, 0.25, false)
      const yy = lerp(top - NH * 1.6, top, k1)
      drawOne(yy, 1, 0, true)
    }
  })
  // B-NEXT
]

const SOCIAL_C: MotionAssetDef[] = [
  motion({
    id: 'soc-follow-pointer',
    name: '关注不迷路指引',
    cat: 'social',
    sec: 5,
    build: 1.8,
    note: '一张斜贴的黄色便利贴写着手写体「关注不迷路」，旁边一根手绘感的弯箭头一笔画出去，指向竖屏右侧平台头像 / 关注按钮的位置（横屏指向右下角），箭头尽头一圈强调色的脉冲光环一直在扩散提示「点这里」。片头 / 片尾引导关注，配合平台自带的关注按钮使用',
    params: [P.text('text', '便利贴文字', '关注不迷路'), P.text('text2', '小字', '点这里 →'), P.num('tx', '目标横向位置', 0.9, 0.5, 0.98, 0.01), P.num('ty', '目标纵向位置', 0.5, 0.1, 0.95, 0.01), P.accent('#FF3B5C')],
    draw(m) {
      const { c, u, w, h, T } = m
      const acc = m.col('accent', '#FF3B5C')
      const fs = m.P ? u * 5.4 : u * 4.4
      const tx = w * m.n('tx', 0.9)
      const ty = h * (m.P ? m.n('ty', 0.5) : Math.max(m.n('ty', 0.5), 0.78))
      const nw = Math.max(measure(c, m.s('text'), { size: fs * 1.3, weight: 700, fam: 'hand' }), fs * 4) + fs * 1.8
      const nh = fs * 3.6
      const nx = tx - nw - fs * (m.P ? 4.5 : 7)
      const ny = ty - nh - fs * (m.P ? 3.4 : 2.6)
      const ks = spring(T, 13, 0.45)
      if (ks <= 0) return
      const wob = Math.sin(T * 2.2) * 0.015
      c.save()
      c.translate(nx + nw / 2, ny + nh / 2)
      c.rotate(-0.06 + wob)
      c.scale(ks, ks)
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = fs * 0.6
      c.shadowOffsetY = fs * 0.2
      fillRR(c, -nw / 2, -nh / 2, nw, nh, fs * 0.12, lin(c, 0, -nh / 2, 0, nh / 2, ['#FFE97A', '#FFD93D']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      // 卷角
      c.beginPath()
      c.moveTo(nw / 2, nh / 2 - fs * 0.9)
      c.lineTo(nw / 2 - fs * 0.9, nh / 2)
      c.lineTo(nw / 2 - fs * 0.75, nh / 2 - fs * 0.75)
      c.closePath()
      c.fillStyle = '#E8BF1E'
      c.fill()
      // 胶带
      c.save()
      c.translate(0, -nh / 2)
      c.rotate(0.05)
      fillRR(c, -fs * 1.6, -fs * 0.35, fs * 3.2, fs * 0.7, 0, rgba('#FFFFFF', 0.55))
      c.restore()
      text(c, m.s('text'), 0, -fs * 0.25, { size: fs * 1.3, weight: 700, fam: 'hand', color: '#2B2205', maxW: nw - fs })
      text(c, m.s('text2'), 0, fs * 1.05, { size: fs * 0.7, weight: 700, fam: 'hand', color: rgba('#2B2205', 0.7) })
      c.restore()
      // 手绘箭头
      const ka = m.k(0.5, 0.7, E.io2)
      const sx = nx + nw + fs * 0.3
      const sy = ny + nh * 0.55
      const ex = tx - fs * 1.6
      const ey = ty - fs * 0.2
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 30; i++) {
        const s = i / 30
        const mx = lerp(sx, ex, s)
        const my = lerp(sy, ey, s) - Math.sin(s * Math.PI) * fs * 2.2
        pts.push([mx + Math.sin(i * 1.7) * fs * 0.04, my + Math.cos(i * 2.3) * fs * 0.04])
      }
      if (ka > 0) {
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = fs * 0.3
        const tip = polyline(c, pts, ka, '#FFFFFF', Math.max(2.5, fs * 0.2), true)
        c.restore()
        if (ka >= 1) {
          const a = Math.atan2(pts[30][1] - pts[27][1], pts[30][0] - pts[27][0])
          c.save()
          c.translate(tip[0], tip[1])
          c.rotate(a)
          c.strokeStyle = '#FFFFFF'
          c.lineWidth = Math.max(2.5, fs * 0.2)
          c.lineCap = 'round'
          c.beginPath()
          c.moveTo(-fs * 0.8, -fs * 0.55)
          c.lineTo(0, 0)
          c.lineTo(-fs * 0.75, fs * 0.6)
          c.stroke()
          c.restore()
        }
      }
      // 目标脉冲环
      if (T > 1.1) {
        for (let i = 0; i < 2; i++) {
          const kr = ((T - 1.1) * 0.8 + i * 0.5) % 1
          c.strokeStyle = rgba(acc, (1 - kr) * 0.9)
          c.lineWidth = Math.max(2, fs * 0.18 * (1 - kr))
          c.beginPath()
          c.arc(tx, ty, fs * (0.8 + kr * 1.6), 0, Math.PI * 2)
          c.stroke()
        }
        dot(c, tx, ty, fs * 0.28, rgba(acc, 0.9))
      }
    }
  }),
  motion({
    id: 'soc-double-tap',
    name: '双击屏幕点赞',
    cat: 'social',
    sec: 4,
    build: 1.6,
    note: '教观众「双击屏幕」：一只半透明手指在画面上「哒哒」点两下，每点一下荡开一圈涟漪；第二下之后，点击处「啵」地冒出一颗歪着的大红心，抖一下后往上飘走、变大变淡，同时四周溅出小心心，下方胶囊提示「双击屏幕 给个小心心」。整个过程循环播放。求点赞（竖屏短视频）、甜蜜瞬间、萌宠高光',
    params: [P.text('text', '提示', '双击屏幕 给个小心心'), P.num('loop', '循环周期', 2.4, 1.6, 5, 0.1, '秒'), P.accent('#FF2D55'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF2D55')
      const y = SY(m, 0.5, 0.46)
      const S = m.P ? u * 12 : u * 10
      const per = m.n('loop', 2.4)
      if (T <= 0) return
      const cyc = Math.floor(T / per)
      const lt = T - cyc * per
      const px = z.cx + (hash(cyc, 1) - 0.5) * S * 1.6
      const py = y + (hash(cyc, 2) - 0.5) * S * 0.8
      const taps = [0.25, 0.48]
      // 涟漪
      taps.forEach((tt) => {
        const kr = clamp((lt - tt) / 0.5)
        if (kr <= 0 || kr >= 1) return
        c.strokeStyle = rgba('#FFFFFF', (1 - kr) * 0.85)
        c.lineWidth = Math.max(1.5, S * 0.06 * (1 - kr))
        c.beginPath()
        c.arc(px, py, S * (0.2 + kr * 0.7), 0, Math.PI * 2)
        c.stroke()
        dot(c, px, py, S * 0.16 * (1 - kr), rgba('#FFFFFF', 0.6 * (1 - kr)))
      })
      // 手指：点下时往下压一点
      const press = taps.reduce((a, tt) => Math.max(a, Math.sin(clamp((lt - tt + 0.06) / 0.14) * Math.PI)), 0)
      const fa = clamp(lt / 0.15) * (1 - clamp((lt - 0.75) / 0.25))
      if (fa > 0) icon(c, 'hand-finger', px + S * 0.32, py + S * 0.7 + press * S * 0.1, S * 1.4 * (1 - press * 0.06), '#FFFFFF', { a: fa * 0.95, lw: 1.5 })
      // 大心
      const tH = 0.55
      const kh = lt - tH
      if (kh > 0) {
        const pop = spring(kh, 16, 0.4)
        const rise = clamp((kh - 0.45) / 0.9)
        const tilt = (hash(cyc, 3) - 0.5) * 0.7
        const shake = kh < 0.45 ? Math.sin(kh * 40) * 0.06 * (1 - kh / 0.45) : 0
        const sc = pop * (1 + rise * 0.5)
        const a = 1 - rise
        if (a > 0) {
          c.save()
          c.translate(px, py - rise * S * 1.6)
          c.rotate(tilt + shake)
          c.scale(sc, sc)
          c.globalAlpha *= a
          c.shadowColor = rgba(shade(acc, -0.5), 0.5)
          c.shadowBlur = S * 0.2
          c.shadowOffsetY = S * 0.06
          icon(c, 'heart', 0, 0, S * 1.9, acc, { fill: true })
          c.shadowColor = 'rgba(0,0,0,0)'
          c.shadowBlur = 0
          c.shadowOffsetY = 0
          c.fillStyle = rgba('#FFFFFF', 0.55)
          c.beginPath()
          c.ellipse(-S * 0.38, -S * 0.34, S * 0.17, S * 0.09, -0.6, 0, Math.PI * 2)
          c.fill()
          c.restore()
        }
        burst(c, px, py, clamp(kh / 0.6), 10, S * 0.6, S * 1.6, [acc, '#FFFFFF', '#FFB3C6'], cyc * 3)
      }
      // 提示胶囊
      const tip = m.s('text')
      if (tip) {
        const kt = clamp(T / 0.4)
        c.save()
        c.globalAlpha *= kt
        const pw = pill(c, tip, z.cx + S * 0.35, y + S * 1.9, { size: S * 0.32, bg: rgba('#000000', 0.55), color: '#FFFFFF', weight: 800, padX: S * 0.5 + S * 0.35, h: S * 0.75, align: 'center' })
        icon(c, 'heart', z.cx + S * 0.35 - pw / 2 + S * 0.45, y + S * 1.9, S * 0.4, acc, { fill: true })
        c.restore()
      }
    }
  }),
  motion({
    id: 'soc-comment-wall',
    name: '实时评论滚动',
    cat: 'social',
    sec: 8,
    build: 0.8,
    note: '一块竖长的暗玻璃评论面板（顶部「实时评论」标题 + 红色 LIVE 小点在闪），一条条评论（彩色小头像 + 彩色昵称 + 内容）从底部浮上来，整列匀速往上滚，到顶部渐隐消失，循环不断。直播切片、热议话题、观众反馈汇总、「大家都在说」',
    params: [
      P.text('text', '标题', '实时评论'),
      P.text('list', '评论（用 | 分隔，昵称：内容）', '小雨：笑死我了哈哈哈|阿杰：这个真的有用|momo：已三连！|路人甲：第一次看到这么讲的|橙子：求出下一期|大白：收藏了慢慢看|Kiki：太真实了'),
      P.pick('side', '位置', 'r', [
        ['r', '靠右'],
        ['l', '靠左']
      ]),
      P.accent('#FF3B5C')
    ],
    draw(m) {
      const { c, u, h, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF3B5C')
      const right = m.s('side', 'r') !== 'l'
      const PW = Math.min(m.P ? z.W * 0.66 : z.W * 0.3, u * 60)
      const PH = m.P ? h * 0.3 : h * 0.58
      const x0 = right ? (m.P ? z.L : z.R - PW) : z.L
      const y0 = m.P ? h * 0.36 : h * 0.2
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const fs = m.P ? u * 3.3 : u * 2.7
      const head = fs * 2.8
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      c.translate((1 - ka) * (right ? PW * 0.3 : -PW * 0.3), 0)
      glass(c, x0, y0, PW, PH, fs * 0.8, { a: 0.72 })
      text(c, m.s('text'), x0 + fs * 1.0, y0 + head / 2, { size: fs * 1.05, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left' })
      const lx = x0 + PW - fs * 2.6
      dot(c, lx, y0 + head / 2, fs * 0.28, rgba(acc, Math.floor(t * 2) % 2 ? 1 : 0.4))
      text(c, 'LIVE', lx + fs * 0.45, y0 + head / 2, { size: fs * 0.7, weight: 900, fam: 'en', color: acc, align: 'left' })
      fillRR(c, x0 + fs, y0 + head, PW - fs * 2, Math.max(1, u * 0.1), 0, rgba('#FFFFFF', 0.12))
      // 滚动区
      const items = m
        .s('list')
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
      if (!items.length) {
        c.restore()
        return
      }
      const rowH = fs * 2.6
      const areaTop = y0 + head + fs * 0.4
      const areaH = PH - head - fs * 0.8
      const speed = rowH / 1.1
      const off = t * speed
      const n = items.length
      const cols = ['#FFB020', '#60A5FA', '#F472B6', '#34D399', '#A78BFA', '#FB923C']
      c.save()
      c.beginPath()
      c.rect(x0, areaTop, PW, areaH)
      c.clip()
      const first = Math.floor(off / rowH)
      const visible = Math.ceil(areaH / rowH) + 2
      for (let j = 0; j < visible; j++) {
        const idx = first + 1 - j
        // 第 idx 条从底部进场，随 off 匀速上移
        const yy = areaTop + areaH + idx * rowH - off - rowH
        if (yy < areaTop - rowH || yy > areaTop + areaH) continue
        const s = items[((idx % n) + n) % n]
        const ci = s.search(/[:：]/)
        const nm = ci > 0 ? s.slice(0, ci) : '观众'
        const body = ci > 0 ? s.slice(ci + 1) : s
        const rel = (yy - areaTop) / areaH
        const a = clamp(rel * 4) * clamp((1 - rel) * 6)
        const col = cols[((idx % cols.length) + cols.length) % cols.length]
        const cy = yy + rowH / 2
        dot(c, x0 + fs * 1.6, cy, fs * 0.7, rgba(col, a))
        text(c, Array.from(nm)[0] ?? '', x0 + fs * 1.6, cy, { size: fs * 0.75, weight: 800, fam: 'sans', color: '#FFFFFF', a })
        const nw2 = text(c, `${nm}：`, x0 + fs * 2.7, cy, { size: fs * 0.9, weight: 800, fam: 'sans', color: col, align: 'left', a })
        text(c, body, x0 + fs * 2.7 + nw2, cy, { size: fs * 0.9, weight: 600, fam: 'sans', color: '#FFFFFF', align: 'left', a, maxW: Math.max(fs, PW - fs * 3.6 - nw2) })
      }
      c.restore()
      c.restore()
    }
  }),
  motion({
    id: 'soc-question-box',
    name: '匿名提问箱',
    cat: 'social',
    sec: 5.5,
    build: 3.2,
    note: '一张渐变头部的「提问箱」卡片（角上一个歪头的问号气泡在晃），白色输入框里一个字一个字打出问题、光标在闪；打完后右侧纸飞机按钮被按下，输入框里的字「嗖」地飞出卡片，框重新变空，底部弹出「已匿名发送」的绿色提示。征集问题、答疑栏目、树洞、粉丝问答 Q&A 预告',
    params: [P.text('text', '标题', '匿名提问箱'), P.text('text2', '副标题', '想问我什么都可以'), P.text('q', '示例问题', '怎么坚持每天早起？'), P.color('head', '头部颜色', '#7C5CFF'), P.accent('#FF7AB6'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const hc = m.col('head', '#7C5CFF')
      const acc = m.col('accent', '#FF7AB6')
      const y = SY(m, 0.5, 0.47)
      const CW = Math.min(z.W * (m.P ? 0.88 : 0.46), u * 82)
      const CH = CW * 0.66
      const sp = spring(T, 12, 0.55)
      if (sp <= 0) return
      const x0 = z.cx - CW / 2
      const y0 = y - CH / 2
      const fs = CW * 0.05
      c.save()
      c.translate(z.cx, y)
      c.scale(sp, sp)
      c.translate(-z.cx, -y)
      card(c, x0, y0, CW, CH, fs * 0.9, '#FFFFFF')
      fillRR(c, x0, y0, CW, CH * 0.42, [fs * 0.9, fs * 0.9, 0, 0], lin(c, x0, y0, x0 + CW, y0 + CH * 0.42, [hc, acc]))
      // 头部纹理：几颗淡淡的圆点
      for (let i = 0; i < 9; i++) dot(c, x0 + CW * hash(i, 3), y0 + CH * 0.42 * hash(i, 4), CW * (0.01 + hash(i, 5) * 0.02), rgba('#FFFFFF', 0.12))
      text(c, m.s('text'), x0 + fs * 1.2, y0 + CH * 0.16, { size: fs * 1.35, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', maxW: CW * 0.62 })
      text(c, m.s('text2'), x0 + fs * 1.2, y0 + CH * 0.3, { size: fs * 0.8, weight: 600, fam: 'sans', color: rgba('#FFFFFF', 0.85), align: 'left', maxW: CW * 0.62 })
      // 问号气泡
      const qx = x0 + CW * 0.83
      const qy = y0 + CH * 0.2
      c.save()
      c.translate(qx, qy)
      c.rotate(Math.sin(t * 2.4) * 0.18 - 0.15)
      dot(c, 0, 0, CH * 0.14, '#FFFFFF')
      c.beginPath()
      c.moveTo(-CH * 0.06, CH * 0.11)
      c.lineTo(-CH * 0.13, CH * 0.2)
      c.lineTo(CH * 0.01, CH * 0.13)
      c.closePath()
      c.fillStyle = '#FFFFFF'
      c.fill()
      text(c, '?', 0, CH * 0.01, { size: CH * 0.2, weight: 900, fam: 'round', color: hc })
      c.restore()
      // 输入框
      const ix = x0 + fs * 1.1
      const iy = y0 + CH * 0.52
      const iw = CW - fs * 2.2 - CH * 0.24
      const ih = CH * 0.22
      fillRR(c, ix, iy, iw, ih, ih * 0.3, '#F2F3F7')
      const q = m.s('q')
      const kq = m.k(0.6, 1.4, E.lin)
      const tSend = 2.3
      const sent = T >= tSend
      const kf = clamp((T - tSend) / 0.5)
      if (!sent) {
        const sw = text(c, typed(q, kq), ix + fs * 0.7, iy + ih / 2, { size: fs * 0.95, weight: 600, fam: 'sans', color: INK, align: 'left', maxW: iw - fs * 1.4 })
        if (Math.floor(t * 2) % 2 === 0) fillRR(c, ix + fs * 0.75 + sw, iy + ih * 0.25, Math.max(1.5, fs * 0.08), ih * 0.5, 0, hc)
      } else {
        text(c, '写下你的问题…', ix + fs * 0.7, iy + ih / 2, { size: fs * 0.95, weight: 500, fam: 'sans', color: rgba(INK, 0.3), align: 'left', a: clamp((T - tSend - 0.3) * 3) })
      }
      // 发送按钮
      const bx = ix + iw + CH * 0.12 + fs * 0.1
      const press = sent ? 1 - Math.sin(clamp((T - tSend) / 0.2) * Math.PI) * 0.15 : 1
      c.save()
      c.translate(bx, iy + ih / 2)
      c.scale(press, press)
      dot(c, 0, 0, CH * 0.11, kq >= 1 ? hc : '#C9CBD3')
      icon(c, 'send', -CH * 0.008, CH * 0.005, CH * 0.12, '#FFFFFF', { lw: 2.2 })
      c.restore()
      c.restore()
      // 字飞出去
      if (sent && kf < 1) {
        const fx = lerp(ix + fs * 0.7, x0 + CW * 1.1, E.in2(kf))
        const fy = lerp(iy + ih / 2, y0 - CH * 0.2, E.in2(kf))
        text(c, q, fx, fy, { size: fs * 0.95 * (1 - kf * 0.5), weight: 600, fam: 'sans', color: '#FFFFFF', align: 'left', a: 1 - kf, shadow: HALO, blur: fs * 0.3 })
      }
      // 提示
      const kt = spring(T - tSend - 0.35, 14, 0.55)
      if (kt > 0) {
        c.save()
        c.translate(z.cx, y0 + CH * 0.88)
        c.scale(kt, kt)
        pill(c, '✓ 已匿名发送', 0, 0, { size: fs * 0.8, bg: '#22C55E', color: '#FFFFFF', weight: 800, padX: fs * 0.8, h: fs * 1.7, align: 'center' })
        c.restore()
      }
    }
  }),
  motion({
    id: 'soc-like-goal',
    name: '点赞目标进度条',
    cat: 'social',
    sec: 5,
    build: 2.4,
    note: '「点赞到 1 万就更新下期」：一根粗胖的圆角进度条，里面的强调色填充带着斜条纹一直在流动，从 0 涨到当前进度，填充头上骑着一颗跳动的爱心；条上 25 / 50 / 75 / 100% 四个刻度小旗，被越过时依次点亮弹一下；上方大字目标，右下角「8,632 / 10,000」数字一起往上数。求赞目标、更新承诺、众筹进度、挑战打卡',
    params: [P.text('text', '目标文案', '点赞破 1 万，马上更新下期'), P.num('pct', '当前进度', 86, 0, 100, 1, '%'), P.text('cur', '当前数', '8,632'), P.text('goal', '目标数', '10,000'), P.accent('#FF3B6B'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF3B6B')
      const y = SY(m)
      const BW = Math.min(z.W * (m.P ? 0.9 : 0.6), u * 100)
      const bh = m.P ? u * 5.2 : u * 4.4
      const fs = bh * 0.62
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - BW / 2
      const pct = clamp(m.n('pct', 86) / 100)
      const kp = m.k(0.5, 1.6, E.out3)
      const v = pct * kp
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      // 背后暗晕
      c.save()
      c.translate(z.cx, y - bh * 0.4)
      c.scale(1, (bh * 3.2) / (BW * 0.62))
      c.fillStyle = radial(c, 0, 0, 0, BW * 0.62, [rgba('#000000', 0.5), rgba('#000000', 0.28), rgba('#000000', 0)])
      c.fillRect(-BW, -BW, BW * 2, BW * 2)
      c.restore()
      text(c, m.s('text'), z.cx, y - bh * 1.9, { size: fs * 1.45, weight: 900, fam: 'sans', color: '#FFFFFF', shadow: HALO, blur: fs * 0.4, maxW: BW })
      // 槽
      fillRR(c, x0, y - bh / 2, BW, bh, bh / 2, rgba('#FFFFFF', 0.16))
      strokeRR(c, x0, y - bh / 2, BW, bh, bh / 2, rgba('#FFFFFF', 0.35), Math.max(1, bh * 0.06))
      // 填充 + 流动斜纹
      const fw = Math.max(bh, BW * v)
      if (v > 0) {
        c.save()
        c.beginPath()
        const r = bh / 2
        c.moveTo(x0 + r, y - r)
        c.lineTo(x0 + fw - r, y - r)
        c.arc(x0 + fw - r, y, r, -Math.PI / 2, Math.PI / 2)
        c.lineTo(x0 + r, y + r)
        c.arc(x0 + r, y, r, Math.PI / 2, Math.PI * 1.5)
        c.closePath()
        c.clip()
        c.fillStyle = lin(c, 0, y - r, 0, y + r, [mixColor(acc, '#FFFFFF', 0.3), acc, shade(acc, -0.2)])
        c.fillRect(x0, y - r, fw, bh)
        c.fillStyle = rgba('#FFFFFF', 0.18)
        const st = bh * 0.9
        const o = (t * bh * 1.2) % (st * 2)
        for (let sx = x0 - bh * 2 + o; sx < x0 + fw + bh; sx += st * 2) {
          c.beginPath()
          c.moveTo(sx, y + r)
          c.lineTo(sx + st, y + r)
          c.lineTo(sx + st + bh, y - r)
          c.lineTo(sx + bh, y - r)
          c.closePath()
          c.fill()
        }
        c.fillStyle = rgba('#FFFFFF', 0.35)
        c.fillRect(x0 + r * 0.6, y - r * 0.62, Math.max(0, fw - r * 1.2), r * 0.22)
        c.restore()
      }
      // 刻度小旗
      for (const q of [0.25, 0.5, 0.75, 1]) {
        const fx = x0 + BW * q - (q === 1 ? bh * 0.3 : 0)
        const lit = v >= q - 0.001
        const tq = 0.5 + 1.6 * (1 - Math.pow(1 - q / Math.max(0.001, pct), 1 / 3))
        const pop = lit ? 1 + Math.sin(clamp((T - tq) / 0.3) * Math.PI) * 0.35 : 1
        c.save()
        c.translate(fx, y + bh * 0.95)
        c.scale(pop, pop)
        c.fillStyle = lit ? '#FFFFFF' : rgba('#FFFFFF', 0.4)
        c.fillRect(-1, -bh * 0.2, Math.max(1.5, bh * 0.06), bh * 0.75)
        c.beginPath()
        c.moveTo(0, -bh * 0.2)
        c.lineTo(bh * 0.42, -bh * 0.03)
        c.lineTo(0, bh * 0.14)
        c.closePath()
        c.fillStyle = lit ? acc : rgba('#FFFFFF', 0.35)
        c.fill()
        c.restore()
        text(c, `${Math.round(q * 100)}%`, fx, y + bh * 1.95, { size: fs * 0.55, weight: 800, fam: 'num', color: lit ? '#FFFFFF' : rgba('#FFFFFF', 0.5) })
      }
      // 爱心骑在填充头上
      const hx = x0 + fw - bh * 0.5
      const hop = Math.abs(Math.sin(t * 5)) * bh * 0.25
      dot(c, hx, y, bh * 0.62, '#FFFFFF')
      icon(c, 'heart', hx, y - hop * 0.2, bh * 0.75 * (1 + hop / bh * 0.4), acc, { fill: true })
      // 数字
      const nums = `${countUp(m.s('cur'), kp)} / ${m.s('goal')}`
      text(c, nums, x0 + BW, y - bh * 0.95, { size: fs * 0.75, weight: 800, fam: 'num', color: rgba('#FFFFFF', 0.9), align: 'right', shadow: HALO, blur: fs * 0.3 })
      c.restore()
    }
  }),
  motion({
    id: 'soc-sticker-cta',
    name: '贴纸风求赞',
    cat: 'social',
    sec: 4,
    build: 1.2,
    note: '一张手账贴纸「啪」地拍在画面上：圆胖字「记得点赞！」带着厚白边 + 深色描边 + 投影的模切效果，落下时有压扁回弹和一点旋转；旁边再拍上一个大拇指圆贴纸；四周几笔手绘的闪光线、小星星在一闪一闪，贴纸停下后还会轻轻摇晃。可爱风 vlog、萌宠、学生党、美食探店的求赞 / 求关注',
    params: [P.text('text', '贴纸文字', '记得点赞！'), P.color('fill', '字色', '#FF5C8A'), P.accent('#FFD23F'), P.flag('thumb', '大拇指贴纸', true), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const fc = m.col('fill', '#FF5C8A')
      const acc = m.col('accent', '#FFD23F')
      const y = SY(m, 0.56, 0.5)
      const txt = m.s('text')
      const s0 = m.P ? u * 13 : u * 11
      const w0 = measure(c, txt, { size: s0, weight: 900, fam: 'round' })
      const S = Math.min(s0, (s0 * z.W * 0.72) / Math.max(1, w0))
      const tw = measure(c, txt, { size: S, weight: 900, fam: 'round' })
      const kd = clamp(T / 0.28)
      if (kd <= 0) return
      const land = T >= 0.28
      const sq = land ? 1 + Math.sin(clamp((T - 0.28) / 0.25) * Math.PI) * 0.12 * Math.exp(-(T - 0.28) * 3) : 1
      const sc = land ? 1 : lerp(1.8, 1, E.in2(kd))
      const rot = -0.08 + (land ? Math.sin(t * 2.1) * 0.025 : (1 - kd) * -0.25)
      const cx = z.cx - (m.b('thumb', true) ? S * 0.55 : 0)
      c.save()
      c.globalAlpha *= clamp(kd * 2)
      c.translate(cx, y)
      c.rotate(rot)
      c.scale(sc * sq, (sc * 1) / sq)
      // 模切白边（粗描边）+ 投影 + 深色细描边 + 字
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = S * 0.18
      c.shadowOffsetY = S * 0.06
      text(c, txt, 0, 0, { size: S, weight: 900, fam: 'round', color: '#FFFFFF', stroke: '#FFFFFF', sw: S * 0.34 })
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      text(c, txt, 0, 0, { size: S, weight: 900, fam: 'round', color: lin(c, 0, -S * 0.5, 0, S * 0.5, [mixColor(fc, '#FFFFFF', 0.25), fc, shade(fc, -0.15)]), stroke: shade(fc, -0.55), sw: S * 0.08 })
      text(c, txt, -S * 0.03, -S * 0.06, { size: S, weight: 900, fam: 'round', color: 'rgba(0,0,0,0)', stroke: rgba('#FFFFFF', 0.35), sw: S * 0.03 })
      c.restore()
      // 大拇指圆贴纸
      if (m.b('thumb', true)) {
        const kt = clamp((T - 0.35) / 0.25)
        if (kt > 0) {
          const R = S * 0.62
          const tx = cx + tw / 2 + R * 0.9
          const ty = y - S * 0.25
          const s2 = kt < 1 ? lerp(1.8, 1, E.in2(kt)) : 1 + Math.sin(clamp((T - 0.6) / 0.25) * Math.PI) * 0.1
          c.save()
          c.translate(tx, ty)
          c.rotate(0.18 + Math.sin(t * 2.4 + 1) * 0.04)
          c.scale(s2, s2)
          c.shadowColor = 'rgba(0,0,0,0.4)'
          c.shadowBlur = R * 0.3
          c.shadowOffsetY = R * 0.1
          dot(c, 0, 0, R * 1.12, '#FFFFFF')
          c.shadowColor = 'rgba(0,0,0,0)'
          c.shadowBlur = 0
          c.shadowOffsetY = 0
          dot(c, 0, 0, R, lin(c, 0, -R, 0, R, [mixColor(acc, '#FFFFFF', 0.3), acc]))
          icon(c, 'thumb-up', 0, R * 0.02, R * 1.15, shade(fc, -0.2), { fill: true })
          c.restore()
        }
      }
      // 手绘闪光
      const kf = clamp((T - 0.4) / 0.3)
      if (kf > 0) {
        const sparks: Array<[number, number, number]> = [
          [-tw / 2 - S * 0.4, -S * 0.75, 0],
          [-tw / 2 - S * 0.65, S * 0.15, 1],
          [tw * 0.15, -S * 0.95, 2],
          [tw * 0.1, S * 0.85, 3]
        ]
        sparks.forEach(([dx, dy, i]) => {
          const tw2 = 0.55 + 0.45 * Math.sin(t * 5 + i * 1.7)
          const sx = cx + dx
          const sy = y + dy
          const L = S * 0.28 * kf * tw2
          c.strokeStyle = i % 2 ? '#FFFFFF' : acc
          c.lineWidth = Math.max(2, S * 0.06)
          c.lineCap = 'round'
          // 十字闪光（偶数大、奇数小一点）
          const LL = i % 2 ? L * 0.7 : L
          c.beginPath()
          c.moveTo(sx - LL, sy)
          c.lineTo(sx + LL, sy)
          c.moveTo(sx, sy - LL)
          c.lineTo(sx, sy + LL)
          c.stroke()
        })
      }
    }
  }),
  motion({
    id: 'soc-tip-jar',
    name: '打赏玻璃罐',
    cat: 'social',
    sec: 5,
    build: 2.8,
    note: '一个带木塞、挂着牛皮纸标签的玻璃罐（玻璃有高光和厚边），金币一枚接一枚从上方翻转着掉进去，「叮」地弹一下落在币堆上，币堆一点点变高；罐子旁边「+1」不断冒出，标签上写「感谢打赏」，下方一行感谢文案。感谢打赏 / 充电 / 赞助、众筹、知识付费、请我喝杯咖啡',
    params: [P.text('label', '罐子标签', '感谢打赏'), P.text('text', '感谢文案', '每一份支持都是更新的动力'), P.num('coins', '金币数', 9, 3, 16, 1, '枚'), P.accent('#FFC53D'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const gold = m.col('accent', '#FFC53D')
      const y = SY(m, 0.52, 0.47)
      const J = m.P ? u * 36 : u * 32
      const ka = spring(T, 12, 0.55)
      if (ka <= 0) return
      const jw = J * 0.7
      const jh = J * 0.78
      const jx = z.cx - jw / 2
      const jy = y - jh / 2
      const N = Math.round(m.n('coins', 9))
      const cr = jw * 0.13
      const drop = 0.22
      const t0 = 0.5
      c.save()
      c.translate(z.cx, jy + jh)
      c.scale(ka, ka)
      c.translate(-z.cx, -(jy + jh))
      // 罐子后壁
      fillRR(c, jx, jy, jw, jh, jw * 0.14, rgba('#DDEBF5', 0.16))
      // 币堆（已落下的）
      const landed = clamp(Math.floor((T - t0) / drop), 0, N)
      const rowN = 4
      for (let i = 0; i < landed; i++) {
        const row = Math.floor(i / rowN)
        const col = i % rowN
        const bx = jx + jw * 0.18 + col * (jw * 0.64) / (rowN - 1) + (row % 2 ? jw * 0.06 : 0)
        const by = jy + jh - cr * 0.9 - row * cr * 0.7
        c.save()
        c.translate(bx, by)
        c.rotate((hash(i, 2) - 0.5) * 0.5)
        c.fillStyle = shade(gold, -0.35)
        c.beginPath()
        c.ellipse(0, cr * 0.12, cr, cr * 0.42, 0, 0, Math.PI * 2)
        c.fill()
        c.fillStyle = lin(c, -cr, 0, cr, 0, [mixColor(gold, '#FFFFFF', 0.35), gold, shade(gold, -0.15)])
        c.beginPath()
        c.ellipse(0, 0, cr, cr * 0.42, 0, 0, Math.PI * 2)
        c.fill()
        c.restore()
      }
      // 正在掉的币（翻转）
      const fi = Math.floor((T - t0) / drop)
      if (T > t0 && fi < N) {
        const kk = ((T - t0) % drop) / drop
        const row = Math.floor(fi / rowN)
        const col = fi % rowN
        const tx = jx + jw * 0.18 + col * (jw * 0.64) / (rowN - 1) + (row % 2 ? jw * 0.06 : 0)
        const ty = jy + jh - cr * 0.9 - row * cr * 0.7
        const sx = z.cx + (hash(fi, 5) - 0.5) * jw * 0.3
        const sy = jy - J * 0.45
        const px = lerp(sx, tx, kk)
        const py = lerp(sy, ty, E.in2(kk))
        const flip = Math.cos(kk * Math.PI * 3)
        c.save()
        c.translate(px, py)
        c.scale(Math.max(0.12, Math.abs(flip)), 1)
        dot(c, 0, 0, cr * 0.95, lin(c, -cr, -cr, cr, cr, [mixColor(gold, '#FFFFFF', 0.4), shade(gold, -0.2)]))
        strokeRR(c, -cr * 0.68, -cr * 0.68, cr * 1.36, cr * 1.36, cr * 0.68, rgba(shade(gold, -0.4), 0.6), Math.max(1, cr * 0.1))
        text(c, '¥', 0, cr * 0.04, { size: cr * 1.0, weight: 900, fam: 'num', color: shade(gold, -0.45) })
        c.restore()
      }
      // 罐子前壁（玻璃高光 + 厚边）
      strokeRR(c, jx, jy, jw, jh, jw * 0.14, rgba('#FFFFFF', 0.55), Math.max(2, jw * 0.025))
      c.fillStyle = rgba('#FFFFFF', 0.28)
      fillRR(c, jx + jw * 0.1, jy + jh * 0.12, jw * 0.07, jh * 0.6, jw * 0.035, rgba('#FFFFFF', 0.3))
      fillRR(c, jx + jw * 0.2, jy + jh * 0.12, jw * 0.025, jh * 0.3, jw * 0.012, rgba('#FFFFFF', 0.22))
      // 瓶口 + 木塞
      fillRR(c, jx + jw * 0.12, jy - jh * 0.06, jw * 0.76, jh * 0.08, jw * 0.03, rgba('#FFFFFF', 0.5))
      fillRR(c, jx + jw * 0.2, jy - jh * 0.16, jw * 0.6, jh * 0.11, jw * 0.04, lin(c, 0, jy - jh * 0.16, 0, jy - jh * 0.05, ['#C89B6A', '#8C6239']))
      // 标签
      const lw = jw * 0.78
      const lh = jh * 0.22
      const ly = jy + jh * 0.3
      c.save()
      c.translate(z.cx, ly + lh / 2)
      c.rotate(-0.04)
      fillRR(c, -lw / 2, -lh / 2, lw, lh, jw * 0.03, lin(c, 0, -lh / 2, 0, lh / 2, ['#E8D3AE', '#D2B98C']))
      strokeRR(c, -lw / 2 + jw * 0.03, -lh / 2 + jw * 0.03, lw - jw * 0.06, lh - jw * 0.06, jw * 0.02, rgba('#5B4320', 0.4), 1)
      text(c, m.s('label'), 0, 0, { size: lh * 0.42, weight: 900, fam: 'kai', color: '#4A3415', maxW: lw * 0.86 })
      c.restore()
      c.restore()
      // +1
      for (let i = 0; i < Math.min(landed, N); i++) {
        const tl = t0 + (i + 1) * drop
        const kp = clamp((T - tl) / 0.8)
        if (kp <= 0 || kp >= 1) continue
        text(c, '+1', z.cx + jw * 0.62 + (i % 2) * jw * 0.12, jy + jh * 0.3 - E.out3(kp) * J * 0.25, { size: J * 0.075, weight: 900, fam: 'num', color: gold, a: 1 - kp, shadow: HALO, blur: J * 0.03 })
      }
      const tx = m.s('text')
      if (tx) {
        const kt = m.k(0.6, 0.5, E.out3)
        text(c, tx, z.cx, jy + jh + J * 0.14, { size: J * 0.075, weight: 800, fam: 'sans', color: '#FFFFFF', a: kt, shadow: HALO, blur: J * 0.03, maxW: z.W * 0.9 })
      }
    }
  }),
  motion({
    id: 'soc-profile-card',
    name: '主页名片卡',
    cat: 'social',
    sec: 5.5,
    build: 2.2,
    note: '一张个人主页名片从下方浮起：顶部渐变横幅（带细斜纹），圆头像压在横幅边缘、一圈白边，名字后面一个蓝色认证章，下面一行简介；三栏数据「获赞 / 粉丝 / 关注」从 0 一起数上来，底部一颗通栏的强调色「+ 关注」按钮，最后有一道高光扫过按钮。博主介绍、嘉宾推荐、账号互推、合作方展示',
    params: [P.text('text', '名字', '小鹿 Lulu'), P.text('bio', '简介', '旅行博主 · 一年走 12 座城'), P.text('s1', '获赞', '128.6万'), P.text('s2', '粉丝', '36.2万'), P.text('s3', '关注', '218'), P.image('avatar', '头像'), P.color('banner', '横幅色', '#6D5CFF'), P.accent('#FF3B5C'), ypos()],
    draw(m) {
      const { c, u, T } = m
      const z = zone(m)
      const bc = m.col('banner', '#6D5CFF')
      const acc = m.col('accent', '#FF3B5C')
      const y = SY(m, 0.5, 0.47)
      const CW = Math.min(z.W * (m.P ? 0.86 : 0.4), u * 72)
      const CH = CW * 1.0
      const ka = m.k(0, 0.6, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - CW / 2
      const y0 = y - CH / 2 + (1 - ka) * u * 10
      const fs = CW * 0.05
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      card(c, x0, y0, CW, CH, fs * 0.9, '#FFFFFF')
      const bh = CH * 0.3
      c.save()
      c.beginPath()
      c.rect(x0, y0, CW, bh)
      c.clip()
      fillRR(c, x0, y0, CW, bh + fs, [fs * 0.9, fs * 0.9, 0, 0], lin(c, x0, y0, x0 + CW, y0 + bh, [bc, mixColor(bc, acc, 0.55)]))
      c.fillStyle = rgba('#FFFFFF', 0.08)
      for (let sx = x0 - bh; sx < x0 + CW; sx += fs * 1.2) {
        c.beginPath()
        c.moveTo(sx, y0 + bh)
        c.lineTo(sx + fs * 0.5, y0 + bh)
        c.lineTo(sx + fs * 0.5 + bh, y0)
        c.lineTo(sx + bh, y0)
        c.closePath()
        c.fill()
      }
      c.restore()
      // 头像
      const R = CW * 0.13
      const ax = z.cx
      const ay = y0 + bh
      const ks = spring(T - 0.3, 14, 0.5)
      if (ks > 0) {
        c.save()
        c.translate(ax, ay)
        c.scale(ks, ks)
        dot(c, 0, 0, R * 1.1, '#FFFFFF')
        avatar(c, m.s('avatar'), 0, 0, R, bc, m.s('text'))
        c.restore()
      }
      // 名字 + 认证
      const kt = m.k(0.5, 0.5, E.out3)
      const name = m.s('text')
      const ny = ay + R * 1.55
      const nw = measure(c, name, { size: fs * 1.25, weight: 900, fam: 'sans' })
      text(c, name, z.cx - fs * 0.6, ny, { size: fs * 1.25, weight: 900, fam: 'sans', color: INK, a: kt })
      icon(c, 'rosette-discount-check', z.cx - fs * 0.6 + nw / 2 + fs * 0.85, ny, fs * 1.25, '#1D9BF0', { fill: true, a: kt })
      text(c, m.s('bio'), z.cx, ny + fs * 1.45, { size: fs * 0.8, weight: 500, fam: 'sans', color: rgba(INK, 0.6), a: kt, maxW: CW * 0.86 })
      // 三栏数据
      const kc = m.k(0.8, 1.2, E.out3)
      const sy = ny + fs * 3.4
      const labs = ['获赞', '粉丝', '关注']
      const vals = [m.s('s1'), m.s('s2'), m.s('s3')]
      for (let i = 0; i < 3; i++) {
        const sx = x0 + CW * (0.2 + i * 0.3)
        text(c, countUp(vals[i], kc), sx, sy, { size: fs * 1.15, weight: 900, fam: 'num', color: INK, a: kt })
        text(c, labs[i], sx, sy + fs * 1.15, { size: fs * 0.7, weight: 600, fam: 'sans', color: rgba(INK, 0.5), a: kt })
        if (i < 2) fillRR(c, x0 + CW * (0.35 + i * 0.3), sy - fs * 0.5, Math.max(1, fs * 0.05), fs * 1.8, 0, rgba(INK, 0.1))
      }
      // 关注按钮
      const kb = m.k(1.3, 0.45, E.outBack)
      if (kb > 0) {
        const bw = CW - fs * 2.4
        const bhh = fs * 2.2
        const bx = x0 + fs * 1.2
        const by = y0 + CH - fs * 1.1 - bhh
        c.save()
        c.translate(z.cx, by + bhh / 2)
        c.scale(kb, kb)
        c.translate(-z.cx, -(by + bhh / 2))
        fillRR(c, bx, by, bw, bhh, bhh * 0.3, lin(c, bx, 0, bx + bw, 0, [acc, shade(acc, -0.12)]))
        text(c, '+ 关注', z.cx, by + bhh / 2 + fs * 0.03, { size: fs * 0.95, weight: 900, fam: 'sans', color: onColor(acc) })
        sheen(c, bx, by, bw, bhh, (T - 1.8) / 0.7, bhh * 0.3)
        c.restore()
      }
      c.restore()
    }
  }),
  motion({
    id: 'soc-dm-chat',
    name: '私信对话',
    cat: 'social',
    sec: 6,
    build: 3.6,
    note: '一段私信聊天：顶部一条迷你会话栏（头像 + 昵称 + 在线绿点），左边灰色气泡先显示「正在输入…」三个点，再变成粉丝的问题；右边强调色气泡是你的回复（带「已读」小字），最后粉丝回一个短句。每条气泡都带小尾巴、依次弹出。引导私信领资料、展示粉丝反馈、剧情对话、客服答疑',
    params: [P.text('text', '对方昵称', '路过的小王'), P.text('m1', '对方消息', '资料在哪里领呀？'), P.text('m2', '我的回复', '私信回复「资料」自动发你～'), P.text('m3', '对方再回', '收到！感谢'), P.accent('#3B82F6'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#3B82F6')
      const y = SY(m, 0.5, 0.46)
      const PW = Math.min(z.W * (m.P ? 0.9 : 0.46), u * 82)
      const fs = PW * 0.045
      const ka = m.k(0, 0.5, E.out4)
      if (ka <= 0) return
      const x0 = z.cx - PW / 2
      const hh = fs * 3
      const rowH = fs * 3.4
      const PH = hh + rowH * 3 + fs * 1.4
      const y0 = y - PH / 2
      c.save()
      c.globalAlpha *= clamp(ka * 2)
      glass(c, x0, y0, PW, PH, fs * 1.0, { a: 0.8 })
      avatar(c, '', x0 + fs * 1.9, y0 + hh / 2, fs * 0.95, '#F472B6', m.s('text'))
      dot(c, x0 + fs * 2.6, y0 + hh / 2 + fs * 0.65, fs * 0.28, '#22C55E')
      text(c, m.s('text'), x0 + fs * 3.3, y0 + hh * 0.4, { size: fs * 0.95, weight: 800, fam: 'sans', color: '#FFFFFF', align: 'left' })
      text(c, '在线', x0 + fs * 3.3, y0 + hh * 0.72, { size: fs * 0.62, weight: 600, fam: 'sans', color: '#4ADE80', align: 'left' })
      fillRR(c, x0 + fs, y0 + hh, PW - fs * 2, Math.max(1, u * 0.1), 0, rgba('#FFFFFF', 0.12))
      const bubble = (s: string, mine: boolean, row: number, k: number, typing: boolean, read: boolean): void => {
        if (k <= 0) return
        const bs = fs * 0.95
        const maxW = PW * 0.66
        const tw = typing ? fs * 3 : Math.min(maxW - fs * 1.8, measure(c, s, { size: bs, weight: 600, fam: 'sans' }))
        const bw = tw + fs * 1.8
        const bh = fs * 2.3
        const by = y0 + hh + fs * 0.8 + row * rowH
        const bx = mine ? x0 + PW - fs * 1.0 - bw : x0 + fs * 1.0
        const col = mine ? acc : rgba('#FFFFFF', 0.16)
        c.save()
        const ox = mine ? bx + bw : bx
        c.translate(ox, by + bh)
        c.scale(k, k)
        c.translate(-ox, -(by + bh))
        fillRR(c, bx, by, bw, bh, mine ? [bh * 0.45, bh * 0.45, bh * 0.12, bh * 0.45] : [bh * 0.45, bh * 0.45, bh * 0.45, bh * 0.12], col)
        if (typing) {
          for (let i = 0; i < 3; i++) {
            const j = Math.max(0, Math.sin(t * 9 - i * 0.9))
            dot(c, bx + bw / 2 + (i - 1) * fs * 0.75, by + bh / 2 - j * fs * 0.2, fs * 0.22, rgba('#FFFFFF', 0.75))
          }
        } else text(c, s, bx + fs * 0.9, by + bh / 2, { size: bs, weight: 600, fam: 'sans', color: mine ? onColor(acc) : '#FFFFFF', align: 'left', maxW: tw })
        c.restore()
        if (read) text(c, '已读', bx - fs * 0.3, by + bh - fs * 0.35, { size: fs * 0.55, weight: 600, fam: 'sans', color: rgba('#FFFFFF', 0.55), align: 'right' })
      }
      const k1 = spring(T - 0.4, 15, 0.6)
      bubble(m.s('m1'), false, 0, k1, T < 1.1, false)
      const k2 = spring(T - 1.6, 15, 0.6)
      bubble(m.s('m2'), true, 1, k2, false, T > 2.2)
      const k3 = spring(T - 2.6, 15, 0.6)
      if (m.s('m3')) bubble(m.s('m3'), false, 2, k3, T < 3.2, false)
      c.restore()
    }
  }),
  motion({
    id: 'soc-tag-friend',
    name: '艾特好友',
    cat: 'social',
    sec: 5,
    build: 2.4,
    note: '一个巨大的立体「@」旋转着砸进画面中心，周围五六个彩色好友头像小圆依次弹出，并且各自用一根弯曲的虚线连到「@」上（虚线在流动，像消息在传递）；下方白色胶囊里打字机打出「@ 你那个说走就走的朋友」。求转发 / 艾特、旅行邀约、美食种草、「发给 TA 看」',
    params: [P.text('text', '文案', '@ 你那个说走就走的朋友'), P.num('n', '头像数', 6, 3, 8, 1, '个'), P.accent('#7C5CFF'), ypos()],
    draw(m) {
      const { c, u, T, t } = m
      const z = zone(m)
      const acc = m.col('accent', '#7C5CFF')
      const y = SY(m, 0.46, 0.42)
      const S = m.P ? u * 15 : u * 12
      const sp = spring(T, 11, 0.45)
      if (sp <= 0) return
      const n = Math.round(m.n('n', 6))
      const cols = ['#F472B6', '#FBBF24', '#34D399', '#60A5FA', '#FB923C', '#A78BFA', '#22D3EE', '#F87171']
      const rx = m.P ? Math.min(z.W * 0.42, S * 2.4) : S * 2.9
      const ry = S * 1.35
      // 连线（虚线流动）
      const nodes: Array<[number, number]> = []
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + 0.3
        nodes.push([z.cx + Math.cos(a) * rx, y + Math.sin(a) * ry])
      }
      nodes.forEach(([nx, ny], i) => {
        const kn = spring(T - 0.5 - i * 0.12, 15, 0.5)
        if (kn <= 0) return
        const kl = clamp((T - 0.7 - i * 0.12) / 0.4)
        if (kl > 0) {
          c.save()
          c.setLineDash([S * 0.08, S * 0.08])
          c.lineDashOffset = -t * S * 0.6
          c.strokeStyle = rgba('#FFFFFF', 0.55 * kl)
          c.lineWidth = Math.max(1.5, S * 0.025)
          c.beginPath()
          const mx = (nx + z.cx) / 2 + (ny - y) * 0.25
          const my = (ny + y) / 2 - (nx - z.cx) * 0.25
          c.moveTo(nx, ny)
          c.quadraticCurveTo(mx, my, lerp(nx, z.cx, 0.72), lerp(ny, y, 0.72))
          c.stroke()
          c.restore()
        }
        c.save()
        c.translate(nx, ny)
        c.scale(kn, kn)
        dot(c, 0, 0, S * 0.3, '#FFFFFF')
        avatar(c, '', 0, 0, S * 0.26, cols[i % cols.length], '')
        c.restore()
      })
      // @
      c.save()
      c.translate(z.cx, y)
      c.rotate((1 - Math.min(1, sp)) * -2.5)
      c.scale(sp, sp)
      dot(c, 0, 0, S * 0.78, radial(c, 0, -S * 0.2, 0, S * 0.8, [mixColor(acc, '#FFFFFF', 0.25), acc, shade(acc, -0.3)]))
      c.shadowColor = rgba(shade(acc, -0.6), 0.6)
      c.shadowBlur = S * 0.08
      c.shadowOffsetY = S * 0.04
      text(c, '@', 0, -S * 0.04, { size: S * 1.05, weight: 900, fam: 'round', color: '#FFFFFF' })
      c.restore()
      // 文案胶囊
      const kt = m.k(1.2, 1.0, E.lin)
      const s = m.s('text')
      if (s && T > 1.1) {
        const ty = y + ry + S * 0.95
        const fs2 = S * 0.24
        const full = measure(c, s, { size: fs2, weight: 900, fam: 'sans' }) + fs2 * 2.2
        const pw = Math.min(full, z.W * 0.94)
        fillRR(c, z.cx - pw / 2, ty - fs2 * 1.1, pw, fs2 * 2.2, fs2 * 1.1, '#FFFFFF')
        const shown = typed(s, kt)
        const sw = measure(c, s, { size: fs2, weight: 900, fam: 'sans' })
        const w2 = text(c, shown, z.cx - Math.min(sw, pw - fs2 * 2.2) / 2, ty + fs2 * 0.04, { size: fs2, weight: 900, fam: 'sans', color: INK, align: 'left', maxW: pw - fs2 * 2.2 })
        if (kt < 1 || Math.floor(t * 2) % 2 === 0) fillRR(c, z.cx - Math.min(sw, pw - fs2 * 2.2) / 2 + w2 + fs2 * 0.1, ty - fs2 * 0.6, Math.max(1.5, fs2 * 0.1), fs2 * 1.2, 0, acc)
      }
    }
  })
  // C-NEXT
]

export const SOCIAL: MotionAssetDef[] = [...SOCIAL_A, ...SOCIAL_B, ...SOCIAL_C]
