/**
 * 宣传展示 · 作品轮播类风格 25–44（和风格 2 / 20–24 同一套机制：作品 1 = 这一层自己，
 * 作品 2–9 = 素材位 img…img8；heroes 每个作品当主角的时间，labels「名字/说明」，收尾 endTitle / endSub）。
 * 二十种画面，各有一个招牌动作：
 *   25 立方翻转  26 杂志封面  27 城市广告牌  28 美术馆    29 唱片封套
 *   30 晾晒绳    31 浏览器标签 32 桌面窗口   33 百叶切换  34 巨型编号
 *   35 碎片拼合  36 星轨环绕  37 时间轴     38 漫画分镜  39 三联错位
 *   40 电影票根  41 翻页时钟  42 霓虹招牌   43 手机排排  44 无限缩放
 * 共用的作品 / 时间表 / 标签 / 收尾在 fxEb6Reels.ts。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { effectFont } from './effectFonts'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { C, I, R, T, clamp, clamp01, sec, type Box, type Ctx } from './fxWgKit'
import { icon as tabler } from './motionLib/kit'
import {
  arOf,
  drawSrc,
  dots,
  easeInOut,
  easeOut,
  endBlock,
  fillRR,
  fitFont,
  fitIn,
  hash,
  isCjk,
  labelBlock,
  lerp,
  lerpBox,
  nn,
  onColor,
  rgbaOf,
  rrPath,
  scaleAt,
  stateOf,
  topTitle,
  type Look,
  type Src,
  type St,
  type Tools
} from './fxEb6Reels'

const SLOTS = 8
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

export const REELS3: Look[] = [
  { id: 'cube', style: 25, name: '立方翻转', desc: '深蓝舞台上一块大立方体，每换一个作品就整块横着翻过去一面，带明暗和倒影', accent: '#5aa9ff', title: 'SHOWREEL' },
  { id: 'cover', style: 26, name: '杂志封面', desc: '每个作品是一期杂志封面：满版画面 + 顶上大刊头 + 期号 + 封面大字，新一期从右边滑进来压在旧的上面，横屏旁边一页目录', accent: '#e8412c', title: 'SHOWCASE' },
  { id: 'billboard', style: 27, name: '城市广告牌', desc: '夜晚城市天际线，楼顶一块大广告牌放主角（霓虹边、射灯），换作品时灯管闪一下，旁边楼上小广告牌放别的作品', accent: '#ff3d9a', title: 'TONIGHT' },
  { id: 'museum', style: 28, name: '美术馆', desc: '米白展墙上一排金框画作，每幅头顶一束射灯，镜头沿墙平移到下一幅停住，下面展签写编号 + 名字 + 说明', accent: '#b8924f', title: 'EXHIBITION' },
  { id: 'vinyl', style: 29, name: '唱片封套', desc: '墨绿底上一张唱片封套是主角，黑胶从封套里滑出来转着（中间贴着作品画面），底下一排封套像唱片架', accent: '#ffb000', title: 'SIDE A' },
  { id: 'line', style: 30, name: '晾晒绳', desc: '一根绳上夹着一排拍立得、轻轻晃，轮到谁它就被取下来放大到正中，白边上手写名字', accent: '#d9534f', title: '' },
  { id: 'browser', style: 31, name: '浏览器标签', desc: '一扇浏览器窗口，顶上一排标签页（每个作品一个），点到哪个标签就加载那个作品，地址栏写「作品集 › 名字」', accent: '#4f7cff', title: '' },
  { id: 'desktop', style: 32, name: '桌面窗口', desc: '电脑桌面上散着几扇作品窗口，轮到谁它就最大化到前面，底下程序坞里对应的图标跳一下', accent: '#8b7bff', title: '' },
  { id: 'shutter', style: 33, name: '百叶切换', desc: '作品满屏慢慢推近，换下一个时一条条竖百叶依次翻开，下三分之一压名字说明 + 一个巨大的描边编号', accent: '#ffd23f', title: 'SHOWREEL' },
  { id: 'bignum', style: 34, name: '巨型编号', desc: '黑底上一个占满半屏的描边大编号 01 02 03 滚动着换，作品卡片横着推进推出压在编号上', accent: '#ff5a36', title: '' },
  { id: 'shards', style: 35, name: '碎片拼合', desc: '主角画面由几十块方碎片从四面八方飞来拼成，停一会儿再碎开飞散，下一个接着拼', accent: '#38e1b0', title: 'SHOWREEL' },
  { id: 'orbit', style: 36, name: '星轨环绕', desc: '星空里作品变成一颗颗圆形小星沿椭圆轨道绕圈，轮到谁它就离开轨道飞到中间变成大圆，外面一圈光环', accent: '#a98bff', title: 'SHOWREEL' },
  { id: 'timeline', style: 37, name: '时间轴', desc: '米白底上一条横向时间轴，每个作品一个节点 No.01…，时间轴滑到哪个节点它上方的大卡片就换成那个作品，一根引线连着', accent: '#ff5a36', title: '' },
  { id: 'comic', style: 38, name: '漫画分镜', desc: '一页漫画分格（粗黑边、网点底），轮到谁那格就放大到前面，冒一个对白气泡写名字，左下角黄色旁白框写说明', accent: '#ffe14d', title: '' },
  { id: 'triptych', style: 39, name: '三联错位', desc: '主角画面切成三条竖条，一上一下错开滑进来对齐，停一会儿再错开离场，背后一个淡淡的大编号', accent: '#ff4d6d', title: 'SHOWREEL' },
  { id: 'ticket', style: 40, name: '电影票根', desc: '暗红影院底上每个作品是一张电影票（右边票根写 ADMIT ONE + 编号），新票滑进来，换下一张时票身撕走、票根落进右下角那一叠', accent: '#f2c14e', title: 'NOW SHOWING' },
  { id: 'flip', style: 41, name: '翻页时钟', desc: '一块大翻页牌，换作品时上半片翻下来、下半片接上（像翻页时钟），中间一道合页线', accent: '#ff8a3d', title: '' },
  { id: 'neon', style: 42, name: '霓虹招牌', desc: '暗红砖墙上一圈霓虹灯管框住作品，换作品时灯管断电闪几下再亮，名字是一行霓虹字，角上霓虹小图标', accent: '#25e6ff', title: '' },
  { id: 'phones', style: 43, name: '手机排排', desc: '粉蓝渐变底上一排手机横着滑，正中那台最大最亮放主角，两边的小一圈变淡', accent: '#ff4f9a', title: 'SHOWREEL' },
  { id: 'zoom', style: 44, name: '无限缩放', desc: '主角画面正中嵌着下一个作品的小画框，换作品时镜头一直推进那个小框，它变成新的满框（套娃式无限缩放）', accent: '#ffffff', title: 'SHOWREEL' }
]
const LOOK_BY_ID = new Map(REELS3.map((l) => [`fx-eb6-${l.id}`, l]))
export const REELS3_IDS: ReadonlySet<string> = new Set(LOOK_BY_ID.keys())

export const REELS3_ASSETS: Eb3EffectDef[] = REELS3.map((L) => ({
  id: `fx-eb6-${L.id}`,
  name: `宣传展示·${L.name}（作品轮播，整片：${L.desc}。作品 1 = 这一层自己，作品 2–9 = 素材位 img…img8）`,
  category: 'eb3' as const,
  durationFrames: 300,
  params: [
    // 桌面 / 漫画这两款画面上没有顶上小标题的位置（参数体检 12-01：改了不变）
    ...(L.id === 'desktop' || L.id === 'comic' ? [] : [T('title', '顶上的小标题（空 = 不要；杂志封面是刊头）', L.title)]),
    T('labels', '每个作品的标签（按作品顺序用 | 分隔，一项写「名字/说明」；作品 1 是这一层自己）', ''),
    T('heroes', '主角出场时间（秒，逗号分隔，第 N 个 = 第 N 个作品；空 = 开场后每 heroSec 秒一个）', ''),
    sec(R('introSec', '开场用时（之后才开始轮主角）', 'anim', 0, 6, 0.01, 1.4)),
    sec(R('heroSec', '自动排时：每个作品当主角多久', 'anim', 0.6, 8, 0.01, 1.8)),
    T('endTitle', '收尾大标题（/ 换行；空 = 不要收尾）', 'MADE WITH AI'),
    T('endSub', '收尾副标题', '一个人，剪出一整个团队'),
    sec(R('endSec', '收尾停多久（从片尾往前算）', 'anim', 0, 6, 0.01, 2)),
    C('accent', '强调色', L.accent),
    ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `作品 ${i + 2}`))
  ]
}))

// ── 小工具 ───────────────────────────────────────────────────────────

/** 当前主角（开场时 = 第一个；收尾时 = 最后一个） */
const curOf = (st: St): number => (st.ending ? Math.max(0, st.heroes.length - 1) : Math.max(0, st.hi))
/** 换主角的进度（第一个主角没有「上一个」，直接 1） */
const swapOf = (st: St, d: number): number => (st.hi > 0 && !st.ending ? easeInOut(clamp01(st.hl / d)) : 1)
/** 开场淡入 */
const introOf = (st: St): number => (st.hi < 0 ? easeOut(clamp01(st.t / Math.max(0.4, Math.min(0.9, st.introSec)))) : 1)
/** 标签淡入（换下一个前淡掉） */
const labA = (st: St, d = 0.25): number => (st.hi >= 0 && !st.ending ? easeOut(clamp01((st.hl - d) / 0.35)) * (1 - st.kOut) : 0)
/** 主角区：竖屏上半、横屏左边 */
const heroZone = (st: St): Box => (st.land ? { x: st.W * 0.05, y: st.H * 0.13, w: st.W * 0.58, h: st.H * 0.74 } : { x: st.W * 0.06, y: st.H * 0.13, w: st.W * 0.88, h: st.H * 0.5 })
/** 标签区：竖屏在 b 下面、横屏在右边 */
const capZone = (st: St, b: Box): Box => (st.land ? { x: st.W * 0.67, y: st.H * 0.36, w: st.W * 0.29, h: st.H * 0.3 } : { x: st.W * 0.08, y: b.y + b.h + st.H * 0.035, w: st.W * 0.84, h: st.H * 0.13 })
/** 竖屏 / 横屏换一下的比例夹子：竖屏卡片别太扁 */
const arFor = (st: St, k: number, lo = 0.62, hi = 1.9): number => clamp(arOf(st.src(k)), st.land ? lo : Math.max(lo, 0.78), st.land ? hi : Math.min(hi, 1.35))
/** 轮播位置：第几个作品在正中（换的时候在两个之间滑） */
function posOf(st: St, d = 0.75): number {
  if (st.ending) return Math.max(0, st.heroes.length - 1)
  if (st.hi < 0) return lerp(-1.2, 0, easeOut(clamp01(st.t / Math.max(0.5, st.introSec))))
  if (st.hi === 0) return 0
  return lerp(st.hi - 1, st.hi, easeInOut(clamp01(st.hl / d)))
}
function vgrad(ctx: Ctx, W: number, H: number, a: string, b: string): void {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
}
function rgrad(ctx: Ctx, x: number, y: number, r: number, a: string, b: string, W: number, H: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
}
/** 画面 cover 进 b 时用到的那块原图 */
function coverRect(src: Src, b: Box): { sx: number; sy: number; sw: number; sh: number } {
  const s = Math.max(b.w / src.sw, b.h / src.sh)
  const sw = b.w / s
  const sh = b.h / s
  return { sx: src.sx + (src.sw - sw) / 2, sy: src.sy + (src.sh - sh) / 2, sw, sh }
}
/** 把「cover 进 full 的画面」里 (u0,v0)-(u1,v1) 那一块画到 dst（碎片 / 三联 / 翻页用） */
function drawPart(ctx: Ctx, src: Src | null, full: Box, u0: number, v0: number, u1: number, v1: number, dst: Box): void {
  if (dst.w < 0.5 || dst.h < 0.5) return
  if (!src) {
    ctx.fillStyle = '#26282f'
    ctx.fillRect(dst.x, dst.y, dst.w, dst.h)
    return
  }
  const c = coverRect(src, full)
  ctx.drawImage(src.img, c.sx + c.sw * u0, c.sy + c.sh * v0, c.sw * (u1 - u0), c.sh * (v1 - v0), dst.x, dst.y, dst.w, dst.h)
}
/** 圆形画面 */
function circleSrc(ctx: Ctx, src: Src | null, x: number, y: number, r: number): void {
  if (r < 0.5) return
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.closePath()
  ctx.fillStyle = '#22242b'
  ctx.fill()
  ctx.clip()
  drawSrc(ctx, src, { x: x - r, y: y - r, w: r * 2, h: r * 2 }, 0, '#22242b', 1.02)
  ctx.restore()
}
function strokeRR(ctx: Ctx, b: Box, r: number, color: string, lw: number): void {
  rrPath(ctx, b, r)
  ctx.strokeStyle = color
  ctx.lineWidth = lw
  ctx.stroke()
}
function shadowBox(ctx: Ctx, b: Box, r: number, blur: number, color = 'rgba(0,0,0,0.45)', dy = 0): void {
  ctx.save()
  ctx.shadowColor = color
  ctx.shadowBlur = blur
  ctx.shadowOffsetY = dy
  fillRR(ctx, b, r, '#000')
  ctx.restore()
}
function text(ctx: Ctx, s: string, x: number, y: number, font: string, size: number, color: string, align: CanvasTextAlign = 'center', base: CanvasTextBaseline = 'middle'): void {
  ctx.font = effectFont(font, size)
  ctx.textAlign = align
  ctx.textBaseline = base
  ctx.fillStyle = color
  ctx.fillText(s, x, y)
}
const fontOf = (s: string, latin = 'anton'): string => (isCjk(s) ? 'heavy' : latin)

// ── 25 立方翻转 ─────────────────────────────────────────────────────

function pCube(st: St): void {
  const { ctx, W, H, S } = st
  vgrad(ctx, W, H, '#16203a', '#04060c')
  rgrad(ctx, W / 2, H * 0.8, S * 0.9, rgbaOf(st.accent, 0.18), 'rgba(0,0,0,0)', W, H)
  const F = fitIn(heroZone(st), 16 / 10)
  const c = curOf(st)
  const p = swapOf(st, 0.7)
  const k0 = introOf(st)
  const faces: Array<{ k: number; b: Box; shade: number }> = []
  if (p < 1) {
    const th = p * (Math.PI / 2)
    const cw = F.w * Math.cos(th)
    const sw = F.w * Math.sin(th)
    const x0 = F.x + (F.w - cw - sw) / 2
    // 透视一点：转走的那面越窄越矮
    const h1 = F.h * (0.9 + 0.1 * Math.cos(th))
    const h2 = F.h * (0.9 + 0.1 * Math.sin(th))
    faces.push({ k: c - 1, b: { x: x0, y: F.y + (F.h - h1) / 2, w: cw, h: h1 }, shade: Math.sin(th) })
    faces.push({ k: c, b: { x: x0 + cw, y: F.y + (F.h - h2) / 2, w: sw, h: h2 }, shade: Math.cos(th) })
  } else faces.push({ k: c, b: scaleAt(F, lerp(0.6, 1, k0)), shade: 0 })
  const drawFaces = (): void => {
    for (const f of faces) {
      drawSrc(ctx, st.src(f.k), f.b, S * 0.006)
      if (f.shade > 0.01) fillRR(ctx, f.b, S * 0.006, `rgba(0,0,0,${(f.shade * 0.65).toFixed(3)})`)
      strokeRR(ctx, f.b, S * 0.006, 'rgba(255,255,255,0.22)', Math.max(1, S * 0.002))
    }
  }
  ctx.save()
  ctx.globalAlpha = Math.min(1, k0 * 1.5)
  drawFaces()
  // 倒影：只露上面一截，分三层越往下越淡（不盖色块，背景渐变不会出硬边）
  const rh = F.h * 0.3
  for (let i = 0; i < 3; i += 1) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, F.y + F.h + S * 0.01 + (rh * i) / 3, W, rh / 3)
    ctx.clip()
    ctx.globalAlpha *= 0.16 * (1 - i / 3)
    ctx.translate(0, (F.y + F.h) * 2 + S * 0.02)
    ctx.scale(1, -1)
    drawFaces()
    ctx.restore()
  }
  ctx.restore()
  topTitle(st, H * (st.land ? 0.07 : 0.06), 'rgba(255,255,255,0.1)', '#ffffff')
  labelBlock(st, c, capZone(st, { ...F, h: F.h + rh }), labA(st, 0.4), '#ffffff', 'rgba(255,255,255,0.65)')
  dots(st, H * (st.land ? 0.94 : 0.955), 'rgba(255,255,255,0.3)')
  endBlock(st, 'rgba(4,6,12,0.55)', '#ffffff')
}

// ── 26 杂志封面 ─────────────────────────────────────────────────────

function pCover(st: St): void {
  const { ctx, W, H, S, land, n } = st
  vgrad(ctx, W, H, '#ece6dc', '#d8cfc1')
  const B = land ? fitIn({ x: W * 0.06, y: H * 0.07, w: W * 0.42, h: H * 0.86 }, 0.75) : fitIn({ x: W * 0.08, y: H * 0.06, w: W * 0.84, h: H * 0.8 }, 0.75)
  const c = curOf(st)
  const p = swapOf(st, 0.6)
  const mast = (st.title || 'SHOWCASE').toUpperCase()
  const cover = (k: number, b: Box, rot: number, a: number): void => {
    if (a <= 0.01 || k < 0) return
    ctx.save()
    ctx.globalAlpha *= a
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
    ctx.rotate(rot)
    const bb = { x: -b.w / 2, y: -b.h / 2, w: b.w, h: b.h }
    shadowBox(ctx, bb, 2, S * 0.04, 'rgba(60,40,20,0.35)', S * 0.01)
    drawSrc(ctx, st.src(k), bb, 2)
    const g = ctx.createLinearGradient(0, bb.y, 0, bb.y + bb.h)
    g.addColorStop(0, 'rgba(0,0,0,0.38)')
    g.addColorStop(0.28, 'rgba(0,0,0,0)')
    g.addColorStop(0.6, 'rgba(0,0,0,0)')
    g.addColorStop(1, 'rgba(0,0,0,0.65)')
    ctx.fillStyle = g
    ctx.fillRect(bb.x, bb.y, bb.w, bb.h)
    const ms = fitFont(ctx, mast, 'serif', bb.w * 0.9, bb.h * 0.13)
    text(ctx, mast, 0, bb.y + bb.h * 0.03, 'serif', ms, '#ffffff', 'center', 'top')
    text(ctx, `NO.${nn(k + 1)}  ·  ISSUE ${nn(k + 1)}/${nn(n)}`, 0, bb.y + bb.h * 0.03 + ms * 1.05, 'unbounded', bb.h * 0.018, st.accent, 'center', 'top')
    const lab = st.lab(k)
    const ns = Math.min(fitFont(ctx, lab.name, fontOf(lab.name), bb.w * 0.84, bb.h * 0.1), bb.h * 0.1)
    ctx.fillStyle = st.accent
    ctx.fillRect(bb.x + bb.w * 0.07, bb.y + bb.h * 0.78 - ns * 0.75, bb.w * 0.012, ns * 1.5)
    text(ctx, lab.name, bb.x + bb.w * 0.1, bb.y + bb.h * 0.78, fontOf(lab.name), ns, '#ffffff', 'left')
    if (lab.sub) text(ctx, lab.sub, bb.x + bb.w * 0.1, bb.y + bb.h * 0.78 + ns * 0.9, 'heavy', Math.min(fitFont(ctx, lab.sub, 'heavy', bb.w * 0.8, bb.h * 0.04), bb.h * 0.032), 'rgba(255,255,255,0.88)', 'left')
    // 条形码
    ctx.fillStyle = '#ffffff'
    fillRR(ctx, { x: bb.x + bb.w * 0.76, y: bb.y + bb.h * 0.88, w: bb.w * 0.18, h: bb.h * 0.08 }, 2, '#ffffff')
    for (let i = 0; i < 18; i += 1) {
      ctx.fillStyle = '#111'
      ctx.fillRect(bb.x + bb.w * (0.775 + i * 0.0085), bb.y + bb.h * 0.895, bb.w * (hash(i * 3.1) > 0.5 ? 0.004 : 0.0022), bb.h * 0.05)
    }
    ctx.restore()
  }
  const k0 = introOf(st)
  // 底下叠着的旧封面
  for (let d = 2; d >= 1; d -= 1) cover(c - d - (p < 1 ? 0 : 0), { ...B, x: B.x - d * S * 0.015, y: B.y + d * S * 0.012 }, -0.025 * d, 0.85)
  if (p < 1) cover(c - 1, B, 0, 1)
  cover(c, { ...B, x: B.x + (1 - p) * W * 1.05 + (1 - k0) * W * 0.6 }, (1 - p) * 0.08, Math.min(1, k0 * 1.5))
  if (land) {
    // 目录页
    const L0 = { x: W * 0.55, y: H * 0.14, w: W * 0.38, h: H * 0.72 }
    text(ctx, 'CONTENTS', L0.x, L0.y, 'serif', S * 0.06, '#1f1b16', 'left', 'top')
    ctx.fillStyle = 'rgba(31,27,22,0.6)'
    ctx.fillRect(L0.x, L0.y + S * 0.085, L0.w, 1)
    const rh = Math.min((L0.h - S * 0.1) / n, S * 0.1)
    for (let k = 0; k < n; k += 1) {
      const y = L0.y + S * 0.12 + k * rh + rh / 2
      const on = k === c && st.hi >= 0
      text(ctx, nn(k + 1), L0.x, y, 'unbounded', rh * 0.26, on ? st.accent : 'rgba(31,27,22,0.4)', 'left')
      const nm = st.lab(k).name
      text(ctx, nm, L0.x + rh * 0.9, y, 'heavy', Math.min(fitFont(ctx, nm, 'heavy', L0.w - rh, rh * 0.42), rh * 0.4), on ? '#1f1b16' : 'rgba(31,27,22,0.45)', 'left')
    }
  } else dots(st, H * 0.93, 'rgba(31,27,22,0.25)')
  endBlock(st, 'rgba(236,230,220,0.9)', '#1f1b16')
}

// ── 27 城市广告牌 ───────────────────────────────────────────────────

function pBillboard(st: St): void {
  const { ctx, W, H, S, t, land } = st
  vgrad(ctx, W, H, '#0b1030', '#2c1442')
  for (let i = 0; i < 60; i += 1) {
    const a = 0.3 + 0.5 * Math.abs(Math.sin(t * 1.3 + i))
    ctx.fillStyle = `rgba(255,255,255,${(a * 0.6).toFixed(2)})`
    ctx.fillRect(hash(i * 1.7) * W, hash(i * 2.9) * H * 0.5, 1.5, 1.5)
  }
  // 天际线
  const base = H
  let x = -S * 0.05
  let i = 0
  const towers: Box[] = []
  while (x < W) {
    const w = S * (0.12 + hash(i * 3.3) * 0.18)
    const h = H * (land ? 0.25 + hash(i * 1.9) * 0.35 : 0.2 + hash(i * 1.9) * 0.3)
    towers.push({ x, y: base - h, w, h })
    x += w + S * 0.008
    i += 1
  }
  towers.forEach((b, j) => {
    ctx.fillStyle = j % 2 ? '#0b0c16' : '#10111d'
    ctx.fillRect(b.x, b.y, b.w, b.h)
    const ws = S * 0.012
    for (let yy = b.y + ws * 2; yy < b.y + b.h - ws; yy += ws * 2.2)
      for (let xx = b.x + ws; xx < b.x + b.w - ws; xx += ws * 2) if (hash(xx * 0.13 + yy * 0.71) > 0.62) {
        ctx.fillStyle = `rgba(255,210,130,${(0.35 + 0.3 * hash(xx + yy)).toFixed(2)})`
        ctx.fillRect(xx, yy, ws, ws * 1.2)
      }
  })
  const c = curOf(st)
  const board = land ? fitIn({ x: W * 0.07, y: H * 0.1, w: W * 0.56, h: H * 0.5 }, 16 / 9) : { x: W * 0.07, y: H * 0.13, w: W * 0.86, h: W * 0.86 * (9 / 16) }
  // 两边楼上的小牌子
  const small = (b: Box, k: number): void => {
    ctx.fillStyle = '#20222c'
    ctx.fillRect(b.x - S * 0.006, b.y - S * 0.006, b.w + S * 0.012, b.h + S * 0.012)
    ctx.save()
    ctx.globalAlpha = 0.55
    drawSrc(ctx, st.src(k), b, 0)
    ctx.restore()
  }
  small(land ? { x: W * 0.68, y: H * 0.62, w: W * 0.14, h: W * 0.08 } : { x: W * 0.06, y: H * 0.7, w: W * 0.3, h: W * 0.17 }, c + 1)
  small(land ? { x: W * 0.84, y: H * 0.5, w: W * 0.12, h: W * 0.07 } : { x: W * 0.62, y: H * 0.76, w: W * 0.3, h: W * 0.17 }, c + 2)
  // 广告牌底下那栋楼（楼顶接着支架；上面一截不开窗，标签压在上面看得清）
  const roof = { x: board.x + board.w * 0.06, y: board.y + board.h + H * 0.06, w: board.w * 0.88, h: H }
  ctx.fillStyle = '#0d0e18'
  ctx.fillRect(roof.x, roof.y, roof.w, roof.h)
  ctx.fillStyle = 'rgba(255,255,255,0.06)'
  ctx.fillRect(roof.x, roof.y, roof.w, Math.max(2, S * 0.004))
  const winTop = roof.y + (land ? H * 0.06 : H * 0.2)
  const wsz = S * 0.012
  for (let yy = winTop; yy < H; yy += wsz * 2.2)
    for (let xx = roof.x + wsz; xx < roof.x + roof.w - wsz; xx += wsz * 2)
      if (hash(xx * 0.31 + yy * 0.17) > 0.6) {
        ctx.fillStyle = `rgba(255,210,130,${(0.3 + 0.3 * hash(xx * 2 + yy)).toFixed(2)})`
        ctx.fillRect(xx, yy, wsz, wsz * 1.2)
      }
  // 支架
  ctx.fillStyle = '#16171f'
  ctx.fillRect(board.x + board.w * 0.2, board.y + board.h, S * 0.014, H * 0.06)
  ctx.fillRect(board.x + board.w * 0.8 - S * 0.014, board.y + board.h, S * 0.014, H * 0.06)
  ctx.fillRect(board.x - S * 0.02, board.y + board.h + H * 0.055, board.w + S * 0.04, S * 0.01)
  // 射灯
  for (let j = 0; j < 3; j += 1) {
    const lx = board.x + board.w * (0.2 + j * 0.3)
    const g = ctx.createLinearGradient(0, board.y + board.h + H * 0.05, 0, board.y)
    g.addColorStop(0, 'rgba(255,240,200,0.18)')
    g.addColorStop(1, 'rgba(255,240,200,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(lx, board.y + board.h + H * 0.05)
    ctx.lineTo(lx - board.w * 0.18, board.y)
    ctx.lineTo(lx + board.w * 0.18, board.y)
    ctx.closePath()
    ctx.fill()
  }
  const flick = st.hi > 0 && !st.ending && st.hl < 0.4 ? (hash(Math.floor(st.hl * 30) * 1.3) > 0.45 ? 1 : 0.2) : 1
  const k0 = introOf(st)
  ctx.fillStyle = '#0d0e14'
  ctx.fillRect(board.x - S * 0.012, board.y - S * 0.012, board.w + S * 0.024, board.h + S * 0.024)
  ctx.save()
  ctx.globalAlpha = flick * Math.min(1, k0 * 1.4)
  drawSrc(ctx, st.src(c), board, 0)
  ctx.shadowColor = st.accent
  ctx.shadowBlur = S * 0.04 * flick
  ctx.strokeStyle = st.accent
  ctx.lineWidth = Math.max(2, S * 0.005)
  ctx.strokeRect(board.x - S * 0.012, board.y - S * 0.012, board.w + S * 0.024, board.h + S * 0.024)
  ctx.restore()
  topTitle(st, H * (land ? 0.05 : 0.06), st.accent, onColor(st.accent))
  const lz = land ? { x: W * 0.67, y: H * 0.14, w: W * 0.29, h: H * 0.3 } : { x: roof.x + S * 0.03, y: roof.y + H * 0.03, w: roof.w - S * 0.06, h: H * 0.13 }
  labelBlock(st, c, lz, labA(st, 0.4), '#ffffff', 'rgba(255,255,255,0.68)')
  endBlock(st, 'rgba(8,8,20,0.55)', '#ffffff')
}

// ── 28 美术馆 ───────────────────────────────────────────────────────

function pMuseum(st: St): void {
  const { ctx, W, H, S, land, n } = st
  vgrad(ctx, W, H, '#f4efe6', '#e6ddcf')
  const floorY = H * (land ? 0.8 : 0.78)
  vgrad(ctx, W, H, 'rgba(0,0,0,0)', 'rgba(0,0,0,0)')
  const fg = ctx.createLinearGradient(0, floorY, 0, H)
  fg.addColorStop(0, '#8a6a4a')
  fg.addColorStop(1, '#5e4530')
  ctx.fillStyle = fg
  ctx.fillRect(0, floorY, W, H - floorY)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, floorY - S * 0.012, W, S * 0.012)
  const pos = posOf(st, 0.8)
  const cx0 = W * (land ? 0.36 : 0.5)
  const pitch = land ? W * 0.5 : W * 0.8
  const fw = land ? W * 0.4 : W * 0.7
  const fh = land ? H * 0.5 : H * 0.38
  const cy = land ? H * 0.42 : H * 0.36
  const c = curOf(st)
  let heroB: Box = { x: 0, y: 0, w: 0, h: 0 }
  for (let k = Math.floor(pos) - 2; k <= Math.ceil(pos) + 2; k += 1) {
    if (k < 0 || k >= n) continue
    const x = cx0 + (k - pos) * pitch
    const art = fitIn({ x: x - fw / 2, y: cy - fh / 2, w: fw, h: fh }, arFor(st, k, 0.7, 1.7))
    const focus = clamp01(1 - Math.abs(k - pos))
    // 射灯
    const sg = ctx.createRadialGradient(art.x + art.w / 2, art.y - S * 0.05, S * 0.02, art.x + art.w / 2, art.y + art.h * 0.5, art.h * 1.1)
    sg.addColorStop(0, `rgba(255,236,200,${(0.25 + 0.35 * focus).toFixed(2)})`)
    sg.addColorStop(1, 'rgba(255,236,200,0)')
    ctx.fillStyle = sg
    ctx.fillRect(art.x - art.w * 0.6, art.y - S * 0.2, art.w * 2.2, art.h * 1.9)
    fillRR(ctx, { x: art.x + art.w / 2 - S * 0.03, y: art.y - S * 0.12, w: S * 0.06, h: S * 0.022 }, S * 0.01, '#2b2621')
    const pad = Math.min(art.w, art.h) * 0.07
    const frame = { x: art.x - pad, y: art.y - pad, w: art.w + pad * 2, h: art.h + pad * 2 }
    ctx.save()
    ctx.shadowColor = 'rgba(60,40,20,0.35)'
    ctx.shadowBlur = S * 0.03
    ctx.shadowOffsetY = S * 0.012
    ctx.fillStyle = '#b8924f'
    ctx.fillRect(frame.x, frame.y, frame.w, frame.h)
    ctx.restore()
    ctx.strokeStyle = '#d9b877'
    ctx.lineWidth = Math.max(1, pad * 0.25)
    ctx.strokeRect(frame.x + pad * 0.2, frame.y + pad * 0.2, frame.w - pad * 0.4, frame.h - pad * 0.4)
    ctx.fillStyle = '#fbf8f2'
    ctx.fillRect(art.x - pad * 0.35, art.y - pad * 0.35, art.w + pad * 0.7, art.h + pad * 0.7)
    drawSrc(ctx, st.src(k), art, 0)
    if (k === c) heroB = frame
  }
  topTitle(st, H * (land ? 0.07 : 0.05), '#2b2621', '#f4efe6')
  // 展签
  if (heroB.w > 0) {
    const a = labA(st, 0.6)
    const lz = land ? { x: W * 0.69, y: H * 0.34, w: W * 0.27, h: H * 0.3 } : { x: W * 0.1, y: heroB.y + heroB.h + H * 0.05, w: W * 0.8, h: H * 0.13 }
    if (a > 0.01) {
      ctx.save()
      ctx.globalAlpha = a
      shadowBox(ctx, { x: lz.x - S * 0.025, y: lz.y - S * 0.02, w: lz.w + S * 0.05, h: lz.h + S * 0.04 }, 2, S * 0.02, 'rgba(60,40,20,0.2)')
      fillRR(ctx, { x: lz.x - S * 0.025, y: lz.y - S * 0.02, w: lz.w + S * 0.05, h: lz.h + S * 0.04 }, 2, '#ffffff')
      ctx.restore()
    }
    labelBlock(st, c, lz, a, '#2b2621', 'rgba(43,38,33,0.62)')
  }
  endBlock(st, 'rgba(244,239,230,0.88)', '#2b2621')
}

// ── 29 唱片封套 ─────────────────────────────────────────────────────

function pVinyl(st: St): void {
  const { ctx, W, H, S, t, land, n } = st
  vgrad(ctx, W, H, '#14403e', '#071a1a')
  const sl = land ? { x: W * 0.07, y: H * 0.14, w: H * 0.6, h: H * 0.6 } : { x: W * 0.06, y: H * 0.11, w: W * 0.64, h: W * 0.64 }
  const c = curOf(st)
  const p = swapOf(st, 0.55)
  const out = st.ending ? 1 : easeOut(clamp01((st.hl - 0.45) / 0.5)) * (1 - st.kOut) * (st.hi >= 0 ? 1 : 0)
  const r = sl.w * 0.47
  const disc = (k: number, cx: number, cy: number): void => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fillStyle = '#0b0b0c'
    ctx.fill()
    for (let i = 1; i < 14; i += 1) {
      ctx.beginPath()
      ctx.arc(0, 0, r * (0.38 + i * 0.044), 0, Math.PI * 2)
      ctx.strokeStyle = `rgba(255,255,255,${i % 3 ? 0.04 : 0.08})`
      ctx.lineWidth = 1
      ctx.stroke()
    }
    // 反光
    ctx.rotate(t * 2.4)
    const g = ctx.createConicGradient ? ctx.createConicGradient(0, 0, 0) : null
    if (g) {
      g.addColorStop(0, 'rgba(255,255,255,0)')
      g.addColorStop(0.12, 'rgba(255,255,255,0.1)')
      g.addColorStop(0.25, 'rgba(255,255,255,0)')
      g.addColorStop(0.62, 'rgba(255,255,255,0.08)')
      g.addColorStop(0.75, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
    }
    circleSrc(ctx, st.src(k), 0, 0, r * 0.34)
    ctx.beginPath()
    ctx.arc(0, 0, r * 0.03, 0, Math.PI * 2)
    ctx.fillStyle = '#0b0b0c'
    ctx.fill()
    ctx.restore()
  }
  const sleeve = (k: number, b: Box): void => {
    shadowBox(ctx, b, S * 0.004, S * 0.04, 'rgba(0,0,0,0.5)', S * 0.012)
    drawSrc(ctx, st.src(k), b, S * 0.004)
    strokeRR(ctx, b, S * 0.004, 'rgba(255,255,255,0.15)', 1)
    const rr = b.w * 0.09
    ctx.beginPath()
    ctx.arc(b.x + b.w - rr * 1.3, b.y + rr * 1.3, rr, 0, Math.PI * 2)
    ctx.fillStyle = st.accent
    ctx.fill()
    text(ctx, nn(k + 1), b.x + b.w - rr * 1.3, b.y + rr * 1.3, 'unbounded', rr * 0.8, onColor(st.accent))
  }
  if (p < 1) {
    // 换唱片：旧封套带着黑胶往下抽走，新封套从上面落下来
    sleeve(c - 1, { ...sl, y: sl.y + easeInOut(clamp01(p * 1.6)) * H })
    sleeve(c, { ...sl, y: sl.y - (1 - easeOut(clamp01(p * 1.4 - 0.3))) * H * 0.8 })
  } else {
    disc(c, sl.x + sl.w / 2 + out * sl.w * 0.52, sl.y + sl.h / 2)
    sleeve(c, scaleAt(sl, lerp(0.7, 1, introOf(st))))
  }
  // 唱片架
  const shelf = land ? { x: W * 0.55, y: H * 0.8, w: W * 0.4, h: H * 0.12 } : { x: W * 0.07, y: H * 0.74, w: W * 0.86, h: H * 0.09 }
  const sw = Math.min(shelf.h, (shelf.w - S * 0.01 * (n - 1)) / n)
  for (let k = 0; k < n; k += 1) {
    const on = k === c && st.hi >= 0
    const b = { x: shelf.x + k * (sw + S * 0.01), y: shelf.y - (on ? sw * 0.25 : 0), w: sw, h: sw }
    ctx.save()
    ctx.globalAlpha = on ? 1 : 0.55
    drawSrc(ctx, st.src(k), b, 2)
    if (on) strokeRR(ctx, b, 2, st.accent, Math.max(2, S * 0.004))
    ctx.restore()
  }
  ctx.fillStyle = '#3a2a1c'
  ctx.fillRect(shelf.x - S * 0.02, shelf.y + sw, Math.min(shelf.w, n * (sw + S * 0.01)) + S * 0.03, S * 0.012)
  topTitle(st, H * (land ? 0.07 : 0.06), st.accent, onColor(st.accent))
  labelBlock(st, c, land ? { x: W * 0.62, y: H * 0.3, w: W * 0.33, h: H * 0.28 } : { x: W * 0.08, y: sl.y + sl.h + H * 0.05, w: W * 0.84, h: H * 0.13 }, labA(st, 0.35), '#ffffff', 'rgba(255,255,255,0.65)')
  endBlock(st, 'rgba(7,26,26,0.6)', '#ffffff')
}

// ── 30 晾晒绳 ───────────────────────────────────────────────────────

function pLine(st: St): void {
  const { ctx, W, H, S, t, land, n } = st
  vgrad(ctx, W, H, '#efe4d3', '#ddcdb6')
  const y0 = H * (land ? 0.1 : 0.08)
  const sag = H * 0.035
  const lineY = (x: number): number => y0 + sag * (1 - ((x - W / 2) / (W / 2)) ** 2)
  ctx.beginPath()
  for (let x = 0; x <= W; x += W / 40) {
    if (x === 0) ctx.moveTo(x, lineY(x))
    else ctx.lineTo(x, lineY(x))
  }
  ctx.strokeStyle = '#6b5643'
  ctx.lineWidth = Math.max(1.5, S * 0.003)
  ctx.stroke()
  const pw = Math.min(land ? W * 0.1 : W * 0.15, (W * 0.92) / n - S * 0.01)
  const ph = pw * 1.18
  const slot = (k: number): { b: Box; rot: number } => {
    const x = W * 0.04 + (k + 0.5) * ((W * 0.92) / n)
    return { b: { x: x - pw / 2, y: lineY(x) + S * 0.01, w: pw, h: ph }, rot: Math.sin(t * 1.4 + k * 1.3) * 0.05 }
  }
  const c = curOf(st)
  const pola = (k: number, b: Box, rot: number, caption: boolean): void => {
    ctx.save()
    ctx.translate(b.x + b.w / 2, b.y)
    ctx.rotate(rot)
    const bb = { x: -b.w / 2, y: 0, w: b.w, h: b.h }
    shadowBox(ctx, bb, 2, S * 0.03, 'rgba(60,40,20,0.3)', S * 0.008)
    fillRR(ctx, bb, 2, '#fffdf8')
    const pad = b.w * 0.06
    drawSrc(ctx, st.src(k), { x: bb.x + pad, y: pad, w: bb.w - pad * 2, h: bb.w - pad * 2 }, 1, '#e9e2d6')
    if (caption) {
      const nm = st.lab(k).name
      text(ctx, nm, 0, bb.w - pad + (bb.h - bb.w + pad) / 2, isCjk(nm) ? 'heavy' : 'marker', Math.min(fitFont(ctx, nm, isCjk(nm) ? 'heavy' : 'marker', bb.w * 0.8, (bb.h - bb.w) * 0.6), b.w * 0.1), '#3a2f26')
    }
    // 夹子
    fillRR(ctx, { x: -b.w * 0.05, y: -b.w * 0.06, w: b.w * 0.1, h: b.w * 0.16 }, 2, '#c49a6c')
    ctx.restore()
  }
  const hk = st.ending ? 0 : st.heroK
  for (let k = 0; k < n; k += 1) {
    if (k === c && hk > 0.05) {
      const s = slot(k)
      fillRR(ctx, { x: s.b.x + s.b.w * 0.45, y: s.b.y - s.b.w * 0.06, w: s.b.w * 0.1, h: s.b.w * 0.16 }, 2, '#c49a6c')
      continue
    }
    const drop = easeOut(clamp01((t - 0.1 - k * 0.08) / 0.4))
    const s = slot(k)
    ctx.save()
    ctx.globalAlpha = drop
    pola(k, { ...s.b, y: s.b.y - (1 - drop) * H * 0.2 }, s.rot, false)
    ctx.restore()
  }
  if (hk > 0.01) {
    const big0 = land ? { x: W * 0.12, y: H * 0.22, w: H * 0.5, h: H * 0.5 * 1.18 } : { x: W * 0.11, y: H * 0.19, w: W * 0.78, h: W * 0.78 * 1.18 }
    const s = slot(c)
    const b = lerpBox(s.b, big0, clamp01(hk))
    pola(c, b, lerp(s.rot, (c % 2 ? 1 : -1) * 0.03, clamp01(hk)), true)
    const a = labA(st, 0.4)
    if (a > 0.01) {
      const lab = st.lab(c)
      const tx = land ? W * 0.62 : W / 2
      const ty = land ? H * 0.46 : big0.y + big0.h + H * 0.05
      ctx.save()
      ctx.globalAlpha = a
      text(ctx, `${nn(c + 1)} / ${nn(Math.max(st.heroes.length, n))}`, tx, ty, 'unbounded', S * 0.03, st.accent, land ? 'left' : 'center')
      if (lab.sub) text(ctx, lab.sub, tx, ty + S * 0.06, 'heavy', Math.min(fitFont(ctx, lab.sub, 'heavy', land ? W * 0.33 : W * 0.84, S * 0.05), S * 0.042), '#5a4a3a', land ? 'left' : 'center')
      ctx.restore()
    }
  }
  topTitle(st, H * 0.95, '#2b2621', '#efe4d3')
  endBlock(st, 'rgba(239,228,211,0.6)', '#2b2621')
}

// ── 31 浏览器标签 ───────────────────────────────────────────────────

function pBrowser(st: St): void {
  const { ctx, W, H, S, land, n } = st
  vgrad(ctx, W, H, '#e9edf6', '#cfd7e8')
  rgrad(ctx, W * 0.8, H * 0.1, S * 0.8, rgbaOf(st.accent, 0.2), 'rgba(0,0,0,0)', W, H)
  const k0 = introOf(st)
  const win0 = land ? { x: W * 0.05, y: H * 0.1, w: W * 0.6, h: H * 0.8 } : { x: W * 0.05, y: H * 0.09, w: W * 0.9, h: H * 0.58 }
  const win = scaleAt(win0, lerp(0.9, 1, k0))
  const c = curOf(st)
  const p = swapOf(st, 0.5)
  ctx.save()
  ctx.globalAlpha = Math.min(1, k0 * 1.5)
  shadowBox(ctx, win, S * 0.02, S * 0.06, 'rgba(30,40,80,0.3)', S * 0.02)
  fillRR(ctx, win, S * 0.02, '#ffffff')
  const bar = S * (land ? 0.07 : 0.1)
  ctx.save()
  rrPath(ctx, win, S * 0.02)
  ctx.clip()
  ctx.fillStyle = '#e3e7ef'
  ctx.fillRect(win.x, win.y, win.w, bar * 1.75)
    ;['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
      ctx.beginPath()
      ctx.arc(win.x + bar * (0.4 + i * 0.3), win.y + bar * 0.45, bar * 0.09, 0, Math.PI * 2)
      ctx.fillStyle = col
      ctx.fill()
    })
  const tx0 = win.x + bar * 1.4
  const tw = Math.min((win.x + win.w - tx0 - S * 0.02) / n, S * 0.3)
  for (let k = 0; k < n; k += 1) {
    const on = k === c
    const b = { x: tx0 + k * tw, y: win.y + bar * 0.15, w: tw - S * 0.006, h: bar * 0.75 }
    if (on) fillRR(ctx, { ...b, h: b.h + S * 0.02 }, S * 0.012, '#ffffff')
    if (on) ctx.fillStyle = st.accent
    if (on) ctx.fillRect(b.x + S * 0.01, b.y, b.w - S * 0.02, Math.max(2, S * 0.004))
    const nm = st.lab(k).name
    ctx.save()
    ctx.beginPath()
    ctx.rect(b.x + S * 0.01, b.y, b.w - S * 0.02, b.h)
    ctx.clip()
    text(ctx, nm, b.x + S * 0.012, b.y + b.h / 2, 'heavy', Math.min(bar * 0.3, fitFont(ctx, nm, 'heavy', b.w * 0.88, bar * 0.34)), on ? '#1d2433' : '#7a8396', 'left')
    ctx.restore()
  }
  // 地址栏
  const ab = { x: win.x + S * 0.02, y: win.y + bar * 1.0, w: win.w - S * 0.04, h: bar * 0.6 }
  fillRR(ctx, ab, ab.h / 2, '#ffffff')
  tabler(ctx, 'folder', ab.x + ab.h * 0.6, ab.y + ab.h / 2, ab.h * 0.55, '#7a8396', { lw: 2 })
  text(ctx, `作品集 › ${st.lab(c).name}`, ab.x + ab.h * 1.15, ab.y + ab.h / 2, 'heavy', ab.h * 0.42, '#394256', 'left')
  if (p < 1) {
    ctx.fillStyle = st.accent
    ctx.fillRect(win.x, ab.y + ab.h + bar * 0.08, win.w * easeOut(p), Math.max(2, S * 0.004))
  }
  const content = { x: win.x, y: win.y + bar * 1.75, w: win.w, h: win.h - bar * 1.75 }
  if (p < 1) drawSrc(ctx, st.src(c - 1), content, 0)
  ctx.globalAlpha = p * Math.min(1, k0 * 1.5)
  drawSrc(ctx, st.src(c), { ...content, y: content.y + (1 - p) * S * 0.04 }, 0)
  ctx.restore()
  ctx.restore()
  topTitle(st, H * 0.04, '#1d2433', '#ffffff')
  labelBlock(st, c, capZone(st, win), labA(st, 0.35), '#1d2433', 'rgba(29,36,51,0.6)')
  dots(st, H * (land ? 0.95 : 0.93), 'rgba(29,36,51,0.25)')
  endBlock(st, 'rgba(233,237,246,0.88)', '#1d2433')
}

// ── 32 桌面窗口 ─────────────────────────────────────────────────────

function pDesktop(st: St): void {
  const { ctx, W, H, S, t, land, n } = st
  vgrad(ctx, W, H, '#3b2f7a', '#0e1430')
  rgrad(ctx, W * 0.2, H * 0.3, S * 0.8, 'rgba(255,120,200,0.25)', 'rgba(0,0,0,0)', W, H)
  rgrad(ctx, W * 0.85, H * 0.75, S * 0.7, 'rgba(80,200,255,0.2)', 'rgba(0,0,0,0)', W, H)
  // 菜单栏
  ctx.fillStyle = 'rgba(255,255,255,0.14)'
  ctx.fillRect(0, 0, W, S * 0.04)
  text(ctx, `${10 + (Math.floor(t / 60) % 12)}:${nn(Math.floor(t) % 60)}`, W - S * 0.03, S * 0.02, 'heavy', S * 0.022, '#ffffff', 'right')
  const c = curOf(st)
  const sw = land ? W * 0.28 : W * 0.5
  const sh = sw * 0.66
  const scatter = (k: number): Box => ({ x: W * 0.04 + hash(k * 2.3 + 1) * (W * 0.92 - sw), y: H * 0.08 + hash(k * 4.1 + 2) * (H * (land ? 0.6 : 0.64) - sh), w: sw, h: sh })
  const big = land ? { x: W * 0.04, y: H * 0.08, w: W * 0.62, h: H * 0.74 } : { x: W * 0.04, y: H * 0.07, w: W * 0.92, h: H * 0.52 }
  const win = (k: number, b: Box, active: boolean, a: number): void => {
    ctx.save()
    ctx.globalAlpha = a
    shadowBox(ctx, b, S * 0.012, S * 0.04, 'rgba(0,0,0,0.5)', S * 0.012)
    const tb = Math.min(b.h * 0.12, S * 0.045)
    fillRR(ctx, b, S * 0.012, active ? '#2b2d36' : '#3a3c46')
      ;['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
        ctx.beginPath()
        ctx.arc(b.x + tb * (0.6 + i * 0.5), b.y + tb / 2, tb * 0.15, 0, Math.PI * 2)
        ctx.fillStyle = col
        ctx.fill()
      })
    const nm = st.lab(k).name
    text(ctx, nm, b.x + b.w / 2, b.y + tb / 2, 'heavy', Math.min(tb * 0.45, fitFont(ctx, nm, 'heavy', b.w * 0.5, tb * 0.5)), '#ffffff')
    ctx.save()
    ctx.beginPath()
    ctx.rect(b.x, b.y + tb, b.w, b.h - tb)
    ctx.clip()
    drawSrc(ctx, st.src(k), { x: b.x, y: b.y + tb, w: b.w, h: b.h - tb }, 0)
    ctx.restore()
    ctx.restore()
  }
  const hk = st.ending ? 1 : st.hi >= 0 ? clamp01(st.heroK) : 0
  const is = S * (land ? 0.07 : 0.085)
  const dw = n * is * 1.25 + is * 0.4
  const dy = H * (land ? 0.89 : 0.9)
  const iconBox = (k: number): Box => ({ x: W / 2 - dw / 2 + is * 0.2 + k * is * 1.25, y: dy, w: is, h: is * 0.66 })
  // 主角最大化时，别的窗口缩进程序坞（最小化）；开场时散在桌面上
  const mini = st.hi >= 0 || st.ending ? 1 : 0
  for (let k = 0; k < n; k += 1) {
    if (k === c && hk > 0.01) continue
    const pop = easeOut(clamp01((t - 0.1 - k * 0.12) / 0.4))
    const m = mini ? (k === c ? 1 - hk : 1) * clamp01(st.ending ? 1 : st.hi > 0 ? 1 : st.hl / 0.5) : 0
    if (pop > 0) win(k, lerpBox(scaleAt(scatter(k), lerp(0.6, 1, pop)), iconBox(k), easeInOut(m)), false, pop * (1 - m * 0.85))
  }
  if (hk > 0.01) win(c, lerpBox(scatter(c), big, hk), true, 1)
  // 程序坞
  fillRR(ctx, { x: W / 2 - dw / 2, y: dy - is * 0.15, w: dw, h: is * 1.35 }, is * 0.35, 'rgba(255,255,255,0.18)')
  for (let k = 0; k < n; k += 1) {
    const on = k === c && st.hi >= 0
    const jump = on && st.hl < 0.6 ? Math.abs(Math.sin(st.hl * Math.PI * 3.3)) * is * 0.35 * (1 - st.hl / 0.6) : 0
    const b = { x: W / 2 - dw / 2 + is * 0.2 + k * is * 1.25, y: dy - jump, w: is, h: is }
    drawSrc(ctx, st.src(k), b, is * 0.22)
    if (on) {
      ctx.beginPath()
      ctx.arc(b.x + is / 2, dy + is * 1.1, Math.max(2, is * 0.05), 0, Math.PI * 2)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
    }
  }
  labelBlock(st, c, land ? { x: W * 0.7, y: H * 0.3, w: W * 0.27, h: H * 0.3 } : { x: W * 0.08, y: big.y + big.h + H * 0.04, w: W * 0.84, h: H * 0.13 }, labA(st, 0.4), '#ffffff', 'rgba(255,255,255,0.7)')
  endBlock(st, 'rgba(14,20,48,0.55)', '#ffffff')
}

// ── 33 百叶切换 ─────────────────────────────────────────────────────

function pShutter(st: St): void {
  const { ctx, W, H, S, land } = st
  const full = { x: 0, y: 0, w: W, h: H }
  const c = curOf(st)
  const p = swapOf(st, 0.65)
  const z = 1.03 + 0.06 * clamp01(st.hl / Math.max(1, st.hlen))
  const zi = st.hi < 0 ? lerp(1.18, 1.03, introOf(st)) : z
  if (p < 1) {
    drawSrc(ctx, st.src(c - 1), full, 0, '#000', 1.09)
    const nb = land ? 10 : 7
    const bw = W / nb
    for (let i = 0; i < nb; i += 1) {
      const kk = easeInOut(clamp01(p * 1.7 - i * (0.7 / nb)))
      if (kk <= 0) continue
      ctx.save()
      ctx.beginPath()
      ctx.rect(i * bw + (bw * (1 - kk)) / 2, 0, bw * kk, H)
      ctx.clip()
      drawSrc(ctx, st.src(c), full, 0, '#000', zi)
      ctx.restore()
      if (kk < 1) {
        ctx.fillStyle = rgbaOf(st.accent, 0.8)
        ctx.fillRect(i * bw + (bw * (1 - kk)) / 2 - 1, 0, 2, H)
      }
    }
  } else drawSrc(ctx, st.src(c), full, 0, '#000', zi)
  const g = ctx.createLinearGradient(0, H * 0.5, 0, H)
  g.addColorStop(0, 'rgba(0,0,0,0)')
  g.addColorStop(1, 'rgba(0,0,0,0.78)')
  ctx.fillStyle = g
  ctx.fillRect(0, H * 0.5, W, H * 0.5)
  if (st.hi < 0) {
    ctx.fillStyle = `rgba(0,0,0,${(0.4 * (1 - introOf(st))).toFixed(2)})`
    ctx.fillRect(0, 0, W, H)
  }
  const a = labA(st, 0.45)
  if (a > 0.01) {
    const num = nn(c + 1)
    const fs = H * (land ? 0.34 : 0.2)
    ctx.save()
    ctx.globalAlpha = a
    ctx.font = effectFont('anton', fs)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'alphabetic'
    ctx.lineWidth = Math.max(2, S * 0.004)
    ctx.strokeStyle = rgbaOf(st.accent, 0.9)
    ctx.strokeText(num, W * 0.95, H * 0.95)
    ctx.restore()
  }
  labelBlock(st, c, { x: W * 0.07, y: H * (land ? 0.68 : 0.74), w: W * (land ? 0.5 : 0.5), h: H * (land ? 0.2 : 0.14) }, a, '#ffffff', 'rgba(255,255,255,0.75)')
  topTitle(st, H * (land ? 0.07 : 0.05), 'rgba(0,0,0,0.45)', '#ffffff')
  endBlock(st, 'rgba(0,0,0,0.5)', '#ffffff')
}

// ── 34 巨型编号 ─────────────────────────────────────────────────────

function pBignum(st: St): void {
  const { ctx, W, H, S, land } = st
  ctx.fillStyle = '#0f0f10'
  ctx.fillRect(0, 0, W, H)
  const c = curOf(st)
  const p = swapOf(st, 0.6)
  // 编号在卡片外面露出来：竖屏在上面、横屏在右边
  const fs = land ? H * 0.62 : H * 0.3
  const cy = land ? H * 0.38 : H * 0.2
  const nx = land ? W * 0.8 : W * 0.5
  const num = (k: number, dy: number, a: number): void => {
    if (a <= 0.01 || k < 0) return
    ctx.save()
    ctx.globalAlpha = a
    ctx.font = effectFont('anton', fs)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(255,255,255,0.06)'
    ctx.fillText(nn(k + 1), nx, cy + dy)
    ctx.lineWidth = Math.max(2, S * 0.005)
    ctx.strokeStyle = rgbaOf(st.accent, 0.9)
    ctx.strokeText(nn(k + 1), nx, cy + dy)
    ctx.restore()
  }
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, cy - fs * 0.55, W, fs * 1.1)
  ctx.clip()
  if (p < 1) num(c - 1, -p * fs, 1 - p)
  num(c, (1 - p) * fs * 0.9, Math.min(1, p * 1.4) * introOf(st))
  ctx.restore()
  const zone = land ? { x: W * 0.05, y: H * 0.12, w: W * 0.56, h: H * 0.76 } : { x: W * 0.07, y: H * 0.37, w: W * 0.86, h: H * 0.36 }
  const card = (k: number, dx: number, rot: number, a: number): Box => {
    const b = fitIn(zone, arFor(st, k))
    if (a > 0.01 && k >= 0) {
      ctx.save()
      ctx.globalAlpha = a
      ctx.translate(b.x + b.w / 2 + dx, b.y + b.h / 2)
      ctx.rotate(rot)
      const bb = { x: -b.w / 2, y: -b.h / 2, w: b.w, h: b.h }
      shadowBox(ctx, bb, S * 0.016, S * 0.06, 'rgba(0,0,0,0.7)', S * 0.02)
      drawSrc(ctx, st.src(k), bb, S * 0.016)
      ctx.restore()
    }
    return b
  }
  if (p < 1) card(c - 1, -p * W, -p * 0.12, 1 - p * 0.5)
  const hb = card(c, (1 - p) * W * 0.9 + (st.hi < 0 ? (1 - introOf(st)) * W * 0.6 : 0), (1 - p) * 0.1, 1)
  labelBlock(st, c, land ? { x: W * 0.66, y: H * 0.66, w: W * 0.3, h: H * 0.24 } : capZone(st, hb), labA(st, 0.4), '#ffffff', 'rgba(255,255,255,0.65)')
  topTitle(st, H * 0.05, 'rgba(255,255,255,0.1)', '#ffffff')
  dots(st, H * (land ? 0.94 : 0.955), 'rgba(255,255,255,0.3)')
  endBlock(st, 'rgba(15,15,16,0.6)', '#ffffff')
}

// ── 35 碎片拼合 ─────────────────────────────────────────────────────

function pShards(st: St): void {
  const { ctx, W, H, S, land } = st
  ctx.fillStyle = '#0b0c0f'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(255,255,255,0.04)'
  ctx.lineWidth = 1
  for (let x = 0; x < W; x += S * 0.06) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
  }
  const c = curOf(st)
  const hb = fitIn(heroZone(st), arFor(st, c, 0.7, 1.9))
  const src = st.src(c)
  if (st.ending) drawSrc(ctx, src, hb, 0)
  else if (st.hi < 0) {
    // 开场：各个作品的碎片在空中慢慢漂、转
    const k0 = introOf(st)
    for (let i = 0; i < 42; i += 1) {
      const s0 = S * (0.04 + hash(i * 2.3) * 0.05)
      const x = hash(i * 1.1) * W + Math.sin(st.t * 0.6 + i) * S * 0.03
      const y = hash(i * 4.7) * H * 0.9 + Math.cos(st.t * 0.5 + i * 1.7) * S * 0.03 - (1 - k0) * H * 0.1
      const w0 = st.src(i % st.n)
      ctx.save()
      ctx.globalAlpha = k0 * (0.35 + 0.5 * hash(i * 6.1))
      ctx.translate(x, y)
      ctx.rotate(st.t * (hash(i * 3.9) - 0.5) + i)
      const u = hash(i * 7.3) * 0.8
      const v = hash(i * 8.9) * 0.8
      drawPart(ctx, w0, { x: 0, y: 0, w: S, h: S * 0.6 }, u, v, u + 0.2, v + 0.2, { x: -s0 / 2, y: -s0 / 2, w: s0, h: s0 })
      ctx.restore()
    }
  } else {
    const cols = 9
    const rows = Math.max(4, Math.round((cols * hb.h) / hb.w))
    const tw = hb.w / cols
    const th = hb.h / rows
    for (let r = 0; r < rows; r += 1)
      for (let q = 0; q < cols; q += 1) {
        const i = r * cols + q
        const d = hash(i * 1.71 + c * 9.3) * 0.4
        const ki = easeOut(clamp01((st.hl - d) / 0.4))
        const ko = easeInOut(clamp01((st.hl - (st.hlen - 0.42) + d * 0.5) / 0.32))
        if (ki <= 0 || ko >= 1) continue
        const ang = hash(i * 3.7 + c) * Math.PI * 2
        const dist = S * (0.35 + hash(i * 5.3) * 0.4)
        const off = (1 - ki) * dist + ko * dist * 1.2
        const cx = hb.x + (q + 0.5) * tw + Math.cos(ang) * off
        const cy = hb.y + (r + 0.5) * th + Math.sin(ang) * off
        ctx.save()
        ctx.globalAlpha = Math.min(1, ki * 1.6) * (1 - ko)
        ctx.translate(cx, cy)
        ctx.rotate((1 - ki) * (hash(i * 7.1) - 0.5) * 2.4 + ko * (hash(i * 2.2) - 0.5) * 2)
        const s = lerp(0.4, 1, ki) * (1 - ko * 0.5)
        ctx.scale(s, s)
        drawPart(ctx, src, hb, q / cols, r / rows, (q + 1) / cols, (r + 1) / rows, { x: -tw / 2 - 0.5, y: -th / 2 - 0.5, w: tw + 1, h: th + 1 })
        ctx.restore()
      }
    if (st.hl > 0.75 && st.hl < st.hlen - 0.4) strokeRR(ctx, hb, 0, rgbaOf(st.accent, 0.6), Math.max(1.5, S * 0.003))
  }
  topTitle(st, H * (land ? 0.07 : 0.06), 'rgba(255,255,255,0.1)', '#ffffff')
  labelBlock(st, c, capZone(st, hb), labA(st, 0.55), '#ffffff', 'rgba(255,255,255,0.65)')
  dots(st, H * (land ? 0.94 : 0.955), 'rgba(255,255,255,0.3)')
  endBlock(st, 'rgba(11,12,15,0.55)', '#ffffff')
}

// ── 36 星轨环绕 ─────────────────────────────────────────────────────

function pOrbit(st: St): void {
  const { ctx, W, H, S, t, land, n } = st
  rgrad(ctx, W / 2, H * 0.4, Math.hypot(W, H) * 0.6, '#1d1450', '#04030a', W, H)
  for (let i = 0; i < 90; i += 1) {
    const a = 0.25 + 0.6 * Math.abs(Math.sin(t * 1.7 + i * 1.3))
    ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`
    const s = hash(i * 9.1) > 0.9 ? 2 : 1.2
    ctx.fillRect(hash(i * 1.37) * W, hash(i * 2.71) * H, s, s)
  }
  const ox = land ? W * 0.36 : W / 2
  const oy = land ? H * 0.62 : H * 0.62
  const rx = land ? W * 0.3 : W * 0.44
  const ry = H * (land ? 0.1 : 0.06)
  ctx.beginPath()
  ctx.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(200,180,255,0.18)'
  ctx.lineWidth = Math.max(1, S * 0.002)
  ctx.stroke()
  const c = curOf(st)
  const hc = { x: ox, y: land ? H * 0.36 : H * 0.32 }
  const HR = S * (land ? 0.22 : 0.3)
  const hk = st.ending ? 1 : st.hi >= 0 ? clamp01(st.heroK) : 0
  const items = Array.from({ length: n }, (_, k) => {
    const a = t * 0.35 + (k / n) * Math.PI * 2
    const depth = (Math.sin(a) + 1) / 2
    return { k, x: ox + Math.cos(a) * rx, y: oy + Math.sin(a) * ry, r: S * (0.045 + 0.055 * depth), depth }
  })
  const appear = introOf(st)
  const drawItem = (it: (typeof items)[number]): void => {
    ctx.save()
    ctx.globalAlpha = appear * (0.4 + 0.6 * it.depth) * (st.hi >= 0 ? 0.8 : 1)
    circleSrc(ctx, st.src(it.k), it.x, it.y, it.r)
    ctx.restore()
  }
  items.filter((it) => it.depth < 0.5 && !(it.k === c && hk > 0.01)).forEach(drawItem)
  if (hk > 0.01) {
    const it = items[c] as (typeof items)[number]
    const x = lerp(it.x, hc.x, hk)
    const y = lerp(it.y, hc.y, hk)
    const r = lerp(it.r, HR, hk)
    ctx.save()
    ctx.shadowColor = st.accent
    ctx.shadowBlur = S * 0.08
    ctx.beginPath()
    ctx.arc(x, y, r * 1.06, 0, Math.PI * 2)
    ctx.fillStyle = rgbaOf(st.accent, 0.6)
    ctx.fill()
    ctx.restore()
    circleSrc(ctx, st.src(c), x, y, r)
    ctx.beginPath()
    ctx.arc(x, y, r * 1.12, -Math.PI / 2 + t * 0.8, -Math.PI / 2 + t * 0.8 + Math.PI * 1.3)
    ctx.strokeStyle = st.accent
    ctx.lineWidth = Math.max(2, S * 0.004)
    ctx.stroke()
  }
  items.filter((it) => it.depth >= 0.5 && !(it.k === c && hk > 0.01)).forEach(drawItem)
  topTitle(st, H * (land ? 0.07 : 0.06), 'rgba(255,255,255,0.1)', '#ffffff')
  labelBlock(st, c, land ? { x: W * 0.67, y: H * 0.3, w: W * 0.29, h: H * 0.3 } : { x: W * 0.08, y: H * 0.72, w: W * 0.84, h: H * 0.13 }, labA(st, 0.4), '#ffffff', 'rgba(255,255,255,0.65)')
  endBlock(st, 'rgba(4,3,10,0.8)', '#ffffff')
}

// ── 37 时间轴 ───────────────────────────────────────────────────────

function pTimeline(st: St): void {
  const { ctx, W, H, S, land, n } = st
  vgrad(ctx, W, H, '#f6f3ec', '#ebe5d9')
  const lineY = land ? H * 0.82 : H * 0.66
  const cx0 = land ? W * 0.36 : W / 2
  const pitch = land ? W * 0.2 : W * 0.38
  const pos = posOf(st, 0.8)
  const c = curOf(st)
  ctx.fillStyle = '#2b2621'
  ctx.fillRect(0, lineY - 1, W, Math.max(2, S * 0.003))
  for (let k = -1; k <= n; k += 1) {
    const x = cx0 + (k - pos) * pitch
    for (let q = 1; q < 5; q += 1) ctx.fillRect(x + (q * pitch) / 5, lineY - S * 0.006, 1, S * 0.012)
  }
  for (let k = 0; k < n; k += 1) {
    const x = cx0 + (k - pos) * pitch
    if (x < -pitch || x > W + pitch) continue
    const focus = clamp01(1 - Math.abs(k - pos))
    ctx.beginPath()
    ctx.arc(x, lineY, S * (0.01 + 0.008 * focus), 0, Math.PI * 2)
    ctx.fillStyle = focus > 0.5 ? st.accent : '#2b2621'
    ctx.fill()
    text(ctx, `No.${nn(k + 1)}`, x, lineY + S * 0.045, 'unbounded', S * 0.022, focus > 0.5 ? st.accent : 'rgba(43,38,33,0.55)')
    if (focus < 0.6) {
      const tb = fitIn({ x: x - S * 0.09, y: lineY - S * 0.2, w: S * 0.18, h: S * 0.14 }, arOf(st.src(k)))
      ctx.save()
      ctx.globalAlpha = 0.55 * (1 - focus)
      drawSrc(ctx, st.src(k), tb, S * 0.01)
      ctx.restore()
    }
  }
  const zw = land ? W * 0.6 : W * 0.88
  const k0 = introOf(st)
  // 大卡片跟着自己的节点走：滑动中两张都画（越靠中间越清楚）
  for (const k of [Math.floor(pos), Math.ceil(pos)].filter((x, i, a) => x >= 0 && x < n && a.indexOf(x) === i)) {
    const focus = clamp01(1 - Math.abs(k - pos))
    if (focus <= 0.02) continue
    const zone = { x: cx0 - zw / 2 + (k - pos) * pitch, y: land ? H * 0.08 : H * 0.12, w: zw, h: land ? H * 0.6 : H * 0.42 }
    const hb = scaleAt(fitIn(zone, arFor(st, k)), lerp(0.82, 1, focus))
    ctx.save()
    ctx.globalAlpha = k0 * focus
    ctx.strokeStyle = st.accent
    ctx.lineWidth = Math.max(1.5, S * 0.003)
    ctx.beginPath()
    ctx.moveTo(hb.x + hb.w / 2, hb.y + hb.h)
    ctx.lineTo(cx0 + (k - pos) * pitch, lineY - S * 0.02)
    ctx.stroke()
    shadowBox(ctx, hb, S * 0.016, S * 0.04, 'rgba(60,40,20,0.3)', S * 0.012)
    drawSrc(ctx, st.src(k), hb, S * 0.016)
    ctx.restore()
  }
  labelBlock(st, c, land ? { x: W * 0.69, y: H * 0.2, w: W * 0.27, h: H * 0.3 } : { x: W * 0.08, y: lineY + H * 0.06, w: W * 0.84, h: H * 0.13 }, labA(st, 0.6), '#2b2621', 'rgba(43,38,33,0.62)')
  topTitle(st, H * 0.05, '#2b2621', '#f6f3ec')
  endBlock(st, 'rgba(246,243,236,0.88)', '#2b2621')
}

// ── 38 漫画分镜 ─────────────────────────────────────────────────────

function pComic(st: St): void {
  const { ctx, W, H, S, t, land, n } = st
  ctx.fillStyle = '#fffdf6'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(255,120,150,0.12)'
  const d = S * 0.022
  for (let y = 0; y < H; y += d) for (let x = (y / d) % 2 ? d / 2 : 0; x < W; x += d) {
    ctx.beginPath()
    ctx.arc(x, y, d * 0.22, 0, Math.PI * 2)
    ctx.fill()
  }
  const m = S * 0.04
  const g = S * 0.022
  const cols = land ? Math.min(4, Math.ceil(n / 2)) : 2
  const rows = Math.ceil(n / cols)
  const pw = (W - m * 2 - g * (cols - 1)) / cols
  const ph = (H - m * 2 - g * (rows - 1)) / rows
  const panel = (k: number): Box => ({ x: m + (k % cols) * (pw + g), y: m + Math.floor(k / cols) * (ph + g), w: pw, h: ph })
  const bw = Math.max(2, S * 0.007)
  const c = curOf(st)
  const hk = st.ending ? 0 : st.hi >= 0 ? clamp01(st.heroK) : 0
  for (let k = 0; k < n; k += 1) {
    if (k === c && hk > 0.01) continue
    const pop = easeOut(clamp01((t - k * 0.1) / 0.3))
    if (pop <= 0) continue
    const b = scaleAt(panel(k), lerp(1.25, 1, pop))
    ctx.save()
    ctx.globalAlpha = Math.min(1, pop * 2)
    ctx.filter = 'contrast(1.15) saturate(1.3)'
    drawSrc(ctx, st.src(k), b, 0)
    ctx.filter = 'none'
    ctx.strokeStyle = '#111'
    ctx.lineWidth = bw
    ctx.strokeRect(b.x, b.y, b.w, b.h)
    ctx.restore()
  }
  if (hk > 0.01) {
    ctx.fillStyle = `rgba(255,253,246,${(0.7 * hk).toFixed(2)})`
    ctx.fillRect(0, 0, W, H)
    const big = land ? { x: W * 0.05, y: H * 0.08, w: W * 0.6, h: H * 0.84 } : { x: W * 0.05, y: H * 0.1, w: W * 0.9, h: H * 0.52 }
    const b = lerpBox(panel(c), big, hk)
    // 速度线
    ctx.save()
    ctx.globalAlpha = hk * 0.5
    ctx.strokeStyle = '#111'
    ctx.lineWidth = 1
    const ccx = b.x + b.w / 2
    const ccy = b.y + b.h / 2
    for (let i = 0; i < 48; i += 1) {
      const a = (i / 48) * Math.PI * 2
      const r0 = Math.hypot(b.w, b.h) * 0.55
      ctx.beginPath()
      ctx.moveTo(ccx + Math.cos(a) * r0, ccy + Math.sin(a) * r0)
      ctx.lineTo(ccx + Math.cos(a) * r0 * (1.25 + hash(i) * 0.4), ccy + Math.sin(a) * r0 * (1.25 + hash(i) * 0.4))
      ctx.stroke()
    }
    ctx.restore()
    ctx.fillStyle = '#111'
    ctx.fillRect(b.x - bw * 1.5, b.y - bw * 1.5, b.w + bw * 3, b.h + bw * 3)
    ctx.filter = 'contrast(1.15) saturate(1.3)'
    drawSrc(ctx, st.src(c), b, 0)
    ctx.filter = 'none'
    const a = labA(st, 0.4)
    if (a > 0.01) {
      const lab = st.lab(c)
      // 对白气泡
      const fs = Math.min(fitFont(ctx, lab.name, isCjk(lab.name) ? 'heavy' : 'luckiest', b.w * 0.5, S * 0.07), S * 0.07)
      ctx.font = effectFont(isCjk(lab.name) ? 'heavy' : 'luckiest', fs)
      const tw = ctx.measureText(lab.name).width
      const bx = b.x + b.w * 0.62
      const by = b.y + b.h * 0.2
      const pop = easeOut(clamp01((st.hl - 0.4) / 0.25))
      ctx.save()
      ctx.globalAlpha = a
      ctx.translate(bx, by)
      ctx.scale(lerp(0.5, 1, pop), lerp(0.5, 1, pop))
      ctx.beginPath()
      ctx.ellipse(0, 0, tw * 0.7 + fs * 0.5, fs * 1.1, 0, 0, Math.PI * 2)
      ctx.moveTo(-tw * 0.2, fs * 0.9)
      ctx.lineTo(-tw * 0.45, fs * 2)
      ctx.lineTo(tw * 0.05, fs * 1.05)
      ctx.fillStyle = '#ffffff'
      ctx.fill()
      ctx.strokeStyle = '#111'
      ctx.lineWidth = Math.max(2, S * 0.004)
      ctx.stroke()
      text(ctx, lab.name, 0, 0, isCjk(lab.name) ? 'heavy' : 'luckiest', fs, '#111')
      ctx.restore()
      // 旁白框
      const cap = lab.sub || `第 ${nn(c + 1)} 话`
      const cs = Math.min(fitFont(ctx, cap, 'heavy', b.w * 0.6, S * 0.04), S * 0.036)
      ctx.font = effectFont('heavy', cs)
      const cw = ctx.measureText(cap).width + cs * 1.4
      ctx.save()
      ctx.globalAlpha = a
      ctx.fillStyle = st.accent
      ctx.fillRect(b.x + bw, b.y + b.h - cs * 2.2 - bw, cw, cs * 2.2)
      ctx.strokeStyle = '#111'
      ctx.lineWidth = bw * 0.6
      ctx.strokeRect(b.x + bw, b.y + b.h - cs * 2.2 - bw, cw, cs * 2.2)
      text(ctx, cap, b.x + bw + cs * 0.7, b.y + b.h - cs * 1.1 - bw, 'heavy', cs, '#111', 'left')
      text(ctx, `#${nn(c + 1)}`, b.x + b.w - bw - cs * 0.5, b.y + bw + cs * 1.1, 'luckiest', cs * 1.4, '#111', 'right')
      ctx.restore()
    }
  }
  endBlock(st, 'rgba(255,253,246,0.9)', '#111111')
}

// ── 39 三联错位 ─────────────────────────────────────────────────────

function pTriptych(st: St): void {
  const { ctx, W, H, S, land } = st
  vgrad(ctx, W, H, '#141016', '#060506')
  const c = curOf(st)
  ctx.save()
  ctx.font = effectFont('anton', H * (land ? 0.9 : 0.5))
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgba(255,255,255,0.04)'
  ctx.fillText(nn(c + 1), W / 2, H * 0.45)
  ctx.restore()
  const hb = fitIn(heroZone(st), arFor(st, c, 0.8, 1.9))
  const src = st.src(c)
  const gap = S * 0.01
  for (let i = 0; i < 3; i += 1) {
    const dir = i % 2 ? 1 : -1
    let off = 0
    let a = 1
    if (!st.ending) {
      if (st.hi < 0) {
        a = 0
      } else {
        const ki = easeOut(clamp01((st.hl - i * 0.09) / 0.45))
        const ko = easeInOut(clamp01((st.hl - (st.hlen - 0.4) + i * 0.05) / 0.3))
        off = (1 - ki) * H * 0.7 * dir - ko * H * 0.7 * dir
        a = Math.min(1, ki * 1.6) * (1 - ko)
      }
    }
    if (a <= 0.01) continue
    const dst = { x: hb.x + (i * hb.w) / 3 + (i ? gap / 2 : 0), y: hb.y + off, w: hb.w / 3 - (i === 1 ? gap : gap / 2), h: hb.h }
    ctx.save()
    ctx.globalAlpha = a
    drawPart(ctx, src, hb, i / 3 + (i ? gap / 2 / hb.w : 0), 0, (i + 1) / 3 - (i < 2 ? gap / 2 / hb.w : 0), 1, dst)
    ctx.fillStyle = st.accent
    ctx.fillRect(dst.x, dir > 0 ? dst.y + dst.h : dst.y - Math.max(2, S * 0.004), dst.w, Math.max(2, S * 0.004))
    ctx.restore()
  }
  topTitle(st, H * (land ? 0.07 : 0.06), 'rgba(255,255,255,0.1)', '#ffffff')
  labelBlock(st, c, capZone(st, hb), labA(st, 0.5), '#ffffff', 'rgba(255,255,255,0.65)')
  dots(st, H * (land ? 0.94 : 0.955), 'rgba(255,255,255,0.3)')
  endBlock(st, 'rgba(6,5,6,0.8)', '#ffffff')
}

// ── 40 电影票根 ─────────────────────────────────────────────────────

function pTicket(st: St): void {
  const { ctx, W, H, S, land } = st
  vgrad(ctx, W, H, '#3d0e14', '#12040a')
  rgrad(ctx, W / 2, H * 0.3, S * 0.9, 'rgba(255,200,120,0.12)', 'rgba(0,0,0,0)', W, H)
  const c = curOf(st)
  const T0 = land ? fitIn({ x: W * 0.05, y: H * 0.18, w: W * 0.62, h: H * 0.58 }, 2) : { x: W * 0.05, y: H * 0.15, w: W * 0.9, h: W * 0.9 * 0.8 }
  const mainW = T0.w * 0.76
  const notchR = T0.h * 0.07
  const bgAt = '#2a0a10'
  const ticket = (k: number, b: Box, rot: number, a: number, tear: number): void => {
    if (a <= 0.01) return
    const mw = b.w * 0.76
    ctx.save()
    ctx.globalAlpha = a
    ctx.translate(b.x, b.y)
    // 票根
    const stub = { x: mw, y: 0, w: b.w - mw, h: b.h }
    fillRR(ctx, stub, S * 0.012, '#f5ead2')
    ctx.save()
    ctx.translate(stub.x + stub.w / 2, stub.h / 2)
    ctx.rotate(-Math.PI / 2)
    text(ctx, 'ADMIT ONE', 0, -stub.w * 0.18, 'unbounded', stub.w * 0.13, '#7a1a22')
    ctx.restore()
    text(ctx, `No.${nn(k + 1)}`, stub.x + stub.w * 0.68, stub.h * 0.5, 'anton', stub.w * 0.2, '#7a1a22')
    // 票身（撕走时往下飞、转）
    ctx.save()
    ctx.translate(0, tear * H * 0.9)
    ctx.rotate(rot + tear * 0.5)
    const mb = { x: 0, y: 0, w: mw - S * 0.004, h: b.h }
    fillRR(ctx, mb, S * 0.012, '#f5ead2')
    drawSrc(ctx, st.src(k), { x: mb.x + S * 0.012, y: S * 0.012, w: mb.w - S * 0.024, h: mb.h - S * 0.024 }, S * 0.006)
    ctx.restore()
    // 缺口 + 虚线
    if (tear < 0.01) {
      ctx.fillStyle = bgAt
      ctx.beginPath()
      ctx.arc(mw, 0, notchR, 0, Math.PI * 2)
      ctx.arc(mw, b.h, notchR, 0, Math.PI * 2)
      ctx.fill()
      ctx.setLineDash([S * 0.008, S * 0.008])
      ctx.strokeStyle = 'rgba(122,26,34,0.6)'
      ctx.lineWidth = Math.max(1, S * 0.002)
      ctx.beginPath()
      ctx.moveTo(mw, notchR)
      ctx.lineTo(mw, b.h - notchR)
      ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.restore()
  }
  // 右下角一叠票根
  const pile = land ? { x: W * 0.8, y: H * 0.78 } : { x: W * 0.78, y: H * 0.86 }
  const seen = st.ending ? st.heroes.length : Math.max(0, st.hi)
  for (let k = 0; k < seen; k += 1) {
    ctx.save()
    ctx.translate(pile.x, pile.y - k * S * 0.006)
    ctx.rotate((hash(k * 3.3) - 0.5) * 0.5)
    fillRR(ctx, { x: -S * 0.05, y: -S * 0.08, w: S * 0.1, h: S * 0.16 }, S * 0.008, '#f5ead2')
    text(ctx, nn(k + 1), 0, 0, 'anton', S * 0.04, '#7a1a22')
    ctx.restore()
  }
  const ki = st.hi < 0 ? introOf(st) : st.ending ? 1 : easeOut(clamp01(st.hl / 0.5))
  const tear = st.ending ? 0 : st.kOut
  ticket(c, { ...T0, x: T0.x - (1 - ki) * W * 1.1 }, -(1 - ki) * 0.1, 1 - tear * 0.4, tear)
  void mainW
  topTitle(st, H * (land ? 0.08 : 0.07), st.accent, onColor(st.accent))
  labelBlock(st, c, land ? { x: W * 0.71, y: H * 0.22, w: W * 0.26, h: H * 0.3 } : { x: W * 0.08, y: T0.y + T0.h + H * 0.05, w: W * 0.84, h: H * 0.13 }, labA(st, 0.4), '#ffffff', 'rgba(255,230,200,0.7)')
  endBlock(st, 'rgba(18,4,10,0.8)', '#ffffff')
}

// ── 41 翻页时钟 ─────────────────────────────────────────────────────

function pFlip(st: St): void {
  const { ctx, W, H, S, land } = st
  vgrad(ctx, W, H, '#232326', '#121214')
  const c = curOf(st)
  const F = land ? fitIn(heroZone(st), 16 / 10) : fitIn({ x: W * 0.06, y: H * 0.19, w: W * 0.88, h: H * 0.46 }, 1.05)
  const r = S * 0.02
  const mid = F.y + F.h / 2
  const p = st.hi > 0 && !st.ending ? clamp01(st.hl / 0.6) : 1
  const k0 = introOf(st)
  const half = (k: number, top: boolean, sy: number, shade: number): void => {
    const dst = top ? { x: F.x, y: mid - (F.h / 2) * sy, w: F.w, h: (F.h / 2) * sy } : { x: F.x, y: mid, w: F.w, h: (F.h / 2) * sy }
    if (dst.h < 0.5) return
    ctx.save()
    rrPath(ctx, F, r)
    ctx.clip()
    drawPart(ctx, st.src(k), F, 0, top ? 0 : 0.5, 1, top ? 0.5 : 1, dst)
    if (shade > 0.01) {
      ctx.fillStyle = `rgba(0,0,0,${(shade * 0.6).toFixed(3)})`
      ctx.fillRect(dst.x, dst.y, dst.w, dst.h)
    }
    ctx.restore()
  }
  shadowBox(ctx, F, r, S * 0.05, 'rgba(0,0,0,0.6)', S * 0.02)
  ctx.save()
  ctx.globalAlpha = Math.min(1, k0 * 1.5)
  if (p < 1) {
    const e = easeInOut(p)
    half(c, true, 1, 0)
    half(c - 1, false, 1, 0)
    if (e < 0.5) half(c - 1, true, Math.cos(e * Math.PI), e * 1.4)
    else half(c, false, -Math.cos(e * Math.PI), (1 - e) * 1.4)
  } else {
    half(c, true, 1, 0)
    half(c, false, 1, 0)
  }
  ctx.fillStyle = '#0c0c0e'
  ctx.fillRect(F.x, mid - Math.max(1.5, S * 0.003), F.w, Math.max(3, S * 0.006))
  for (const x of [F.x - S * 0.01, F.x + F.w - S * 0.01]) fillRR(ctx, { x, y: mid - S * 0.03, w: S * 0.02, h: S * 0.06 }, S * 0.006, '#3a3a40')
  ctx.restore()
  // 上方翻页数字（编号）
  const ds = S * (land ? 0.08 : 0.1)
  const dy = F.y - ds * 0.95
  if (!st.title) {
    const num = nn(c + 1)
    for (let i = 0; i < 2; i += 1) {
      const b = { x: W / 2 - ds * 1.05 + i * ds * 1.1, y: dy - ds * 0.62, w: ds, h: ds * 1.24 }
      fillRR(ctx, b, ds * 0.12, '#2c2c31')
      text(ctx, num[i] ?? '0', b.x + b.w / 2, b.y + b.h / 2, 'anton', ds, st.accent)
      ctx.fillStyle = '#121214'
      ctx.fillRect(b.x, b.y + b.h / 2 - 1, b.w, 2)
    }
  } else topTitle(st, dy, 'rgba(255,255,255,0.1)', '#ffffff')
  labelBlock(st, c, capZone(st, F), labA(st, 0.65), '#ffffff', 'rgba(255,255,255,0.65)')
  dots(st, H * (land ? 0.94 : 0.955), 'rgba(255,255,255,0.3)')
  endBlock(st, 'rgba(18,18,20,0.82)', '#ffffff')
}

// ── 42 霓虹招牌 ─────────────────────────────────────────────────────

function neonLine(ctx: Ctx, s: string, x: number, y: number, size: number, color: string, f: number, align: CanvasTextAlign, font: string): void {
  ctx.save()
  ctx.font = effectFont(font, size)
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.shadowColor = color
  ctx.shadowBlur = size * 0.5 * f
  ctx.fillStyle = color
  ctx.globalAlpha *= 0.35 + 0.65 * f
  ctx.fillText(s, x, y)
  ctx.shadowBlur = size * 0.15 * f
  ctx.fillStyle = `rgba(255,255,255,${(0.85 * f).toFixed(2)})`
  ctx.fillText(s, x, y)
  ctx.restore()
}
function pNeon(st: St): void {
  const { ctx, W, H, S, t, land } = st
  ctx.fillStyle = '#2a1714'
  ctx.fillRect(0, 0, W, H)
  const bh = S * 0.045
  const bw = bh * 2.2
  for (let r = 0; r * bh < H; r += 1) {
    for (let x = (r % 2 ? -bw / 2 : 0); x < W; x += bw) {
      ctx.fillStyle = `rgb(${58 + hash(r * 13 + x) * 18},${30 + hash(r + x * 3) * 10},${26})`
      ctx.fillRect(x + 1.5, r * bh + 1.5, bw - 3, bh - 3)
    }
  }
  rgrad(ctx, W / 2, H * 0.4, Math.hypot(W, H) * 0.55, 'rgba(0,0,0,0.15)', 'rgba(0,0,0,0.75)', W, H)
  const c = curOf(st)
  const hb = land ? scaleAt(fitIn(heroZone(st), arFor(st, c, 0.7, 1.8)), 0.9) : fitIn({ x: W * 0.1, y: H * 0.14, w: W * 0.8, h: H * 0.48 }, clamp(arOf(st.src(c)), 0.75, 1.0))
  let f = introOf(st)
  if (st.hi > 0 && !st.ending && st.hl < 0.45) f = hash(Math.floor(st.hl * 36) * 1.7) > 0.5 ? 1 : 0.15
  if (!st.ending && st.hi >= 0) f *= 1 - st.kOut * 0.85
  ctx.save()
  ctx.globalAlpha = 0.25 + 0.75 * f
  drawSrc(ctx, st.src(c), hb, S * 0.02)
  ctx.restore()
  const pad = S * 0.025
  const fb = { x: hb.x - pad, y: hb.y - pad, w: hb.w + pad * 2, h: hb.h + pad * 2 }
  ctx.save()
  ctx.shadowColor = st.accent
  ctx.shadowBlur = S * 0.05 * f
  strokeRR(ctx, fb, S * 0.04, rgbaOf(st.accent, 0.35 + 0.65 * f), Math.max(3, S * 0.008))
  ctx.shadowBlur = S * 0.01 * f
  strokeRR(ctx, fb, S * 0.04, `rgba(255,255,255,${(0.8 * f).toFixed(2)})`, Math.max(1, S * 0.0025))
  ctx.restore()
  // 角上小霓虹图标
  const pink = '#ff4fd8'
  const ic = (name: string, x: number, y: number, ph: number): void => {
    const ff = 0.5 + 0.5 * (hash(Math.floor(t * 6 + ph)) > 0.15 ? 1 : 0)
    ctx.save()
    ctx.shadowColor = pink
    ctx.shadowBlur = S * 0.03 * ff
    tabler(ctx, name, x, y, S * 0.07, rgbaOf(pink, 0.4 + 0.6 * ff), { lw: 2.2 })
    ctx.restore()
  }
  ic('heart', fb.x + fb.w - S * 0.01, fb.y - S * 0.035, 1)
  ic('star', fb.x + S * 0.01, fb.y + fb.h + S * 0.035, 5)
  const a = labA(st, 0.5)
  if (a > 0.01 || st.hi < 0) {
    const lab = st.lab(c)
    const tx = land ? W * 0.68 : W / 2
    const ty = land ? H * 0.42 : fb.y + fb.h + H * 0.11
    const al = land ? 'left' : 'center'
    ctx.save()
    ctx.globalAlpha = st.hi < 0 ? 0 : a
    neonLine(ctx, `No.${nn(c + 1)}`, tx, ty - S * 0.075, S * 0.035, pink, f, al, 'unbounded')
    const nf = isCjk(lab.name) ? 'heavy' : 'marker'
    neonLine(ctx, lab.name, tx, ty, Math.min(fitFont(ctx, lab.name, nf, land ? W * 0.3 : W * 0.84, S * 0.09), S * 0.085), st.accent, f, al, nf)
    if (lab.sub) text(ctx, lab.sub, tx, ty + S * 0.08, 'heavy', Math.min(fitFont(ctx, lab.sub, 'heavy', land ? W * 0.3 : W * 0.84, S * 0.04), S * 0.036), 'rgba(255,255,255,0.75)', al)
    ctx.restore()
  }
  topTitle(st, H * 0.05, 'rgba(0,0,0,0.5)', '#ffffff')
  endBlock(st, 'rgba(20,10,8,0.82)', '#ffffff')
}

// ── 43 手机排排 ─────────────────────────────────────────────────────

function pPhones(st: St): void {
  const { ctx, W, H, S, land, n } = st
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#ffd6ea')
  g.addColorStop(1, '#cdd7ff')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  rgrad(ctx, W * 0.5, H * 0.45, S * 0.7, 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)', W, H)
  const pos = posOf(st, 0.7)
  const c = curOf(st)
  const ph = land ? H * 0.74 : H * 0.56
  const pw = ph * 0.49
  const cx0 = land ? W * 0.36 : W / 2
  const cy = land ? H * 0.5 : H * 0.4
  const pitch = land ? pw * 1.05 : pw * 0.95
  const list: Array<{ k: number; d: number }> = []
  for (let k = Math.floor(pos) - 3; k <= Math.ceil(pos) + 3; k += 1) if (k >= 0 && k < n) list.push({ k, d: Math.abs(k - pos) })
  list.sort((a, b) => b.d - a.d)
  for (const { k, d } of list) {
    const focus = clamp01(1 - d)
    const s = 0.7 + 0.3 * focus
    const x = cx0 + (k - pos) * pitch
    const b = { x: x - (pw * s) / 2, y: cy - (ph * s) / 2, w: pw * s, h: ph * s }
    ctx.save()
    ctx.globalAlpha = 0.5 + 0.5 * focus
    shadowBox(ctx, b, b.w * 0.14, S * 0.05, 'rgba(80,40,120,0.35)', S * 0.02)
    fillRR(ctx, b, b.w * 0.14, '#121216')
    const scr = { x: b.x + b.w * 0.045, y: b.y + b.w * 0.045, w: b.w * 0.91, h: b.h - b.w * 0.09 }
    drawSrc(ctx, st.src(k), scr, b.w * 0.11, '#000')
    fillRR(ctx, { x: b.x + b.w * 0.37, y: scr.y + b.w * 0.03, w: b.w * 0.26, h: b.w * 0.07 }, b.w * 0.035, '#000')
    if (focus < 1) fillRR(ctx, scr, b.w * 0.11, `rgba(255,255,255,${((1 - focus) * 0.35).toFixed(2)})`)
    ctx.restore()
  }
  topTitle(st, H * (land ? 0.06 : 0.05), '#1b1640', '#ffffff')
  labelBlock(st, c, land ? { x: W * 0.68, y: H * 0.34, w: W * 0.28, h: H * 0.3 } : { x: W * 0.08, y: cy + ph / 2 + H * 0.035, w: W * 0.84, h: H * 0.13 }, labA(st, 0.55), '#1b1640', 'rgba(27,22,64,0.6)')
  dots(st, H * (land ? 0.94 : 0.955), 'rgba(27,22,64,0.25)')
  endBlock(st, 'rgba(255,240,250,0.86)', '#1b1640')
}

// ── 44 无限缩放 ─────────────────────────────────────────────────────

function pZoom(st: St): void {
  const { ctx, W, H, land, n } = st
  ctx.fillStyle = '#0b0b0c'
  ctx.fillRect(0, 0, W, H)
  const c = curOf(st)
  const F = fitIn(heroZone(st), land ? 16 / 10 : 1)
  const q = 0.24
  const cx = F.x + F.w / 2
  const cy = F.y + F.h / 2
  const inset = (b: Box): Box => scaleAt(b, q)
  /** 一层画框：作品 k + 正中嵌着下一个作品的小框（insetA 透明度） */
  const layer = (k: number, b: Box, insetA: number): void => {
    const bw = Math.max(2, b.w * 0.012)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(b.x - bw, b.y - bw, b.w + bw * 2, b.h + bw * 2)
    drawSrc(ctx, st.src(k), b, 0)
    if (insetA > 0.01 && k + 1 < n) {
      const ib = inset(b)
      ctx.save()
      ctx.globalAlpha *= insetA
      ctx.shadowColor = 'rgba(0,0,0,0.6)'
      ctx.shadowBlur = b.w * 0.03
      ctx.fillStyle = '#ffffff'
      const iw = Math.max(1.5, ib.w * 0.025)
      ctx.fillRect(ib.x - iw, ib.y - iw, ib.w + iw * 2, ib.h + iw * 2)
      ctx.shadowColor = 'transparent'
      drawSrc(ctx, st.src(k + 1), ib, 0)
      ctx.restore()
    }
  }
  const p = st.hi > 0 && !st.ending ? easeInOut(clamp01(st.hl / 0.75)) : 1
  if (p < 1) {
    const z = Math.exp(p * Math.log(1 / q))
    const b = { x: cx + (F.x - cx) * z, y: cy + (F.y - cy) * z, w: F.w * z, h: F.h * z }
    ctx.save()
    ctx.globalAlpha = 1
    layer(c - 1, b, 1)
    ctx.restore()
  } else {
    const ia = st.ending ? 0 : st.hi >= 0 ? easeOut(clamp01((st.hl - 0.6) / 0.5)) : 0
    const k0 = introOf(st)
    ctx.save()
    ctx.globalAlpha = Math.min(1, k0 * 1.4)
    layer(c, scaleAt(F, lerp(0.85, 1, k0)), ia)
    ctx.restore()
  }
  topTitle(st, H * (land ? 0.07 : 0.06), 'rgba(255,255,255,0.1)', '#ffffff')
  labelBlock(st, c, capZone(st, F), labA(st, 0.8), '#ffffff', 'rgba(255,255,255,0.65)')
  dots(st, H * (land ? 0.94 : 0.955), 'rgba(255,255,255,0.3)')
  endBlock(st, 'rgba(11,11,12,0.8)', '#ffffff')
}

// ── 出口 ────────────────────────────────────────────────────────────

const DRAW: Record<string, (st: St) => void> = {
  cube: pCube,
  cover: pCover,
  billboard: pBillboard,
  museum: pMuseum,
  vinyl: pVinyl,
  line: pLine,
  browser: pBrowser,
  desktop: pDesktop,
  shutter: pShutter,
  bignum: pBignum,
  shards: pShards,
  orbit: pOrbit,
  timeline: pTimeline,
  comic: pComic,
  triptych: pTriptych,
  ticket: pTicket,
  flip: pFlip,
  neon: pNeon,
  phones: pPhones,
  zoom: pZoom
}

function painterFor(L: Look): Eb3Painter {
  return ((work: HTMLCanvasElement, ctx: Ctx, box: Box, item: Parameters<typeof stateOf>[3], v: Parameters<typeof stateOf>[4], tools: Tools) => {
    if (typeof document === 'undefined') return
    const st = stateOf(work, ctx, box, item, v, tools, L)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.clearRect(0, 0, st.W, st.H)
    DRAW[L.id]?.(st)
    ctx.restore()
  }) as Eb3Painter
}

export const REELS3_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(REELS3.map((L) => [`fx-eb6-${L.id}`, painterFor(L)]))

/** 效果面板缩略图：每种一个招牌图标 + 名字 */
const THUMB_ICON: Record<string, string> = {
  cube: 'layout-grid', cover: 'book', billboard: 'building-skyscraper', museum: 'frame', vinyl: 'movie', line: 'camera', browser: 'browser', desktop: 'device-desktop',
  shutter: 'columns', bignum: 'chart-dots', shards: 'puzzle', orbit: 'planet', timeline: 'timeline', comic: 'message-circle', triptych: 'app-window',
  ticket: 'ticket', flip: 'clock', neon: 'bulb', phones: 'device-mobile', zoom: 'zoom-in'
}
export function paintReels3Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  const L = LOOK_BY_ID.get(id)
  if (!L) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  const light = ['cover', 'museum', 'line', 'browser', 'timeline', 'comic', 'phones'].includes(L.id)
  ctx.fillStyle = light ? '#efe9df' : '#121318'
  ctx.fillRect(0, 0, W, H)
  fillRR(ctx, { x: W * 0.18, y: H * 0.12, w: W * 0.64, h: H * 0.56 }, S * 0.05, rgbaOf(L.accent === '#ffffff' ? '#8888ff' : L.accent, 0.25))
  tabler(ctx, THUMB_ICON[L.id] ?? 'sparkles', W / 2, H * 0.4, S * 0.34, L.accent === '#ffffff' ? '#aab4ff' : L.accent, { lw: 1.8 })
  ctx.fillStyle = light ? '#2b2621' : '#ffffff'
  ctx.font = effectFont('heavy', S * 0.13)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(L.name, W / 2, H * 0.86)
  ctx.restore()
  return true
}
