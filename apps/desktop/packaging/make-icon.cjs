/**
 * 生成应用图标：build/icon.svg（母版）、build/icon.png（1024）、build/icon.ico（16–256 多尺寸）、
 * build/icon-small.svg（小尺寸版，开始页标题旁边的小图标用它）。
 * 同时生成 MG 用的图标、透明图形和 AI 测评里的 512px 标志。
 *
 * 运行（在源码根目录）：node_modules\electron\dist\electron.exe apps\desktop\packaging\make-icon.cjs
 * 加 --preview <png路径> 会额外输出一张深色 / 浅色底上各尺寸的对比图，方便看小尺寸认不认得出。
 * 加 --brand-out <目录> 导出满版头像、透明图形、网站图标。不会访问网站或个人账号。
 *
 * 图形：深色圆角底 + 一个被斜着「剪开」的播放三角 —— 播放 = 视频，斜切口 = 剪辑；
 * 切口里插着一把唐刀（环首、直刃、切先上挑），和三角同一套橙色、同样是平面剪影，
 * 刀和左右两块之间都留着空隙；左块挖出「高」、右块挖出「手」（镂空，透出底色）。
 * 小尺寸单独出版本（见 variantFor）：≤40 不挖字，128 以下刀上不挖花纹，≤20 只剩刀身 ——
 * 那么小的格子里字和花纹只是一团噪点。
 * 用 Electron 自带的 Chromium 把 SVG 栅格化（仓库里没有别的 SVG 渲染库），ICO 自己拼：
 * 256 用 PNG，其余用 32 位 BMP（老一些的工具链只认 BMP）。
 */
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')

const OUT = path.resolve(__dirname, '..', 'build')
const ASSETS = path.resolve(__dirname, '..', 'resources', 'mg', 'assets')
const previewArg = process.argv.indexOf('--preview')
const PREVIEW = previewArg > 0 ? process.argv[previewArg + 1] : ''
const brandArg = process.argv.indexOf('--brand-out')
const BRAND_OUT = brandArg > 0 ? process.argv[brandArg + 1] : ''
if (brandArg > 0 && (!BRAND_OUT || BRAND_OUT.startsWith('--'))) throw new Error('--brand-out 需要给出目录')

// 取自剪辑桌台灯与耳机。三角与刀身共用三个色阶，深蓝底让小图标里的切口仍然清楚。
const INK = {
  light: '#ffa64d',
  orange: '#ff7418',
  shade: '#e4540c',
  night: '#202b46',
  deep: '#0c1020'
}

// 不碰真实的设置目录
app.setPath('userData', path.join(os.tmpdir(), `kb-make-icon-${Date.now()}`))
app.disableHardwareAcceleration()

// ── 图形 ──────────────────────────────────────────────────────────────

const V = [
  [365, 265],
  [365, 759],
  [830, 512]
]
// 切口：一刀斜劈（和水平成 65°，向右上），过三角中部偏右：左边大块约 64%，右边是尖。
// 不能和三角任何一条边接近平行 —— 那样切下来的一半是一根细条，看着像「三角 + 一道杠」，不像被剪开
const A = [560, 512]
const CUT_DEG = 65
const u = [Math.cos((CUT_DEG * Math.PI) / 180), -Math.sin((CUT_DEG * Math.PI) / 180)]
// 法线指向右边（三角尖那一侧）
const n = [-u[1], u[0]]
// 三角是「填充 + 84 宽的圆角描边」画出来的，外轮廓比三条边往外扩这么多
const R = 42
const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k]
const pts = (list) => list.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
const f = (v) => v.toFixed(1)

/** 半平面裁剪框：切线两侧各一个大四边形 */
function halfPlane(side) {
  const L1 = add(A, u, -3000)
  const L2 = add(A, u, 3000)
  return pts([L1, L2, add(L2, n, 3000 * side), add(L1, n, 3000 * side)])
}

/** 屏幕坐标里的向量换到刀坐标（x 沿切口指向右上，y 指向右块） */
const toLocal = (v) => [v[0] * u[0] + v[1] * u[1], v[0] * n[0] + v[1] * n[1]]

/**
 * 切口这条线和三角某条边的外轮廓在哪里相交（沿切口方向的位置），以及这条边在刀坐标里的外法线。
 * 下边算出来约 -280：切口的下端，两块各自的下角就在这里（再按 slip 各自错开）。
 */
function cutEdge(P, Q, other) {
  const e = [Q[0] - P[0], Q[1] - P[1]]
  const len = Math.hypot(e[0], e[1])
  let N = [e[1] / len, -e[0] / len]
  if ((other[0] - P[0]) * N[0] + (other[1] - P[1]) * N[1] > 0) N = [-N[0], -N[1]]
  const s = (R - ((A[0] - P[0]) * N[0] + (A[1] - P[1]) * N[1])) / (u[0] * N[0] + u[1] * N[1])
  return { s, normal: toLocal(N) }
}
const BOTTOM = cutEdge(V[1], V[2], V[0])

/**
 * 「高」「手」两个字的轮廓。
 *
 * 取自马善政楷书（Ma Shan Zheng，Google Fonts，SIL Open Font License 1.1），转成了路径：
 * - 图标里不放 <text>：母版 SVG 换一台没装这个字体的机器打开就会变样，而 ICO 是在打包机上栅格化的，
 *   出来什么字全看那台机器装了什么；
 * - 不用系统自带的微软雅黑 / 楷体 / 黑体：它们的授权只覆盖系统界面显示，拿去做商用 logo 有字体版权风险，
 *   OFL 字体做 logo 没有这个问题。
 * 坐标以字形可见外框的中心为原点，em = 1000，y 向下。
 */
const GLYPH = {
  高: 'M-70 93Q-51 90-4 92Q44 93 52 95Q58 98 58 101Q58 104 69 106Q78 109 86 118Q94 126 94 133Q94 141 78 159Q63 177 57 188Q53 195 54 199Q55 203 61 210Q70 222 69 229Q69 235 57 244Q46 254 34 257Q23 259-3 259Q-24 258-46 263Q-68 268-68 274Q-68 279-82 285Q-95 290-101 288Q-108 286-108 283Q-108 279-120 265Q-131 250-139 224Q-147 197-157 177Q-170 151-167 130Q-163 109-147 108Q-138 108-116 102Q-94 96-70 93ZM-1 143Q-1 141-36 141Q-104 142-108 157Q-109 163-97 185L-86 206L-65 206Q-51 206-46 204Q-40 201-31 190Q-22 180-12 164Q-1 147-1 143ZM-104-475Q-89-480-39-465Q-11-456 6-439Q18-426 21-417Q25-409 29-384Q30-372 33-369Q36-366 48-365Q65-363 142-364L220-364L235-350L249-335L239-322Q222-300 209-298Q196-296 139-304Q106-309 103-306Q101-303 110-294Q116-286 117-280Q118-274 115-249Q111-215 111-201Q111-187 109-89L106 8L134 17Q163 25 186 30Q219 37 260 55Q302 73 318 88Q331 99 333 109Q335 116 328 154Q321 192 315 210Q311 222 308 232Q306 241 301 247Q297 253 290 268Q284 283 284 288Q284 293 274 311Q265 329 260 339Q256 348 246 361Q237 374 237 381Q236 396 205 418Q191 427 189 430Q188 432 168 447Q128 480 91 438Q83 427 83 410Q83 391 75 377Q68 363 55 358Q42 353 31 339Q21 325 15 320Q9 315 14 311Q25 303 79 312Q113 318 127 315Q141 312 157 296Q172 280 178 269Q185 257 192 233Q214 166 205 127Q201 105 194 100Q185 91 129 77Q74 63 35 58Q0 54-51 59Q-92 64-104 67Q-116 69-129 79Q-139 86-148 81Q-157 76-170 79Q-193 83-228 103Q-262 122-265 133Q-267 142-261 173Q-255 204-249 217Q-243 229-239 250Q-231 292-221 310Q-217 319-217 324Q-217 328-224 340Q-240 370-258 361Q-272 355-283 325Q-294 294-294 261Q-294 237-299 224Q-303 210-306 194Q-309 178-315 155Q-334 85-297 85Q-284 85-270 75Q-228 48-186 34Q-159 24-158 20Q-156 15-153-20Q-150-43-151-49Q-151-55-156-56Q-162-58-165-65Q-168-72-166-78Q-164-85-158-85Q-147-85-144-159Q-141-234-150-240Q-158-245-153-247Q-147-250-146-259Q-144-269-140-272Q-135-276-115-283Q-93-292-88-286Q-83-280-79-280Q-74-280-71-252Q-67-225-70-220Q-72-217-71-217Q-70-217-66-218Q-3-246 13-241Q23-239 23-245Q24-258 23-285Q23-313 21-314Q14-320-5-302Q-16-292-22-290Q-28-289-39-296Q-49-302-56-302Q-63-302-93-296Q-135-287-153-282Q-170-277-193-265Q-217-252-247-265Q-255-269-258-272Q-261-276-261-283Q-261-295-245-306Q-215-325-126-345Q-94-353-92-354Q-90-355-109-392Q-128-429-129-444Q-129-454-128-457Q-127-461-120-462Q-112-464-112-467Q-112-471-104-475ZM23-152Q23-178 20-182Q17-186 0-179Q-12-174-35-171Q-54-169-66-163Q-78-157-74-150Q-72-146-78-144Q-84-142-82-135Q-80-129-74-129Q-67-129-61-123Q-54-117-37-124Q-22-128-8-128Q6-129 9-125Q11-121 17-121Q23-121 23-152ZM14-32Q14-40 14-46Q14-53 13-57Q13-62 12-62Q9-60-19-53Q-47-47-66-43Q-79-42-83-39Q-87-37-90-27Q-97-13-96-3L-94 8L-44 6Q5 5 8 2Q12-2 14-32Z',
  手: 'M25-467Q47-476 76-448Q106-419 98-396Q95-383 42-354Q21-342 19-338Q18-334 35-318Q46-309 50-303Q54-296 56-283Q57-269 59-266Q61-262 67-262Q77-262 88-267Q99-273 116-276Q133-278 144-276Q155-274 167-255Q185-226 173-204Q168-193 149-190Q106-184 88-191Q74-196 69-186Q65-176 64-132Q63-78 65-76Q67-74 87-78Q107-82 175-88Q243-94 270-97Q339-108 360-103Q374-100 396-77Q418-53 418-42Q418-30 412-28Q407-26 407-16Q407-6 396-3Q385 1 359-3Q330-8 297-12Q264-15 234-19Q209-22 155-22Q101-22 83-19Q72-17 69-15Q66-12 64 3Q62 22 59 142Q57 262 53 285Q49 309 49 328Q49 350 42 365Q36 381 17 405Q-7 433-18 443Q-29 453-47 464L-68 477L-79 468Q-87 462-92 455Q-96 448-107 426Q-114 414-133 396Q-151 378-157 378Q-160 378-176 362Q-191 346-211 334Q-231 322-240 309Q-252 291-240 291Q-228 291-176 311Q-123 330-109 330Q-94 330-72 318Q-59 310-54 304Q-48 298-43 286Q-35 266-32 231Q-30 200-29 103Q-28 6-30 2Q-32-2-57 3Q-82 8-110 12Q-172 23-257 58Q-296 74-309 80Q-321 87-326 95Q-336 110-366 95Q-389 84-404 61Q-415 47-416 39Q-417 32-409 24Q-393 8-334-3Q-294-11-280-17Q-262-25-103-52Q-27-66-27-66Q-27-66-26-119L-26-172L-40-172Q-54-172-83-162Q-112-151-132-138Q-139-134-142-134Q-145-134-154-141Q-165-149-174-165Q-183-180-181-187Q-177-194-127-214Q-76-233-30-245Q-25-246-27-273Q-29-299-34-304Q-39-309-47-307Q-54-304-83-291Q-125-271-147-265Q-168-258-193-250Q-218-242-223-246Q-225-248-223-253Q-221-257-214-263Q-207-269-196-279Q-184-289-167-301Q-137-324-115-344L-68-384Q-43-405-12-435Q19-465 25-467Z'
}

/**
 * 两个字在各自那一块里的位置（三角原始坐标，跟着那一块一起平移）和缩放。
 *
 * 由网格搜索「每块凸区域里能放下的最大字号」得到：离外轮廓 30–40、离切口 26–30 时，
 * 「高」最大 0.26–0.28、「手」最大 0.19–0.21，取的都是区间里偏稳的值。
 * 左块约占 64%，「高」比「手」大一圈：两个字都撑满自己那一块，比硬凑成一样大更稳。
 */
const TEXT = {
  高: { x: 450, y: 440, k: 0.25 },
  手: { x: 668, y: 516, k: 0.196 }
}

/**
 * 唐刀各段的位置，全在刀坐标里：原点在切口中心 A，x 沿切口指向右上（刀尖方向），y 指向右块。
 *
 * - 刀身夹在两块中间，离两边切口各空 gap/2 - bw/2；
 * - 镡比刀身宽，放在切口下端外面。左块的下边是从切口往左下斜出去的，镡贴得太近会和它粘成一片，
 *   所以镡的上沿按 clear 倒推：既离左块下角 clear，也离左块下边 clear；
 * - 柄、环首依次往下接；part 是各段之间挖开的细缝（只在大尺寸上有）。
 */
function swordLayout({ sword, gap, slip, bw, guardHalf = 0, clear = 0, tip, grip = 0, ringR = 0, part = 0, tail = 0 }) {
  const w1 = bw * 0.86
  // 横手：刃线从这里开始上挑，和刀背在刀尖相交（唐刀的切先）
  const yokote = tip - bw * 1.5
  if (sword === 'line') {
    // 只有刀身：两头都探出三角一截，看着才是一把刀穿过切口，而不是三角上又多了一道缝
    const bladeFrom = BOTTOM.s - slip - tail
    return { w1, yokote, tip, bladeFrom, end: bladeFrom }
  }
  const side = gap / 2 - guardHalf
  const [nx, ny] = BOTTOM.normal
  const back = Math.max(0, Math.sqrt(Math.max(0, clear * clear - side * side)), (clear - side * ny) / -nx)
  const guardTop = BOTTOM.s - slip - back
  const guardT = Math.max(20, bw * 0.5)
  const guardBottom = guardTop - guardT
  const gripTop = guardBottom - part
  const gripBottom = gripTop - grip
  const gripHalf = bw * 0.42
  const ringT = ringR * 0.4
  const ringC = gripBottom - ringR + ringT * 0.7
  return {
    w1,
    yokote,
    tip,
    bladeFrom: guardTop + part,
    guardTop,
    guardBottom,
    gripTop,
    gripBottom,
    gripHalf,
    ringT,
    ringC,
    end: ringR > 0 ? ringC - ringR : gripBottom
  }
}

/**
 * 唐刀与三角共用一组橙色，沿刀身从亮橙过渡到深橙。
 * style：'line' 只有刀身（≤20px）；'simple' 刀身 + 镡 + 柄 + 环首；
 * 'fine' 再在刀身上挖一道鎬线、柄上挖一串菱形绳结（≥128px，小了只是噪点）。
 * 返回 { defs, body }：挖空用的遮罩要放进 <defs>，坐标同样是刀坐标。
 */
function swordSvg(v) {
  const { bw, ringR = 0 } = v
  const L = swordLayout(v)
  const blade =
    `M${f(L.bladeFrom)} ${f(-bw / 2)}L${f(L.tip)} ${f(-L.w1 / 2)}` +
    `C${f(L.tip - bw * 0.35)} ${f(L.w1 * 0.05)} ${f(L.yokote + bw * 0.55)} ${f(L.w1 / 2)} ${f(L.yokote)} ${f(L.w1 / 2)}` +
    `L${f(L.bladeFrom)} ${f(bw / 2)}Z`
  const gradient = `<linearGradient id="sword" gradientUnits="userSpaceOnUse" x1="${f(L.tip)}" y1="0" x2="${f(L.end)}" y2="0">
      <stop offset="0" stop-color="${INK.light}"/>
      <stop offset="0.5" stop-color="${INK.orange}"/>
      <stop offset="1" stop-color="${INK.shade}"/>
    </linearGradient>`
  if (v.sword === 'line') {
    return { defs: gradient, body: `<path d="${blade}" fill="url(#sword)"/>` }
  }
  const { guardHalf } = v
  const guardT = L.guardTop - L.guardBottom
  const shapes = [
    `<path d="${blade}"/>`,
    `<rect x="${f(L.guardBottom)}" y="${f(-guardHalf)}" width="${f(guardT)}" height="${f(guardHalf * 2)}" rx="${f(guardT * 0.45)}"/>`,
    `<rect x="${f(L.gripBottom)}" y="${f(-L.gripHalf)}" width="${f(L.gripTop - L.gripBottom)}" height="${f(L.gripHalf * 2)}" rx="${f(L.gripHalf * 0.7)}"/>`
  ]
  if (ringR > 0) {
    shapes.push(`<circle cx="${f(L.ringC)}" cy="0" r="${f(ringR - L.ringT / 2)}" fill="none" stroke="url(#sword)" stroke-width="${f(L.ringT)}"/>`)
  }
  if (v.sword !== 'fine') {
    return { defs: gradient, body: `<g fill="url(#sword)">${shapes.join('')}</g>` }
  }
  // 鎬线：靠刀背一侧的一道细缝，从镡上方一点通到横手；绳结：柄上一串菱形孔
  const lineY = -bw * 0.14
  const ridge = `M${f(L.bladeFrom + bw * 0.9)} ${f(lineY)}L${f(L.yokote - bw * 0.2)} ${f(lineY * 0.86)}`
  const count = 4
  const step = (L.gripTop - L.gripBottom) / count
  let knots = ''
  for (let i = 0; i < count; i += 1) {
    const cx = L.gripBottom + step * (i + 0.5)
    const hx = step * 0.3
    const hy = L.gripHalf * 0.55
    knots += `M${f(cx - hx)} 0L${f(cx)} ${f(-hy)}L${f(cx + hx)} 0L${f(cx)} ${f(hy)}Z`
  }
  const x0 = L.end - 40
  const mask = `<mask id="sword-cut" maskUnits="userSpaceOnUse" x="${f(x0)}" y="-200" width="${f(L.tip - x0 + 40)}" height="400">
      <rect x="${f(x0)}" y="-200" width="${f(L.tip - x0 + 40)}" height="400" fill="#fff"/>
      <path d="${ridge}" fill="none" stroke="#000" stroke-width="${f(bw * 0.12)}" stroke-linecap="round"/>
      <path d="${knots}" fill="#000"/>
    </mask>`
  return { defs: gradient + mask, body: `<g fill="url(#sword)" mask="url(#sword-cut)">${shapes.join('')}</g>` }
}

/** 刀坐标里的点在屏幕上（缩放之前）的 y */
const screenY = (x, y) => A[1] + x * u[1] + y * n[1]

/**
 * 「三角 + 刀」整体的上下边界（缩放之前）：刀比三角长，上面是刀尖、下面是环首。
 * 整体往上提多少由它算，不靠手调（见 iconSvg 里的 lift）。
 */
function artSpan(v, up) {
  const L = swordLayout(v)
  const top = Math.min(screenY(L.tip, -L.w1 / 2), V[0][1] - R + up[1])
  let swordBottom
  if (v.sword === 'line') swordBottom = screenY(L.bladeFrom, v.bw / 2)
  else if (v.ringR > 0) swordBottom = screenY(L.ringC, 0) + v.ringR
  else swordBottom = screenY(L.gripBottom, L.gripHalf)
  return { top, bottom: Math.max(swordBottom, V[1][1] + R + up[1]) }
}

/**
 * gap：两半沿法线拉开的距离（刀就夹在这条缝里）；slip：两半沿切线错开的距离；scale：图形整体缩放；
 * text / bold：挖不挖字、字的笔画往外扩多少；其余参数是唐刀的（见 swordLayout / swordSvg）。
 */
function iconSvg(v, surface = 'app') {
  const { gap, slip, scale, plateRadius, detail, text, bold } = v
  const avatar = surface === 'avatar'
  const radius = avatar ? 0 : plateRadius
  // 左边大块往左下退，尖往右上滑出去
  const up = [-n[0] * (gap / 2) - u[0] * slip, -n[1] * (gap / 2) - u[1] * slip]
  const lo = [-up[0], -up[1]]
  const tri = pts(V)
  /**
   * 只往上提「让外框居中」所需的一半：外框是被细长的刀柄撑出来的，完全按外框居中，
   * 分量最重的三角会整体偏上；提一半，三角和刀两头的留白都还匀。
   */
  const span = artSpan(v, up)
  const lift = ((span.top + span.bottom) / 2 - 512) * scale * 0.5
  // 头像的圆裁切会吃掉方形四角，校正细长刀柄所占的空间。图形内的路径保持一致。
  const art = `translate(512 ${f(512 - lift * (avatar ? 2 : 1))}) scale(${scale}) translate(-512 -512)`
  const sword = swordSvg(v)
  const plate = surface === 'glyph' ? '' : `
  <rect width="1024" height="1024" rx="${radius}" fill="url(#bg)"/>
  <rect width="1024" height="1024" rx="${radius}" fill="url(#glow)"/>`
  const rim = surface === 'app' && detail
    ? `\n  <rect x="5" y="5" width="1014" height="1014" rx="${radius - 5}" fill="none" stroke="#ffffff" stroke-opacity="0.07" stroke-width="10"/>`
    : ''
  /**
   * 挖字：遮罩里白底黑字，黑的地方那一块就不画，透出底下的深色底。
   * bold：笔画往外扩（图标坐标里的宽度）。小尺寸下笔画只有一两个像素，抗锯齿之后几乎看不出孔，
   * 描一圈把孔撑大，48px 上才认得出是两个字。
   */
  const cut = (id, ch) => {
    const t = TEXT[ch]
    const fat = bold ? ` stroke="#000" stroke-width="${f(bold / t.k)}" stroke-linejoin="round"` : ''
    return `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
      <rect width="1024" height="1024" fill="#fff"/>
      <path transform="translate(${t.x} ${t.y}) scale(${t.k})" d="${GLYPH[ch]}" fill="#000"${fat}/>
    </mask>`
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${INK.night}"/>
      <stop offset="1" stop-color="${INK.deep}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.53" cy="0.5" r="0.46">
      <stop offset="0" stop-color="${INK.orange}" stop-opacity="${detail ? 0.08 : 0}"/>
      <stop offset="1" stop-color="${INK.orange}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="hi" gradientUnits="userSpaceOnUse" x1="330" y1="220" x2="620" y2="800">
      <stop offset="0" stop-color="${INK.light}"/>
      <stop offset="1" stop-color="${INK.orange}"/>
    </linearGradient>
    <linearGradient id="lo" gradientUnits="userSpaceOnUse" x1="560" y1="370" x2="860" y2="720">
      <stop offset="0" stop-color="${INK.orange}"/>
      <stop offset="1" stop-color="${INK.shade}"/>
    </linearGradient>
    ${sword.defs}
    ${text ? cut('cut-gao', '高') + cut('cut-shou', '手') : ''}
    <clipPath id="cut-up" clipPathUnits="userSpaceOnUse"><polygon points="${halfPlane(-1)}"/></clipPath>
    <clipPath id="cut-lo" clipPathUnits="userSpaceOnUse"><polygon points="${halfPlane(1)}"/></clipPath>
  </defs>${plate}${rim}
  <g transform="${art}">
    <g transform="translate(${f(up[0])} ${f(up[1])})" clip-path="url(#cut-up)">
      <polygon points="${tri}" fill="url(#hi)" stroke="url(#hi)" stroke-width="${R * 2}" stroke-linejoin="round"${text ? ' mask="url(#cut-gao)"' : ''}/>
    </g>
    <g transform="translate(${f(lo[0])} ${f(lo[1])})" clip-path="url(#cut-lo)">
      <polygon points="${tri}" fill="url(#lo)" stroke="url(#lo)" stroke-width="${R * 2}" stroke-linejoin="round"${text ? ' mask="url(#cut-shou)"' : ''}/>
    </g>
    <g transform="translate(${A[0]} ${A[1]}) rotate(${-CUT_DEG})">${sword.body}</g>
  </g>
</svg>
`
}

/**
 * 每个尺寸用哪一版：越小切口越宽、刀越粗、细节越少。
 * 刀和两块之间的空隙（(gap/2 - bw/2) × scale）在每个尺寸上都不少于一个像素，否则刀和色块会粘成一片。
 * 字从 48px 起才挖（桌面图标在 100% 缩放下就是 48px），48 / 64 的孔撑大一圈；
 * 40px 及以下不挖 ——「高」只剩七八个像素高，孔糊成一团反而像脏点。
 */
function variantFor(size) {
  if (size <= 20) {
    return { gap: 206, slip: 0, scale: 0.94, plateRadius: 190, detail: false, text: false, bold: 0, sword: 'line', bw: 66, tip: 330, tail: 60 }
  }
  if (size <= 32) {
    return { gap: 160, slip: 4, scale: 0.96, plateRadius: 200, detail: false, text: false, bold: 0, sword: 'simple', bw: 64, guardHalf: 58, clear: 44, tip: 320, grip: 84 }
  }
  if (size <= 48) {
    return { gap: 136, slip: 8, scale: 0.9, plateRadius: 220, detail: true, text: size >= 48, bold: 22, sword: 'simple', bw: 54, guardHalf: 50, clear: 36, tip: 370, grip: 96, ringR: 38 }
  }
  return {
    gap: 116,
    slip: 10,
    scale: 0.86,
    plateRadius: 230,
    detail: true,
    text: true,
    bold: size <= 64 ? 12 : 0,
    sword: size >= 128 ? 'fine' : 'simple',
    bw: 46,
    guardHalf: 42,
    clear: 30,
    tip: 410,
    grip: 112,
    ringR: 32,
    part: size >= 128 ? 8 : 0
  }
}

// ── ICO ───────────────────────────────────────────────────────────────

/** 32 位 BMP 图标项：BITMAPINFOHEADER（高度写两倍）+ 自下而上的 BGRA + 1 位 AND 掩码 */
function dibEntry(size, rgba) {
  const w = size
  const h = size
  const rowMask = Math.ceil(w / 32) * 4
  const xor = Buffer.alloc(w * h * 4)
  const mask = Buffer.alloc(rowMask * h)
  for (let y = 0; y < h; y += 1) {
    const srcRow = (h - 1 - y) * w * 4
    for (let x = 0; x < w; x += 1) {
      const s = srcRow + x * 4
      const d = (y * w + x) * 4
      xor[d] = rgba[s + 2]
      xor[d + 1] = rgba[s + 1]
      xor[d + 2] = rgba[s]
      xor[d + 3] = rgba[s + 3]
      if (rgba[s + 3] === 0) mask[y * rowMask + (x >> 3)] |= 0x80 >> (x & 7)
    }
  }
  const head = Buffer.alloc(40)
  head.writeUInt32LE(40, 0)
  head.writeInt32LE(w, 4)
  head.writeInt32LE(h * 2, 8)
  head.writeUInt16LE(1, 12)
  head.writeUInt16LE(32, 14)
  head.writeUInt32LE(0, 16)
  head.writeUInt32LE(xor.length + mask.length, 20)
  return Buffer.concat([head, xor, mask])
}

function buildIco(images) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  const dir = Buffer.alloc(16 * images.length)
  const blobs = []
  let offset = 6 + dir.length
  images.forEach((img, i) => {
    const data = img.size >= 256 ? img.png : dibEntry(img.size, img.rgba)
    const e = i * 16
    dir.writeUInt8(img.size >= 256 ? 0 : img.size, e)
    dir.writeUInt8(img.size >= 256 ? 0 : img.size, e + 1)
    dir.writeUInt8(0, e + 2)
    dir.writeUInt8(0, e + 3)
    dir.writeUInt16LE(1, e + 4)
    dir.writeUInt16LE(32, e + 6)
    dir.writeUInt32LE(data.length, e + 8)
    dir.writeUInt32LE(offset, e + 12)
    offset += data.length
    blobs.push(data)
  })
  return Buffer.concat([header, dir, ...blobs])
}

// ── 栅格化 ────────────────────────────────────────────────────────────

const RENDER = `async (jobs) => {
  const out = []
  for (const job of jobs) {
    const img = new Image()
    img.src = 'data:image/svg+xml;base64,' + job.svg
    await img.decode()
    const c = document.createElement('canvas')
    c.width = job.size
    c.height = job.size
    const g = c.getContext('2d')
    g.imageSmoothingQuality = 'high'
    g.drawImage(img, 0, 0, job.size, job.size)
    let bin = ''
    // ICO 的小尺寸项使用位图。大图只需要 PNG，避免额外构造整张图的 RGBA 字符串。
    if (job.size < 256) {
      const rgba = g.getImageData(0, 0, job.size, job.size).data
      for (let i = 0; i < rgba.length; i += 1) bin += String.fromCharCode(rgba[i])
    }
    out.push({ size: job.size, png: c.toDataURL('image/png').split(',')[1], rgba: btoa(bin) })
  }
  return out
}`

const PREVIEW_PAGE = `async (icons) => {
  const sizes = [256, 128, 64, 48, 32, 24, 16]
  const c = document.createElement('canvas')
  c.width = 1160
  c.height = 640
  const g = c.getContext('2d')
  const strips = [['#202020', '#ffffff', '深色任务栏'], ['#f3f3f3', '#111111', '浅色任务栏']]
  for (let s = 0; s < 2; s += 1) {
    const top = s * 320
    g.fillStyle = strips[s][0]
    g.fillRect(0, top, c.width, 320)
    let x = 30
    for (const size of sizes) {
      const img = new Image()
      img.src = 'data:image/png;base64,' + icons[size]
      await img.decode()
      // 按实际像素画（不放大），看的是真实小尺寸的效果
      g.imageSmoothingEnabled = false
      g.drawImage(img, x, top + 30 + (256 - size) / 2)
      g.fillStyle = strips[s][1]
      g.font = '18px "Microsoft YaHei", sans-serif'
      g.fillText(size + 'px', x, top + 310)
      x += size + 40
    }
    g.fillStyle = strips[s][1]
    g.font = 'bold 20px "Microsoft YaHei", sans-serif'
    g.fillText(strips[s][2], 900, top + 40)
    // 16px 放大 8 倍看像素
    const img16 = new Image()
    img16.src = 'data:image/png;base64,' + icons[16]
    await img16.decode()
    g.drawImage(img16, 900, top + 60, 128, 128)
    g.font = '16px "Microsoft YaHei", sans-serif'
    g.fillText('16px ×8', 900, top + 210)
  }
  return c.toDataURL('image/png').split(',')[1]
}`

app.whenReady().then(async () => {
  let code = 0
  try {
    const win = new BrowserWindow({ show: false, width: 400, height: 300 })
    await win.loadURL('data:text/html;charset=utf-8,<!doctype html><html><body></body></html>')
    const sizes = [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]
    const master = iconSvg(variantFor(1024))
    const small = iconSvg(variantFor(32))
    const glyph = iconSvg(variantFor(1024), 'glyph')
    const avatar = iconSvg({ ...variantFor(1024), scale: 0.96 }, 'avatar')
    const job = (size, svg) => ({ size, svg: Buffer.from(svg).toString('base64') })
    const jobs = sizes.map((size) => job(size, iconSvg(variantFor(size))))
    jobs.push(job(512, master), job(1024, master))
    const rendered = await win.webContents.executeJavaScript(`(${RENDER})(${JSON.stringify(jobs)})`)
    const bySize = Object.fromEntries(rendered.map((r) => [r.size, r]))

    fs.mkdirSync(OUT, { recursive: true })
    fs.writeFileSync(path.join(OUT, 'icon.svg'), master)
    // 开始页标题旁边那个 22px 的小图标：用 32px 那一版（不挖字、刀不挖花纹），母版缩到 22px 字会糊成一团
    fs.writeFileSync(path.join(OUT, 'icon-small.svg'), small)
    const png = Buffer.from(bySize[1024].png, 'base64')
    fs.writeFileSync(path.join(OUT, 'icon.png'), png)
    const icoImages = sizes.map((size) => ({
      size,
      png: Buffer.from(bySize[size].png, 'base64'),
      rgba: Buffer.from(bySize[size].rgba, 'base64')
    }))
    const ico = buildIco(icoImages)
    fs.writeFileSync(path.join(OUT, 'icon.ico'), ico)
    const brand = path.join(ASSETS, 'brand')
    const logos = path.join(ASSETS, 'ailogos')
    fs.mkdirSync(brand, { recursive: true })
    fs.mkdirSync(logos, { recursive: true })
    fs.writeFileSync(path.join(brand, 'clipmaster-icon.svg'), master)
    fs.writeFileSync(path.join(brand, 'clipmaster-icon.png'), png)
    fs.writeFileSync(path.join(brand, 'clipmaster-glyph.svg'), glyph)
    fs.writeFileSync(path.join(logos, 'kb9527.png'), Buffer.from(bySize[512].png, 'base64'))

    if (BRAND_OUT) {
      fs.mkdirSync(BRAND_OUT, { recursive: true })
      const extras = [job(180, master), job(2048, glyph), job(2048, avatar)]
      const [touch, mark, profile] = await win.webContents.executeJavaScript(`(${RENDER})(${JSON.stringify(extras)})`)
      fs.writeFileSync(path.join(BRAND_OUT, 'logo.svg'), master)
      fs.writeFileSync(path.join(BRAND_OUT, 'favicon.svg'), small)
      fs.writeFileSync(path.join(BRAND_OUT, 'apple-touch-icon.png'), Buffer.from(touch.png, 'base64'))
      fs.writeFileSync(path.join(BRAND_OUT, 'glyph.svg'), glyph)
      fs.writeFileSync(path.join(BRAND_OUT, 'glyph.png'), Buffer.from(mark.png, 'base64'))
      fs.writeFileSync(path.join(BRAND_OUT, 'avatar.svg'), avatar)
      fs.writeFileSync(path.join(BRAND_OUT, 'avatar.png'), Buffer.from(profile.png, 'base64'))
    }
    console.log(`icon.svg / icon-small.svg / icon.png (1024) / icon.ico（${icoImages.map((i) => i.size).join(', ')}，${(ico.length / 1024).toFixed(0)} KB）→ ${OUT}`)

    if (PREVIEW) {
      const pngs = Object.fromEntries(rendered.map((r) => [r.size, r.png]))
      const sheet = await win.webContents.executeJavaScript(`(${PREVIEW_PAGE})(${JSON.stringify(pngs)})`)
      fs.writeFileSync(PREVIEW, Buffer.from(sheet, 'base64'))
      console.log(`预览 → ${PREVIEW}`)
    }
    win.destroy()
  } catch (error) {
    console.error(error)
    code = 1
  }
  app.exit(code)
})
