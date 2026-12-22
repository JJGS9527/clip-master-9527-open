/**
 * 题材动效 · 新闻（nw-）：新闻口播、时事解读、热点评论常用的电视台级包装。
 * 每个都是独立设计（突发横幅、台标角标、滚动字幕、连线分屏、红头通报、热搜榜、演播室时钟……），
 * 统一的「电视新闻」语汇：斜切色块、硬朗无衬线、红 / 藏青 / 白三色 + 一点金色点缀。
 * 参数名避开外层通用控制（见 kit RESERVED_PARAM_KEYS）。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  clamp,
  dot,
  fillRR,
  fract,
  glass,
  glow,
  hash,
  lerp,
  lin,
  line,
  measure,
  motion,
  photo,
  radial,
  rgba,
  shade,
  shadow,
  noShadow,
  strokeRR,
  text,
  zone,
  type C
} from './kit'

const RED = '#D7141A'
const NAVY = '#0B2A5B'
const GOLD = '#F2B705'
const INK = '#0A0E16'

/** 按「;；|\n」切条目 */
const items = (s: string, n = 8): string[] =>
  s
    .split(/[;；|\n]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, n)

/** 「键:值」拆成两半（中英文冒号都行） */
const kv = (s: string): [string, string] => {
  const i = s.search(/[:：]/)
  return i < 0 ? [s, ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()]
}

/** 平行四边形（右上斜切），sk 为水平斜移量 */
function slab(c: C, x: number, y: number, w: number, h: number, sk: number, fill: string | CanvasGradient): void {
  c.beginPath()
  c.moveTo(x + sk, y)
  c.lineTo(x + w + sk, y)
  c.lineTo(x + w, y + h)
  c.lineTo(x, y + h)
  c.closePath()
  c.fillStyle = fill
  c.fill()
}

/** 以基准时刻 + 动效时间推出来的「台钟」时间串（确定性，不读系统时间） */
function clockStr(base: string, T: number, sec = true): string {
  const mm = base.match(/(\d{1,2})[:：](\d{2})(?:[:：](\d{2}))?/)
  const h0 = mm ? Number(mm[1]) : 20
  const m0 = mm ? Number(mm[2]) : 0
  const s0 = mm && mm[3] ? Number(mm[3]) : 0
  const tot = h0 * 3600 + m0 * 60 + s0 + Math.floor(T)
  const hh = Math.floor(tot / 3600) % 24
  const mi = Math.floor(tot / 60) % 60
  const ss = tot % 60
  const p2 = (n: number): string => String(n).padStart(2, '0')
  return sec ? `${p2(hh)}:${p2(mi)}:${p2(ss)}` : `${p2(hh)}:${p2(mi)}`
}

/** 线框地球（经纬线，前后半球明暗不同），rot 为自转角 */
function wireGlobe(c: C, cx: number, cy: number, R: number, rot: number, col: string, lw: number, tilt = 0.3): void {
  const proj = (lat: number, lon: number): [number, number, number] => {
    const x = Math.cos(lat) * Math.sin(lon + rot)
    const y0 = Math.sin(lat)
    const z0 = Math.cos(lat) * Math.cos(lon + rot)
    const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt)
    const z = y0 * Math.sin(tilt) + z0 * Math.cos(tilt)
    return [cx + x * R, cy - y * R, z]
  }
  for (const front of [false, true]) {
    c.beginPath()
    for (let k = -2; k <= 2; k++) {
      const lat = (k * Math.PI) / 6
      for (let s = 1; s <= 40; s++) {
        const a = proj(lat, ((s - 1) / 40) * TAU)
        const b = proj(lat, (s / 40) * TAU)
        if (a[2] >= 0 === front && b[2] >= 0 === front) {
          c.moveTo(a[0], a[1])
          c.lineTo(b[0], b[1])
        }
      }
    }
    for (let k = 0; k < 10; k++) {
      const lon = (k / 10) * TAU
      for (let s = 1; s <= 20; s++) {
        const a = proj(-Math.PI / 2 + ((s - 1) / 20) * Math.PI, lon)
        const b = proj(-Math.PI / 2 + (s / 20) * Math.PI, lon)
        if (a[2] >= 0 === front && b[2] >= 0 === front) {
          c.moveTo(a[0], a[1])
          c.lineTo(b[0], b[1])
        }
      }
    }
    c.strokeStyle = rgba(col, front ? 0.85 : 0.22)
    c.lineWidth = lw
    c.stroke()
  }
  c.save()
  c.strokeStyle = rgba(col, 0.9)
  c.lineWidth = lw * 1.4
  c.beginPath()
  c.arc(cx, cy, R, 0, TAU)
  c.stroke()
  c.restore()
}

const NEWS_A: MotionAssetDef[] = [
  motion({
    id: 'nw-breaking-alert',
    name: '突发新闻',
    cat: 'news',
    sec: 7,
    build: 1.8,
    note: '电视台突发新闻横幅：一道红色斜切光刃从左到右划过屏幕，留下两层叠放的横条——上层红底白字「突发 BREAKING NEWS」块（左侧一颗自转的线框地球、红灯闪烁），下层白底藏青粗体大标题，标题条右端一个藏青小块走着台钟；标题出现时有一道高光掠过，整组每隔几秒闪一下红光提示。突发事件、重大消息、热点快讯开场用',
    params: [P.text('text', '标题', '某地发生 6.2 级地震 暂无人员伤亡报告'), P.text('sub', '标签', '突发'), P.text('en', '英文', 'BREAKING NEWS'), P.text('time', '台钟起始', '20:15:08'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kw = m.k(0, 0.55, E.io3)
      if (kw <= 0) return
      const by = m.P ? h * 0.66 : h * 0.68
      const W = m.P ? z.W : Math.min(z.W, w * 0.86)
      const x0 = w / 2 - W / 2
      const hTop = m.P ? u * 7 : u * 6
      const hBot = m.P ? u * 11 : u * 8.6
      const sk = hTop * 0.35
      // 光刃
      if (kw < 1) {
        const bx = lerp(-w * 0.2, w * 1.2, kw)
        c.save()
        c.globalCompositeOperation = 'lighter'
        slab(c, bx - w * 0.15, by - hTop, w * 0.17, hTop + hBot, -(hTop + hBot) * 0.35, lin(c, bx - w * 0.15, 0, bx + w * 0.02, 0, ['rgba(0,0,0,0)', rgba(acc, 0.7), 'rgba(255,240,240,0.95)']))
        c.restore()
      }
      const reveal = x0 + (W + sk * 2) * kw
      c.save()
      c.beginPath()
      c.rect(0, 0, reveal, h)
      c.clip()
      // 上层：红色标签块
      const tagFs = hTop * 0.5
      const glW = hTop * 1.1
      const tag = m.s('sub')
      const en = m.s('en')
      const tagW = glW + measure(c, tag, { size: tagFs * 1.05, weight: 900 }) + measure(c, en, { size: tagFs * 0.8, weight: 800, fam: 'cond', ls: tagFs * 0.08 }) + tagFs * 2.4
      shadow(c, 'rgba(0,0,0,0.35)', u * 1.5, u * 0.4)
      slab(c, x0, by - hTop, tagW, hTop, sk, lin(c, 0, by - hTop, 0, by, [shade(acc, 0.15), shade(acc, -0.2)]))
      noShadow(c)
      const pulse = fract(m.t / 2.4) < 0.12 ? 1 : 0
      wireGlobe(c, x0 + sk * 0.5 + glW * 0.55, by - hTop / 2, hTop * 0.34, m.t * 0.8, '#FFFFFF', Math.max(1, u * 0.12))
      let tx = x0 + sk * 0.5 + glW + tagFs * 0.3
      tx += text(c, tag, tx, by - hTop / 2, { size: tagFs * 1.05, weight: 900, color: '#FFFFFF', align: 'left' }) + tagFs * 0.6
      text(c, en, tx, by - hTop / 2, { size: tagFs * 0.8, weight: 800, fam: 'cond', color: rgba('#FFFFFF', 0.92), align: 'left', ls: tagFs * 0.08 })
      // 下层：白底大标题
      const tw = W
      shadow(c, 'rgba(0,0,0,0.4)', u * 2, u * 0.6)
      fillRR(c, x0, by, tw, hBot, 0, lin(c, 0, by, 0, by + hBot, ['#FFFFFF', '#E7EBF2']))
      noShadow(c)
      // 台钟块
      const clkW = hBot * 2.1
      fillRR(c, x0 + tw - clkW, by, clkW, hBot, 0, NAVY)
      text(c, clockStr(m.s('time'), m.T), x0 + tw - clkW / 2, by + hBot / 2, { size: hBot * 0.32, weight: 800, fam: 'num', color: '#FFFFFF' })
      line(c, x0, by, x0 + tw, by, acc, Math.max(2, u * 0.4))
      // 标题字号按宽度收
      const s = m.s('text')
      const ts0 = hBot * 0.5
      const avail = tw - clkW - hBot * 0.6
      const ts = Math.min(ts0, (ts0 * avail) / Math.max(1, measure(c, s, { size: ts0, weight: 900 })))
      const kt = m.k(0.45, 0.5, E.out3)
      c.save()
      c.beginPath()
      c.rect(x0, by, tw - clkW, hBot)
      c.clip()
      text(c, s, x0 + hBot * 0.3, by + hBot / 2 + (1 - kt) * hBot * 0.8, { size: ts, weight: 900, color: NAVY, align: 'left' })
      // 高光掠过
      const ks = m.k(0.8, 0.7, E.io2)
      if (ks > 0 && ks < 1) {
        const gx = x0 + (tw - clkW) * (ks * 1.4 - 0.2)
        c.fillStyle = lin(c, gx - hBot, 0, gx + hBot, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0)'])
        c.fillRect(x0, by, tw - clkW, hBot)
      }
      c.restore()
      c.restore()
      // 周期红光提示
      if (pulse && kw >= 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, x0 + glW * 0.6, by - hTop / 2, hTop * 1.4, acc, 0.6)
        c.restore()
      }
    }
  }),

  motion({
    id: 'nw-live-bug',
    name: '直播角标',
    cat: 'news',
    sec: 6,
    build: 1.4,
    note: '电视直播角标：右上角一组台标——左边一枚带光泽的台徽方块（频道简称 + 底部小字），右边红色「LIVE 直播」胶囊里一颗呼吸红点，下面一行半透明深色条写地点和实时台钟，最右三格信号强度条；进场时台徽翻转弹入，胶囊横向展开，整体低调不挡画面。直播连线、现场报道、新闻口播常驻角标用',
    params: [P.text('text', '台标', 'CMN'), P.text('sub', '台标小字', '新闻频道'), P.text('place', '地点', '北京 · 现场'), P.text('time', '台钟起始', '19:30:00'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.5, E.outBack)
      if (kIn <= 0) return
      const S = m.P ? u * 11 : u * 9.5
      const mx = m.P ? w * 0.05 : w * 0.035
      const my = m.P ? h * 0.06 : h * 0.06
      const lw0 = measure(c, 'LIVE 直播', { size: S * 0.3, weight: 900 }) + S * 0.85
      const totalW = S + S * 0.15 + lw0
      const x0 = w - mx - totalW
      const y0 = my
      // 台徽（绕竖轴翻入）
      c.save()
      c.translate(x0 + S / 2, y0 + S / 2)
      c.scale(Math.max(0.02, Math.abs(Math.cos((1 - clamp(kIn)) * Math.PI * 0.5))) * clamp(kIn * 1.2), 1)
      shadow(c, 'rgba(0,0,0,0.4)', S * 0.2, S * 0.05)
      fillRR(c, -S / 2, -S / 2, S, S, S * 0.14, lin(c, 0, -S / 2, 0, S / 2, ['#1C4C9A', NAVY]))
      noShadow(c)
      c.save()
      c.beginPath()
      c.rect(-S / 2, -S / 2, S, S * 0.48)
      c.clip()
      fillRR(c, -S / 2, -S / 2, S, S, S * 0.14, 'rgba(255,255,255,0.12)')
      c.restore()
      strokeRR(c, -S / 2 + 0.5, -S / 2 + 0.5, S - 1, S - 1, S * 0.14, 'rgba(255,255,255,0.3)', 1)
      const lg = m.s('text')
      const ls = Math.min(S * 0.38, (S * 0.34 * S * 0.82) / Math.max(1, measure(c, lg, { size: S * 0.34, weight: 900, fam: 'cond' })))
      text(c, lg, 0, -S * 0.08, { size: ls, weight: 900, fam: 'cond', color: '#FFFFFF' })
      fillRR(c, -S * 0.36, S * 0.16, S * 0.72, S * 0.03, 0, acc)
      text(c, m.s('sub'), 0, S * 0.32, { size: S * 0.15, weight: 700, color: rgba('#FFFFFF', 0.9), maxW: S * 0.86 })
      c.restore()
      // LIVE 胶囊
      const kl = m.k(0.3, 0.45, E.out3)
      const lx = x0 + S + S * 0.15
      const lh = S * 0.46
      if (kl > 0) {
        c.save()
        c.beginPath()
        c.rect(lx, y0, lw0 * kl, lh)
        c.clip()
        fillRR(c, lx, y0, lw0, lh, lh * 0.18, lin(c, 0, y0, 0, y0 + lh, [shade(acc, 0.12), shade(acc, -0.15)]))
        const br = 0.55 + 0.45 * Math.sin(m.t * 4)
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, lx + lh * 0.45, y0 + lh / 2, lh * 0.45, '#FFFFFF', 0.4 * br)
        c.restore()
        dot(c, lx + lh * 0.45, y0 + lh / 2, lh * 0.13, rgba('#FFFFFF', 0.6 + 0.4 * br))
        text(c, 'LIVE 直播', lx + lh * 0.8, y0 + lh / 2, { size: S * 0.3, weight: 900, color: '#FFFFFF', align: 'left' })
        c.restore()
      }
      // 地点 + 台钟 + 信号
      const kp = m.k(0.55, 0.45, E.out3)
      if (kp > 0) {
        const py = y0 + lh + S * 0.08
        const ph = S * 0.46
        c.save()
        c.globalAlpha = m.A * kp
        fillRR(c, lx, py, lw0, ph, ph * 0.18, 'rgba(8,12,20,0.72)')
        c.restore()
        const fs = S * 0.19
        text(c, m.s('place'), lx + fs * 0.7, py + ph * 0.32, { size: fs, weight: 700, color: '#FFFFFF', align: 'left', a: kp, maxW: lw0 * 0.9 })
        text(c, clockStr(m.s('time'), m.T), lx + fs * 0.7, py + ph * 0.72, { size: fs * 1.05, weight: 800, fam: 'num', color: GOLD, align: 'left', a: kp })
        for (let i = 0; i < 3; i++) {
          const bh = ph * (0.18 + i * 0.12)
          const on = hash(Math.floor(m.t * 1.5), i) > 0.15 || i < 2
          fillRR(c, lx + lw0 - fs * (2.2 - i * 0.62), py + ph * 0.84 - bh, fs * 0.38, bh, fs * 0.08, rgba('#FFFFFF', (on ? 0.9 : 0.3) * kp))
        }
      }
    }
  }),

  motion({
    id: 'nw-ticker',
    name: '滚动字幕',
    cat: 'news',
    sec: 10,
    build: 1.2,
    note: '新闻底部滚动字幕条：屏幕最下方一条藏青色长条，左端是红色斜切「快讯」标签块（带一道循环高光），中间多条新闻从右向左匀速滚动、条目之间用红色菱形分隔，两端渐隐；右端一块深色台钟，冒号随秒闪烁。新闻口播常驻底条、多条消息串播、节目预告用',
    params: [P.text('data', '滚动内容（分号分隔）', '央行宣布下调存款准备金率 0.25 个百分点；今年国庆假期国内出游 8.3 亿人次；新一代国产大飞机完成首次商业航班；多地发布高温橙色预警'), P.text('sub', '标签', '快讯'), P.text('time', '台钟起始', '12:00'), P.num('rate', '滚动速度', 1, 0.3, 3, 0.1), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const bh = m.P ? u * 7.5 : u * 5.6
      const by = h - (m.P ? h * 0.12 : h * 0.07) - bh + (1 - kIn) * bh * 2
      const fs = bh * 0.46
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.4)', u * 2, u * 0.5)
      c.fillStyle = lin(c, 0, by, 0, by + bh, ['#123A7A', NAVY])
      c.fillRect(0, by, w, bh)
      noShadow(c)
      line(c, 0, by, w, by, rgba(GOLD, 0.9), Math.max(1.5, u * 0.25))
      c.restore()
      // 标签
      const tag = m.s('sub')
      const tagW = measure(c, tag, { size: fs * 1.1, weight: 900 }) + bh * 1.2
      const sk = bh * 0.35
      const clkW = bh * (m.P ? 2.2 : 2)
      // 滚动区
      const sx0 = tagW + sk + bh * 0.2
      const sx1 = w - clkW - bh * 0.2
      const list = items(m.s('data'), 10)
      const gap = fs * 3
      const widths = list.map((s) => measure(c, s, { size: fs, weight: 700 }))
      const loop = widths.reduce((a, b) => a + b + gap, 0)
      const speed = u * 14 * clamp(m.n('rate', 1), 0.3, 3)
      const off = loop > 0 ? (m.t * speed) % loop : 0
      c.save()
      c.beginPath()
      c.rect(sx0, by, sx1 - sx0, bh)
      c.clip()
      // 起始就有内容（从四分之一处开始），之后整串循环
      let x = sx0 + (sx1 - sx0) * 0.25 - off
      for (let rep = 0; rep < 3 && loop > 0; rep++) {
        list.forEach((s, i) => {
          if (x < sx1 && x + widths[i] > sx0) text(c, s, x, by + bh / 2, { size: fs, weight: 700, color: '#FFFFFF', align: 'left', a: kIn })
          x += widths[i]
          // 菱形分隔
          const dx = x + gap / 2
          c.save()
          c.translate(dx, by + bh / 2)
          c.rotate(Math.PI / 4)
          c.fillStyle = rgba(acc, kIn)
          c.fillRect(-fs * 0.18, -fs * 0.18, fs * 0.36, fs * 0.36)
          c.restore()
          x += gap
        })
      }
      // 两端渐隐（叠一层底色渐变）
      c.fillStyle = lin(c, sx0, 0, sx0 + bh, 0, [NAVY, rgba(NAVY, 0)])
      c.fillRect(sx0, by, bh, bh)
      c.fillStyle = lin(c, sx1 - bh, 0, sx1, 0, [rgba(NAVY, 0), NAVY])
      c.fillRect(sx1 - bh, by, bh, bh)
      c.restore()
      // 标签块
      slab(c, 0, by, tagW, bh, sk, lin(c, 0, by, 0, by + bh, [shade(acc, 0.12), shade(acc, -0.2)]))
      const sh = fract(m.t / 3)
      if (sh < 0.3) {
        const gx = (sh / 0.3) * (tagW + sk)
        c.save()
        c.beginPath()
        c.moveTo(sk, by)
        c.lineTo(tagW + sk, by)
        c.lineTo(tagW, by + bh)
        c.lineTo(0, by + bh)
        c.closePath()
        c.clip()
        c.fillStyle = lin(c, gx - bh, 0, gx + bh * 0.3, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0)'])
        c.fillRect(0, by, tagW + sk, bh)
        c.restore()
      }
      text(c, tag, (tagW + sk) / 2 + bh * 0.1, by + bh / 2, { size: fs * 1.1, weight: 900, color: '#FFFFFF', a: kIn })
      // 台钟
      c.fillStyle = rgba('#061833', kIn)
      c.fillRect(w - clkW, by, clkW, bh)
      const cs = clockStr(m.s('time'), m.T, false)
      const [hh, mi] = cs.split(':')
      const cfs = fs * 1.05
      const ccx = w - clkW / 2
      text(c, hh, ccx - cfs * 0.25, by + bh / 2, { size: cfs, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right', a: kIn })
      text(c, ':', ccx, by + bh / 2 - cfs * 0.05, { size: cfs, weight: 800, fam: 'num', color: '#FFFFFF', a: kIn * (fract(m.t) < 0.5 ? 1 : 0.25) })
      text(c, mi, ccx + cfs * 0.25, by + bh / 2, { size: cfs, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left', a: kIn })
    }
  }),

  motion({
    id: 'nw-reporter-lower',
    name: '记者字幕条',
    cat: 'news',
    sec: 7,
    build: 1.6,
    note: '记者 / 受访者身份条：左下角一组电视台式双层字幕——一根红色竖条先从下往上长出，上层宽的白色姓名条从竖条后横向滑出（粗体姓名 + 右侧一枚话筒图标），下层窄的藏青条再滑出写职务/单位，最下一行金色小字写「本台记者」或地点；退场时按相反顺序收回。记者出镜、专家采访、当事人身份标注用',
    params: [P.text('text', '姓名', '李明远'), P.text('sub', '职务', '本台驻上海记者'), P.text('place', '底部小字', '上海 · 浦东新区'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', RED)
      const kb = m.k(0, 0.35, E.out3)
      if (kb <= 0) return
      const nfs = m.P ? u * 5.6 : u * 5.2
      const name = m.s('text')
      const sub = m.s('sub')
      const x0 = m.P ? w * 0.06 : w * 0.06
      const y0 = m.P ? h * 0.7 : h * 0.72
      const nh = nfs * 1.75
      const sh = nfs * 1.25
      const nw = Math.max(measure(c, name, { size: nfs, weight: 900 }) + nfs * 3.4, measure(c, sub, { size: nfs * 0.62, weight: 700 }) + nfs * 1.6)
      const sw = measure(c, sub, { size: nfs * 0.62, weight: 700 }) + nfs * 1.6
      const bw = nfs * 0.28
      // 竖条
      fillRR(c, x0, y0 + (nh + sh) * (1 - kb), bw, (nh + sh) * kb, 0, lin(c, 0, y0, 0, y0 + nh + sh, [shade(acc, 0.15), shade(acc, -0.25)]))
      const kn = m.k(0.25, 0.5, E.out4)
      if (kn > 0) {
        c.save()
        c.beginPath()
        c.rect(x0 + bw, y0 - u, nw * kn + u, nh + u * 2)
        c.clip()
        shadow(c, 'rgba(0,0,0,0.35)', u * 1.5, u * 0.4)
        fillRR(c, x0 + bw, y0, nw, nh, 0, lin(c, 0, y0, 0, y0 + nh, ['#FFFFFF', '#E3E8F0']))
        noShadow(c)
        const tx = x0 + bw + nfs * 0.6 - (1 - kn) * nfs * 2
        text(c, name, tx, y0 + nh / 2, { size: nfs, weight: 900, color: NAVY, align: 'left' })
        // 话筒
        const mx = x0 + bw + nw - nfs * 1.2
        const my = y0 + nh / 2
        const ms = nfs * 0.5
        fillRR(c, mx - ms * 0.32, my - ms * 0.75, ms * 0.64, ms * 0.95, ms * 0.32, acc)
        c.save()
        c.strokeStyle = NAVY
        c.lineWidth = Math.max(1.5, ms * 0.12)
        c.lineCap = 'round'
        c.beginPath()
        c.arc(mx, my - ms * 0.15, ms * 0.5, 0.15 * Math.PI, 0.85 * Math.PI)
        c.moveTo(mx, my + ms * 0.35)
        c.lineTo(mx, my + ms * 0.62)
        c.moveTo(mx - ms * 0.28, my + ms * 0.62)
        c.lineTo(mx + ms * 0.28, my + ms * 0.62)
        c.stroke()
        c.restore()
        c.restore()
      }
      const ks = m.k(0.5, 0.5, E.out4)
      if (ks > 0) {
        c.save()
        c.beginPath()
        c.rect(x0 + bw, y0 + nh, sw * ks, sh)
        c.clip()
        fillRR(c, x0 + bw, y0 + nh, sw, sh, 0, lin(c, 0, y0 + nh, 0, y0 + nh + sh, ['#163F82', NAVY]))
        text(c, sub, x0 + bw + nfs * 0.6 - (1 - ks) * nfs * 2, y0 + nh + sh / 2, { size: nfs * 0.62, weight: 700, color: '#FFFFFF', align: 'left' })
        c.restore()
      }
      const kp = m.k(0.8, 0.5, E.out3)
      const pl = m.s('place')
      if (pl && kp > 0) {
        const py = y0 + nh + sh + nfs * 0.6
        dot(c, x0 + bw + nfs * 0.3, py, nfs * 0.12, GOLD)
        text(c, pl, x0 + bw + nfs * 0.6, py, { size: nfs * 0.5, weight: 700, color: GOLD, align: 'left', a: kp, shadow: HALO, blur: u })
      }
    }
  }),

  motion({
    id: 'nw-front-pages',
    name: '各报头版',
    cat: 'news',
    sec: 7,
    build: 2.6,
    note: '「各大报纸都上了头版」：三份现代报纸（不同报头、各自头条）从画面下方依次滑上来，像扇子一样错开角度叠在一起，每份都有报头大字、日期线、黑体头条、副题、网点配图和三栏正文；三份到齐后，被选中的那一份从扇形里抬起、摆正放大到前面，头条上一道荧光黄马克笔从左往右涂过去，其余两份退后变暗。热点事件全网报道、舆论聚焦、媒体观点对比用',
    params: [
      P.text('data', '报头:头条（分号分隔，3 份）', '环球日报:人类首次在火星建成科研站；都市晨报:火星，我们来了；经济观察:太空经济迎来万亿新赛道'),
      P.text('sub', '副标题（共用）', '首批六名科学家将驻留 500 天'),
      P.text('date', '日期', '2026年10月3日 星期六'),
      P.num('pick', '突出第几份', 1, 1, 3, 1),
      P.accent(RED)
    ],
    draw(m) {
      const { c, w, h } = m
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const pages = items(m.s('data'), 3).map(kv)
      while (pages.length < 3) pages.push(['日报', m.s('sub')])
      const pick = Math.round(clamp(m.n('pick', 1), 1, 3)) - 1
      const PW = m.P ? w * 0.6 : h * 0.5
      const PH = PW * 1.3
      const cx = w / 2
      const cy = m.P ? h * 0.46 : h * 0.52
      const tUp = 2
      const ku = m.k(tUp, 0.8, E.io3)
      // 选中的那份最后画（在最上层）
      const order = [0, 1, 2].filter((i) => i !== pick).concat(pick)
      for (const pi of order) {
        const kp = m.k(0.1 + pi * 0.35, 0.7, E.out3)
        if (kp <= 0) continue
        const fan = (pi - 1) * 0.16
        const fx = (pi - 1) * PW * 0.42
        const isPick = pi === pick
        const e = isPick ? ku : 0
        const rot = lerp(fan, 0, e)
        const px = lerp(cx + fx, cx, e)
        const py = lerp(cy + PH * 0.05 * Math.abs(pi - 1), cy - PH * 0.02, e) + (1 - kp) * h * 0.8
        const sc = lerp(0.82, 1.08, e)
        const [mastS, headS] = pages[pi]
        c.save()
        c.translate(px, py)
        c.rotate(rot)
        c.scale(sc, sc)
        c.globalAlpha = m.A * kIn
        const x0 = -PW / 2
        const y0 = -PH / 2
        shadow(c, 'rgba(0,0,0,0.55)', PW * 0.06, PW * 0.02)
        c.fillStyle = lin(c, x0, y0, x0 + PW, y0 + PH, ['#F7F5EF', '#ECE8DE', '#F4F1EA'])
        c.fillRect(x0, y0, PW, PH)
        noShadow(c)
        // 纸纹
        c.beginPath()
        for (let i = 0; i < 60; i++) {
          const yy = y0 + hash(i, 1) * PH
          c.rect(x0, yy, PW, Math.max(0.5, PW * 0.0008))
        }
        c.fillStyle = 'rgba(120,100,60,0.08)'
        c.fill()
        const pad = PW * 0.06
        const ink = '#16130E'
        // 报头
        const mast = mastS
        const ms0 = PW * 0.12
        const ms = Math.min(ms0, (ms0 * (PW - pad * 2)) / Math.max(1, measure(c, mast, { size: ms0, weight: 900, fam: 'serif' })))
        text(c, mast, 0, y0 + pad + ms * 0.55, { size: ms, weight: 900, fam: 'serif', color: ink })
        const ly = y0 + pad + ms * 1.2
        line(c, x0 + pad, ly, x0 + PW - pad, ly, ink, Math.max(1, PW * 0.004))
        line(c, x0 + pad, ly + PW * 0.035, x0 + PW - pad, ly + PW * 0.035, ink, Math.max(1, PW * 0.0015))
        text(c, m.s('date'), 0, ly + PW * 0.018, { size: PW * 0.02, weight: 600, fam: 'serif', color: ink, maxW: PW - pad * 2 })
        // 头条
        const hs = headS
        const hs0 = PW * 0.11
        const hsz = Math.min(hs0, (hs0 * (PW - pad * 2)) / Math.max(1, measure(c, hs, { size: hs0, weight: 900 })))
        const hy = ly + PW * 0.035 + hsz * 0.85
        // 选中那份：荧光马克笔从左往右涂过头条（画在字下面）
        const km = isPick ? m.k(tUp + 0.7, 0.6, E.io2) : 0
        if (km > 0) {
          const hw = Math.min(PW - pad * 2, measure(c, hs, { size: hsz, weight: 900 }))
          c.save()
          c.beginPath()
          c.rect(-hw / 2 - hsz * 0.2, hy - hsz, (hw + hsz * 0.4) * km, hsz * 2)
          c.clip()
          c.beginPath()
          c.moveTo(-hw / 2 - hsz * 0.15, hy - hsz * 0.32)
          c.lineTo(hw / 2 + hsz * 0.2, hy - hsz * 0.4)
          c.lineTo(hw / 2 + hsz * 0.12, hy + hsz * 0.42)
          c.lineTo(-hw / 2 - hsz * 0.2, hy + hsz * 0.48)
          c.closePath()
          c.fillStyle = 'rgba(255,230,0,0.7)'
          c.fill()
          c.restore()
        }
        text(c, hs, 0, hy, { size: hsz, weight: 900, color: ink })
        fillRR(c, -PW * 0.15, hy + hsz * 0.68, PW * 0.3, PW * 0.008, 0, pi === 0 ? acc : pi === 1 ? NAVY : '#1F6F43')
        text(c, m.s('sub'), 0, hy + hsz * 1.15, { size: hsz * 0.42, weight: 700, fam: 'serif', color: '#3A332A', maxW: PW - pad * 2 })
        // 配图（网点灰度块） + 三栏正文
        const by = hy + hsz * 1.6
        const colW = (PW - pad * 2 - pad) / 3
        const imgW = colW * 2 + pad * 0.5
        const imgH = PH * 0.28
        c.fillStyle = lin(c, x0 + pad, by, x0 + pad + imgW, by + imgH, ['#8C8577', '#5D574C', '#A39C8D'])
        c.fillRect(x0 + pad, by, imgW, imgH)
        c.beginPath()
        const st = PW * 0.012
        for (let yy = by + st / 2; yy < by + imgH; yy += st)
          for (let xx = x0 + pad + st / 2; xx < x0 + pad + imgW; xx += st) {
            const v = 0.5 + 0.5 * Math.sin((xx - x0) * 0.02 + (yy - by) * 0.015)
            const r = st * 0.18 * v
            c.moveTo(xx + r, yy)
            c.arc(xx, yy, r, 0, TAU)
          }
        c.fillStyle = 'rgba(20,18,14,0.35)'
        c.fill()
        const rowH = PW * 0.024
        c.beginPath()
        const col3x = x0 + pad + imgW + pad * 0.5
        for (let r = 0; r * rowH < imgH; r++) c.rect(col3x, by + r * rowH, (PW - pad - (col3x - x0)) * (0.7 + hash(r, 3) * 0.3), rowH * 0.42)
        for (let ci = 0; ci < 3; ci++) {
          const cx0 = x0 + pad + ci * (colW + pad / 2)
          for (let r = 0; by + imgH + pad * 0.5 + r * rowH < y0 + PH - pad; r++) c.rect(cx0, by + imgH + pad * 0.5 + r * rowH, colW * (r % 7 === 6 ? 0.5 : 0.92 + hash(ci * 50 + r, 4) * 0.08), rowH * 0.42)
        }
        c.fillStyle = 'rgba(40,34,26,0.45)'
        c.fill()
        // 选中那份抬起后，其余两份压暗退后
        if (!isPick && ku > 0) {
          c.fillStyle = `rgba(0,0,0,${0.45 * ku})`
          c.fillRect(x0, y0, PW, PH)
        }
        c.restore()
      }
    }
  }),

  motion({
    id: 'nw-split-live',
    name: '连线分屏',
    cat: 'news',
    sec: 8,
    build: 1.8,
    note: '演播室 ↔ 前方记者双视窗连线：画面压暗，两块带细边框的视窗从中线向两侧推开（横屏左右并排、竖屏上下叠放），左窗是演播室（藏青渐变 + 背景台标光斑），右窗是现场（暖灰渐变 + 慢慢移动的街景光点），两窗各挂地名角标和 LIVE 红点，中间一条连线信号在两窗之间来回跑动，底部大字幕写连线主题，并有一个持续累计的连线计时器。新闻连线、远程采访、双方对话、两地对比用',
    params: [P.text('text', '连线主题', '连线前方记者 · 台风「海燕」登陆现场'), P.text('a', '左窗地名', '北京 · 演播室'), P.text('b', '右窗地名', '海南 · 文昌'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.7, E.out3)
      if (kIn <= 0) return
      c.fillStyle = rgba(INK, 0.55 * kIn)
      c.fillRect(0, 0, w, h)
      const gap = u * 2
      let rects: Array<[number, number, number, number]>
      if (m.P) {
        const W = z.W
        const H = W * 0.62
        const cy = h * 0.42
        // 从中线一起往上下推开
        rects = [
          [w / 2 - W / 2, cy - gap / 2 - H * (0.5 + 0.5 * kIn), W, H],
          [w / 2 - W / 2, cy + gap / 2 - H * (0.5 - 0.5 * kIn), W, H]
        ]
      } else {
        const W = (z.W * 0.94 - gap) / 2
        const H = W * 0.6
        const cy = h * 0.44
        rects = [
          [w / 2 - gap / 2 - W * (0.5 + 0.5 * kIn), cy - H / 2, W, H],
          [w / 2 + gap / 2 - W * (0.5 - 0.5 * kIn), cy - H / 2, W, H]
        ]
      }
      const labels = [m.s('a'), m.s('b')]
      rects.forEach(([x, y, W, H], i) => {
        c.save()
        c.globalAlpha = m.A * kIn
        shadow(c, 'rgba(0,0,0,0.5)', u * 2, u * 0.5)
        c.fillStyle = i === 0 ? lin(c, x, y, x + W, y + H, ['#14336B', '#0A1A3A', '#1B2E5A']) : lin(c, x, y, x + W, y + H, ['#5B4A3C', '#2E2620', '#4A3E35'])
        c.fillRect(x, y, W, H)
        noShadow(c)
        c.save()
        c.beginPath()
        c.rect(x, y, W, H)
        c.clip()
        if (i === 0) {
          // 演播室背景光斑 + 地平线
          for (let j = 0; j < 6; j++) {
            const gx = x + W * (0.1 + j * 0.16)
            c.fillStyle = radial(c, gx, y + H * 0.35, 0, W * 0.12, ['rgba(80,150,255,0.35)', 'rgba(80,150,255,0)'])
            c.fillRect(gx - W * 0.12, y + H * 0.35 - W * 0.12, W * 0.24, W * 0.24)
          }
          c.fillStyle = 'rgba(0,0,0,0.35)'
          c.fillRect(x, y + H * 0.72, W, H * 0.28)
          wireGlobe(c, x + W * 0.5, y + H * 0.42, H * 0.22, m.t * 0.4, '#7FB2FF', Math.max(1, u * 0.12))
        } else {
          // 现场：街景光点缓慢漂移 + 雨丝
          c.beginPath()
          for (let j = 0; j < 30; j++) {
            const px = x + fract(hash(j, 1) + m.t * 0.02 * (0.5 + hash(j, 2))) * W
            const py = y + H * (0.45 + hash(j, 3) * 0.35)
            const r = H * (0.01 + hash(j, 4) * 0.025)
            c.moveTo(px + r, py)
            c.arc(px, py, r, 0, TAU)
          }
          c.fillStyle = 'rgba(255,200,130,0.35)'
          c.fill()
          c.beginPath()
          for (let j = 0; j < 40; j++) {
            const px = x + hash(j, 5) * W
            const py = y + fract(hash(j, 6) + m.t * 1.2) * H
            c.moveTo(px, py)
            c.lineTo(px - H * 0.02, py + H * 0.08)
          }
          c.strokeStyle = 'rgba(220,230,255,0.25)'
          c.lineWidth = Math.max(1, u * 0.1)
          c.stroke()
        }
        c.restore()
        c.strokeStyle = 'rgba(255,255,255,0.5)'
        c.lineWidth = Math.max(1, u * 0.18)
        c.strokeRect(x + 0.5, y + 0.5, W - 1, H - 1)
        c.restore()
        // 角标
        const fs = Math.min(W, H * 1.6) * 0.045
        const lab = labels[i]
        const lw = measure(c, lab, { size: fs, weight: 800 }) + fs * 1.2
        fillRR(c, x + fs * 0.6, y + H - fs * 2.4, lw, fs * 1.7, 0, rgba(NAVY, 0.9 * kIn))
        fillRR(c, x + fs * 0.6, y + H - fs * 2.4, fs * 0.25, fs * 1.7, 0, rgba(acc, kIn))
        text(c, lab, x + fs * 1.2, y + H - fs * 1.55, { size: fs, weight: 800, color: '#FFFFFF', align: 'left', a: kIn })
        const lv = 0.5 + 0.5 * Math.sin(m.t * 4 + i)
        fillRR(c, x + W - fs * 4.6, y + fs * 0.7, fs * 3.9, fs * 1.5, fs * 0.2, rgba(acc, 0.92 * kIn))
        dot(c, x + W - fs * 3.9, y + fs * 1.45, fs * 0.25, rgba('#FFFFFF', (0.5 + 0.5 * lv) * kIn))
        text(c, 'LIVE', x + W - fs * 2.5, y + fs * 1.45, { size: fs * 0.85, weight: 900, fam: 'cond', color: '#FFFFFF', a: kIn })
      })
      // 信号往返
      const [ax, ay, aw, ah] = rects[0]
      const [bx, by2, bw, bh] = rects[1]
      const p1: [number, number] = m.P ? [ax + aw / 2, ay + ah] : [ax + aw, ay + ah / 2]
      const p2: [number, number] = m.P ? [bx + bw / 2, by2] : [bx, by2 + bh / 2]
      if (kIn >= 1) {
        const q = 0.5 - 0.5 * Math.cos(m.t * 2.2)
        const sx = lerp(p1[0], p2[0], q)
        const sy = lerp(p1[1], p2[1], q)
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, sx, sy, u * 3, acc, 0.8)
        c.restore()
        dot(c, sx, sy, u * 0.6, '#FFFFFF')
      }
      // 字幕 + 计时
      const kt = m.k(0.6, 0.5, E.out3)
      const ty = m.P ? rects[1][1] + rects[1][3] + u * 7 : rects[0][1] + rects[0][3] + u * 6
      const s = m.s('text')
      const fs = m.P ? u * 4.4 : u * 3.6
      const tw = Math.min(z.W, measure(c, s, { size: fs, weight: 900 }) + fs * 2)
      c.save()
      c.globalAlpha = m.A * kt
      fillRR(c, w / 2 - tw / 2, ty - fs * 1.05, tw, fs * 2.1, 0, lin(c, 0, ty - fs, 0, ty + fs, ['#FFFFFF', '#E3E8F0']))
      fillRR(c, w / 2 - tw / 2, ty - fs * 1.05, fs * 0.3, fs * 2.1, 0, acc)
      c.restore()
      text(c, s, w / 2 + fs * 0.15, ty, { size: fs, weight: 900, color: NAVY, a: kt, maxW: tw - fs * 1.2 })
      const sec = Math.floor(Math.max(0, m.T - 0.6))
      const timer = `连线 ${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`
      text(c, timer, w / 2, ty + fs * 1.75, { size: fs * 0.55, weight: 800, fam: 'num', color: GOLD, a: kt, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'nw-map-pin',
    name: '事发地图',
    cat: 'news',
    sec: 7,
    build: 2.6,
    note: '新闻事发地定位：一块深蓝色等高线风格地图面板（随机生成的海岸线陆地 + 经纬网格 + 几条道路细线），画面先缓缓推近，红色定位针从高处落下扎在事发点、弹一下，扎点处三圈雷达波纹持续扩散；一条折线引线从针头拉出到信息卡，卡上写地名、事件和经纬度（数字滚动定格），角落比例尺和指北针。事发地点、灾害位置、出行路线、外交地点说明用',
    params: [P.text('text', '地名', '浙江 · 舟山海域'), P.text('sub', '事件', '一货轮搁浅 船员全部获救'), P.text('geo', '经纬度', '30.0°N 122.2°E'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.8, h * 1.3)
      const H = m.P ? W * 1.05 : W * 0.56
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.42 : h * 0.48) - H / 2
      const zoom = 1 + 0.12 * m.k(0, 3, E.io2)
      const px = x0 + W * (m.P ? 0.56 : 0.46)
      const py = y0 + H * 0.5
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.5)', u * 2, u * 0.5)
      c.fillStyle = '#0B1E3A'
      c.fillRect(x0, y0, W, H)
      noShadow(c)
      c.save()
      c.beginPath()
      c.rect(x0, y0, W, H)
      c.clip()
      c.translate(px, py)
      c.scale(zoom, zoom)
      c.translate(-px, -py)
      // 网格
      c.beginPath()
      const g = W / 12
      for (let x = x0; x <= x0 + W; x += g) {
        c.moveTo(x, y0)
        c.lineTo(x, y0 + H)
      }
      for (let y = y0; y <= y0 + H; y += g) {
        c.moveTo(x0, y)
        c.lineTo(x0 + W, y)
      }
      c.strokeStyle = 'rgba(120,170,255,0.1)'
      c.lineWidth = 1
      c.stroke()
      // 陆地：左侧一块不规则海岸 + 几座小岛（噪声半径的闭合曲线）
      const blob = (bx: number, by: number, r: number, seed: number, n = 28): void => {
        c.beginPath()
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * TAU
          const rr = r * (0.75 + 0.25 * Math.sin(a * 3 + seed) + 0.15 * (hash(i % n, seed) - 0.5))
          const x = bx + Math.cos(a) * rr
          const y = by + Math.sin(a) * rr * 0.8
          if (i) c.lineTo(x, y)
          else c.moveTo(x, y)
        }
        c.closePath()
      }
      const lands: Array<[number, number, number, number]> = [
        [x0 + W * 0.12, y0 + H * 0.45, W * 0.38, 2],
        [x0 + W * 0.62, y0 + H * 0.38, W * 0.05, 5],
        [x0 + W * 0.72, y0 + H * 0.62, W * 0.035, 7],
        [x0 + W * 0.52, y0 + H * 0.7, W * 0.025, 9],
        [x0 + W * 0.85, y0 + H * 0.28, W * 0.03, 11]
      ]
      for (const [bx, by, r, sd] of lands) {
        blob(bx, by, r, sd)
        c.fillStyle = '#163A63'
        c.fill()
        c.strokeStyle = 'rgba(140,200,255,0.55)'
        c.lineWidth = Math.max(1, u * 0.15)
        c.stroke()
        // 等高线
        blob(bx, by, r * 0.7, sd)
        c.strokeStyle = 'rgba(140,200,255,0.18)'
        c.stroke()
      }
      // 道路
      c.beginPath()
      c.moveTo(x0, y0 + H * 0.3)
      c.bezierCurveTo(x0 + W * 0.15, y0 + H * 0.36, x0 + W * 0.25, y0 + H * 0.5, x0 + W * 0.36, y0 + H * 0.52)
      c.moveTo(x0 + W * 0.05, y0 + H * 0.85)
      c.bezierCurveTo(x0 + W * 0.18, y0 + H * 0.7, x0 + W * 0.3, y0 + H * 0.66, x0 + W * 0.38, y0 + H * 0.4)
      c.strokeStyle = 'rgba(255,210,120,0.35)'
      c.lineWidth = Math.max(1, u * 0.22)
      c.stroke()
      c.restore()
      c.strokeStyle = 'rgba(140,200,255,0.4)'
      c.lineWidth = Math.max(1, u * 0.15)
      c.strokeRect(x0 + 0.5, y0 + 0.5, W - 1, H - 1)
      c.restore()
      const fs = m.P ? u * 3.2 : u * 2.4
      // 比例尺 + 指北针
      const sbx = x0 + fs
      const sby = y0 + H - fs * 1.2
      line(c, sbx, sby, sbx + fs * 5, sby, rgba('#FFFFFF', 0.8 * kIn), Math.max(1.5, u * 0.2))
      line(c, sbx, sby - fs * 0.3, sbx, sby, rgba('#FFFFFF', 0.8 * kIn), Math.max(1.5, u * 0.2))
      line(c, sbx + fs * 5, sby - fs * 0.3, sbx + fs * 5, sby, rgba('#FFFFFF', 0.8 * kIn), Math.max(1.5, u * 0.2))
      text(c, '20 km', sbx + fs * 2.5, sby - fs * 0.6, { size: fs * 0.7, weight: 700, fam: 'num', color: '#FFFFFF', a: kIn })
      const nx = x0 + W - fs * 1.6
      const ny = y0 + fs * 2
      c.beginPath()
      c.moveTo(nx, ny - fs)
      c.lineTo(nx + fs * 0.4, ny + fs * 0.4)
      c.lineTo(nx, ny + fs * 0.15)
      c.lineTo(nx - fs * 0.4, ny + fs * 0.4)
      c.closePath()
      c.fillStyle = rgba('#FFFFFF', 0.85 * kIn)
      c.fill()
      text(c, 'N', nx, ny - fs * 1.5, { size: fs * 0.75, weight: 900, color: '#FFFFFF', a: kIn })
      // 波纹
      const kd = m.k(0.7, 0.55, E.in3)
      const land = m.T >= 1.25
      if (land) {
        for (let i = 0; i < 3; i++) {
          const p = fract((m.T - 1.25) * 0.6 + i / 3)
          c.save()
          c.translate(px, py)
          c.scale(1, 0.55)
          c.strokeStyle = rgba(acc, (1 - p) * 0.9)
          c.lineWidth = Math.max(1.5, u * 0.3) / 0.55
          c.beginPath()
          c.arc(0, 0, W * 0.02 + p * W * 0.14, 0, TAU)
          c.stroke()
          c.restore()
        }
      }
      // 定位针
      if (kd > 0) {
        const bounce = land ? Math.sin(clamp((m.T - 1.25) / 0.3) * Math.PI) * 0.12 : 0
        const pr = W * 0.032
        const tipY = lerp(py - H * 0.6, py, kd)
        const sy = 1 - bounce
        c.save()
        c.translate(px, tipY)
        c.scale(1 + bounce * 0.5, sy)
        shadow(c, 'rgba(0,0,0,0.5)', pr, pr * 0.3)
        c.beginPath()
        c.moveTo(0, 0)
        c.bezierCurveTo(-pr * 0.2, -pr * 0.8, -pr, -pr * 1.4, -pr, -pr * 2.1)
        c.arc(0, -pr * 2.1, pr, Math.PI, 0)
        c.bezierCurveTo(pr, -pr * 1.4, pr * 0.2, -pr * 0.8, 0, 0)
        c.closePath()
        c.fillStyle = lin(c, -pr, 0, pr, 0, [shade(acc, 0.2), shade(acc, -0.25)])
        c.fill()
        noShadow(c)
        dot(c, 0, -pr * 2.1, pr * 0.4, '#FFFFFF')
        c.restore()
      }
      // 引线 + 信息卡
      const kc = m.k(1.5, 0.6, E.out3)
      if (kc > 0) {
        const pr = W * 0.032
        const ax = px + pr * 0.8
        const ay = py - pr * 2.6
        const cw = m.P ? W * 0.62 : W * 0.4
        const chh = fs * 6
        const cxr = m.P ? x0 + W - cw - fs * 0.5 : Math.min(x0 + W - cw - fs, px + W * 0.12)
        const cyr = m.P ? y0 + H + fs * 1.2 : y0 + fs * 1.4
        const ex = cxr
        const ey = m.P ? cyr + chh * 0.3 : cyr + chh * 0.5
        const mx = lerp(ax, ex, 0.4)
        const kl = clamp(kc * 2)
        c.save()
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = Math.max(1.5, u * 0.22)
        c.beginPath()
        c.moveTo(ax, ay)
        const k1 = clamp(kl * 2)
        c.lineTo(lerp(ax, mx, k1), lerp(ay, ey, k1))
        if (kl > 0.5) c.lineTo(lerp(mx, ex, (kl - 0.5) * 2), ey)
        c.stroke()
        c.restore()
        const kk = clamp(kc * 2 - 1)
        if (kk > 0) {
          c.save()
          c.globalAlpha = m.A * kk
          shadow(c, 'rgba(0,0,0,0.4)', u * 1.5, u * 0.4)
          fillRR(c, cxr, cyr, cw, chh, 0, 'rgba(255,255,255,0.96)')
          noShadow(c)
          fillRR(c, cxr, cyr, fs * 0.3, chh, 0, acc)
          c.restore()
          const tx = cxr + fs * 1
          text(c, m.s('text'), tx, cyr + fs * 1.5, { size: fs * 1.25, weight: 900, color: NAVY, align: 'left', a: kk, maxW: cw - fs * 1.6 })
          text(c, m.s('sub'), tx, cyr + fs * 3.2, { size: fs * 0.9, weight: 700, color: '#333A46', align: 'left', a: kk, maxW: cw - fs * 1.6 })
          // 经纬度滚动定格
          const geo = m.s('geo')
          const kg = m.k(2, 0.8, E.out3)
          const shown = geo.replace(/\d/g, (d, i: number) => (kg >= 1 ? d : String(Math.floor(hash(i, Math.floor(m.T * 20)) * 10))))
          text(c, shown, tx, cyr + fs * 4.75, { size: fs * 0.82, weight: 800, fam: 'mono', color: acc, align: 'left', a: kk })
        }
      }
    }
  }),

  motion({
    id: 'nw-data-flash',
    name: '数据快报',
    cat: 'news',
    sec: 7,
    build: 2.4,
    note: '新闻数据快报卡：一块藏青色斜切大卡片从右侧切入，左上角红色小标签「数据」，中间超大号数字从 0 滚到目标值（带千分位和单位，结尾放大回弹一下），数字旁一个上涨 / 下降箭头和同比变化胶囊（涨红跌绿，按国内习惯），下面一条迷你走势线一笔画出、终点发光，底部注明数据来源和统计时间。经济数据、民生统计、官方公布数字解读用',
    params: [P.text('text', '指标', '前三季度 GDP 同比增长'), P.text('val', '数值', '5.2'), P.text('unit', '单位', '%'), P.text('chg', '变化（+/- 开头）', '+0.3 个百分点'), P.text('sub', '来源', '来源：国家统计局 · 2026.10'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.6, E.out4)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.56, u * 100)
      const fs = m.P ? u * 3.4 : u * 2.8
      const H = fs * 17
      const sk = fs * 2
      const x0 = w / 2 - W / 2 + (1 - kIn) * w * 0.6
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2
      c.save()
      c.globalAlpha = m.A * clamp(kIn * 1.5)
      shadow(c, 'rgba(0,0,0,0.5)', u * 2.5, u * 0.6)
      slab(c, x0, y0, W - sk, H, sk, lin(c, x0, y0, x0 + W, y0 + H, ['#15428A', NAVY, '#081B3D']))
      noShadow(c)
      // 背景斜纹
      c.save()
      c.beginPath()
      c.moveTo(x0 + sk, y0)
      c.lineTo(x0 + W, y0)
      c.lineTo(x0 + W - sk, y0 + H)
      c.lineTo(x0, y0 + H)
      c.closePath()
      c.clip()
      c.beginPath()
      for (let i = -6; i < 20; i++) {
        const sx = x0 + i * fs * 2.4
        c.moveTo(sx, y0 + H)
        c.lineTo(sx + H * 0.4, y0)
      }
      c.strokeStyle = 'rgba(255,255,255,0.04)'
      c.lineWidth = fs * 0.6
      c.stroke()
      c.restore()
      c.restore()
      const lx = x0 + sk + fs * 0.8
      // 标签 + 指标
      const kt = m.k(0.4, 0.4, E.out3)
      slab(c, lx, y0 + fs * 1.2, fs * 3.6, fs * 1.6, fs * 0.5, rgba(acc, kt))
      text(c, '数据', lx + fs * 2.05, y0 + fs * 2, { size: fs * 0.9, weight: 900, color: '#FFFFFF', a: kt })
      text(c, m.s('text'), lx + fs * 4.6, y0 + fs * 2, { size: fs * 1.05, weight: 800, color: '#FFFFFF', align: 'left', a: kt, maxW: W - sk - fs * 7 })
      // 大数字
      const raw = m.s('val')
      const tgt = parseFloat(raw.replace(/[^\d.\-]/g, '')) || 0
      const dec = (raw.split('.')[1] ?? '').replace(/\D/g, '').length
      const kn = m.k(0.5, 1.4, E.out3)
      const v = tgt * kn
      const str = v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
      const pop = 1 + Math.sin(clamp((m.T - 1.9) / 0.3) * Math.PI) * 0.06
      const ns = fs * 5.4 * pop
      const ny = y0 + fs * 7
      const nw = text(c, str, lx, ny, { size: ns, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', a: kt, shadow: 'rgba(0,0,0,0.3)', blur: fs })
      const uw = text(c, m.s('unit'), lx + nw + fs * 0.3, ny + ns * 0.18, { size: ns * 0.42, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', a: kt })
      // 涨跌
      const chg = m.s('chg')
      const up = !chg.trim().startsWith('-') && !chg.trim().startsWith('−')
      const ccol = up ? '#FF3B3B' : '#22C55E'
      const kc = m.k(1.9, 0.4, E.outBack)
      if (kc > 0) {
        const ax = lx + nw + uw + fs * 1.4
        const ay = ny - ns * 0.12
        c.save()
        c.translate(ax, ay)
        c.scale(kc, kc)
        c.beginPath()
        const s = fs * 1.1
        if (up) {
          c.moveTo(0, -s)
          c.lineTo(s * 0.8, 0)
          c.lineTo(s * 0.3, 0)
          c.lineTo(s * 0.3, s * 0.9)
          c.lineTo(-s * 0.3, s * 0.9)
          c.lineTo(-s * 0.3, 0)
          c.lineTo(-s * 0.8, 0)
        } else {
          c.moveTo(0, s)
          c.lineTo(s * 0.8, 0)
          c.lineTo(s * 0.3, 0)
          c.lineTo(s * 0.3, -s * 0.9)
          c.lineTo(-s * 0.3, -s * 0.9)
          c.lineTo(-s * 0.3, 0)
          c.lineTo(-s * 0.8, 0)
        }
        c.closePath()
        c.fillStyle = ccol
        c.fill()
        c.restore()
        const pw = measure(c, chg, { size: fs * 0.85, weight: 800 }) + fs * 1.4
        const pxx = Math.min(ax - fs * 0.8, x0 + W - sk - pw - fs * 0.5)
        fillRR(c, pxx, ny + ns * 0.42, pw, fs * 1.5, fs * 0.75, rgba(ccol, 0.9 * clamp(kc)))
        text(c, chg, pxx + pw / 2, ny + ns * 0.42 + fs * 0.75, { size: fs * 0.85, weight: 800, color: '#FFFFFF', a: clamp(kc) })
      }
      // 迷你走势
      const gx = lx
      const gy = y0 + fs * 11.2
      const gw = W - sk - fs * 2.4
      const gh = fs * 2.6
      const N = 12
      const kg = m.k(1.2, 1.2, E.io2)
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= N; i++) {
        const t = i / N
        const val = (up ? t : 1 - t) * 0.6 + 0.2 + Math.sin(i * 1.7) * 0.08 + (hash(i, 3) - 0.5) * 0.08
        pts.push([gx + gw * t, gy + gh * (1 - clamp(val))])
      }
      const upto = kg * N
      c.save()
      c.beginPath()
      for (let i = 0; i <= Math.floor(upto); i++) (i ? c.lineTo : c.moveTo).call(c, pts[i][0], pts[i][1])
      let tip = pts[Math.floor(upto)]
      if (upto < N && upto > 0) {
        const i = Math.floor(upto)
        const f = upto - i
        tip = [lerp(pts[i][0], pts[i + 1][0], f), lerp(pts[i][1], pts[i + 1][1], f)]
        c.lineTo(tip[0], tip[1])
      }
      c.strokeStyle = rgba('#FFFFFF', 0.9)
      c.lineWidth = Math.max(1.5, fs * 0.14)
      c.lineJoin = 'round'
      if (kg > 0) c.stroke()
      c.restore()
      line(c, gx, gy + gh, gx + gw, gy + gh, 'rgba(255,255,255,0.15)', 1)
      if (kg > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, tip[0], tip[1], fs * 1.2, ccol, 0.7)
        c.restore()
        dot(c, tip[0], tip[1], fs * 0.22, '#FFFFFF')
      }
      text(c, m.s('sub'), lx, y0 + H - fs * 1.3, { size: fs * 0.72, weight: 600, color: 'rgba(255,255,255,0.6)', align: 'left', a: kt, maxW: W - sk - fs * 2 })
    }
  }),

  motion({
    id: 'nw-quote-card',
    name: '发言引述',
    cat: 'news',
    sec: 8,
    build: 3,
    note: '新闻引语卡：左边一个圆形人像位（可上传头像，没有则显示首字 + 渐变底），外圈一道红色进度弧绕一圈；右边一对超大红色引号先「啪」地落下，引语按行逐字浮现（重点词用强调色底线标出），下方细线后写发言人姓名、身份和场合。领导讲话、专家观点、当事人原话、名人语录用',
    params: [P.text('text', '引语', '人工智能不会取代人，但会用人工智能的人会取代不会用的人。'), P.text('hl', '重点词', '会用人工智能'), P.text('name', '发言人', '王教授'), P.text('sub', '身份 / 场合', '清华大学 · 2026 世界人工智能大会'), P.image('img', '头像'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.76, u * 140)
      const fs = m.P ? u * 4.2 : u * 3.6
      const R = m.P ? fs * 3 : fs * 3.6
      const qx = m.P ? w / 2 - W / 2 + fs : w / 2 - W / 2 + R * 2 + fs * 2.5
      const tW = m.P ? W - fs * 2 : W - (qx - (w / 2 - W / 2)) - fs
      // 按宽度断行
      const s = m.s('text')
      const lines: string[] = []
      let cur = ''
      for (const ch of Array.from(s)) {
        if (cur && measure(c, cur + ch, { size: fs, weight: 800 }) > tW) {
          lines.push(cur)
          cur = ch
        } else cur += ch
      }
      if (cur) lines.push(cur)
      lines.length = Math.min(lines.length, 5)
      const lh = fs * 1.55
      const blockH = fs * 2.2 + lines.length * lh + fs * 3.4
      const H = m.P ? R * 2 + fs * 1.5 + blockH + fs * 1.6 : Math.max(R * 2 + fs * 2, blockH + fs * 2)
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, u * 1.5, { a: 0.9, tint: '#0B111C' })
      c.restore()
      // 人像
      const pcx = m.P ? w / 2 : x0 + fs * 1.4 + R
      const pcy = m.P ? y0 + fs + R : y0 + H / 2
      const kp = m.k(0.2, 0.6, E.outBack)
      c.save()
      c.translate(pcx, pcy)
      c.scale(kp, kp)
      const img = m.s('img').trim()
      c.save()
      c.beginPath()
      c.arc(0, 0, R * 0.88, 0, TAU)
      c.clip()
      if (img) photo(c, img, -R * 0.88, -R * 0.88, R * 1.76, R * 1.76, R * 0.88, 215)
      else {
        c.fillStyle = lin(c, -R, -R, R, R, ['#2A4A86', NAVY])
        c.fillRect(-R, -R, R * 2, R * 2)
        text(c, Array.from(m.s('name'))[0] ?? '', 0, R * 0.04, { size: R * 0.8, weight: 900, color: '#FFFFFF' })
      }
      c.restore()
      c.restore()
      const ka = m.k(0.4, 1.2, E.io3)
      c.save()
      c.strokeStyle = 'rgba(255,255,255,0.15)'
      c.lineWidth = Math.max(2, R * 0.06)
      c.beginPath()
      c.arc(pcx, pcy, R, 0, TAU)
      c.stroke()
      c.strokeStyle = acc
      c.lineCap = 'round'
      c.beginPath()
      if (ka > 0) c.arc(pcx, pcy, R, -Math.PI / 2, -Math.PI / 2 + TAU * ka)
      c.stroke()
      c.restore()
      // 引号
      const ty0 = m.P ? pcy + R + fs * 0.6 : y0 + (H - blockH) / 2
      const kq = m.k(0.5, 0.35, E.outBack)
      if (kq > 0) {
        c.save()
        c.translate(qx + fs * 0.9, ty0 + fs * 0.9)
        c.scale(kq, kq)
        text(c, '“', 0, fs * 0.9, { size: fs * 4, weight: 900, fam: 'serif', color: acc })
        c.restore()
      }
      // 引语逐字
      const hl = m.s('hl')
      const all = lines.join('')
      const hs = hl ? all.indexOf(hl) : -1
      const t0 = 0.8
      const cps = Math.max(12, all.length / 2)
      let idx = 0
      lines.forEach((ln, li) => {
        const y = ty0 + fs * 2.6 + li * lh
        let x = qx
        for (const ch of Array.from(ln)) {
          const a = clamp((m.T - t0 - idx / cps) / 0.25)
          const cw = measure(c, ch, { size: fs, weight: 800 })
          const inHl = hs >= 0 && idx >= hs && idx < hs + hl.length
          if (inHl && a > 0) fillRR(c, x, y + fs * 0.35, cw + 0.5, fs * 0.28, 0, rgba(acc, 0.85 * a))
          if (a > 0) text(c, ch, x, y - (1 - a) * fs * 0.3, { size: fs, weight: 800, color: inHl ? '#FFFFFF' : '#E8ECF2', align: 'left', a })
          x += cw
          idx++
        }
      })
      // 署名
      const kn = m.k(t0 + all.length / cps + 0.2, 0.5, E.out3)
      const ny = ty0 + fs * 2.6 + lines.length * lh + fs * 0.5
      line(c, qx, ny, qx + fs * 3 * kn, ny, acc, Math.max(2, u * 0.3))
      text(c, `—— ${m.s('name')}`, qx, ny + fs * 1.1, { size: fs * 0.95, weight: 900, color: '#FFFFFF', align: 'left', a: kn })
      text(c, m.s('sub'), qx, ny + fs * 2.3, { size: fs * 0.7, weight: 600, color: 'rgba(255,255,255,0.6)', align: 'left', a: kn, maxW: tW })
    }
  }),

  motion({
    id: 'nw-red-notice',
    name: '官方通报',
    cat: 'news',
    sec: 8,
    build: 3.2,
    note: '红头文件式官方通报：一张白纸公文从下方滑上来（轻微纸张阴影），顶部大号红色宋体发文机关 + 一道红色粗细双线，下面文号、标题「情况通报」、正文几行逐行显现（正文用灰线占位，首行是可编辑的摘要），右下角写落款单位和日期；最后一枚红色圆形公章（外圈环形文字 + 中间五角星 + 印泥颗粒感）从上方「盖」下来，落下瞬间纸面一震。官方通报、警情通报、政策文件、处理结果公布用',
    params: [P.text('text', '发文机关', '某某市市场监督管理局'), P.text('title', '标题', '关于某餐饮店食品安全问题的情况通报'), P.text('sub', '摘要', '经调查，涉事门店已被立案查处并责令停业整改。'), P.text('date', '日期', '2026年10月3日'), P.accent('#D3121B')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#D3121B')
      const kIn = m.k(0, 0.7, E.out3)
      if (kIn <= 0) return
      const PW = m.P ? w * 0.84 : h * 0.66
      const PH = PW * 1.3
      const tStamp = 2.4
      const [shx, shy] = m.T > tStamp && m.T < tStamp + 0.25 ? [0, Math.sin((m.T - tStamp) * 60) * u * 0.4 * (1 - (m.T - tStamp) / 0.25)] : [0, 0]
      const x0 = w / 2 - PW / 2 + shx
      const y0 = (m.P ? h * 0.46 : h * 0.5) - PH / 2 + (1 - kIn) * h * 0.5 + shy
      shadow(c, 'rgba(0,0,0,0.45)', PW * 0.05, PW * 0.015)
      c.fillStyle = '#FBFAF6'
      c.fillRect(x0, y0, PW, PH)
      noShadow(c)
      const pad = PW * 0.09
      const org = m.s('text')
      const os0 = PW * 0.075
      const os = Math.min(os0, (os0 * (PW - pad * 2)) / Math.max(1, measure(c, org, { size: os0, weight: 900, fam: 'serif', ls: os0 * 0.05 })))
      text(c, org, x0 + PW / 2, y0 + pad + os * 0.6, { size: os, weight: 900, fam: 'serif', color: acc, ls: os * 0.05 })
      const ly = y0 + pad + os * 1.5
      line(c, x0 + pad * 0.6, ly, x0 + PW - pad * 0.6, ly, acc, Math.max(2, PW * 0.007))
      line(c, x0 + pad * 0.6, ly + PW * 0.012, x0 + PW - pad * 0.6, ly + PW * 0.012, acc, Math.max(1, PW * 0.002))
      const fs = PW * 0.03
      text(c, '〔2026〕第 47 号', x0 + PW / 2, ly + PW * 0.05, { size: fs * 0.9, weight: 600, fam: 'serif', color: '#333' })
      const tt = m.s('title')
      const ts0 = PW * 0.05
      const ts = Math.min(ts0, (ts0 * (PW - pad * 2)) / Math.max(1, measure(c, tt, { size: ts0, weight: 900 })))
      const kt = m.k(0.7, 0.4)
      text(c, tt, x0 + PW / 2, ly + PW * 0.12, { size: ts, weight: 900, color: '#111', a: kt })
      // 正文：首行写摘要，其余灰线
      const by = ly + PW * 0.2
      const rh = fs * 2
      const sub = m.s('sub')
      const subLines: string[] = []
      let cur = '　　'
      for (const ch of Array.from(sub)) {
        if (measure(c, cur + ch, { size: fs * 1.05, weight: 600, fam: 'serif' }) > PW - pad * 2) {
          subLines.push(cur)
          cur = ch
        } else cur += ch
      }
      if (cur.trim()) subLines.push(cur)
      subLines.length = Math.min(subLines.length, 3)
      const nRows = 9
      for (let i = 0; i < nRows; i++) {
        const kr = m.k(0.9 + i * 0.12, 0.3)
        if (kr <= 0) continue
        const y = by + i * rh
        if (i < subLines.length) text(c, subLines[i], x0 + pad, y, { size: fs * 1.05, weight: 600, fam: 'serif', color: '#222', align: 'left', a: kr })
        else {
          const lw = (PW - pad * 2) * (i === nRows - 1 ? 0.55 : 0.94 + hash(i, 3) * 0.06) * kr
          fillRR(c, x0 + pad + (i === subLines.length ? fs * 2 : 0), y - fs * 0.22, lw - (i === subLines.length ? fs * 2 : 0), fs * 0.44, fs * 0.22, 'rgba(60,60,60,0.22)')
        }
      }
      // 落款
      const ky = by + nRows * rh + fs * 1.5
      const kk = m.k(2, 0.4)
      const rx = x0 + PW - pad
      text(c, org, rx, ky, { size: fs * 1.05, weight: 700, fam: 'serif', color: '#222', align: 'right', a: kk, maxW: PW * 0.6 })
      text(c, m.s('date'), rx, ky + fs * 1.8, { size: fs * 1.05, weight: 700, fam: 'serif', color: '#222', align: 'right', a: kk })
      // 公章
      const ks = m.k(tStamp - 0.25, 0.25, E.in3)
      if (ks > 0) {
        const SR = PW * 0.15
        const scx = rx - PW * 0.14
        const scy = ky + fs * 0.6
        const sc = lerp(1.8, 1, ks)
        c.save()
        c.translate(scx, scy)
        c.rotate(-0.18)
        c.scale(sc, sc)
        c.globalAlpha = m.A * ks * 0.9
        c.strokeStyle = acc
        c.lineWidth = SR * 0.07
        c.beginPath()
        c.arc(0, 0, SR, 0, TAU)
        c.stroke()
        // 环形文字
        const chars = Array.from(org)
        const span = Math.PI * 1.35
        const fsz = Math.min(SR * 0.26, (span * SR * 0.72) / Math.max(1, chars.length))
        chars.forEach((ch, i) => {
          const a = -Math.PI / 2 - span / 2 + (span * (i + 0.5)) / chars.length
          c.save()
          c.rotate(a + Math.PI / 2)
          text(c, ch, 0, -SR * 0.72, { size: fsz, weight: 900, fam: 'serif', color: acc })
          c.restore()
        })
        // 五角星
        c.beginPath()
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5
          const r = i % 2 ? SR * 0.12 : SR * 0.3
          if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
          else c.moveTo(Math.cos(a) * r, Math.sin(a) * r)
        }
        c.closePath()
        c.fillStyle = acc
        c.fill()
        text(c, '专用章', 0, SR * 0.55, { size: SR * 0.2, weight: 900, fam: 'serif', color: acc })
        c.restore()
        // 印泥颗粒：在章面上打一些纸色小点，做出不均匀的盖印感
        if (ks >= 1) {
          c.save()
          c.translate(scx, scy)
          c.beginPath()
          for (let i = 0; i < 70; i++) {
            const a = hash(i, 1) * TAU
            const r = Math.sqrt(hash(i, 2)) * SR * 1.05
            const pr = SR * (0.012 + hash(i, 3) * 0.025)
            c.moveTo(Math.cos(a) * r + pr, Math.sin(a) * r)
            c.arc(Math.cos(a) * r, Math.sin(a) * r, pr, 0, TAU)
          }
          c.fillStyle = 'rgba(251,250,246,0.75)'
          c.fill()
          c.restore()
        }
      }
    }
  })
]

/** 天气图标：sun / cloud / rain / snow / storm，t 驱动小动画 */
function wxIcon(c: C, kind: string, x: number, y: number, s: number, t: number): void {
  const sun = (sx: number, sy: number, r: number): void => {
    c.save()
    c.translate(sx, sy)
    c.rotate(t * 0.4)
    c.strokeStyle = '#FFC93C'
    c.lineWidth = r * 0.18
    c.lineCap = 'round'
    c.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU
      c.moveTo(Math.cos(a) * r * 1.35, Math.sin(a) * r * 1.35)
      c.lineTo(Math.cos(a) * r * 1.75, Math.sin(a) * r * 1.75)
    }
    c.stroke()
    c.restore()
    dot(c, sx, sy, r, lin(c, sx, sy - r, sx, sy + r, ['#FFE27A', '#FFAA00']))
  }
  const cloud = (cx: number, cy: number, r: number, col: string): void => {
    c.beginPath()
    c.arc(cx - r * 0.7, cy + r * 0.15, r * 0.55, 0, TAU)
    c.arc(cx, cy - r * 0.15, r * 0.75, 0, TAU)
    c.arc(cx + r * 0.75, cy + r * 0.15, r * 0.5, 0, TAU)
    c.rect(cx - r * 0.7, cy + r * 0.15, r * 1.45, r * 0.55)
    c.fillStyle = col
    c.fill()
  }
  if (kind === 'sun') sun(x, y, s * 0.42)
  else if (kind === 'cloud') {
    sun(x + s * 0.2, y - s * 0.18, s * 0.28)
    cloud(x - s * 0.05 + Math.sin(t * 0.8) * s * 0.04, y + s * 0.08, s * 0.4, '#EEF3FA')
  } else {
    cloud(x, y - s * 0.12, s * 0.42, kind === 'storm' ? '#8E9BB0' : '#C9D3E2')
    c.save()
    if (kind === 'rain' || kind === 'storm') {
      c.strokeStyle = '#5DB4FF'
      c.lineWidth = s * 0.06
      c.lineCap = 'round'
      c.beginPath()
      for (let i = 0; i < 4; i++) {
        const p = fract(t * 1.4 + i * 0.27)
        const dx = x - s * 0.3 + i * s * 0.2
        const dy = y + s * 0.2 + p * s * 0.35
        c.moveTo(dx, dy)
        c.lineTo(dx - s * 0.05, dy + s * 0.12)
      }
      c.stroke()
    }
    if (kind === 'snow') {
      c.beginPath()
      for (let i = 0; i < 4; i++) {
        const p = fract(t * 0.6 + i * 0.27)
        const dx = x - s * 0.3 + i * s * 0.2 + Math.sin(t * 2 + i) * s * 0.03
        const dy = y + s * 0.22 + p * s * 0.32
        c.moveTo(dx + s * 0.045, dy)
        c.arc(dx, dy, s * 0.045, 0, TAU)
      }
      c.fillStyle = '#FFFFFF'
      c.fill()
    }
    if (kind === 'storm' && fract(t * 0.7) < 0.12) {
      c.beginPath()
      c.moveTo(x + s * 0.05, y + s * 0.08)
      c.lineTo(x - s * 0.1, y + s * 0.32)
      c.lineTo(x + s * 0.02, y + s * 0.32)
      c.lineTo(x - s * 0.08, y + s * 0.55)
      c.lineTo(x + s * 0.16, y + s * 0.26)
      c.lineTo(x + s * 0.04, y + s * 0.26)
      c.closePath()
      c.fillStyle = '#FFE14D'
      c.fill()
    }
    c.restore()
  }
}

const WX: Record<string, string> = { 晴: 'sun', 多云: 'cloud', 阴: 'overcast', 雨: 'rain', 小雨: 'rain', 中雨: 'rain', 大雨: 'rain', 雷雨: 'storm', 雷阵雨: 'storm', 雪: 'snow', 小雪: 'snow', 大雪: 'snow' }

const NEWS_B: MotionAssetDef[] = [
  motion({
    id: 'nw-weather',
    name: '天气预报',
    cat: 'news',
    sec: 8,
    build: 2.6,
    note: '电视天气预报卡：一块蓝色渐变玻璃面板，左侧城市名 + 今天日期，大号动态天气图标（太阳光芒在转、云在飘、雨滴往下落、雷雨会闪电）和超大温度数字滚到当前值，旁边写天气、风力、湿度、空气质量胶囊；下面一排未来 5 天的小卡依次翻上来（星期、图标、最高/最低温），并有一条连接最高温的折线温度曲线一笔画出。天气播报、出行提醒、节气 / 季节话题用',
    params: [
      P.text('text', '城市', '杭州'),
      P.text('sub', '日期', '10月3日 星期六'),
      P.text('now', '当前（天气:温度）', '多云:24'),
      P.text('info', '风力 · 湿度', '东北风 3 级 · 湿度 68%'),
      P.text('aqi', '空气质量', '优 32'),
      P.text('data', '未来 5 天（星期:天气:高/低）', '周日:晴:27/18；周一:多云:25/17；周二:小雨:21/16；周三:雷雨:22/17；周四:晴:26/16'),
      P.accent('#3B82F6')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#3B82F6')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.66, u * 120)
      const fs = m.P ? u * 3.2 : u * 2.6
      const H = fs * 23
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2 + (1 - kIn) * u * 4
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.45)', u * 2.5, u * 0.6)
      fillRR(c, x0, y0, W, H, fs * 1.4, lin(c, x0, y0, x0 + W * 0.3, y0 + H, [shade(acc, 0.15), shade(acc, -0.35), '#0B1E45']))
      noShadow(c)
      fillRR(c, x0, y0, W, H * 0.5, fs * 1.4, lin(c, 0, y0, 0, y0 + H * 0.5, ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)']))
      strokeRR(c, x0 + 0.5, y0 + 0.5, W - 1, H - 1, fs * 1.4, 'rgba(255,255,255,0.25)', 1)
      c.restore()
      const pad = fs * 1.4
      text(c, m.s('text'), x0 + pad, y0 + pad + fs * 0.6, { size: fs * 1.6, weight: 900, color: '#FFFFFF', align: 'left', a: kIn })
      text(c, m.s('sub'), x0 + pad, y0 + pad + fs * 2.2, { size: fs * 0.85, weight: 600, color: 'rgba(255,255,255,0.75)', align: 'left', a: kIn })
      const [nowW, nowT] = kv(m.s('now'))
      const kind = WX[nowW] ?? 'cloud'
      // 大图标 + 温度
      const ki = m.k(0.3, 0.6, E.outBack)
      const icx = x0 + pad + fs * 3.4
      const icy = y0 + fs * 8.4
      if (ki > 0) {
        c.save()
        c.translate(icx, icy)
        c.scale(ki, ki)
        wxIcon(c, kind, 0, 0, fs * 5, m.t)
        c.restore()
      }
      const tv = parseFloat(nowT) || 0
      const kt = m.k(0.4, 1, E.out3)
      const tx = x0 + pad + fs * 7.2
      const tw = text(c, String(Math.round(tv * kt)), tx, icy, { size: fs * 5.2, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left', a: kIn })
      text(c, '°', tx + tw + fs * 0.1, icy - fs * 1.6, { size: fs * 2.6, weight: 700, fam: 'num', color: '#FFFFFF', align: 'left', a: kIn })
      const rx = x0 + W - pad
      text(c, nowW, rx, icy - fs * 1.7, { size: fs * 1.4, weight: 900, color: '#FFFFFF', align: 'right', a: kIn })
      text(c, m.s('info'), rx, icy - fs * 0.1, { size: fs * 0.8, weight: 600, color: 'rgba(255,255,255,0.8)', align: 'right', a: kIn, maxW: W * 0.4 })
      const aqi = m.s('aqi')
      const aw = measure(c, `空气 ${aqi}`, { size: fs * 0.8, weight: 800 }) + fs * 1.4
      fillRR(c, rx - aw, icy + fs * 0.9, aw, fs * 1.5, fs * 0.75, rgba('#22C55E', 0.9 * kIn))
      text(c, `空气 ${aqi}`, rx - aw / 2, icy + fs * 1.65, { size: fs * 0.8, weight: 800, color: '#FFFFFF', a: kIn })
      // 5 日预报
      const days = items(m.s('data'), 5).map((s) => {
        const [d, rest] = kv(s)
        const [wx, t] = kv(rest)
        const [hi, lo] = t.split(/[/／]/).map((x) => parseFloat(x) || 0)
        return { d, wx, hi, lo: lo ?? hi }
      })
      const n = Math.max(1, days.length)
      const fy = y0 + fs * 12.6
      const cw = (W - pad * 2) / n
      const ch = fs * 9.2
      line(c, x0 + pad, fy - fs * 0.6, x0 + W - pad, fy - fs * 0.6, 'rgba(255,255,255,0.15)', 1)
      const his = days.map((d) => d.hi)
      const lo0 = Math.min(...days.map((d) => d.lo))
      const hi0 = Math.max(...his)
      const curveY = (v: number): number => fy + fs * 7.1 - ((v - lo0) / Math.max(1, hi0 - lo0)) * fs * 1.9
      days.forEach((d, i) => {
        const kd = m.k(0.9 + i * 0.15, 0.5, E.out3)
        if (kd <= 0) return
        const cx = x0 + pad + cw * (i + 0.5)
        c.save()
        c.globalAlpha = m.A * kd
        c.translate(cx, fy + ch / 2)
        c.scale(1, Math.max(0.05, kd))
        c.translate(-cx, -(fy + ch / 2))
        fillRR(c, cx - cw * 0.44, fy, cw * 0.88, ch, fs * 0.8, 'rgba(255,255,255,0.07)')
        text(c, d.d, cx, fy + fs * 1.1, { size: fs * 0.85, weight: 800, color: '#FFFFFF' })
        wxIcon(c, WX[d.wx] ?? 'cloud', cx, fy + fs * 3, fs * 1.9, m.t + i)
        text(c, `${d.lo}°`, cx, fy + ch - fs * 0.8, { size: fs * 0.85, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.7)' })
        c.restore()
      })
      // 最高温曲线
      const kc = m.k(1.8, 1, E.io2)
      if (kc > 0 && n > 1) {
        const pts = days.map((d, i): [number, number] => [x0 + pad + cw * (i + 0.5), curveY(d.hi)])
        const L = (n - 1) * kc
        c.save()
        c.strokeStyle = '#FFC93C'
        c.lineWidth = Math.max(1.5, fs * 0.14)
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(pts[0][0], pts[0][1])
        for (let i = 1; i <= Math.ceil(L); i++) {
          const f = Math.min(1, L - (i - 1))
          c.lineTo(lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f))
        }
        c.stroke()
        c.restore()
        pts.forEach(([px, py], i) => {
          if (i > L + 0.01) return
          dot(c, px, py, fs * 0.22, '#FFC93C')
          text(c, `${days[i].hi}°`, px, py - fs * 0.75, { size: fs * 0.85, weight: 800, fam: 'num', color: '#FFFFFF' })
        })
      }
    }
  }),

  motion({
    id: 'nw-stock-board',
    name: '股市行情',
    cat: 'news',
    sec: 8,
    build: 2.8,
    note: '财经新闻行情板：深色面板顶部三大指数并排（指数名、点位数字滚动、涨跌幅胶囊，按国内习惯涨红跌绿），下面一张分时 / K 线组合图——蜡烛一根根从左往右长出来（实体 + 影线、红涨绿跌），上面叠一条均线，底部成交量柱同步升起，最新价格用一条虚线横贯并在右侧挂价格标签跳动；右上角「收盘」或「实时」状态灯。股市收盘、财经快讯、基金 / 理财话题用',
    params: [
      P.text('data', '指数（名称:点位:涨跌%）', '上证指数:3486.52:+1.24；深证成指:11208.37:+1.87；创业板指:2356.10:-0.42'),
      P.text('text', '标题', 'A 股午盘'),
      P.text('sub', '状态', '实时'),
      P.num('trend', '走势（-1 跌 ~ 1 涨）', 0.6, -1, 1, 0.1),
      P.accent('#F5C542')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#F5C542')
      const UP = '#F23645'
      const DN = '#14B86B'
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.74, u * 140)
      const fs = m.P ? u * 2.9 : u * 2.4
      const idx = items(m.s('data'), 3).map((s) => {
        const [nm, rest] = kv(s)
        const [v, p] = kv(rest)
        return { nm, v: parseFloat(v) || 0, raw: v, p: parseFloat(p) || 0, praw: p }
      })
      const headH = fs * 6.6
      const chartH = m.P ? fs * 17 : fs * 15
      const H = fs * 3 + headH + chartH + fs * 1.5
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, fs, { a: 0.94, tint: '#0B0F17' })
      c.restore()
      const pad = fs * 1.2
      text(c, m.s('text'), x0 + pad, y0 + fs * 1.6, { size: fs * 1.25, weight: 900, color: '#FFFFFF', align: 'left', a: kIn })
      const st = m.s('sub')
      const sw = measure(c, st, { size: fs * 0.8, weight: 800 }) + fs * 2
      fillRR(c, x0 + W - pad - sw, y0 + fs * 0.85, sw, fs * 1.5, fs * 0.75, 'rgba(255,255,255,0.08)')
      dot(c, x0 + W - pad - sw + fs * 0.75, y0 + fs * 1.6, fs * 0.25, rgba(UP, 0.5 + 0.5 * Math.sin(m.t * 4)))
      text(c, st, x0 + W - pad - sw / 2 + fs * 0.35, y0 + fs * 1.6, { size: fs * 0.8, weight: 800, color: '#FFFFFF', a: kIn })
      // 指数卡
      const n = Math.max(1, idx.length)
      const cw = (W - pad * 2 - fs * (n - 1)) / n
      idx.forEach((it, i) => {
        const kc = m.k(0.2 + i * 0.12, 0.5, E.out3)
        const x = x0 + pad + i * (cw + fs)
        const y = y0 + fs * 3
        const col = it.p >= 0 ? UP : DN
        c.save()
        c.globalAlpha = m.A * kc
        fillRR(c, x, y, cw, headH - fs, fs * 0.6, rgba(col, 0.1))
        fillRR(c, x, y, fs * 0.25, headH - fs, fs * 0.12, col)
        c.restore()
        text(c, it.nm, x + fs * 0.8, y + fs * 1.2, { size: fs * 0.85, weight: 700, color: 'rgba(255,255,255,0.75)', align: 'left', a: kc, maxW: cw - fs })
        const kv2 = m.k(0.3 + i * 0.12, 1.2, E.out3)
        const dec = (it.raw.split('.')[1] ?? '').length
        const val = (it.v * (0.97 + 0.03 * kv2)).toFixed(dec)
        text(c, val, x + fs * 0.8, y + fs * 3, { size: Math.min(fs * 1.6, (cw - fs * 1.2) / Math.max(4, val.length * 0.58)), weight: 900, fam: 'num', color: col, align: 'left', a: kc })
        const ps = `${it.p >= 0 ? '+' : ''}${it.p.toFixed(2)}%`
        text(c, ps, x + fs * 0.8, y + fs * 4.6, { size: fs * 0.85, weight: 800, fam: 'num', color: col, align: 'left', a: kc })
        // 三角
        const tx = x + cw - fs * 1.2
        const ty = y + fs * 4.6
        c.beginPath()
        if (it.p >= 0) {
          c.moveTo(tx, ty - fs * 0.45)
          c.lineTo(tx + fs * 0.45, ty + fs * 0.3)
          c.lineTo(tx - fs * 0.45, ty + fs * 0.3)
        } else {
          c.moveTo(tx, ty + fs * 0.45)
          c.lineTo(tx + fs * 0.45, ty - fs * 0.3)
          c.lineTo(tx - fs * 0.45, ty - fs * 0.3)
        }
        c.closePath()
        c.fillStyle = rgba(col, kc)
        c.fill()
      })
      // K 线图
      const gx = x0 + pad
      const gy = y0 + fs * 3 + headH
      const gw = W - pad * 2 - fs * 4.4
      const volH = chartH * 0.2
      const gh = chartH - volH - fs
      const N = m.P ? 26 : 36
      const trend = clamp(m.n('trend', 0.6), -1, 1)
      const bars: Array<{ o: number; cl: number; hi: number; lo: number; vol: number }> = []
      let p = 100
      for (let i = 0; i < N; i++) {
        const o = p
        const cl = o + (hash(i, 1) - 0.5 + trend * 0.25) * 4
        const hi = Math.max(o, cl) + hash(i, 2) * 1.6
        const lo = Math.min(o, cl) - hash(i, 3) * 1.6
        bars.push({ o, cl, hi, lo, vol: 0.3 + hash(i, 4) * 0.7 })
        p = cl
      }
      const mn = Math.min(...bars.map((b) => b.lo))
      const mx = Math.max(...bars.map((b) => b.hi))
      const Y = (v: number): number => gy + gh - ((v - mn) / Math.max(0.01, mx - mn)) * gh
      // 网格
      c.beginPath()
      for (let i = 0; i <= 4; i++) {
        c.moveTo(gx, gy + (gh * i) / 4)
        c.lineTo(gx + gw, gy + (gh * i) / 4)
      }
      c.strokeStyle = 'rgba(255,255,255,0.06)'
      c.lineWidth = 1
      c.stroke()
      const bw = gw / N
      const shown = m.k(0.6, 2, E.io2) * N
      const upB = new Path2D()
      const dnB = new Path2D()
      const upW = new Path2D()
      const dnW = new Path2D()
      const volU = new Path2D()
      const volD = new Path2D()
      for (let i = 0; i < Math.ceil(shown) && i < N; i++) {
        const b = bars[i]
        const g = clamp(shown - i)
        const x = gx + bw * (i + 0.5)
        const isUp = b.cl >= b.o
        const top = Y(Math.max(b.o, b.cl))
        const bot = Y(Math.min(b.o, b.cl))
        const mid = (top + bot) / 2
        const body = isUp ? upB : dnB
        const wick = isUp ? upW : dnW
        body.rect(x - bw * 0.32, lerp(mid, top, g), bw * 0.64, Math.max(1, (bot - top) * g))
        wick.moveTo(x, lerp(mid, Y(b.hi), g))
        wick.lineTo(x, lerp(mid, Y(b.lo), g))
          ; (isUp ? volU : volD).rect(x - bw * 0.32, gy + chartH - fs * 0.2 - volH * b.vol * g, bw * 0.64, volH * b.vol * g)
      }
      c.save()
      c.lineWidth = Math.max(1, bw * 0.08)
      c.strokeStyle = UP
      c.stroke(upW)
      c.strokeStyle = DN
      c.stroke(dnW)
      c.fillStyle = UP
      c.fill(upB)
      c.fillStyle = DN
      c.fill(dnB)
      c.globalAlpha *= 0.55
      c.fillStyle = UP
      c.fill(volU)
      c.fillStyle = DN
      c.fill(volD)
      c.restore()
      // 均线
      const ma = 5
      c.save()
      c.beginPath()
      let started = false
      for (let i = ma - 1; i < Math.floor(shown) && i < N; i++) {
        let s = 0
        for (let j = 0; j < ma; j++) s += bars[i - j].cl
        const x = gx + bw * (i + 0.5)
        const y = Y(s / ma)
        if (started) c.lineTo(x, y)
        else {
          c.moveTo(x, y)
          started = true
        }
      }
      c.strokeStyle = acc
      c.lineWidth = Math.max(1.5, fs * 0.1)
      c.stroke()
      c.restore()
      // 最新价虚线 + 标签
      const li = Math.max(0, Math.min(N - 1, Math.floor(shown) - 1))
      if (shown >= 1) {
        const last = bars[li]
        const jig = Math.sin(m.t * 5) * 0.15
        const ly = Y(last.cl + jig)
        c.save()
        c.setLineDash([fs * 0.4, fs * 0.3])
        c.strokeStyle = rgba('#FFFFFF', 0.5)
        c.lineWidth = 1
        c.beginPath()
        c.moveTo(gx, ly)
        c.lineTo(gx + gw, ly)
        c.stroke()
        c.restore()
        const col = last.cl >= bars[0].o ? UP : DN
        const lab = (idx[0] ? idx[0].v * (last.cl + jig) / p : last.cl).toFixed(2)
        fillRR(c, gx + gw + fs * 0.3, ly - fs * 0.75, fs * 4.1, fs * 1.5, fs * 0.25, col)
        text(c, lab, gx + gw + fs * 2.35, ly, { size: fs * 0.8, weight: 800, fam: 'num', color: '#FFFFFF', maxW: fs * 3.8 })
      }
    }
  }),

  motion({
    id: 'nw-fact-check',
    name: '辟谣核查',
    cat: 'news',
    sec: 8,
    build: 3.6,
    note: '谣言 vs 真相核查：上方一张灰色的「网传」截图卡（模糊头像 + 转发数 + 带引号的谣言原文），一个放大镜从左往右扫过卡片、镜片里的字放大，扫完后一枚红色倾斜「谣言」大印章砸下来、卡片被一道红色斜杠划掉并变暗；下方绿色「真相」卡从印章落点弹出，对勾一笔画出，写出核实后的事实和权威来源。辟谣、事实核查、澄清误解、科普纠错用',
    params: [P.text('text', '网传说法', '吃隔夜菜会致癌，一口都不能吃！'), P.text('data', '真相', '规范冷藏的隔夜菜亚硝酸盐含量远低于安全限值，适量食用无需恐慌。'), P.text('sub', '来源', '来源：国家食品安全风险评估中心'), P.text('stamp', '印章字', '谣言'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const GRN = '#16A34A'
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const W = m.P ? z.W : Math.min(z.W * 0.6, u * 110)
      const fs = m.P ? u * 3.4 : u * 2.8
      const wrapCh = (s: string, maxW: number, size: number, wt: number): string[] => {
        const out: string[] = []
        let cur = ''
        for (const ch of Array.from(s)) {
          if (cur && measure(c, cur + ch, { size, weight: wt }) > maxW) {
            out.push(cur)
            cur = ch
          } else cur += ch
        }
        if (cur) out.push(cur)
        return out.slice(0, 4)
      }
      const rl = wrapCh(`“${m.s('text')}”`, W - fs * 2.4, fs * 1.05, 800)
      const tl = wrapCh(m.s('data'), W - fs * 4.4, fs * 0.95, 700)
      const rH = fs * 4.2 + rl.length * fs * 1.5
      const tH = fs * 4 + tl.length * fs * 1.45
      const gap = fs * 2.2
      const H = rH + gap + tH
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2
      const tStamp = 2.1
      const dim = m.k(tStamp, 0.4)
      // 网传卡
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.4)', u * 2, u * 0.5)
      fillRR(c, x0, y0, W, rH, fs * 0.8, '#F2F3F5')
      noShadow(c)
      dot(c, x0 + fs * 1.8, y0 + fs * 1.7, fs * 0.85, lin(c, x0, y0, x0 + fs * 3, y0 + fs * 3, ['#B9C0CB', '#8A93A1']))
      fillRR(c, x0 + fs * 3.1, y0 + fs * 1.05, fs * 5, fs * 0.55, fs * 0.27, '#C4C9D2')
      fillRR(c, x0 + fs * 3.1, y0 + fs * 1.95, fs * 3.2, fs * 0.45, fs * 0.22, '#D5D9E0')
      text(c, '网传', x0 + W - fs * 1.2, y0 + fs * 1.5, { size: fs * 0.8, weight: 800, color: '#6B7280', align: 'right' })
      rl.forEach((s, i) => text(c, s, x0 + fs * 1.2, y0 + fs * 3.9 + i * fs * 1.5, { size: fs * 1.05, weight: 800, color: '#1F2937', align: 'left' }))
      text(c, '转发 2.3万  ·  评论 8615', x0 + fs * 1.2, y0 + rH - fs * 0.9, { size: fs * 0.7, weight: 600, fam: 'num', color: '#9CA3AF', align: 'left' })
      if (dim > 0) {
        fillRR(c, x0, y0, W, rH, fs * 0.8, `rgba(20,24,32,${0.45 * dim})`)
        // 红色斜杠
        const ks = m.k(tStamp, 0.3, E.out3)
        line(c, x0 + fs, y0 + rH - fs * 0.6, lerp(x0 + fs, x0 + W - fs, ks), lerp(y0 + rH - fs * 0.6, y0 + fs * 0.6, ks), rgba(acc, 0.9), Math.max(3, fs * 0.25))
      }
      c.restore()
      // 放大镜扫描
      const kg = m.k(0.7, 1.3, E.io2)
      if (kg > 0 && kg < 1 && m.T < tStamp) {
        const gr = fs * 2.2
        const gx = x0 + gr + (W - gr * 2) * kg
        const gy = y0 + fs * 3.9 + Math.sin(kg * Math.PI * 2) * fs * 0.6 + (rl.length - 1) * fs * 0.4
        c.save()
        c.beginPath()
        c.arc(gx, gy, gr, 0, TAU)
        c.clip()
        fillRR(c, gx - gr, gy - gr, gr * 2, gr * 2, 0, '#FFFFFF')
        c.translate(gx, gy)
        c.scale(1.6, 1.6)
        c.translate(-gx, -gy)
        rl.forEach((s, i) => text(c, s, x0 + fs * 1.2, y0 + fs * 3.9 + i * fs * 1.5, { size: fs * 1.05, weight: 800, color: '#111827', align: 'left' }))
        c.restore()
        c.save()
        c.strokeStyle = '#374151'
        c.lineWidth = fs * 0.35
        c.beginPath()
        c.arc(gx, gy, gr, 0, TAU)
        c.stroke()
        c.lineCap = 'round'
        c.lineWidth = fs * 0.55
        c.beginPath()
        c.moveTo(gx + gr * 0.72, gy + gr * 0.72)
        c.lineTo(gx + gr * 1.45, gy + gr * 1.45)
        c.stroke()
        c.restore()
      }
      // 印章砸下
      const kst = m.k(tStamp - 0.2, 0.2, E.in3)
      if (kst > 0) {
        const st = m.s('stamp')
        const ss = fs * 2.6
        const sw = measure(c, st, { size: ss, weight: 900, ls: ss * 0.15 }) + ss * 0.9
        const sh = ss * 1.5
        const sx = x0 + W * 0.68
        const sy = y0 + rH * 0.55
        const sc = lerp(2.4, 1, kst)
        c.save()
        c.translate(sx, sy)
        c.rotate(-0.22)
        c.scale(sc, sc)
        c.globalAlpha = m.A * kst
        strokeRR(c, -sw / 2, -sh / 2, sw, sh, ss * 0.18, acc, ss * 0.12)
        strokeRR(c, -sw / 2 + ss * 0.16, -sh / 2 + ss * 0.16, sw - ss * 0.32, sh - ss * 0.32, ss * 0.1, acc, ss * 0.04)
        text(c, st, 0, ss * 0.04, { size: ss, weight: 900, color: acc, ls: ss * 0.15 })
        c.restore()
        if (kst >= 1 && m.T < tStamp + 0.4) {
          const kr = (m.T - tStamp) / 0.4
          c.save()
          c.strokeStyle = rgba(acc, 0.6 * (1 - kr))
          c.lineWidth = fs * 0.2
          c.beginPath()
          c.arc(sx, sy, sw * (0.6 + kr * 0.5), 0, TAU)
          c.stroke()
          c.restore()
        }
      }
      // 真相卡
      const kt = m.k(tStamp + 0.35, 0.55, E.outBack)
      if (kt > 0) {
        const ty = y0 + rH + gap
        c.save()
        c.globalAlpha = m.A * clamp(kt)
        c.translate(w / 2, ty)
        c.scale(clamp(kt * 1.2), clamp(kt * 1.2))
        c.translate(-w / 2, -ty)
        shadow(c, 'rgba(0,0,0,0.4)', u * 2, u * 0.5)
        fillRR(c, x0, ty, W, tH, fs * 0.8, '#FFFFFF')
        noShadow(c)
        fillRR(c, x0, ty, W, fs * 2.4, [fs * 0.8, fs * 0.8, 0, 0], GRN)
        c.restore()
        if (kt >= 0.6) {
          const ka = clamp((kt - 0.6) / 0.4)
          text(c, '真相', x0 + fs * 3, ty + fs * 1.2, { size: fs * 1.05, weight: 900, color: '#FFFFFF', align: 'left', a: ka })
          const kc = m.k(tStamp + 0.8, 0.4)
          dot(c, x0 + fs * 1.7, ty + fs * 1.2, fs * 0.8 * ka, '#FFFFFF')
          if (kc > 0) {
            c.save()
            c.strokeStyle = GRN
            c.lineWidth = fs * 0.22
            c.lineCap = 'round'
            c.lineJoin = 'round'
            c.beginPath()
            const ax = x0 + fs * 1.7
            const ay = ty + fs * 1.2
            const p1: [number, number] = [ax - fs * 0.38, ay]
            const p2: [number, number] = [ax - fs * 0.1, ay + fs * 0.3]
            const p3: [number, number] = [ax + fs * 0.42, ay - fs * 0.32]
            c.moveTo(p1[0], p1[1])
            if (kc < 0.4) c.lineTo(lerp(p1[0], p2[0], kc / 0.4), lerp(p1[1], p2[1], kc / 0.4))
            else {
              c.lineTo(p2[0], p2[1])
              c.lineTo(lerp(p2[0], p3[0], (kc - 0.4) / 0.6), lerp(p2[1], p3[1], (kc - 0.4) / 0.6))
            }
            c.stroke()
            c.restore()
          }
          tl.forEach((s, i) => text(c, s, x0 + fs * 1.2, ty + fs * 3.6 + i * fs * 1.45, { size: fs * 0.95, weight: 700, color: '#14301F', align: 'left', a: ka }))
          text(c, m.s('sub'), x0 + fs * 1.2, ty + tH - fs * 0.9, { size: fs * 0.7, weight: 700, color: GRN, align: 'left', a: ka, maxW: W - fs * 2.4 })
        }
      }
    }
  }),

  motion({
    id: 'nw-hot-search',
    name: '热搜榜单',
    cat: 'news',
    sec: 8,
    build: 3.4,
    note: '社交平台热搜榜：白色圆角榜单卡，顶部「热搜榜」标题 + 火焰图标 + 刷新时间，下面 6 条热搜逐条从右滑入——前三名序号是红 / 橙 / 黄渐变大号数字，每条后面挂「爆 / 热 / 新」彩色小角标和不断上涨的热度值；最后被指定的那条（默认第 1 名）整行被强调色高亮框住并轻微脉冲，右侧冒出一个向上的排名飙升箭头。热点话题、舆论事件、「冲上热搜」用',
    params: [P.text('data', '热搜（标题:热度:标签，分号分隔）', '国产大飞机首次商业载客:528万:爆；国庆假期出游人次创新高:412万:热；台风海燕今晚登陆:356万:新；某明星官宣:298万；月薪五千如何存钱:201万:热；新能源车降价潮:186万'), P.num('pick', '高亮第几条', 1, 1, 8, 1), P.text('text', '榜单名', '热搜榜'), P.accent('#FF6A00')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF6A00')
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const rows = items(m.s('data'), 8).map((s) => {
        const p = s.split(/[:：]/).map((x) => x.trim())
        return { t: p[0] ?? '', heat: p[1] ?? '', tag: p[2] ?? '' }
      })
      const n = rows.length
      const pick = Math.round(clamp(m.n('pick', 1), 1, Math.max(1, n))) - 1
      const W = m.P ? z.W : Math.min(z.W * 0.52, u * 96)
      const fs = m.P ? u * 3.2 : u * 2.5
      const rh = fs * 2.7
      const headH = fs * 4
      const H = headH + rh * n + fs * 1.2
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2 + (1 - kIn) * u * 3
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.4)', u * 2.5, u * 0.6)
      fillRR(c, x0, y0, W, H, fs * 1.1, '#FFFFFF')
      noShadow(c)
      fillRR(c, x0, y0, W, headH * 1.2, fs * 1.1, lin(c, x0, y0, x0 + W, y0, [rgba(acc, 0.16), rgba('#FF2D55', 0.08)]))
      c.restore()
      // 标题 + 火焰
      const fx = x0 + fs * 1.6
      const fy = y0 + headH / 2
      const fl = fs * 0.9 * (1 + Math.sin(m.t * 8) * 0.04)
      c.beginPath()
      c.moveTo(fx, fy + fl)
      c.bezierCurveTo(fx - fl * 0.9, fy + fl * 0.6, fx - fl * 0.7, fy - fl * 0.2, fx - fl * 0.1, fy - fl)
      c.bezierCurveTo(fx, fy - fl * 0.4, fx + fl * 0.3, fy - fl * 0.3, fx + fl * 0.35, fy - fl * 0.6)
      c.bezierCurveTo(fx + fl * 0.9, fy, fx + fl * 0.8, fy + fl * 0.7, fx, fy + fl)
      c.closePath()
      c.fillStyle = lin(c, 0, fy - fl, 0, fy + fl, ['#FFB300', '#FF3D00'])
      c.fill()
      text(c, m.s('text'), fx + fs * 1.1, fy, { size: fs * 1.35, weight: 900, color: '#111827', align: 'left', a: kIn })
      text(c, '实时 · 刚刚更新', x0 + W - fs * 1.2, fy, { size: fs * 0.72, weight: 600, color: '#9CA3AF', align: 'right', a: kIn })
      const TAGC: Record<string, string> = { 爆: '#E11D48', 热: '#FF6A00', 新: '#F59E0B', 沸: '#B91C1C' }
      const rankC = ['#FE2C2C', '#FF7A1A', '#FFB800']
      rows.forEach((r, i) => {
        const ki = m.k(0.35 + i * 0.13, 0.5, E.out3)
        if (ki <= 0) return
        const y = y0 + headH + rh * i
        const cy = y + rh / 2
        const dx = (1 - ki) * W * 0.3
        // 高亮行
        if (i === pick) {
          const kh = m.k(0.35 + n * 0.13 + 0.3, 0.4, E.out3)
          if (kh > 0) {
            const pl = 0.5 + 0.5 * Math.sin(m.t * 5)
            fillRR(c, x0 + fs * 0.5, y + fs * 0.2, W - fs, rh - fs * 0.4, fs * 0.5, rgba(acc, (0.1 + 0.06 * pl) * kh))
            strokeRR(c, x0 + fs * 0.5, y + fs * 0.2, W - fs, rh - fs * 0.4, fs * 0.5, rgba(acc, kh), Math.max(1.5, fs * 0.12))
          }
        } else if (i > 0) line(c, x0 + fs * 3.2, y, x0 + W - fs * 1.2, y, 'rgba(0,0,0,0.05)', 1)
        c.save()
        c.globalAlpha = m.A * ki
        c.translate(dx, 0)
        text(c, String(i + 1), x0 + fs * 1.8, cy, { size: i < 3 ? fs * 1.4 : fs * 1.05, weight: 900, fam: 'num', color: i < 3 ? rankC[i] : '#9CA3AF' })
        const tx = x0 + fs * 3.4
        const tagW = r.tag ? fs * 1.3 : 0
        const heatW = fs * 4.4
        const tw = text(c, r.t, tx, cy, { size: fs, weight: i === pick ? 900 : 700, color: '#111827', align: 'left', maxW: W - fs * 4.6 - tagW - heatW - fs })
        if (r.tag) {
          const col = TAGC[r.tag] ?? acc
          fillRR(c, tx + tw + fs * 0.4, cy - fs * 0.6, fs * 1.2, fs * 1.2, fs * 0.28, col)
          text(c, r.tag, tx + tw + fs * 1, cy + fs * 0.02, { size: fs * 0.8, weight: 900, color: '#FFFFFF' })
        }
        // 热度：数字部分缓慢上涨
        const hv = parseFloat(r.heat) || 0
        const unit = r.heat.replace(/[\d.\s]/g, '')
        const grow = hv * (0.96 + 0.04 * ki) + (m.T - 0.35 - i * 0.13) * hv * 0.004
        text(c, `${grow.toFixed(hv < 10 ? 1 : 0)}${unit}`, x0 + W - fs * (i === pick ? 2.6 : 1.2), cy, { size: fs * 0.78, weight: 700, fam: 'num', color: i === pick ? acc : '#9CA3AF', align: 'right' })
        c.restore()
        // 飙升箭头
        if (i === pick) {
          const ka = m.k(0.35 + n * 0.13 + 0.5, 0.5, E.outBack)
          if (ka > 0) {
            const ax = x0 + W - fs * 1.4
            const ay = cy + Math.sin(m.t * 4) * fs * 0.12
            c.save()
            c.translate(ax, ay)
            c.scale(ka * 0.6, ka * 0.6)
            c.beginPath()
            c.moveTo(0, -fs * 1.2)
            c.lineTo(fs * 0.9, 0)
            c.lineTo(fs * 0.35, 0)
            c.lineTo(fs * 0.35, fs * 1)
            c.lineTo(-fs * 0.35, fs * 1)
            c.lineTo(-fs * 0.35, 0)
            c.lineTo(-fs * 0.9, 0)
            c.closePath()
            shadow(c, 'rgba(0,0,0,0.35)', fs * 0.5, fs * 0.15)
            c.fillStyle = lin(c, 0, -fs, 0, fs, ['#FF3D00', acc])
            c.fill()
            noShadow(c)
            c.restore()
          }
        }
      })
    }
  }),

  motion({
    id: 'nw-poll-result',
    name: '民调结果',
    cat: 'news',
    sec: 8,
    build: 3,
    note: '民意调查 / 网络投票结果：顶部问题大字和样本量说明，中间一条横贯面板的三段式比例长条——支持、中立、反对三色从中线同时向两边推开到各自比例（中立段居中），每段上方挂百分比数字滚动、下方写选项名；下面再拆出一组分人群对比的小条（如按年龄段），每行左右两色对冲；最后误差范围小字淡入。舆论调查、网友投票、正反方观点、满意度统计用',
    params: [
      P.text('text', '问题', '你支持实行四天工作制吗？'),
      P.text('data', '选项:百分比（3 项）', '支持:58；中立:17；反对:25'),
      P.text('groups', '分组（名称:支持/反对）', '18-25 岁:71/14；26-40 岁:59/24；41 岁以上:42/38'),
      P.text('sub', '说明', '样本量 12,036 · 误差 ±2.1% · 2026 年 9 月'),
      P.accent('#2563EB')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#2563EB')
      const NEU = '#9CA3AF'
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const opts = items(m.s('data'), 3).map(kv).map(([k, v]) => ({ k, v: Math.max(0, parseFloat(v) || 0) }))
      while (opts.length < 3) opts.push({ k: '—', v: 0 })
      const tot = Math.max(1, opts.reduce((s, o) => s + o.v, 0))
      const cols = [acc, NEU, RED]
      const groups = items(m.s('groups'), 4).map((s) => {
        const [k, v] = kv(s)
        const [a, b] = v.split(/[/／]/).map((x) => parseFloat(x) || 0)
        return { k, a, b: b ?? 0 }
      })
      const W = m.P ? z.W : Math.min(z.W * 0.7, u * 130)
      const fs = m.P ? u * 3.2 : u * 2.6
      const H = fs * 13 + groups.length * fs * 2.4
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2 + (1 - kIn) * u * 3
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, fs, { a: 0.92, tint: '#0B1220' })
      c.restore()
      const pad = fs * 1.4
      text(c, '民调', x0 + pad, y0 + fs * 1.7, { size: fs * 0.75, weight: 900, color: acc, align: 'left', a: kIn, ls: fs * 0.1 })
      text(c, m.s('text'), x0 + pad, y0 + fs * 3.2, { size: fs * 1.4, weight: 900, color: '#FFFFFF', align: 'left', a: kIn, maxW: W - pad * 2 })
      // 主比例条
      const bx = x0 + pad
      const bw = W - pad * 2
      const by = y0 + fs * 6.6
      const bh = fs * 1.6
      const kb = m.k(0.5, 1.2, E.io3)
      const fr = opts.map((o) => o.v / tot)
      // 目标分段：[0, f0] [f0, f0+f1] [f0+f1, 1]；从中线（中立段中心）往两边推开
      const mid = fr[0] + fr[1] / 2
      const seg = (a: number, b: number): [number, number] => [lerp(mid, a, kb), lerp(mid, b, kb)]
      const segs = [seg(0, fr[0]), seg(fr[0], fr[0] + fr[1]), seg(fr[0] + fr[1], 1)]
      fillRR(c, bx, by, bw, bh, bh / 2, 'rgba(255,255,255,0.06)')
      c.save()
      fillRR(c, bx, by, bw, bh, bh / 2, 'rgba(0,0,0,0)')
      c.clip()
      segs.forEach(([a, b], i) => {
        if (b - a <= 0.0005) return
        c.fillStyle = lin(c, 0, by, 0, by + bh, [shade(cols[i], 0.2), shade(cols[i], -0.15)])
        c.fillRect(bx + bw * a, by, bw * (b - a) + 0.5, bh)
      })
      c.restore()
      // 段间白缝
      if (kb > 0) {
        line(c, bx + bw * segs[0][1], by - 1, bx + bw * segs[0][1], by + bh + 1, '#0B1220', Math.max(2, fs * 0.15))
        line(c, bx + bw * segs[1][1], by - 1, bx + bw * segs[1][1], by + bh + 1, '#0B1220', Math.max(2, fs * 0.15))
      }
      const kt = m.k(1.1, 0.8, E.out3)
      opts.forEach((o, i) => {
        const [a, b] = segs[i]
        const cx = i === 0 ? bx : i === 2 ? bx + bw : bx + bw * ((a + b) / 2)
        const al = i === 0 ? 'left' : i === 2 ? 'right' : 'center'
        text(c, `${Math.round(o.v * kt)}%`, cx, by - fs * 1.2, { size: fs * (i === 1 ? 1.3 : 2), weight: 900, fam: 'num', color: i === 1 ? '#D1D5DB' : cols[i], align: al, a: kt })
        text(c, o.k, cx, by + bh + fs * 1, { size: fs * 0.9, weight: 800, color: i === 1 ? '#D1D5DB' : '#FFFFFF', align: al, a: kt })
      })
      // 分组对冲条
      const gy0 = by + bh + fs * 2.8
      line(c, bx, gy0 - fs * 0.6, bx + bw, gy0 - fs * 0.6, 'rgba(255,255,255,0.08)', 1)
      const lw = fs * 6
      const cxm = bx + lw + (bw - lw) / 2
      const half = (bw - lw) / 2 - fs * 2.4
      groups.forEach((g, i) => {
        const kg = m.k(1.6 + i * 0.2, 0.7, E.out3)
        if (kg <= 0) return
        const y = gy0 + fs * 1 + i * fs * 2.4
        text(c, g.k, bx, y, { size: fs * 0.85, weight: 700, color: 'rgba(255,255,255,0.75)', align: 'left', a: kg, maxW: lw - fs * 0.5 })
        const la = (half * g.a) / 100
        const lb = (half * g.b) / 100
        fillRR(c, cxm - la * kg, y - fs * 0.45, la * kg, fs * 0.9, [fs * 0.45, 0, 0, fs * 0.45], acc)
        fillRR(c, cxm, y - fs * 0.45, lb * kg, fs * 0.9, [0, fs * 0.45, fs * 0.45, 0], RED)
        line(c, cxm, y - fs * 0.7, cxm, y + fs * 0.7, 'rgba(255,255,255,0.5)', 1)
        text(c, `${Math.round(g.a * kg)}`, cxm - la * kg - fs * 0.4, y, { size: fs * 0.85, weight: 800, fam: 'num', color: shade(acc, 0.4), align: 'right', a: kg })
        text(c, `${Math.round(g.b * kg)}`, cxm + lb * kg + fs * 0.4, y, { size: fs * 0.85, weight: 800, fam: 'num', color: '#FCA5A5', align: 'left', a: kg })
      })
      text(c, m.s('sub'), x0 + W - pad, y0 + H - fs * 1, { size: fs * 0.7, weight: 600, color: 'rgba(255,255,255,0.5)', align: 'right', a: m.k(2.4, 0.5), maxW: W - pad * 2 })
    }
  }),

  motion({
    id: 'nw-event-timeline',
    name: '事件脉络',
    cat: 'news',
    sec: 9,
    build: 4,
    note: '新闻事件来龙去脉时间轴：一条带刻度的横向时间轴从左到右生长（竖屏改为纵向），每到一个节点就点亮一枚圆环节点、上下交替弹出事件卡（日期胶囊 + 一句话事件），已经过的轴段变成强调色、未来段是虚线；最新的节点是一个持续向外扩散的脉冲红点，旁边挂「最新进展」标签。事件回顾、热点追踪、案件进展、政策演变用',
    params: [
      P.text('data', '节点（日期:事件，分号分隔）', '9月12日:网友曝光问题产品；9月15日:涉事企业发布声明；9月20日:监管部门介入调查；9月28日:企业召回全部批次；10月3日:调查结果公布'),
      P.text('text', '标题', '「问题产品」事件始末'),
      P.accent(RED)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const nodes = items(m.s('data'), 6).map(kv)
      const n = Math.max(1, nodes.length)
      const fs = m.P ? u * 3 : u * 2.4
      const per = 0.55
      const t0 = 0.6
      const prog = clamp((m.T - t0) / (per * (n - 1) + 0.001))
      const ts = m.P ? u * 5 : u * 4.2
      if (m.P) {
        // 纵向
        const x = z.L + fs * 2.5
        const y0 = h * 0.2
        const y1 = h * 0.8
        text(c, m.s('text'), w / 2, y0 - ts * 1.4, { size: ts, weight: 900, color: '#FFFFFF', a: kIn, shadow: HALO, blur: u * 1.5, maxW: z.W })
        const Y = (i: number): number => lerp(y0, y1, n === 1 ? 0 : i / (n - 1))
        c.save()
        c.setLineDash([fs * 0.4, fs * 0.4])
        line(c, x, y0, x, y1, rgba('#FFFFFF', 0.4 * kIn), Math.max(1.5, u * 0.3))
        c.restore()
        const kg = m.k(0.3, 0.3)
        line(c, x, y0, x, lerp(y0, y1, prog * kg), acc, Math.max(3, u * 0.6))
        nodes.forEach(([d, e], i) => {
          const tn = t0 + i * per
          const kn = m.k(tn, 0.45, E.outBack)
          const y = Y(i)
          const last = i === n - 1
          dot(c, x, y, fs * 0.6, kn > 0 ? acc : 'rgba(255,255,255,0.3)')
          dot(c, x, y, fs * 0.28, '#FFFFFF')
          if (kn <= 0) return
          if (last) {
            const p = fract((m.T - tn) * 0.8)
            c.save()
            c.strokeStyle = rgba(acc, 1 - p)
            c.lineWidth = Math.max(2, fs * 0.15)
            c.beginPath()
            c.arc(x, y, fs * (0.7 + p * 1.6), 0, TAU)
            c.stroke()
            c.restore()
          }
          const cx = x + fs * 1.6
          const cw = z.R - cx
          const chh = fs * 3.6
          c.save()
          c.globalAlpha = m.A * clamp(kn)
          c.translate(cx, y)
          c.scale(clamp(kn), 1)
          c.translate(-cx, -y)
          fillRR(c, cx, y - chh / 2, cw, chh, fs * 0.5, last ? 'rgba(255,255,255,0.96)' : 'rgba(10,16,28,0.82)')
          c.restore()
          const dw = measure(c, d, { size: fs * 0.75, weight: 800, fam: 'num' }) + fs
          fillRR(c, cx + fs * 0.6, y - chh / 2 + fs * 0.45, dw, fs * 1.2, fs * 0.6, rgba(acc, clamp(kn)))
          text(c, d, cx + fs * 0.6 + dw / 2, y - chh / 2 + fs * 1.05, { size: fs * 0.75, weight: 800, fam: 'num', color: '#FFFFFF', a: clamp(kn) })
          if (last) text(c, '最新进展', cx + cw - fs * 0.6, y - chh / 2 + fs * 1.05, { size: fs * 0.72, weight: 900, color: acc, align: 'right', a: clamp(kn) })
          text(c, e, cx + fs * 0.6, y + fs * 0.75, { size: fs, weight: 800, color: last ? NAVY : '#FFFFFF', align: 'left', a: clamp(kn), maxW: cw - fs * 1.2 })
        })
        return
      }
      // 横向
      const x0 = z.L + fs * 2
      const x1 = z.R - fs * 2
      const y = h * 0.52
      text(c, m.s('text'), w / 2, h * 0.2, { size: ts, weight: 900, color: '#FFFFFF', a: kIn, shadow: HALO, blur: u * 1.5, maxW: z.W })
      const X = (i: number): number => lerp(x0, x1, n === 1 ? 0.5 : i / (n - 1))
      c.save()
      c.setLineDash([fs * 0.4, fs * 0.4])
      line(c, x0, y, x1, y, rgba('#FFFFFF', 0.4 * kIn), Math.max(1.5, u * 0.3))
      c.restore()
      // 刻度
      c.beginPath()
      for (let i = 0; i <= (n - 1) * 4; i++) {
        const xx = lerp(x0, x1, i / Math.max(1, (n - 1) * 4))
        c.moveTo(xx, y + fs * 0.4)
        c.lineTo(xx, y + (i % 4 ? fs * 0.7 : fs * 1))
      }
      c.strokeStyle = rgba('#FFFFFF', 0.4 * kIn)
      c.lineWidth = 1
      c.stroke()
      line(c, x0, y, lerp(x0, x1, prog), y, acc, Math.max(3, u * 0.55))
      const cw = Math.min(fs * 11, ((x1 - x0) / Math.max(1, n - 1)) * 1.7)
      nodes.forEach(([d, e], i) => {
        const tn = t0 + i * per
        const kn = m.k(tn, 0.45, E.outBack)
        const x = X(i)
        const last = i === n - 1
        dot(c, x, y, fs * 0.65, kn > 0 ? acc : 'rgba(255,255,255,0.3)')
        dot(c, x, y, fs * 0.3, '#FFFFFF')
        if (kn <= 0) return
        if (last) {
          const p = fract((m.T - tn) * 0.8)
          c.save()
          c.strokeStyle = rgba(acc, 1 - p)
          c.lineWidth = Math.max(2, fs * 0.15)
          c.beginPath()
          c.arc(x, y, fs * (0.7 + p * 1.6), 0, TAU)
          c.stroke()
          c.restore()
        }
        const up = i % 2 === 0
        const chh = fs * 4
        const cy = up ? y - fs * 2 - chh : y + fs * 2
        const cx = clamp(x - cw / 2, z.L, z.R - cw)
        line(c, x, up ? y - fs * 0.7 : y + fs * 0.7, x, up ? cy + chh : cy, rgba(acc, clamp(kn)), Math.max(1.5, u * 0.2))
        c.save()
        c.globalAlpha = m.A * clamp(kn)
        c.translate(x, up ? cy + chh : cy)
        c.scale(1, clamp(kn))
        c.translate(-x, -(up ? cy + chh : cy))
        fillRR(c, cx, cy, cw, chh, fs * 0.5, last ? 'rgba(255,255,255,0.96)' : 'rgba(10,16,28,0.82)')
        c.restore()
        const dw = measure(c, d, { size: fs * 0.75, weight: 800, fam: 'num' }) + fs
        fillRR(c, cx + fs * 0.6, cy + fs * 0.5, dw, fs * 1.2, fs * 0.6, rgba(acc, clamp(kn)))
        text(c, d, cx + fs * 0.6 + dw / 2, cy + fs * 1.1, { size: fs * 0.75, weight: 800, fam: 'num', color: '#FFFFFF', a: clamp(kn) })
        if (last) text(c, '最新进展', cx + cw - fs * 0.6, cy + fs * 1.1, { size: fs * 0.72, weight: 900, color: acc, align: 'right', a: clamp(kn) })
        text(c, e, cx + fs * 0.6, cy + fs * 2.85, { size: fs * 0.95, weight: 800, color: last ? NAVY : '#FFFFFF', align: 'left', a: clamp(kn), maxW: cw - fs * 1.2 })
      })
    }
  }),

  motion({
    id: 'nw-studio-clock',
    name: '整点报时',
    cat: 'news',
    sec: 8,
    build: 1.6,
    note: '电视台整点报时钟：深色圆盘外圈 60 颗秒点 + 12 个时刻长条，秒点随秒针一颗颗点亮（跨过 12 点时整圈重置），中心是 LED 风格的「时:分」大数字与秒数，冒号随秒闪烁；倒数最后 5 秒时外圈变成强调色、每秒响一下脉冲光环，到整点时整盘闪白并弹出节目名。新闻联播式开场、整点栏目、倒计时开播、跨年零点用',
    params: [P.text('time', '起始时间', '18:59:54'), P.text('text', '整点后标题', '晚间新闻'), P.accent(RED)],
    draw(m) {
      const { c, w, h } = m
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const R = m.P ? w * 0.36 : h * 0.34
      const cx = w / 2
      const cy = m.P ? h * 0.42 : h * 0.48
      const base = m.s('time')
      const mm = base.match(/(\d{1,2})[:：](\d{2})(?:[:：](\d{2}))?/)
      const s0 = mm ? Number(mm[1]) * 3600 + Number(mm[2]) * 60 + Number(mm[3] ?? 0) : 18 * 3600 + 59 * 60 + 54
      const now = s0 + m.T
      const sec = Math.floor(now) % 60
      const frac = now - Math.floor(now)
      const tot = Math.floor(now)
      const hh = Math.floor(tot / 3600) % 24
      const mi = Math.floor(tot / 60) % 60
      // 整点前最后 5 秒
      const hot = mi === 59 && sec >= 55
      // 整点那一刻（分钟变成 0）的时刻
      const tTop = mm && Number(mm[2]) === 59 ? 60 - Number(mm[3] ?? 0) : -1
      const flash = tTop > 0 && m.T >= tTop ? Math.max(0, 1 - (m.T - tTop) / 0.5) : 0
      c.save()
      c.globalAlpha = m.A * kIn
      c.translate(cx, cy)
      c.scale(0.9 + 0.1 * kIn, 0.9 + 0.1 * kIn)
      c.translate(-cx, -cy)
      shadow(c, 'rgba(0,0,0,0.5)', R * 0.1, R * 0.03)
      dot(c, cx, cy, R * 1.08, radial(c, cx, cy - R * 0.3, R * 0.1, R * 1.1, ['#1A2333', '#0A0F18']))
      noShadow(c)
      c.strokeStyle = 'rgba(255,255,255,0.12)'
      c.lineWidth = Math.max(1, R * 0.01)
      c.beginPath()
      c.arc(cx, cy, R * 1.08, 0, TAU)
      c.stroke()
      // 时刻长条
      c.beginPath()
      for (let i = 0; i < 12; i++) {
        const a = -Math.PI / 2 + (i / 12) * TAU
        c.moveTo(cx + Math.cos(a) * R * 0.98, cy + Math.sin(a) * R * 0.98)
        c.lineTo(cx + Math.cos(a) * R * 0.84, cy + Math.sin(a) * R * 0.84)
      }
      c.strokeStyle = hot ? acc : '#E8EDF5'
      c.lineWidth = R * 0.035
      c.lineCap = 'round'
      c.stroke()
      // 秒点
      const lit = new Path2D()
      const off = new Path2D()
      for (let i = 0; i < 60; i++) {
        const a = -Math.PI / 2 + (i / 60) * TAU
        const x = cx + Math.cos(a) * R * 0.75
        const y = cy + Math.sin(a) * R * 0.75
        const r = R * 0.022
        const p = i <= sec ? lit : off
        p.moveTo(x + r, y)
        p.arc(x, y, r, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.12)'
      c.fill(off)
      c.fillStyle = hot ? acc : '#4FC3FF'
      c.fill(lit)
      // 当前秒点的光
      const ca = -Math.PI / 2 + (sec / 60) * TAU
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, cx + Math.cos(ca) * R * 0.75, cy + Math.sin(ca) * R * 0.75, R * 0.08, hot ? acc : '#4FC3FF', 0.8)
      c.restore()
      c.restore()
      // 最后 5 秒的脉冲环
      if (hot) {
        c.save()
        c.strokeStyle = rgba(acc, (1 - frac) * 0.8)
        c.lineWidth = R * 0.03
        c.beginPath()
        c.arc(cx, cy, R * (1.08 + frac * 0.25), 0, TAU)
        c.stroke()
        c.restore()
      }
      // LED 数字
      const p2 = (n: number): string => String(n).padStart(2, '0')
      const ds = R * 0.36
      const colon = frac < 0.5 ? 1 : 0.2
      text(c, p2(hh), cx - ds * 0.18, cy - R * 0.04, { size: ds, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right', a: kIn })
      text(c, ':', cx, cy - R * 0.07, { size: ds, weight: 800, fam: 'num', color: '#FFFFFF', a: kIn * colon })
      text(c, p2(mi), cx + ds * 0.18, cy - R * 0.04, { size: ds, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left', a: kIn })
      text(c, p2(sec), cx, cy + R * 0.32, { size: ds * 0.42, weight: 800, fam: 'num', color: hot ? acc : '#4FC3FF', a: kIn })
      // 整点闪白 + 标题
      if (flash > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        dot(c, cx, cy, R * 1.1, rgba('#FFFFFF', 0.6 * flash))
        c.restore()
      }
      if (tTop > 0) {
        const kt = m.k(tTop + 0.1, 0.6, E.outBack)
        if (kt > 0) {
          const ts = R * 0.2
          const ty = cy + R * 1.38
          const s = m.s('text')
          const tw = measure(c, s, { size: ts, weight: 900, ls: ts * 0.1 }) + ts * 2
          c.save()
          c.translate(cx, ty)
          c.scale(clamp(kt), clamp(kt))
          slab(c, -tw / 2, -ts * 0.8, tw, ts * 1.6, ts * 0.4, lin(c, 0, -ts, 0, ts, [shade(acc, 0.15), shade(acc, -0.2)]))
          text(c, s, ts * 0.2, 0, { size: ts, weight: 900, color: '#FFFFFF', ls: ts * 0.1 })
          c.restore()
        }
      }
    }
  }),

  motion({
    id: 'nw-exclusive',
    name: '独家标识',
    cat: 'news',
    sec: 6,
    build: 1.8,
    note: '「独家」报道标识：一个金色描边的斜切徽章从画面左上角翻滚落位，徽章里是大号「独家」二字 + 英文 EXCLUSIVE 小字，金属渐变边框上一道流光循环掠过；徽章右侧展开一条深色条写报道名，下方一行「本台记者 xx 获取」，徽章周围几颗金色四角星闪烁。独家消息、内部资料、首发爆料、调查报道开头用',
    params: [P.text('sub', '徽章字', '独家'), P.text('en', '英文', 'EXCLUSIVE'), P.text('text', '报道名', '深度调查：外卖骑手的 24 小时'), P.text('by', '署名', '本台记者 陈静 实地跟拍'), P.accent(GOLD)],
    draw(m) {
      const { c, u, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const k = m.k(0, 0.7, E.outBack)
      if (k <= 0) return
      const S = m.P ? u * 19 : u * 17
      const bx = z.L + S * 0.65
      const by = m.P ? h * 0.2 : h * 0.22
      const gold = (x0: number, y0: number, x1: number, y1: number): CanvasGradient => lin(c, x0, y0, x1, y1, [shade(acc, 0.45), acc, shade(acc, -0.35), shade(acc, 0.3)])
      // 徽章（斜切八边形）
      c.save()
      c.translate(bx, by)
      c.rotate((1 - k) * -1.2)
      c.scale(clamp(k), clamp(k))
      const oct = (r: number): void => {
        c.beginPath()
        for (let i = 0; i < 8; i++) {
          const a = Math.PI / 8 + (i / 8) * TAU
          const x = Math.cos(a) * r
          const y = Math.sin(a) * r * 0.86
          if (i) c.lineTo(x, y)
          else c.moveTo(x, y)
        }
        c.closePath()
      }
      shadow(c, 'rgba(0,0,0,0.5)', S * 0.2, S * 0.05)
      oct(S * 0.62)
      c.fillStyle = gold(-S, -S, S, S)
      c.fill()
      noShadow(c)
      oct(S * 0.54)
      c.fillStyle = lin(c, 0, -S * 0.5, 0, S * 0.5, ['#2A1D0A', '#120C04'])
      c.fill()
      oct(S * 0.5)
      c.strokeStyle = rgba(acc, 0.6)
      c.lineWidth = Math.max(1, S * 0.012)
      c.stroke()
      const bs = m.s('sub')
      const bsz = Math.min(S * 0.34, (S * 0.34 * S * 0.8) / Math.max(1, measure(c, bs, { size: S * 0.34, weight: 900 })))
      text(c, bs, 0, -S * 0.06, { size: bsz, weight: 900, color: gold(0, -bsz / 2, 0, bsz / 2), shadow: 'rgba(0,0,0,0.5)', blur: S * 0.03 })
      text(c, m.s('en'), 0, S * 0.25, { size: S * 0.085, weight: 800, fam: 'en', color: acc, ls: S * 0.02, maxW: S * 0.8 })
      // 流光
      const sh = fract(m.t / 2.6)
      if (sh < 0.35 && k >= 1) {
        const gx = -S + (sh / 0.35) * S * 2
        c.save()
        oct(S * 0.62)
        c.clip()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = lin(c, gx - S * 0.25, -S, gx + S * 0.25, S, ['rgba(255,255,255,0)', 'rgba(255,248,220,0.55)', 'rgba(255,255,255,0)'])
        c.fillRect(-S, -S, S * 2, S * 2)
        c.restore()
      }
      c.restore()
      // 四角星
      for (let i = 0; i < 4; i++) {
        const a = hash(i, 1) * TAU
        const r = S * (0.7 + hash(i, 2) * 0.25)
        const tw = Math.max(0, Math.sin(m.t * 3 + i * 1.7))
        const sx = bx + Math.cos(a) * r
        const sy = by + Math.sin(a) * r * 0.86
        const sr = S * 0.06 * tw * clamp(k)
        if (sr < 0.5) continue
        c.beginPath()
        c.moveTo(sx, sy - sr)
        c.quadraticCurveTo(sx, sy, sx + sr, sy)
        c.quadraticCurveTo(sx, sy, sx, sy + sr)
        c.quadraticCurveTo(sx, sy, sx - sr, sy)
        c.quadraticCurveTo(sx, sy, sx, sy - sr)
        c.fillStyle = shade(acc, 0.5)
        c.fill()
      }
      // 报道名条
      const kb = m.k(0.6, 0.55, E.out4)
      if (kb > 0) {
        const fs = S * (m.P ? 0.17 : 0.2)
        const lx = bx + S * 0.5
        const s = m.s('text')
        const lw = Math.min(z.R - lx, measure(c, s, { size: fs, weight: 900 }) + S * 0.4)
        const lh = fs * 2
        c.save()
        c.beginPath()
        c.rect(lx, by - lh, lw * kb, lh * 2.4)
        c.clip()
        fillRR(c, lx, by - lh * 0.75, lw, lh, 0, 'rgba(10,8,4,0.85)')
        line(c, lx, by + lh * 0.25, lx + lw, by + lh * 0.25, acc, Math.max(1.5, S * 0.012))
        text(c, s, lx + S * 0.2, by - lh * 0.25, { size: fs, weight: 900, color: '#FFFFFF', align: 'left', maxW: lw - S * 0.3 })
        text(c, m.s('by'), lx + S * 0.2, by + lh * 0.8, { size: fs * 0.6, weight: 700, color: shade(acc, 0.3), align: 'left', shadow: HALO, blur: u, maxW: lw - S * 0.3 })
        c.restore()
      }
    }
  })
]

/** 模拟时钟表盘 */
function clockFace(c: C, x: number, y: number, R: number, secs: number, day: boolean, acc: string): void {
  dot(c, x, y, R, day ? lin(c, x, y - R, x, y + R, ['#FFFFFF', '#DCE3EE']) : lin(c, x, y - R, x, y + R, ['#1E2A44', '#0B1222']))
  c.save()
  c.strokeStyle = day ? 'rgba(0,0,0,0.15)' : 'rgba(255,255,255,0.18)'
  c.lineWidth = Math.max(1, R * 0.04)
  c.beginPath()
  c.arc(x, y, R, 0, TAU)
  c.stroke()
  const ink = day ? '#111827' : '#F3F4F6'
  c.beginPath()
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU
    const r1 = R * (i % 3 === 0 ? 0.74 : 0.8)
    c.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1)
    c.lineTo(x + Math.cos(a) * R * 0.88, y + Math.sin(a) * R * 0.88)
  }
  c.strokeStyle = ink
  c.lineWidth = Math.max(1, R * 0.05)
  c.lineCap = 'round'
  c.stroke()
  const hand = (a: number, len: number, lw: number, col: string): void => {
    c.strokeStyle = col
    c.lineWidth = lw
    c.beginPath()
    c.moveTo(x - Math.cos(a) * len * 0.15, y - Math.sin(a) * len * 0.15)
    c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len)
    c.stroke()
  }
  const hh = (secs / 3600) % 12
  const mm = (secs / 60) % 60
  const ss = secs % 60
  hand(-Math.PI / 2 + (hh / 12) * TAU, R * 0.5, R * 0.09, ink)
  hand(-Math.PI / 2 + (mm / 60) * TAU, R * 0.72, R * 0.06, ink)
  hand(-Math.PI / 2 + (Math.floor(ss) / 60) * TAU, R * 0.8, Math.max(1, R * 0.025), acc)
  c.restore()
  dot(c, x, y, R * 0.07, acc)
}

const NEWS_C: MotionAssetDef[] = [
  motion({
    id: 'nw-press-conf',
    name: '新闻发布会',
    cat: 'news',
    sec: 8,
    build: 2.2,
    note: '新闻发布会现场：画面下方一张深色木纹讲台从下升起（台前铭牌写机构名），台面上一簇不同媒体的彩色话筒（带台标方块）依次插上来，背景是一面藏青背板，上面重复排列的发布会主题字；场下记者的相机闪光灯此起彼伏地随机亮起（白色星芒闪光），顶部标题条写发布会名称和「正在直播」。官方发布会、企业声明、政策解读、道歉声明用',
    params: [P.text('text', '发布会名称', '国务院新闻办公室新闻发布会'), P.text('sub', '讲台铭牌', '国新办'), P.text('wall', '背板字', '新闻发布会 PRESS CONFERENCE'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      // 背板（局部画在中下区域，带圆角，暗化背景）
      const BW = m.P ? z.W : Math.min(z.W, h * 1.4)
      const BH = m.P ? h * 0.46 : h * 0.62
      const bx = w / 2 - BW / 2
      const by = (m.P ? h * 0.24 : h * 0.18)
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.5)', u * 3, u)
      c.fillStyle = lin(c, 0, by, 0, by + BH, ['#14336E', '#0A1C42'])
      c.fillRect(bx, by, BW, BH)
      noShadow(c)
      c.save()
      c.beginPath()
      c.rect(bx, by, BW, BH)
      c.clip()
      const wall = m.s('wall')
      const wf = BH * 0.05
      const ww = measure(c, wall, { size: wf, weight: 800 }) + wf * 3
      for (let r = 0; r < 12; r++) {
        const y = by + wf * 1.2 + r * wf * 2.2
        for (let x = bx - ((r % 2) * ww) / 2; x < bx + BW; x += ww) text(c, wall, x, y, { size: wf, weight: 800, color: 'rgba(255,255,255,0.1)', align: 'left' })
      }
      // 顶光
      c.fillStyle = radial(c, w / 2, by, 0, BW * 0.6, ['rgba(255,255,255,0.18)', 'rgba(255,255,255,0)'])
      c.fillRect(bx, by, BW, BH)
      c.restore()
      c.restore()
      // 讲台
      const kp = m.k(0.3, 0.7, E.out3)
      const PW = BW * 0.46
      const PH = BH * 0.42
      const px = w / 2 - PW / 2
      const py = by + BH - PH * kp
      c.save()
      c.beginPath()
      c.rect(bx, by, BW, BH)
      c.clip()
      shadow(c, 'rgba(0,0,0,0.6)', u * 2, u * 0.5)
      c.beginPath()
      c.moveTo(px - PW * 0.04, py)
      c.lineTo(px + PW * 1.04, py)
      c.lineTo(px + PW * 0.96, py + PH)
      c.lineTo(px + PW * 0.04, py + PH)
      c.closePath()
      c.fillStyle = lin(c, px, 0, px + PW, 0, ['#3B2414', '#6B4527', '#3B2414'])
      c.fill()
      noShadow(c)
      fillRR(c, px - PW * 0.05, py - PH * 0.04, PW * 1.1, PH * 0.07, PH * 0.02, '#2A190D')
      // 铭牌
      const pl = m.s('sub')
      const nw = PW * 0.56
      fillRR(c, w / 2 - nw / 2, py + PH * 0.25, nw, PH * 0.28, PH * 0.03, lin(c, 0, py, 0, py + PH * 0.5, ['#F3D27A', '#B8862F']))
      text(c, pl, w / 2, py + PH * 0.39, { size: PH * 0.15, weight: 900, fam: 'serif', color: '#3A2400', maxW: nw * 0.85 })
      c.restore()
      // 话筒
      const mics = 7
      const mcols = ['#E11D48', '#2563EB', '#F59E0B', '#16A34A', '#7C3AED', '#0EA5E9', '#111827']
      for (let i = 0; i < mics; i++) {
        const km = m.k(0.8 + i * 0.1, 0.4, E.outBack)
        if (km <= 0) continue
        const a = ((i - (mics - 1) / 2) / mics) * 0.9
        const baseX = w / 2 + (i - (mics - 1) / 2) * PW * 0.035
        const baseY = py - PH * 0.02
        const len = PH * (0.75 + hash(i, 3) * 0.2) * km
        const tx = baseX + Math.sin(a) * len
        const ty = baseY - Math.cos(a) * len
        line(c, baseX, baseY, tx, ty, '#1F2937', Math.max(2, PW * 0.012))
        const mr = PW * 0.03
        dot(c, tx, ty, mr, '#2B2B2B')
        dot(c, tx - mr * 0.3, ty - mr * 0.3, mr * 0.35, 'rgba(255,255,255,0.18)')
        const cs = mr * 1.5
        c.save()
        c.translate(lerp(baseX, tx, 0.72), lerp(baseY, ty, 0.72))
        c.rotate(a)
        fillRR(c, -cs / 2, -cs / 2, cs, cs, cs * 0.12, mcols[i % mcols.length])
        c.restore()
      }
      // 闪光灯
      if (m.T > 1.2) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        for (let i = 0; i < 10; i++) {
          const slot = Math.floor(m.t * 3.2 + hash(i, 1) * 7)
          const on = hash(slot, i + 5) > 0.72
          if (!on) continue
          const ph = fract(m.t * 3.2 + hash(i, 1) * 7)
          const a = (1 - ph) * 0.9
          const fx = bx + BW * (0.05 + hash(slot, i) * 0.9)
          const fy = by + BH * (0.75 + hash(slot, i + 9) * 0.22)
          glow(c, fx, fy, BW * 0.06, '#FFFFFF', a)
          c.strokeStyle = rgba('#FFFFFF', a)
          c.lineWidth = Math.max(1, u * 0.2)
          c.beginPath()
          c.moveTo(fx - BW * 0.03, fy)
          c.lineTo(fx + BW * 0.03, fy)
          c.moveTo(fx, fy - BW * 0.03)
          c.lineTo(fx, fy + BW * 0.03)
          c.stroke()
        }
        c.restore()
      }
      // 顶部标题条
      const kt = m.k(0.5, 0.5, E.out4)
      if (kt > 0) {
        const fs = m.P ? u * 3.6 : u * 3
        const s = m.s('text')
        const tw = Math.min(BW, measure(c, s, { size: fs, weight: 900 }) + fs * 7.5)
        const ty = by - fs * 1.6
        c.save()
        c.beginPath()
        c.rect(w / 2 - tw / 2, ty - fs * 1.2, tw * kt, fs * 2.4)
        c.clip()
        fillRR(c, w / 2 - tw / 2, ty - fs, tw, fs * 2, 0, 'rgba(255,255,255,0.96)')
        fillRR(c, w / 2 - tw / 2, ty - fs, fs * 5, fs * 2, 0, acc)
        dot(c, w / 2 - tw / 2 + fs * 0.8, ty, fs * 0.25, rgba('#FFFFFF', 0.5 + 0.5 * Math.sin(m.t * 4)))
        text(c, '正在直播', w / 2 - tw / 2 + fs * 2.9, ty, { size: fs * 0.75, weight: 900, color: '#FFFFFF' })
        text(c, s, w / 2 - tw / 2 + fs * 5.6, ty, { size: fs, weight: 900, color: NAVY, align: 'left', maxW: tw - fs * 6.2 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'nw-world-clock',
    name: '世界时钟',
    cat: 'news',
    sec: 7,
    build: 2,
    note: '国际新闻世界时钟墙：一排（竖屏两排）圆形模拟时钟依次翻转出现，每个钟按各自时区走（时针、分针、红色秒针在跳），白天的城市是白色表盘、夜晚是深蓝表盘并在角上挂月亮，钟下写城市名、当地数字时间和与北京的时差；当前主报道城市的钟带强调色光圈。国际新闻、跨时区事件、全球同步直播、海外连线用',
    params: [P.text('data', '城市:时差（相对北京，小时）', '北京:0；伦敦:-7；纽约:-12；东京:+1；悉尼:+2'), P.text('time', '北京时间', '20:30:00'), P.num('pick', '主报道城市（第几个）', 3, 1, 6, 1), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const cities = items(m.s('data'), 6).map(kv).map(([k, v]) => ({ k, off: parseFloat(v.replace('＋', '+')) || 0 }))
      const n = Math.max(1, cities.length)
      const pick = Math.round(clamp(m.n('pick', 3), 1, n)) - 1
      const mm = m.s('time').match(/(\d{1,2})[:：](\d{2})(?:[:：](\d{2}))?/)
      const bj = (mm ? Number(mm[1]) * 3600 + Number(mm[2]) * 60 + Number(mm[3] ?? 0) : 72000) + m.T
      const perRow = m.P ? Math.ceil(n / 2) : n
      const rows = Math.ceil(n / perRow)
      const cellW = z.W / perRow
      const R = Math.min(cellW * 0.36, m.P ? u * 11 : u * 9)
      const cellH = R * 3.4
      const y0 = (m.P ? h * 0.44 : h * 0.48) - (rows * cellH) / 2
      cities.forEach((ct, i) => {
        const row = Math.floor(i / perRow)
        const col = i % perRow
        const inRow = Math.min(perRow, n - row * perRow)
        const cx = w / 2 + (col - (inRow - 1) / 2) * cellW
        const cy = y0 + row * cellH + R * 1.2
        const kc = m.k(0.2 + i * 0.12, 0.6, E.outBack)
        if (kc <= 0) return
        const secs = (((bj + ct.off * 3600) % 86400) + 86400) % 86400
        const hr = Math.floor(secs / 3600)
        const day = hr >= 6 && hr < 18
        c.save()
        c.translate(cx, cy)
        c.scale(Math.max(0.02, Math.abs(Math.cos((1 - clamp(kc)) * Math.PI / 2))) * Math.max(0.6, kc), Math.max(0.6, kc))
        c.translate(-cx, -cy)
        if (i === pick) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, cx, cy, R * 1.7, acc, 0.45)
          c.restore()
          c.strokeStyle = acc
          c.lineWidth = R * 0.08
          c.beginPath()
          c.arc(cx, cy, R * 1.1, 0, TAU)
          c.stroke()
        }
        shadow(c, 'rgba(0,0,0,0.45)', R * 0.25, R * 0.06)
        dot(c, cx, cy, R * 1.02, '#0A0F18')
        noShadow(c)
        clockFace(c, cx, cy, R, secs, day, acc)
        if (!day) {
          // 月亮
          const mx = cx + R * 0.72
          const my = cy - R * 0.72
          dot(c, mx, my, R * 0.22, '#FFE7A3')
          dot(c, mx + R * 0.09, my - R * 0.06, R * 0.18, '#0B1222')
        }
        c.restore()
        const p2 = (v: number): string => String(v).padStart(2, '0')
        const ts = `${p2(hr)}:${p2(Math.floor(secs / 60) % 60)}`
        const fs = R * 0.3
        text(c, ct.k, cx, cy + R * 1.45, { size: fs * 1.15, weight: 900, color: '#FFFFFF', a: clamp(kc), shadow: HALO, blur: u })
        text(c, ts, cx, cy + R * 1.95, { size: fs * 0.95, weight: 800, fam: 'num', color: i === pick ? acc : 'rgba(255,255,255,0.85)', a: clamp(kc), shadow: HALO, blur: u })
        const dd = ct.off === 0 ? '北京时间' : `${ct.off > 0 ? '+' : ''}${ct.off}h`
        text(c, dd, cx, cy + R * 2.38, { size: fs * 0.7, weight: 700, fam: 'num', color: 'rgba(255,255,255,0.6)', a: clamp(kc), shadow: HALO, blur: u })
      })
    }
  }),

  motion({
    id: 'nw-globe-locate',
    name: '卫星定位',
    cat: 'news',
    sec: 7,
    build: 3.2,
    note: '国际新闻「从太空定位」：一颗线框地球在画面中自转，自转减速后把目标经度转到正面，一个十字准星从地球外圈缩进到目标点，随后镜头「推进」——地球放大、准星外出现三层方框逐级收紧，经纬度数字滚动定格；最后目标点亮起脉冲红点并弹出国家/地区名标签。国际局势、海外突发、地缘新闻、航天发射地点用',
    params: [P.text('text', '地点', '中东 · 红海海域'), P.num('lat', '纬度', 20, -70, 70, 1), P.num('lon', '经度', 38, -180, 180, 1), P.text('sub', '小字', '多艘商船改道绕行好望角'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const lat = (clamp(m.n('lat', 20), -70, 70) * Math.PI) / 180
      const lon = (m.n('lon', 38) * Math.PI) / 180
      const R0 = m.P ? w * 0.36 : h * 0.34
      const kz = m.k(1.8, 1, E.io3)
      const R = R0 * lerp(1, 1.3, kz)
      const cx = w / 2
      const cy = m.P ? h * 0.44 : h * 0.5
      // 自转：从一个偏移量减速到让目标经度朝正面（rot = -lon）
      const ks = m.k(0, 1.8, E.out3)
      const rot = -lon + (1 - ks) * TAU * 0.9
      const tilt = lerp(0.3, -lat * 0.6, ks)
      // 目标点投影
      const px = Math.cos(lat) * Math.sin(lon + rot)
      const py0 = Math.sin(lat)
      const pz0 = Math.cos(lat) * Math.cos(lon + rot)
      const py = py0 * Math.cos(tilt) - pz0 * Math.sin(tilt)
      // 推进时把目标点移到中心
      const ox = -px * R * kz
      const oy = py * R * kz
      c.save()
      c.globalAlpha = m.A * kIn
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, cx + ox, cy + oy, R * 1.25, '#3BA4FF', 0.25)
      c.restore()
      dot(c, cx + ox, cy + oy, R, radial(c, cx + ox - R * 0.3, cy + oy - R * 0.3, R * 0.1, R, ['rgba(20,60,120,0.85)', 'rgba(6,18,40,0.92)']))
      wireGlobe(c, cx + ox, cy + oy, R, rot, '#6FC3FF', Math.max(1, u * 0.15), tilt)
      // 前半球的城市光点（随地球一起转）
      c.beginPath()
      for (let i = 0; i < 90; i++) {
        const la = (hash(i, 21) - 0.5) * 2.4
        const lo = hash(i, 22) * TAU
        const qx = Math.cos(la) * Math.sin(lo + rot)
        const qy0 = Math.sin(la)
        const qz0 = Math.cos(la) * Math.cos(lo + rot)
        const qy = qy0 * Math.cos(tilt) - qz0 * Math.sin(tilt)
        const qz = qy0 * Math.sin(tilt) + qz0 * Math.cos(tilt)
        if (qz < 0.05) continue
        const r = Math.max(0.8, R * 0.008 * (0.5 + qz))
        const x = cx + ox + qx * R
        const y = cy + oy - qy * R
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, TAU)
      }
      c.fillStyle = 'rgba(255,214,140,0.85)'
      c.fill()
      c.restore()
      const tx = cx + ox + px * R
      const ty = cy + oy - py * R
      // 准星
      const kc = m.k(1.1, 0.8, E.out3)
      if (kc > 0) {
        const cr = lerp(R0 * 1.2, R0 * 0.08, kc)
        c.save()
        c.strokeStyle = rgba('#FFFFFF', 0.9 * kc)
        c.lineWidth = Math.max(1.5, u * 0.25)
        c.beginPath()
        c.arc(tx, ty, cr, 0, TAU)
        c.moveTo(tx - cr * 1.6, ty)
        c.lineTo(tx - cr * 0.6, ty)
        c.moveTo(tx + cr * 0.6, ty)
        c.lineTo(tx + cr * 1.6, ty)
        c.moveTo(tx, ty - cr * 1.6)
        c.lineTo(tx, ty - cr * 0.6)
        c.moveTo(tx, ty + cr * 0.6)
        c.lineTo(tx, ty + cr * 1.6)
        c.stroke()
        c.restore()
      }
      // 三层方框收紧
      for (let i = 0; i < 3; i++) {
        const kb = m.k(2.2 + i * 0.18, 0.45, E.out3)
        if (kb <= 0) continue
        const s = R0 * (0.5 - i * 0.12) * lerp(1.6, 1, kb)
        const q = s * 0.3
        c.save()
        c.strokeStyle = rgba(i === 2 ? acc : '#FFFFFF', kb * (i === 2 ? 1 : 0.6))
        c.lineWidth = Math.max(1.5, u * (i === 2 ? 0.4 : 0.22))
        c.beginPath()
        for (const [sx, sy] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1]
        ]) {
          c.moveTo(tx + sx * s, ty + sy * (s - q))
          c.lineTo(tx + sx * s, ty + sy * s)
          c.lineTo(tx + sx * (s - q), ty + sy * s)
        }
        c.stroke()
        c.restore()
      }
      // 脉冲点
      const kp = m.k(2.6, 0.4, E.outBack)
      if (kp > 0) {
        for (let i = 0; i < 2; i++) {
          const p = fract((m.T - 2.6) * 0.7 + i * 0.5)
          c.save()
          c.strokeStyle = rgba(acc, 1 - p)
          c.lineWidth = Math.max(1.5, u * 0.3)
          c.beginPath()
          c.arc(tx, ty, R0 * (0.02 + p * 0.12), 0, TAU)
          c.stroke()
          c.restore()
        }
        dot(c, tx, ty, R0 * 0.025 * kp, acc)
      }
      // 坐标读数
      const fs = m.P ? u * 2.8 : u * 2.3
      const kd = m.k(1.4, 1.4, E.out3)
      const latS = `${Math.abs(m.n('lat', 20) * kd).toFixed(2)}°${m.n('lat', 20) >= 0 ? 'N' : 'S'}`
      const lonS = `${Math.abs(m.n('lon', 38) * kd).toFixed(2)}°${m.n('lon', 38) >= 0 ? 'E' : 'W'}`
      const rx = tx + R0 * 0.42
      text(c, `LAT ${latS}`, rx, ty - R0 * 0.3, { size: fs, weight: 700, fam: 'mono', color: '#BFE6FF', align: 'left', a: clamp(kd * 3), shadow: HALO, blur: u })
      text(c, `LON ${lonS}`, rx, ty - R0 * 0.3 + fs * 1.4, { size: fs, weight: 700, fam: 'mono', color: '#BFE6FF', align: 'left', a: clamp(kd * 3), shadow: HALO, blur: u })
      // 地点标签
      const kl = m.k(2.9, 0.5, E.out3)
      if (kl > 0) {
        const s = m.s('text')
        const ls = fs * 1.6
        const lw = measure(c, s, { size: ls, weight: 900 }) + ls * 1.4
        const lx = clamp(tx - lw / 2, w * 0.05, w * 0.95 - lw)
        const ly = ty + R0 * 0.48
        c.save()
        c.globalAlpha = m.A * kl
        fillRR(c, lx, ly, lw, ls * 1.8, 0, 'rgba(255,255,255,0.96)')
        fillRR(c, lx, ly, ls * 0.25, ls * 1.8, 0, acc)
        c.restore()
        text(c, s, lx + lw / 2 + ls * 0.1, ly + ls * 0.9, { size: ls, weight: 900, color: NAVY, a: kl })
        text(c, m.s('sub'), lx + lw / 2, ly + ls * 2.6, { size: fs, weight: 700, color: '#FFFFFF', a: kl, shadow: HALO, blur: u, maxW: w * 0.9 })
      }
    }
  }),

  motion({
    id: 'nw-phone-interview',
    name: '电话连线',
    cat: 'news',
    sec: 8,
    build: 2,
    note: '电视新闻「电话连线」画面：一块磨砂卡片中间是受访者的圆形头像位（可换图，没图就显示剪影），头像外两圈随说话音量起伏的声波环，下面一条实时滚动的语音波形（中间亮、两边淡）；左上角电话听筒图标 + 「电话连线」字样，右上角通话计时在走，卡片下方是受访者姓名和身份。无法到场的专家采访、目击者电话、远程连线用',
    params: [P.text('text', '受访者', '张建国'), P.text('sub', '身份', '目击者 · 事发地附近居民'), P.image('img', '头像'), P.accent('#22C55E')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#22C55E')
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const W = m.P ? z.W * 0.92 : Math.min(z.W * 0.5, h * 0.9)
      const H = W * 0.95
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.42 : h * 0.47) - H / 2 + (1 - kIn) * u * 4
      const fs = W * 0.045
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, fs * 1.2, { a: 0.9, tint: '#0B1220' })
      c.restore()
      // 听筒图标
      const ix = x0 + fs * 1.6
      const iy = y0 + fs * 1.6
      dot(c, ix, iy, fs * 0.9, acc)
      c.save()
      c.translate(ix, iy)
      c.rotate(-0.6)
      c.fillStyle = '#FFFFFF'
      fillRR(c, -fs * 0.18, -fs * 0.5, fs * 0.36, fs * 1, fs * 0.1, '#FFFFFF')
      fillRR(c, -fs * 0.3, -fs * 0.55, fs * 0.6, fs * 0.25, fs * 0.1, '#FFFFFF')
      fillRR(c, -fs * 0.3, fs * 0.3, fs * 0.6, fs * 0.25, fs * 0.1, '#FFFFFF')
      c.restore()
      text(c, '电话连线', ix + fs * 1.4, iy, { size: fs * 1.05, weight: 900, color: '#FFFFFF', align: 'left', a: kIn })
      const sec = Math.floor(Math.max(0, m.T - 0.4))
      text(c, `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`, x0 + W - fs * 1.2, iy, { size: fs, weight: 800, fam: 'num', color: acc, align: 'right', a: kIn })
      // 音量（确定性伪语音包络）
      const vol = (t: number): number => {
        const syl = 0.5 + 0.5 * Math.sin(t * 9.5) * Math.sin(t * 3.1 + 1)
        const gap = fract(t * 0.45) < 0.12 ? 0.1 : 1
        return clamp(syl * gap * (0.6 + 0.4 * hash(Math.floor(t * 8), 3)))
      }
      const v = vol(m.t)
      // 头像 + 声波环
      const R = W * 0.16
      const ax = w / 2
      const ay = y0 + H * 0.42
      for (let i = 2; i >= 1; i--) {
        const rr2 = R * (1 + i * 0.16 + v * 0.12 * i)
        dot(c, ax, ay, rr2, rgba(acc, (0.1 + v * 0.12) * kIn / i))
      }
      const ka = m.k(0.2, 0.5, E.outBack)
      c.save()
      c.translate(ax, ay)
      c.scale(ka, ka)
      const img = m.s('img').trim()
      c.save()
      c.beginPath()
      c.arc(0, 0, R, 0, TAU)
      c.clip()
      if (img) photo(c, img, -R, -R, R * 2, R * 2, R, 215)
      else {
        c.fillStyle = lin(c, 0, -R, 0, R, ['#3A4458', '#1C2230'])
        c.fillRect(-R, -R, R * 2, R * 2)
        // 剪影
        dot(c, 0, -R * 0.18, R * 0.36, '#0E121A')
        c.beginPath()
        c.ellipse(0, R * 0.75, R * 0.72, R * 0.55, 0, 0, TAU)
        c.fillStyle = '#0E121A'
        c.fill()
      }
      c.restore()
      c.strokeStyle = acc
      c.lineWidth = R * 0.05
      c.beginPath()
      c.arc(0, 0, R, 0, TAU)
      c.stroke()
      c.restore()
      // 滚动波形
      const wy = y0 + H * 0.74
      const ww = W - fs * 3
      const wx = x0 + fs * 1.5
      const N = 64
      const bw = ww / N
      c.beginPath()
      for (let i = 0; i < N; i++) {
        const t = m.t - (N - 1 - i) * 0.04
        const a = t < 0.4 ? 0.05 : vol(t)
        const bh = Math.max(fs * 0.12, a * fs * 2.4)
        c.rect(wx + i * bw + bw * 0.2, wy - bh / 2, bw * 0.6, bh)
      }
      c.fillStyle = lin(c, wx, 0, wx + ww, 0, [rgba(acc, 0.1), rgba(acc, 0.9), '#FFFFFF'])
      c.fill()
      // 姓名
      text(c, m.s('text'), w / 2, y0 + H - fs * 2.6, { size: fs * 1.4, weight: 900, color: '#FFFFFF', a: kIn })
      text(c, m.s('sub'), w / 2, y0 + H - fs * 1.1, { size: fs * 0.85, weight: 600, color: 'rgba(255,255,255,0.65)', a: kIn, maxW: W - fs * 2 })
    }
  }),

  motion({
    id: 'nw-wire-flash',
    name: '通讯社快讯',
    cat: 'news',
    sec: 8,
    build: 4,
    note: '通讯社电讯稿快讯：一张从电传打字机里吐出来的长条纸带（米白纸 + 两侧穿孔）从上往下慢慢送出，顶部红色「快讯 FLASH」戳记，电头「新华社北京 10 月 3 日电」先打出来，正文用等宽打字机字体一个字一个字敲出、每敲一下纸带微微一顿，光标块闪烁；末尾打出「（完）」并盖一个时间码。通讯社消息、权威发布、第一时间快讯、历史性时刻用',
    params: [P.text('head', '电头', '新华社北京 10 月 3 日电'), P.text('text', '正文', '记者从有关部门获悉，我国首个火星科研站今日正式建成并投入使用，首批六名科研人员已进驻。'), P.text('time', '时间码', '10-03 14:26'), P.accent(RED)],
    draw(m) {
      const { c, w, h } = m
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const PW = m.P ? w * 0.8 : h * 0.62
      const fs = PW * 0.05
      const lh = fs * 1.75
      const padX = PW * 0.12
      const tW = PW - padX * 2
      // 断行
      const body = m.s('text')
      const lines: string[] = []
      let cur = '　　'
      for (const ch of Array.from(body)) {
        if (measure(c, cur + ch, { size: fs, weight: 600, fam: 'mono' }) > tW) {
          lines.push(cur)
          cur = ch
        } else cur += ch
      }
      if (cur) lines.push(cur)
      lines.push('（完）')
      const head = m.s('head')
      const all = [head, ...lines]
      const total = all.reduce((s, l) => s + Array.from(l).length, 0)
      const t0 = 0.9
      const cps = Math.max(10, total / 3.2)
      const typed = Math.max(0, (m.T - t0) * cps)
      const nTyped = Math.floor(typed)
      // 当前打到第几行 → 纸带送出长度
      let acc2 = 0
      let curLine = 0
      for (let i = 0; i < all.length; i++) {
        const L = Array.from(all[i]).length
        if (nTyped < acc2 + L) {
          curLine = i
          break
        }
        acc2 += L
        curLine = i + 1
      }
      const jolt = fract(typed) < 0.2 && nTyped < total ? fs * 0.04 : 0
      const topH = fs * 5
      const fed = topH + lh * (Math.min(curLine, all.length) + 1.6)
      const visH = Math.min(fed, h * (m.P ? 0.62 : 0.72))
      const x0 = w / 2 - PW / 2
      const yTop = (m.P ? h * 0.16 : h * 0.1) - fs * 0.5
      const scroll = fed - visH
      // 打字机出纸口
      c.save()
      c.globalAlpha = m.A * kIn
      fillRR(c, x0 - PW * 0.06, yTop - fs * 1.6, PW * 1.12, fs * 1.8, fs * 0.4, lin(c, 0, yTop - fs * 1.6, 0, yTop + fs * 0.2, ['#3A3F48', '#16181D']))
      line(c, x0 - PW * 0.02, yTop, x0 + PW * 1.02, yTop, '#000000', Math.max(2, fs * 0.15))
      c.restore()
      c.save()
      c.beginPath()
      c.rect(x0 - fs, yTop, PW + fs * 2, visH + fs * 2)
      c.clip()
      c.translate(0, -scroll + jolt)
      const pH = fed
      shadow(c, 'rgba(0,0,0,0.4)', fs, fs * 0.3)
      c.fillStyle = lin(c, x0, 0, x0 + PW, 0, ['#EFE8D6', '#F8F3E6', '#EFE8D6'])
      c.fillRect(x0, yTop, PW, pH)
      noShadow(c)
      // 两侧穿孔
      c.beginPath()
      for (let y = yTop + fs * 0.6; y < yTop + pH; y += fs * 1.2) {
        c.moveTo(x0 + PW * 0.04 + fs * 0.22, y)
        c.arc(x0 + PW * 0.04, y, fs * 0.22, 0, TAU)
        c.moveTo(x0 + PW * 0.96 + fs * 0.22, y)
        c.arc(x0 + PW * 0.96, y, fs * 0.22, 0, TAU)
      }
      c.fillStyle = 'rgba(40,30,20,0.35)'
      c.fill()
      // 快讯戳
      const ks = m.k(0.4, 0.35, E.outBack)
      if (ks > 0) {
        c.save()
        c.translate(x0 + padX + fs * 3.2, yTop + fs * 2.4)
        c.rotate(-0.06)
        c.scale(ks, ks)
        strokeRR(c, -fs * 3.2, -fs * 1.1, fs * 6.4, fs * 2.2, fs * 0.2, acc, fs * 0.18)
        text(c, '快讯 FLASH', 0, fs * 0.05, { size: fs * 1.05, weight: 900, color: acc })
        c.restore()
      }
      text(c, m.s('time') ? `▸ ${m.s('time')}` : '', x0 + PW - padX, yTop + fs * 2.4, { size: fs * 0.8, weight: 700, fam: 'mono', color: '#7A6E58', align: 'right' })
      // 逐字
      // 光标停在最后一个已打出字的行尾
      let left = nTyped
      let cx = x0 + padX
      let cy = yTop + topH
      all.forEach((ln, i) => {
        const y = yTop + topH + lh * i
        const chars = Array.from(ln)
        const nShow = Math.max(0, Math.min(chars.length, left))
        left -= chars.length
        if (nShow <= 0) return
        const isHead = i === 0
        const isEnd = i === all.length - 1
        const tw = text(c, chars.slice(0, nShow).join(''), x0 + padX, y, { size: fs * (isHead ? 1.02 : 1), weight: isHead ? 900 : 600, fam: 'mono', color: isEnd ? acc : '#1F1A12', align: 'left' })
        cx = x0 + padX + tw
        cy = y
      })
      if (nTyped < total ? true : fract(m.t * 1.2) < 0.55) {
        c.fillStyle = 'rgba(31,26,18,0.85)'
        c.fillRect(cx + fs * 0.1, cy - fs * 0.6, fs * 0.55, fs * 1.2)
      }
      c.restore()
    }
  }),

  motion({
    id: 'nw-key-points',
    name: '要点速览',
    cat: 'news',
    sec: 8,
    build: 3.4,
    note: '「一图看懂」要点速览：顶部藏青标题带（左侧红色竖条 + 「要点速览」小标签 + 主题大字），下面三到五张要点卡依次从右侧插入（竖屏为竖向列表、横屏为横向等宽卡），每张卡左上大号描边序号 01/02/03、一句关键词粗体 + 一行补充说明，卡片底边一条进度细线随出现时间拉满；全部到齐后序号依次轻闪一遍。政策解读、会议精神、新规要点、事件三个关键点用',
    params: [P.text('text', '主题', '个税新规 3 个变化'), P.text('data', '要点（关键词:说明，分号分隔）', '起征点上调:每月 5000 元提高到 6000 元；专项扣除扩围:新增婴幼儿照护和职业培训；按年汇算:多退少补可在线办理'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const pts = items(m.s('data'), 5).map(kv)
      const n = Math.max(1, pts.length)
      const fs = m.P ? u * 3.2 : u * 3
      const W = m.P ? z.W : Math.min(z.W, u * 150)
      const x0 = w / 2 - W / 2
      const headH = fs * 3.6
      const gap = fs * 0.9
      const cardH = m.P ? fs * 6 : fs * 8.4
      const H = headH + gap + (m.P ? n * cardH + (n - 1) * gap : cardH)
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2
      // 标题带
      const kh = m.k(0, 0.5, E.out4)
      c.save()
      c.beginPath()
      c.rect(x0, y0, W * kh, headH)
      c.clip()
      fillRR(c, x0, y0, W, headH, 0, lin(c, x0, 0, x0 + W, 0, ['#123A7A', NAVY]))
      fillRR(c, x0, y0, fs * 0.35, headH, 0, acc)
      const tag = '要点速览'
      const tgw = measure(c, tag, { size: fs * 0.8, weight: 900 }) + fs * 1.2
      fillRR(c, x0 + fs * 1.2, y0 + headH / 2 - fs * 0.75, tgw, fs * 1.5, fs * 0.2, acc)
      text(c, tag, x0 + fs * 1.2 + tgw / 2, y0 + headH / 2, { size: fs * 0.8, weight: 900, color: '#FFFFFF' })
      text(c, m.s('text'), x0 + fs * 1.9 + tgw, y0 + headH / 2, { size: fs * 1.5, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - tgw - fs * 3 })
      c.restore()
      const cw = m.P ? W : (W - gap * (n - 1)) / n
      pts.forEach(([k, v], i) => {
        const t0 = 0.5 + i * 0.35
        const kc = m.k(t0, 0.55, E.out3)
        if (kc <= 0) return
        const x = m.P ? x0 : x0 + i * (cw + gap)
        const y = m.P ? y0 + headH + gap + i * (cardH + gap) : y0 + headH + gap
        const dx = (1 - kc) * W * 0.25
        c.save()
        c.globalAlpha = m.A * kc
        c.translate(dx, 0)
        shadow(c, 'rgba(0,0,0,0.3)', u * 1.5, u * 0.4)
        fillRR(c, x, y, cw, cardH, fs * 0.5, 'rgba(255,255,255,0.96)')
        noShadow(c)
        const kl = m.k(t0 + 0.2, 0.8, E.io2)
        fillRR(c, x, y + cardH - fs * 0.22, cw * kl, fs * 0.22, 0, acc)
        // 序号（描边空心字），全部到齐后轮流闪一下
        const flashT = 0.5 + n * 0.35 + 0.5 + i * 0.2
        const fl = m.T > flashT && m.T < flashT + 0.3 ? 1 : 0
        const ns = m.P ? fs * 2.6 : fs * 3
        const no = String(i + 1).padStart(2, '0')
        const nx = x + fs * 0.9
        const ny = m.P ? y + cardH / 2 : y + fs * 2.2
        if (fl) text(c, no, nx, ny, { size: ns, weight: 900, fam: 'num', color: acc, align: 'left' })
        else text(c, no, nx, ny, { size: ns, weight: 900, fam: 'num', color: 'rgba(0,0,0,0)', stroke: acc, sw: Math.max(1.5, ns * 0.05), align: 'left' })
        const tx = m.P ? x + fs * 1.4 + ns * 1.3 : x + fs * 0.9
        const ky = m.P ? y + cardH * 0.36 : y + fs * 4.6
        const tw = m.P ? x + cw - fs - tx : cw - fs * 1.8
        text(c, k, tx, ky, { size: fs * 1.2, weight: 900, color: NAVY, align: 'left', maxW: tw })
        // 说明：最多两行
        const vs = fs * 0.82
        const vl: string[] = []
        let cur = ''
        for (const ch of Array.from(v)) {
          if (cur && measure(c, cur + ch, { size: vs, weight: 600 }) > tw) {
            vl.push(cur)
            cur = ch
          } else cur += ch
        }
        if (cur) vl.push(cur)
        vl.slice(0, 2).forEach((s, j) => text(c, s, tx, ky + fs * 1.5 + j * vs * 1.45, { size: vs, weight: 600, color: '#4B5563', align: 'left' }))
        c.restore()
      })
    }
  }),

  motion({
    id: 'nw-netizen-comments',
    name: '网友热评',
    cat: 'news',
    sec: 8,
    build: 3.4,
    note: '新闻里的「网友热评」：画面一侧竖排堆叠几条社交平台评论卡（彩色首字头像、昵称、IP 属地、评论内容），一条条从下面冒上来把旧的往上顶，新卡出现时点赞数字从 0 往上跳、小红心「啵」地放大一下；点赞最高的那条挂金色「热评」角标，最上面的旧卡渐隐出画。舆论反应、网友怎么看、街头采访替代、观点碰撞用',
    params: [P.text('data', '评论（昵称:内容:点赞，分号分隔）', '小林同学:终于等到这一天，必须点赞！:2.3万；北方的狼:希望落实到位，别只是说说:1.8万；吃瓜群众:我就想知道什么时候到我们这里:9621；理性路人:利好普通人，支持:5832'), P.text('ip', 'IP 属地（逗号分隔）', '广东,北京,四川,浙江'), P.accent('#FF2D55')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF2D55')
      const list = items(m.s('data'), 6).map((s) => {
        const p = s.split(/[:：]/).map((x) => x.trim())
        return { nick: p[0] ?? '', body: p[1] ?? '', like: p[2] ?? '0' }
      })
      if (!list.length) return
      const ips = m.s('ip').split(/[,，、\s]+/).filter(Boolean)
      const W = m.P ? z.W : Math.min(z.W * 0.42, u * 80)
      const fs = m.P ? u * 3 : u * 2.3
      const x0 = m.P ? w / 2 - W / 2 : z.R - W
      const cardH = fs * 5.6
      const gap = fs * 0.8
      const baseY = m.P ? h * 0.72 : h * 0.8
      const per = 0.9
      const val = (s: string): number => (parseFloat(s) || 0) * (s.includes('万') ? 10000 : 1)
      const top = list.reduce((b, r, i) => (val(r.like) > val(list[b].like) ? i : b), 0)
      const pal = ['#F97316', '#3B82F6', '#10B981', '#A855F7', '#EF4444', '#0EA5E9']
      list.forEach((r, i) => {
        const ka = m.k(0.2 + i * per, 0.5, E.outBack)
        if (ka <= 0) return
        // 后面每来一条，自己就往上移一格
        let shift = 0
        for (let j = i + 1; j < list.length; j++) shift += clamp(m.k(0.2 + j * per, 0.5, E.out3))
        const y = baseY - cardH - shift * (cardH + gap) + (1 - clamp(ka)) * cardH
        const fade = clamp((y - (m.P ? h * 0.12 : h * 0.06)) / (cardH * 0.8))
        if (fade <= 0) return
        c.save()
        c.globalAlpha = m.A * clamp(ka) * fade
        shadow(c, 'rgba(0,0,0,0.3)', u * 1.5, u * 0.4)
        fillRR(c, x0, y, W, cardH, fs * 0.8, 'rgba(255,255,255,0.97)')
        noShadow(c)
        const ax = x0 + fs * 1.7
        const ay = y + fs * 1.7
        dot(c, ax, ay, fs * 0.95, pal[i % pal.length])
        text(c, Array.from(r.nick)[0] ?? '', ax, ay + fs * 0.03, { size: fs * 0.95, weight: 900, color: '#FFFFFF' })
        const nw = text(c, r.nick, ax + fs * 1.4, ay - fs * 0.35, { size: fs * 0.85, weight: 800, color: '#374151', align: 'left', maxW: W * 0.45 })
        text(c, `IP 属地：${ips[i % Math.max(1, ips.length)] ?? '未知'}`, ax + fs * 1.4, ay + fs * 0.6, { size: fs * 0.62, weight: 600, color: '#9CA3AF', align: 'left' })
        if (i === top) {
          const hx = ax + fs * 1.6 + nw
          fillRR(c, hx, ay - fs * 0.9, fs * 2.2, fs * 1.1, fs * 0.25, lin(c, hx, 0, hx + fs * 2.2, 0, ['#FFD34D', '#F59E0B']))
          text(c, '热评', hx + fs * 1.1, ay - fs * 0.35, { size: fs * 0.65, weight: 900, color: '#5A3B00' })
        }
        text(c, r.body, x0 + fs * 1.1, y + fs * 4.1, { size: fs * 0.95, weight: 700, color: '#111827', align: 'left', maxW: W - fs * 2.2 })
        // 点赞
        const kl = m.k(0.4 + i * per, 0.6, E.out3)
        const lv = val(r.like) * kl
        const ls = lv >= 10000 ? `${(lv / 10000).toFixed(1)}万` : String(Math.round(lv))
        const pop = 1 + Math.sin(clamp((m.T - 0.4 - i * per) / 0.3) * Math.PI) * 0.4
        const hx = x0 + W - fs * 1.2
        text(c, ls, hx - fs * 1.1, ay, { size: fs * 0.75, weight: 700, fam: 'num', color: '#6B7280', align: 'right' })
        const hr = fs * 0.32 * pop
        c.beginPath()
        c.moveTo(hx, ay + hr * 0.9)
        c.bezierCurveTo(hx - hr * 1.6, ay - hr * 0.2, hx - hr * 0.8, ay - hr * 1.5, hx, ay - hr * 0.5)
        c.bezierCurveTo(hx + hr * 0.8, ay - hr * 1.5, hx + hr * 1.6, ay - hr * 0.2, hx, ay + hr * 0.9)
        c.fillStyle = acc
        c.fill()
        c.restore()
      })
    }
  }),

  motion({
    id: 'nw-alert-level',
    name: '预警信号',
    cat: 'news',
    sec: 7,
    build: 2.4,
    note: '气象 / 灾害预警发布：上下两条黄黑相间的斜纹警示带从两侧滑入并持续向一侧流动，中间是官方预警信号图标——一个按等级上色（蓝 / 黄 / 橙 / 红）的方形徽标，里面是灾种图形（台风螺旋 / 暴雨雨滴 / 高温温度计）和「台风 橙色预警」字样，四周一圈警示光脉冲一下下闪；右侧写发布单位、影响区域和防御指引。台风暴雨高温预警、安全提醒、紧急通知用',
    params: [
      P.pick('kind', '灾种', 'typhoon', [
        ['typhoon', '台风'],
        ['rain', '暴雨'],
        ['heat', '高温']
      ]),
      P.pick('level', '等级', 'orange', [
        ['blue', '蓝色'],
        ['yellow', '黄色'],
        ['orange', '橙色'],
        ['red', '红色']
      ]),
      P.text('text', '发布单位', '浙江省气象台 10 月 3 日 14 时发布'),
      P.text('sub', '影响与指引', '预计 12 小时内沿海风力达 10 级以上，请停止户外作业、加固门窗')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const LV: Record<string, [string, string]> = { blue: ['#1D6FE0', '蓝色'], yellow: ['#F5C400', '黄色'], orange: ['#FF7A00', '橙色'], red: ['#E5202A', '红色'] }
      const KD: Record<string, string> = { typhoon: '台风', rain: '暴雨', heat: '高温' }
      const lvKey = m.s('level') in LV ? m.s('level') : 'orange'
      const kind = m.s('kind') in KD ? m.s('kind') : 'typhoon'
      const [col, lvName] = LV[lvKey]
      const cy = m.P ? h * 0.44 : h * 0.5
      const bandH = m.P ? u * 4.5 : u * 3.6
      const S = m.P ? w * 0.34 : h * 0.3
      const blockH = m.P ? S * 2.3 : S * 1.3
      // 警示带
      const band = (y: number, dir: number, k: number): void => {
        c.save()
        c.beginPath()
        c.rect(dir > 0 ? 0 : w * (1 - k), y, w * k, bandH)
        c.clip()
        c.fillStyle = '#FFD400'
        c.fillRect(0, y, w, bandH)
        c.beginPath()
        const st = bandH * 1.2
        const off = fract(m.t * 0.6 * dir) * st * 2
        for (let x = -st * 2 + off; x < w + st; x += st * 2) {
          c.moveTo(x, y + bandH)
          c.lineTo(x + bandH, y)
          c.lineTo(x + bandH + st, y)
          c.lineTo(x + st, y + bandH)
          c.closePath()
        }
        c.fillStyle = '#111111'
        c.fill()
        c.restore()
      }
      const kb = m.k(0, 0.6, E.out4)
      band(cy - blockH / 2 - bandH * 1.6, 1, kb)
      band(cy + blockH / 2 + bandH * 0.6, -1, kb)
      // 中间暗底
      c.save()
      c.globalAlpha = m.A * kIn
      c.fillStyle = 'rgba(8,10,14,0.82)'
      c.fillRect(0, cy - blockH / 2 - bandH * 0.6, w, blockH + bandH * 1.2)
      c.restore()
      // 徽标
      const bx = m.P ? w / 2 : z.L + S * 0.75
      const by = m.P ? cy - blockH / 2 + S * 0.6 : cy
      const ki = m.k(0.4, 0.5, E.outBack)
      const pulse = fract(m.t * 1.2)
      if (ki > 0) {
        c.save()
        c.strokeStyle = rgba(col, (1 - pulse) * 0.9)
        c.lineWidth = S * 0.03
        const ps = S * (0.5 + pulse * 0.25)
        strokeRR(c, bx - ps, by - ps, ps * 2, ps * 2, S * 0.1, rgba(col, (1 - pulse) * 0.9), S * 0.03)
        c.restore()
        c.save()
        c.translate(bx, by)
        c.scale(ki, ki)
        const B = S * 0.48
        shadow(c, rgba(col, 0.7), S * 0.15)
        fillRR(c, -B, -B, B * 2, B * 2, B * 0.18, lin(c, 0, -B, 0, B, [shade(col, 0.15), shade(col, -0.15)]))
        noShadow(c)
        strokeRR(c, -B * 0.9, -B * 0.9, B * 1.8, B * 1.8, B * 0.14, 'rgba(255,255,255,0.85)', B * 0.04)
        const gy = -B * 0.18
        c.save()
        c.strokeStyle = '#FFFFFF'
        c.fillStyle = '#FFFFFF'
        c.lineWidth = B * 0.09
        c.lineCap = 'round'
        if (kind === 'typhoon') {
          // 台风符号：中心圆环 + 上下两条中心对称的弯钩（填充月牙形）
          c.translate(0, gy)
          c.rotate(-m.t * 2.5)
          for (const sd of [1, -1]) {
            c.save()
            c.scale(sd, sd)
            c.beginPath()
            c.moveTo(-B * 0.17, 0)
            c.quadraticCurveTo(-B * 0.2, -B * 0.34, B * 0.34, -B * 0.4)
            c.quadraticCurveTo(B * 0.02, -B * 0.26, B * 0.17, 0)
            c.closePath()
            c.fill()
            c.restore()
          }
          // 中心圆环压在弯钩上面（白环 + 底色孔）
          dot(c, 0, 0, B * 0.19, '#FFFFFF')
          dot(c, 0, 0, B * 0.09, col)
        } else if (kind === 'rain') {
          for (let i = 0; i < 3; i++) {
            const dx = (i - 1) * B * 0.32
            const dy = gy + (i % 2 ? B * 0.08 : -B * 0.05) + fract(m.t * 1.5 + i * 0.3) * B * 0.12
            c.beginPath()
            c.moveTo(dx, dy - B * 0.22)
            c.bezierCurveTo(dx + B * 0.14, dy, dx + B * 0.12, dy + B * 0.14, dx, dy + B * 0.14)
            c.bezierCurveTo(dx - B * 0.12, dy + B * 0.14, dx - B * 0.14, dy, dx, dy - B * 0.22)
            c.fill()
          }
        } else {
          fillRR(c, -B * 0.07, gy - B * 0.36, B * 0.14, B * 0.5, B * 0.07, '#FFFFFF')
          dot(c, 0, gy + B * 0.2, B * 0.15, '#FFFFFF')
          const lvl = 0.5 + 0.3 * Math.sin(m.t * 2)
          fillRR(c, -B * 0.035, gy + B * 0.14 - B * 0.42 * lvl, B * 0.07, B * 0.42 * lvl, B * 0.03, col)
          dot(c, 0, gy + B * 0.2, B * 0.09, col)
        }
        c.restore()
        text(c, `${KD[kind]}${lvName}`, 0, B * 0.48, { size: B * 0.26, weight: 900, color: '#FFFFFF', maxW: B * 1.7 })
        text(c, '预警', 0, B * 0.74, { size: B * 0.17, weight: 800, color: 'rgba(255,255,255,0.9)', ls: B * 0.04 })
        c.restore()
      }
      // 文字
      const kt = m.k(0.8, 0.6, E.out3)
      const tx = m.P ? z.L : bx + S * 0.75
      const tw = m.P ? z.W : z.R - tx
      const ty = m.P ? by + S * 0.75 : cy - S * 0.35
      const fs = m.P ? u * 3.4 : u * 3
      const al = m.P ? 'center' : 'left'
      const ax = m.P ? w / 2 : tx
      text(c, `${KD[kind]}${lvName}预警`, ax, ty, { size: fs * 1.8, weight: 900, color: col, align: al, a: kt, maxW: tw })
      text(c, m.s('text'), ax, ty + fs * 1.9, { size: fs * 0.85, weight: 700, color: 'rgba(255,255,255,0.75)', align: al, a: kt, maxW: tw })
      // 指引：最多两行
      const sub = m.s('sub')
      const sl: string[] = []
      let cur = ''
      for (const ch of Array.from(sub)) {
        if (cur && measure(c, cur + ch, { size: fs, weight: 800 }) > tw) {
          sl.push(cur)
          cur = ch
        } else cur += ch
      }
      if (cur) sl.push(cur)
      const ks = m.k(1.1, 0.6, E.out3)
      sl.slice(0, 2).forEach((s, i) => text(c, s, ax, ty + fs * 3.4 + i * fs * 1.45, { size: fs, weight: 800, color: '#FFFFFF', align: al, a: ks }))
    }
  }),

  motion({
    id: 'nw-follow-up',
    name: '持续关注',
    cat: 'news',
    sec: 7,
    build: 3,
    note: '「本台将持续关注」事件进展条：一块横向（竖屏为纵向）的进度步骤条，几个阶段节点（如 已报案 → 调查中 → 已立案 → 待宣判）用圆角胶囊串起来，已完成的节点依次变成强调色并打勾、连线随之充满，当前所在的节点外圈一直在呼吸闪烁并标「进行中」，后续节点灰色虚线；上方「持续关注」红色标签带眼睛图标，下方一行最新更新时间。案件进展、事件追踪、工程进度、政策落地跟进用',
    params: [P.text('text', '事件', '某地校园食品安全事件'), P.text('data', '阶段（分号分隔）', '网友曝光；部门介入；立案调查；结果公布；整改验收'), P.num('step', '当前第几步', 3, 1, 8, 1), P.text('sub', '更新时间', '最近更新：10 月 3 日 18:00'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const st = items(m.s('data'), 7)
      const n = Math.max(1, st.length)
      const cur = Math.round(clamp(m.n('step', 3), 1, n)) - 1
      const fs = m.P ? u * 3.2 : u * 2.6
      const W = m.P ? z.W : Math.min(z.W, u * 150)
      const x0 = w / 2 - W / 2
      const H = m.P ? fs * 6 + n * fs * 4.2 : fs * 12.5
      const y0 = (m.P ? h * 0.45 : h * 0.5) - H / 2
      c.save()
      c.globalAlpha = m.A * kIn
      glass(c, x0, y0, W, H, fs, { a: 0.92, tint: '#0B1220' })
      c.restore()
      // 标签 + 眼睛图标
      const lbl = '持续关注'
      const lw = measure(c, lbl, { size: fs * 0.9, weight: 900 }) + fs * 3
      fillRR(c, x0 + fs * 1.2, y0 + fs * 1.1, lw, fs * 1.8, fs * 0.25, acc)
      const ex = x0 + fs * 2.2
      const ey = y0 + fs * 2
      c.save()
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(1.2, fs * 0.1)
      c.beginPath()
      c.moveTo(ex - fs * 0.55, ey)
      c.quadraticCurveTo(ex, ey - fs * 0.55, ex + fs * 0.55, ey)
      c.quadraticCurveTo(ex, ey + fs * 0.55, ex - fs * 0.55, ey)
      c.stroke()
      c.restore()
      dot(c, ex, ey, fs * 0.18 * (fract(m.t / 3) < 0.05 ? 0.2 : 1), '#FFFFFF')
      text(c, lbl, ex + fs * 0.9, ey, { size: fs * 0.9, weight: 900, color: '#FFFFFF', align: 'left' })
      text(c, m.s('text'), x0 + fs * 1.6 + lw, ey, { size: fs * 1.15, weight: 900, color: '#FFFFFF', align: 'left', a: kIn, maxW: W - lw - fs * 3 })
      const t0 = 0.5
      const per = 0.4
      const fillTo = clamp((m.T - t0) / (per * Math.max(1, cur)))
      const pos = (i: number): [number, number] =>
        m.P ? [x0 + fs * 2.6, y0 + fs * 5.4 + i * fs * 4.2] : [x0 + fs * 2.8 + ((W - fs * 5.6) * i) / Math.max(1, n - 1), y0 + fs * 6.4]
      // 连线
      for (let i = 0; i < n - 1; i++) {
        const [ax, ay] = pos(i)
        const [bx, by] = pos(i + 1)
        if (i < cur) {
          const segK = clamp(fillTo * cur - i)
          line(c, ax, ay, bx, by, 'rgba(255,255,255,0.15)', Math.max(2, fs * 0.2))
          if (segK > 0) line(c, ax, ay, lerp(ax, bx, segK), lerp(ay, by, segK), acc, Math.max(2, fs * 0.2))
        } else {
          c.save()
          c.setLineDash([fs * 0.3, fs * 0.3])
          line(c, ax, ay, bx, by, 'rgba(255,255,255,0.3)', Math.max(1.5, fs * 0.12))
          c.restore()
        }
      }
      st.forEach((s, i) => {
        const [x, y] = pos(i)
        const reached = i < cur ? fillTo * cur >= i : i === cur ? fillTo >= 1 : false
        const done = i < cur && reached
        const now = i === cur
        const r = fs * 0.85
        if (now) {
          const br = 0.5 + 0.5 * Math.sin(m.t * 4)
          c.save()
          c.strokeStyle = rgba(acc, 0.4 + 0.4 * br)
          c.lineWidth = fs * 0.18
          c.beginPath()
          c.arc(x, y, r * (1.35 + 0.15 * br), 0, TAU)
          c.stroke()
          c.restore()
        }
        dot(c, x, y, r, done ? acc : now && reached ? '#FFFFFF' : '#1F2937')
        c.save()
        c.strokeStyle = done || now ? acc : 'rgba(255,255,255,0.3)'
        c.lineWidth = Math.max(1.5, fs * 0.12)
        c.beginPath()
        c.arc(x, y, r, 0, TAU)
        c.stroke()
        c.restore()
        if (done) {
          c.save()
          c.strokeStyle = '#FFFFFF'
          c.lineWidth = fs * 0.16
          c.lineCap = 'round'
          c.lineJoin = 'round'
          c.beginPath()
          c.moveTo(x - r * 0.4, y)
          c.lineTo(x - r * 0.1, y + r * 0.3)
          c.lineTo(x + r * 0.42, y - r * 0.32)
          c.stroke()
          c.restore()
        } else text(c, String(i + 1), x, y + fs * 0.03, { size: fs * 0.85, weight: 900, fam: 'num', color: now ? acc : 'rgba(255,255,255,0.5)' })
        const lx = m.P ? x + fs * 1.6 : x
        const ly = m.P ? y : y + fs * 2
        const al = m.P ? 'left' : 'center'
        text(c, s, lx, ly, { size: fs * (now ? 1.05 : 0.95), weight: now ? 900 : 700, color: done || now ? '#FFFFFF' : 'rgba(255,255,255,0.5)', align: al, a: kIn, maxW: m.P ? W - fs * 8 : (W - fs * 5.6) / Math.max(1, n - 1) })
        if (now && reached) {
          const tg = '进行中'
          const tw = measure(c, tg, { size: fs * 0.7, weight: 900 }) + fs
          const tx = m.P ? x0 + W - fs * 1.2 - tw : x - tw / 2
          const ty = m.P ? y - fs * 0.65 : y + fs * 3.2
          fillRR(c, tx, ty, tw, fs * 1.3, fs * 0.65, rgba(acc, 0.9))
          text(c, tg, tx + tw / 2, ty + fs * 0.65, { size: fs * 0.7, weight: 900, color: '#FFFFFF' })
        }
      })
      text(c, m.s('sub'), x0 + W - fs * 1.2, y0 + H - fs * 1, { size: fs * 0.7, weight: 600, color: 'rgba(255,255,255,0.5)', align: 'right', a: m.k(1.5, 0.5), maxW: W - fs * 2 })
    }
  }),

  motion({
    id: 'nw-intro-stinger',
    name: '新闻片头',
    cat: 'news',
    sec: 5,
    build: 2.6,
    exit: 0.3,
    note: '新闻栏目片头 Stinger：画面压成深藏青，中心一颗发光线框地球自转，三条倾斜的光轨圆环绕着它高速旋转并拖出光尾，同时一束束放射状光线从中心喷出；随后一块红色斜切大标版从左侧切入盖住地球下半部，白色超粗体栏目名逐字砸下，下方一条金线拉开带出英文副名，最后整体一道白光扫过定格。栏目开场、新闻合集片头、整点新闻、专题导视用',
    params: [P.text('text', '栏目名', '今日焦点'), P.text('sub', '英文副名', 'FOCUS TODAY'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.4, E.out2)
      if (kIn <= 0) return
      c.fillStyle = rgba('#03102A', 0.9 * kIn)
      c.fillRect(0, 0, w, h)
      const cx = w / 2
      const cy = m.P ? h * 0.42 : h * 0.45
      const R = m.P ? w * 0.26 : h * 0.24
      // 放射光
      c.save()
      c.globalCompositeOperation = 'lighter'
      const kr = m.k(0.1, 1.2, E.out2)
      c.beginPath()
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU + m.t * 0.15
        const wd = 0.03 + hash(i, 3) * 0.04
        c.moveTo(cx, cy)
        c.arc(cx, cy, Math.max(w, h) * kr, a - wd, a + wd)
        c.closePath()
      }
      c.fillStyle = radial(c, cx, cy, R * 0.5, Math.max(w, h) * 0.7, [rgba('#3B82F6', 0.22 * kIn), rgba('#3B82F6', 0)])
      c.fill()
      glow(c, cx, cy, R * 1.8, '#2B6CFF', 0.5 * kIn)
      c.restore()
      wireGlobe(c, cx, cy, R * (0.8 + 0.2 * kIn), m.t * 1.2, '#8EC5FF', Math.max(1, u * 0.18))
      // 光轨圆环
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 3; i++) {
        const tilt = [0.35, -0.5, 1.2][i]
        const rr2 = R * (1.25 + i * 0.12)
        const head = m.t * (2.2 + i * 0.5) + i * 2
        c.save()
        c.translate(cx, cy)
        c.rotate(tilt)
        c.scale(1, 0.28)
        c.strokeStyle = rgba('#8EC5FF', 0.2 * kIn)
        c.lineWidth = Math.max(1, u * 0.15) / 0.28
        c.beginPath()
        c.arc(0, 0, rr2, 0, TAU)
        c.stroke()
        for (let s = 0; s < 14; s++) {
          const a0 = head - s * 0.07
          c.strokeStyle = rgba(i === 0 ? '#FFFFFF' : '#7DB4FF', (1 - s / 14) * 0.85 * kIn)
          c.lineWidth = (Math.max(1.5, u * 0.5) * (1 - s / 16)) / 0.28
          c.beginPath()
          c.arc(0, 0, rr2, a0 - 0.08, a0)
          c.stroke()
        }
        c.restore()
      }
      c.restore()
      // 标版
      const kb = m.k(1.1, 0.5, E.out4)
      if (kb > 0) {
        const s = m.s('text')
        const ts0 = m.P ? u * 13 : u * 12
        const ts = Math.min(ts0, (ts0 * z.W * 0.8) / Math.max(1, measure(c, s, { size: ts0, weight: 900, ls: ts0 * 0.06 })))
        const bh = ts * 1.6
        const by = cy + R * 0.55
        const bw = Math.min(w * 1.1, measure(c, s, { size: ts, weight: 900, ls: ts * 0.06 }) + ts * 3)
        const bx = w / 2 - bw / 2
        c.save()
        c.beginPath()
        c.rect(0, by - bh, (bx + bw + bh) * kb, bh * 3)
        c.clip()
        shadow(c, 'rgba(0,0,0,0.5)', u * 3, u)
        slab(c, bx, by, bw, bh, bh * 0.3, lin(c, bx, by, bx, by + bh, [shade(acc, 0.12), shade(acc, -0.25)]))
        noShadow(c)
        c.restore()
        // 逐字砸下
        const chars = Array.from(s)
        const tw = measure(c, s, { size: ts, weight: 900, ls: ts * 0.06 })
        let x = w / 2 - tw / 2
        chars.forEach((ch, i) => {
          const kc = m.k(1.35 + i * 0.08, 0.3, E.outBack)
          const cw = measure(c, ch, { size: ts, weight: 900, ls: ts * 0.06 })
          if (kc > 0) {
            c.save()
            c.translate(x + cw / 2, by + bh / 2)
            const sc = lerp(2.2, 1, clamp(kc))
            c.scale(sc, sc)
            text(c, ch, 0, 0, { size: ts, weight: 900, color: '#FFFFFF', a: clamp(kc * 2), shadow: 'rgba(0,0,0,0.35)', blur: ts * 0.1 })
            c.restore()
          }
          x += cw
        })
        const kl = m.k(1.6 + chars.length * 0.08, 0.5, E.out3)
        const ly = by + bh + ts * 0.35
        line(c, w / 2 - bw * 0.4 * kl, ly, w / 2 + bw * 0.4 * kl, ly, GOLD, Math.max(2, u * 0.35))
        text(c, m.s('sub'), w / 2, ly + ts * 0.4, { size: ts * 0.26, weight: 800, fam: 'en', color: GOLD, a: kl, ls: ts * 0.12 })
        // 白光扫过
        const ks = m.k(2.3, 0.5, E.io2)
        if (ks > 0 && ks < 1) {
          const gx = bx + (bw + bh) * ks
          c.save()
          c.beginPath()
          c.rect(bx, by, bw + bh, bh)
          c.clip()
          c.globalCompositeOperation = 'lighter'
          c.fillStyle = lin(c, gx - bh, 0, gx + bh * 0.3, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)'])
          c.fillRect(bx, by, bw + bh, bh)
          c.restore()
        }
      }
    }
  }),

  motion({
    id: 'nw-source-tag',
    name: '画面来源',
    cat: 'news',
    sec: 6,
    build: 1.2,
    note: '新闻画面角落的来源标注：左上角（可选右上）一枚低调的半透明小标签，左侧一个小图标按来源类型切换——摄像机（现场画面）、手机（网友拍摄）、监控摄像头（监控画面）、地球（外媒画面），右侧两行字「画面来源」+ 来源名；监控类型会额外显示一行跳动的录像时间码和闪烁 REC 红点。进场时先出现一道细竖线再横向展开，不抢主体。网友视频、监控画面、外媒素材、资料画面的版权与来源标注用',
    params: [
      P.pick('kind', '来源类型', 'phone', [
        ['camera', '现场画面'],
        ['phone', '网友拍摄'],
        ['cctv', '监控画面'],
        ['globe', '外媒画面']
      ]),
      P.text('text', '来源名', '网友 @江边的风 拍摄'),
      P.pick('side', '位置', 'left', [
        ['left', '左上'],
        ['right', '右上']
      ]),
      P.text('time', '监控时间码', '2026-10-02 23:41:07'),
      P.accent('#FFFFFF')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FFFFFF')
      const kl = m.k(0, 0.3, E.out3)
      if (kl <= 0) return
      const kind = m.s('kind')
      const right = m.s('side') === 'right'
      const fs = m.P ? u * 2.7 : u * 2.2
      const lab = kind === 'camera' ? '现场画面' : kind === 'cctv' ? '监控画面' : kind === 'globe' ? '外媒画面' : '画面来源'
      const src = m.s('text')
      const bw = Math.max(measure(c, lab, { size: fs * 0.8, weight: 700 }), measure(c, src, { size: fs, weight: 800 })) + fs * 4
      const bh = fs * 3.2
      const mx = m.P ? w * 0.05 : w * 0.035
      const my = m.P ? h * 0.06 : h * 0.07
      const x0 = right ? w - mx - bw : mx
      const y0 = my
      const kw = m.k(0.2, 0.45, E.out4)
      // 竖线
      line(c, right ? x0 + bw : x0, y0 + bh * (1 - kl), right ? x0 + bw : x0, y0 + bh, rgba(acc, 0.9), Math.max(2, fs * 0.15))
      if (kw > 0) {
        c.save()
        c.beginPath()
        if (right) c.rect(x0 + bw * (1 - kw), y0, bw * kw, bh * 2)
        else c.rect(x0, y0, bw * kw, bh * 2)
        c.clip()
        fillRR(c, x0, y0, bw, bh, 0, 'rgba(0,0,0,0.42)')
        // 图标
        const ix = right ? x0 + bw - fs * 1.7 : x0 + fs * 1.7
        const iy = y0 + bh / 2
        const s = fs * 0.9
        c.save()
        c.strokeStyle = acc
        c.fillStyle = acc
        c.lineWidth = Math.max(1.2, fs * 0.1)
        c.lineJoin = 'round'
        if (kind === 'camera') {
          strokeRR(c, ix - s * 0.75, iy - s * 0.42, s * 1.05, s * 0.84, s * 0.12, acc, Math.max(1.2, fs * 0.1))
          c.beginPath()
          c.moveTo(ix + s * 0.35, iy - s * 0.12)
          c.lineTo(ix + s * 0.75, iy - s * 0.38)
          c.lineTo(ix + s * 0.75, iy + s * 0.38)
          c.lineTo(ix + s * 0.35, iy + s * 0.12)
          c.closePath()
          c.stroke()
        } else if (kind === 'phone') {
          strokeRR(c, ix - s * 0.36, iy - s * 0.65, s * 0.72, s * 1.3, s * 0.14, acc, Math.max(1.2, fs * 0.1))
          dot(c, ix, iy + s * 0.48, s * 0.07, acc)
        } else if (kind === 'cctv') {
          c.save()
          c.translate(ix, iy)
          c.rotate(0.35)
          strokeRR(c, -s * 0.7, -s * 0.28, s * 1.2, s * 0.56, s * 0.1, acc, Math.max(1.2, fs * 0.1))
          c.restore()
          c.beginPath()
          c.moveTo(ix - s * 0.15, iy + s * 0.3)
          c.lineTo(ix - s * 0.15, iy + s * 0.7)
          c.lineTo(ix - s * 0.6, iy + s * 0.7)
          c.stroke()
        } else {
          c.beginPath()
          c.arc(ix, iy, s * 0.62, 0, TAU)
          c.moveTo(ix - s * 0.62, iy)
          c.lineTo(ix + s * 0.62, iy)
          c.ellipse(ix, iy, s * 0.28, s * 0.62, 0, 0, TAU)
          c.stroke()
        }
        c.restore()
        const tx = right ? x0 + bw - fs * 3.2 : x0 + fs * 3.2
        const al = right ? 'right' : 'left'
        text(c, lab, tx, y0 + bh * 0.32, { size: fs * 0.8, weight: 700, color: rgba(acc, 0.75), align: al })
        text(c, src, tx, y0 + bh * 0.68, { size: fs, weight: 800, color: acc, align: al, shadow: HALO, blur: u * 0.5 })
        c.restore()
      }
      if (kind === 'cctv') {
        const kt = m.k(0.6, 0.4)
        const base = m.s('time')
        const mm = base.match(/^(.*?)(\d{1,2}):(\d{2}):(\d{2})\s*$/)
        let tc = base
        if (mm) {
          const t = Number(mm[2]) * 3600 + Number(mm[3]) * 60 + Number(mm[4]) + Math.floor(m.T)
          const p2 = (v: number): string => String(v).padStart(2, '0')
          tc = `${mm[1]}${p2(Math.floor(t / 3600) % 24)}:${p2(Math.floor(t / 60) % 60)}:${p2(t % 60)}`
        }
        const ty = y0 + bh + fs * 1.1
        const tx = right ? x0 + bw : x0
        const rec = fract(m.t) < 0.55
        const rw = text(c, tc, right ? tx : tx + fs * 3.2, ty, { size: fs * 0.95, weight: 700, fam: 'mono', color: rgba(acc, 0.9), align: right ? 'right' : 'left', a: kt, shadow: HALO, blur: u * 0.6 })
        const rx = right ? tx - rw - fs * 2.6 : tx
        if (rec) dot(c, rx + fs * 0.4, ty, fs * 0.3, rgba(RED, kt))
        text(c, 'REC', rx + fs * 0.9, ty, { size: fs * 0.8, weight: 900, fam: 'mono', color: rgba(acc, 0.9), align: 'left', a: kt })
      }
    }
  }),

  motion({
    id: 'nw-three-questions',
    name: '三连追问',
    cat: 'news',
    sec: 9,
    build: 4.2,
    note: '新闻评论「三问」：画面左侧一个巨大的红色问号描边先画出来，随后三张追问卡一张张从问号旁边弹出叠放（每张卡左边一枚「一问 / 二问 / 三问」竖排红章，右边是加粗的问题句），新卡出现时上一张往后退一点并变暗，三张都到齐后底部一行「需要一个交代」式的结语白字浮现，问号随之闪一下。新闻评论、事件追责、热点追问、观点输出用',
    params: [P.text('data', '三个问题（分号分隔）', '问题产品为何能通过抽检？；监管部门是否存在失职？；消费者的损失由谁来赔？'), P.text('text', '结语', '每一问，都需要一个交代'), P.accent(RED)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', RED)
      const kIn = m.k(0, 0.4, E.out3)
      if (kIn <= 0) return
      const qs = items(m.s('data'), 3)
      const n = Math.max(1, qs.length)
      const nums = ['一问', '二问', '三问']
      const fs = m.P ? u * 3.4 : u * 2.9
      const QS = m.P ? w * 0.5 : h * 0.62
      const qx = m.P ? w / 2 : z.L + QS * 0.35
      const qy = m.P ? h * 0.27 : h * 0.47
      // 巨大问号：描边一笔画出（逐步加大虚线可见长度）
      const kq = m.k(0, 0.9, E.io2)
      const flash = m.T > 1 + n * 0.7 + 0.2 && m.T < 1 + n * 0.7 + 0.5 ? 1 : 0
      c.save()
      c.setLineDash([QS * 4 * kq, QS * 4])
      text(c, '?', qx, qy, { size: QS, weight: 900, fam: 'num', color: 'rgba(0,0,0,0)', stroke: rgba(acc, 0.9), sw: QS * 0.025 })
      c.restore()
      if (kq >= 1) text(c, '?', qx, qy, { size: QS, weight: 900, fam: 'num', color: rgba(acc, 0.14 + 0.5 * flash) })
      // 追问卡
      const cw = m.P ? z.W : Math.min(z.R - (qx + QS * 0.2), u * 100)
      const ch = fs * 4.2
      const cx0 = m.P ? z.L : qx + QS * 0.22
      const gap = fs * 0.9
      const blockH = n * ch + (n - 1) * gap
      const cy0 = m.P ? h * 0.46 : h * 0.47 - blockH / 2
      qs.forEach((q, i) => {
        const t0 = 1 + i * 0.7
        const kc = m.k(t0, 0.5, E.outBack)
        if (kc <= 0) return
        const later = clamp(m.k(1 + (i + 1) * 0.7, 0.4)) * (i < n - 1 ? 1 : 0)
        const y = cy0 + i * (ch + gap)
        const x = cx0 + (1 - clamp(kc)) * -fs * 4
        c.save()
        c.globalAlpha = m.A * clamp(kc)
        c.translate(x, y + ch / 2)
        c.scale(lerp(0.6, 1, clamp(kc)) * (1 - later * 0.03), lerp(0.6, 1, clamp(kc)) * (1 - later * 0.03))
        c.translate(-x, -(y + ch / 2))
        shadow(c, 'rgba(0,0,0,0.35)', u * 1.5, u * 0.4)
        fillRR(c, x, y, cw, ch, fs * 0.4, 'rgba(255,255,255,0.97)')
        noShadow(c)
        fillRR(c, x, y, fs * 2.6, ch, [fs * 0.4, 0, 0, fs * 0.4], acc)
        const nm = Array.from(nums[i] ?? `${i + 1}问`)
        nm.forEach((chh, j) => text(c, chh, x + fs * 1.3, y + ch / 2 + (j - (nm.length - 1) / 2) * fs * 1.15, { size: fs * 0.95, weight: 900, fam: 'serif', color: '#FFFFFF' }))
        text(c, q, x + fs * 3.4, y + ch / 2, { size: fs * 1.08, weight: 900, color: '#111827', align: 'left', maxW: cw - fs * 4.2 })
        if (later > 0) fillRR(c, x + fs * 2.6, y, cw - fs * 2.6, ch, [0, fs * 0.4, fs * 0.4, 0], `rgba(0,0,0,${0.12 * later})`)
        c.restore()
      })
      const ke = m.k(1 + n * 0.7 + 0.3, 0.6, E.out3)
      if (ke > 0) {
        const ey = cy0 + blockH + fs * 2
        const ex = m.P ? w / 2 : cx0
        text(c, m.s('text'), ex, ey + (1 - ke) * fs, { size: fs * 1.4, weight: 900, color: '#FFFFFF', align: m.P ? 'center' : 'left', a: ke, shadow: HALO, blur: u * 1.5, maxW: m.P ? z.W : cw })
        const lw = Math.min(m.P ? z.W : cw, measure(c, m.s('text'), { size: fs * 1.4, weight: 900 }))
        const lx = m.P ? w / 2 - lw / 2 : ex
        fillRR(c, lx, ey + fs * 1.05, lw * ke, fs * 0.22, 0, acc)
      }
    }
  })
  // C-NEXT
]

export const NEWS: MotionAssetDef[] = [...NEWS_A, ...NEWS_B, ...NEWS_C]

