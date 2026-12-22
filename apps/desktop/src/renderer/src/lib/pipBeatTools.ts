/**
 * 小窗卡点（make_pip_window_beats）：一组视频 / 图片 + 一首歌 → 参考片 E「用渺小感受辽阔」那种画中画小窗混剪。
 *
 * 参考片（tmp-audit/beat-refs/E，95.7 BPM，一拍 0.627 秒，1/4 拍 0.157 秒；1280×720，前 20 秒逐帧量）：
 * - 小窗的动作都踩在 1/4 拍上（5 帧一档），整屏快切踩半拍 / 一拍；窗都是硬边，没有描边阴影。
 * - pop：整屏画面上四个小窗一个个弹出来（左上 → 左下 → 上 → 右下，一个压着上一个的角，比例各不一样），
 *   再按出场顺序一个个收掉，收完切下一段；切进这段时漏光闪三帧（红橙 → 黄）。
 * - tele 套娃：整屏画面一档档缩成 0.8 / 0.6 / 0.4 的居中小窗（画面整个缩，保持画幅），后面一层层换成下一段、下下段，
 *   最里面那层缩没了，中间露出一块新的蒙版小窗。
 * - expand / chain 蒙版小窗 → 横条 → 铺满：下一段先从画面中间一块小窗露出来（宽 0.35 W × 高 0.57 H，画面按整屏放、只露这一块），
 *   下一档拉成整条横带（高度不变），再下一档铺满；chain 是一段铺满的同时下一段的小窗又露出来，连着三段。
 * - row：一排三个竖窗（各 0.3 W × 0.6 H）从右到左一个个出来，停两拍。
 * - black：半秒黑场，换段落。
 *
 * 落时间线：每段画面一条片段（同时在场的几段各占一条画面轨，四个小窗那会儿 5 条），上面一条效果轨放一条 fx-split-pip-beat 盖住整段，
 * 每段怎么摆、什么时候变写进它的隐藏参数 plan。再调一次 = 整段重做（旧的先删掉），一步撤销。
 */
import { PIP_BAND, PIP_BEAT_ID, PIP_BOXES, PIP_TELE, previewLog } from '@kb/preview-engine'
import type { AgentToolResult } from './agentTools'
import { clamp, fail, landWindowBeats, num, pickMaterials, str, type OverlaySpec, type Raw, type RoleSpec, type Template, type ViewSpec } from './windowBeatKit'

export const PIP_BEAT_TOOL_NAMES: ReadonlySet<string> = new Set(['make_pip_window_beats'])

type Move = { k: 'cut'; q: number } | { k: 'black'; q: number } | { k: 'pop' | 'tele' | 'expand' | 'chain' | 'row' }

/** 每种动作要几段画面（row 借上一段整屏当底；上一段不是整屏就另放一段当底） */
const NEED: Record<Move['k'], number> = { cut: 1, black: 0, pop: 5, tele: 5, expand: 2, chain: 4, row: 3 }
const MOVE_ZH: Record<Move['k'], string> = {
  cut: '整屏',
  black: '黑场',
  pop: '四个小窗弹出再收掉',
  tele: '套娃缩小',
  expand: '蒙版小窗 → 横条 → 铺满',
  chain: '连着三段小窗 → 横条 → 铺满',
  row: '一排三个竖窗'
}

/**
 * 默认顺序（参考片 E 前 20 秒的结构：开头 3 档 → 四窗弹出 → 7 档长镜 → 套娃 → … → 黑场；中间的快切 1–2 档一切），
 * 24 段左右就能把五种小窗动作都走一遍；后面的快切段压短了一些。走完接着轮 LOOP_MOVES。
 */
const DEFAULT_MOVES = 'cut:3 pop cut:7 tele cut:4 expand row cut:2 chain black:3 cut:4 cut:1 cut:1 cut:1 expand cut:2 cut:2 cut:3 expand black:3'
const LOOP_MOVES = 'cut:4 cut:2 cut:2 expand cut:2 cut:2 pop cut:4 tele cut:2 cut:2 row cut:2 chain black:3'

function parseMoves(spec: string): Move[] | string {
  const out: Move[] = []
  for (const token of spec.split(/[\s,]+/).filter(Boolean)) {
    const [k, v] = token.split(':')
    if (k === 'cut' || k === 'black') {
      const q = v === undefined ? (k === 'cut' ? 2 : 3) : Number(v)
      if (!Number.isFinite(q) || q <= 0) return `「${token}」：冒号后面是几个 1/4 拍（正数）`
      out.push({ k, q: clamp(Math.round(q), 1, 32) })
    } else if (k === 'pop' || k === 'tele' || k === 'expand' || k === 'chain' || k === 'row') out.push({ k })
    else return `不认识「${token}」（可选 cut:几 / pop / tele / expand / chain / row / black:几）`
  }
  return out
}

/**
 * 按动作排模板（单位 1/4 拍；unit = 2 时整体放慢一倍）。budget = 一共放几段画面：
 * 素材够这个动作就做，不够就跳过、往后找要得少的；最后一段停 tailQ。
 */
function pipTemplate(moves: Move[], loop: Move[], budget: number, unit: number, leak: boolean, captureQ: number[]): Template {
  const roles: RoleSpec[] = []
  const overlays: OverlaySpec[] = []
  const U = (v: number): number => v * unit
  let q = 0
  let z = 0
  let used = 0
  const full: ViewSpec = { q: 0, k: 'full' }
  const winView = (q0: number): ViewSpec[] => [
    { q: q0, k: 'box', ...PIP_BOXES.win, m: 1 },
    { q: q0 + U(1), k: 'band', ...PIP_BAND },
    { q: q0 + U(2), k: 'full' }
  ]
  /** 上一段是不是此刻整屏、能接着当底（row 用） */
  const lastFullAt = (at: number): RoleSpec | null => {
    const last = roles[roles.length - 1]
    if (!last || last.endQ < at - 1e-6) return null
    const v = last.views[last.views.length - 1]
    return v.k === 'full' || v.k === 'wipe' || v.k === 'strip' ? last : null
  }
  const seq = [...moves]
  let guard = 0
  for (let i = 0; used < budget && guard < 400; i += 1, guard += 1) {
    if (i >= seq.length) {
      // 点名的 moves 走完就收；默认顺序走完接着轮
      if (!loop.length) break
      seq.push(...loop)
    }
    const mv = seq[i]
    let need = NEED[mv.k]
    if (mv.k === 'row' && !lastFullAt(q)) need += 1
    if (need > budget - used) {
      // 剩的素材不够这个动作：跳过（cut 总放得下）
      continue
    }
    const M = q
    switch (mv.k) {
      case 'cut':
        roles.push({ startQ: M, endQ: M + U(mv.q), views: [full], z: z++, role: '整屏' })
        q += U(mv.q)
        break
      case 'black':
        if (!roles.length) continue
        overlays.push({ k: 'black', startQ: M, endQ: M + U(mv.q) })
        q += U(mv.q)
        break
      case 'pop': {
        // 参考片 E 0.47–1.83 秒：底先放一档；四个小窗每档出一个，各留 4 档，按出场顺序收；最后一个收完再停一档切走
        roles.push({ startQ: M, endQ: M + U(9), views: [full], z: z++, role: '四窗的底（整屏）' })
        if (leak) overlays.push({ k: 'leak', startQ: M, endQ: M, frames: 3 })
        PIP_BOXES.pop.forEach((b, j) => {
          roles.push({ startQ: M + U(1 + j), endQ: M + U(5 + j), views: [{ q: 0, k: 'box', ...b }], z: z++, role: `小窗 ${j + 1}（第 ${j + 1} 个出、第 ${j + 1} 个收）` })
        })
        captureQ.push(M + U(4.5), M + U(6.5))
        q += U(9)
        break
      }
      case 'tele': {
        /**
         * 参考片 E 2.97–4.17 秒：每一档所有层一起缩一级（1 → 0.8 → 0.6 → 0.4），最后面补上一层整屏的新画面 ——
         * 第四档时是四层（0.4 / 0.6 / 0.8 / 整屏）；之后里面两层一档收一层，第三层停在 0.8；
         * 再一档画面中间露出新的蒙版小窗（盖在第三层上），下一档拉成横条、再一档铺满。
         */
        const z0 = z
        const shrink = (steps: number): ViewSpec[] => [full, ...PIP_TELE.slice(0, steps).map((s, j): ViewSpec => ({ q: U(j + 1), k: 'scale', s }))]
        roles.push({ startQ: M, endQ: M + U(4), views: shrink(3), z: z0 + 3, role: '套娃最里层（一档档缩到 0.4 后收掉）' })
        roles.push({ startQ: M + U(1), endQ: M + U(5), views: shrink(3), z: z0 + 2, role: '套娃第二层（从后面补上来，再一档档缩到 0.4）' })
        roles.push({ startQ: M + U(2), endQ: M + U(7), views: shrink(1), z: z0 + 1, role: '套娃第三层（缩到 0.8 停住）' })
        roles.push({ startQ: M + U(3), endQ: M + U(7), views: [full], z: z0, role: '套娃最外层（整屏的底）' })
        roles.push({ startQ: M + U(5), endQ: M + U(9), views: winView(0), z: z0 + 4, role: '中间露出的蒙版小窗 → 横条 → 铺满' })
        z = z0 + 5
        captureQ.push(M + U(3.5), M + U(5.5))
        q += U(9)
        break
      }
      case 'expand':
        roles.push({ startQ: M, endQ: M + U(3), views: [full], z: z++, role: '整屏（下一段从它中间露出来）' })
        roles.push({ startQ: M + U(1), endQ: M + U(5), views: winView(0), z: z++, role: '蒙版小窗 → 横条 → 铺满' })
        captureQ.push(M + U(1.5), M + U(2.5))
        q += U(5)
        break
      case 'chain':
        roles.push({ startQ: M, endQ: M + U(2), views: [full], z: z++, role: '整屏（第一个小窗的底）' })
        // 每段铺满的那一档（+2）下一段的小窗露出来，再过两档它也铺满、把这一段盖住（所以每段在场 4 档）
        for (let j = 0; j < 3; j += 1) {
          roles.push({ startQ: M + U(2 * j), endQ: M + U(2 * j + 4), views: winView(0), z: z++, role: `连环第 ${j + 1} 段：小窗 → 横条 → 铺满` })
        }
        captureQ.push(M + U(3.5))
        q += U(8)
        break
      case 'row': {
        // 参考片 E 11.33–12.97 秒：底先放一档；三个竖窗从右到左一档一个，三个齐了停 7 档左右再切走
        let bg = lastFullAt(M)
        if (bg) bg.endQ = Math.max(bg.endQ, M + U(10))
        else {
          bg = { startQ: M, endQ: M + U(10), views: [full], z: z++, role: '整屏（竖窗的底）' }
          roles.push(bg)
        }
        PIP_BOXES.row.forEach((b, j) => {
          roles.push({ startQ: M + U(1 + j), endQ: M + U(10), views: [{ q: 0, k: 'box', ...b }], z: z++, role: `竖窗 ${j + 1}（${['右', '中', '左'][j]}）` })
        })
        captureQ.push(M + U(4))
        q += U(10)
        break
      }
    }
    used += need
  }
  // 最后一段停一拍再收（配乐在这里淡出）；最后是黑场的话就到黑场结束
  const tailQ = U(4)
  const last = roles[roles.length - 1]
  if (last && last.endQ >= q - 1e-6) last.endQ = q + tailQ
  return { roles, overlays, totalQ: q, tailQ: last && last.endQ > q ? tailQ : 0 }
}

async function makeTool(args: Raw): Promise<AgentToolResult> {
  const picked = pickMaterials(args)
  if (!picked.ok) return picked.result
  const n = picked.clips.length
  const movesArg = str(args.moves) || (Array.isArray(args.moves) ? (args.moves as unknown[]).map(str).join(' ') : '')
  const moves = parseMoves(movesArg || DEFAULT_MOVES)
  if (typeof moves === 'string') return fail(`moves 写得不对：${moves}`)
  const loop = parseMoves(LOOP_MOVES) as Move[]
  // 默认一个素材一段；素材太少（不到 16 个）时放 16 段（轮着用），四窗、套娃、蒙版展开才排得开
  const budget = clamp(Math.round(num(args.shots) ?? Math.max(n, 16)), 2, 300)
  const leak = args.leak !== false
  const captureQ: number[] = []
  const used = new Set<string>()
  return landWindowBeats({
    effectId: PIP_BEAT_ID,
    label: '小窗卡点',
    args,
    materials: picked.clips,
    template: (beatSec) => {
      const tpl = pipTemplate(moves, movesArg ? [] : loop, budget, beatSec < 0.33 ? 2 : 1, leak, captureQ)
      for (const r of tpl.roles) used.add(r.role)
      return tpl
    },
    values: {},
    captureQ,
    summary: ({ shots, totalSec, tracks }) =>
      `小窗卡点做好了（${picked.from}）：${shots} 段画面、${Math.round(totalSec * 10) / 10} 秒，同时在场最多 ${tracks} 段；` +
      `用到了 ${[...new Set(moves.map((m) => m.k))].filter((k) => k !== 'cut').map((k) => MOVE_ZH[k]).join('、') || '整屏快切'}`,
    check:
      '小窗是不是踩着 1/4 拍一个个弹出来、按出场顺序收掉；套娃是不是一层套一层往里缩（外面换成下一段）；' +
      '蒙版小窗拉成横条时画面是不是没动（只是露出来的范围变大）；一排竖窗是不是从右到左；小窗里的人脸 / 主体有没有被切掉',
    howTo:
      '整段重做：再调 make_pip_window_beats（旧的会先删掉）。换动作顺序：moves（如 "cut:4 pop tele expand row chain black:3"，cut / black 后面的数是几个 1/4 拍）；' +
      '一共几段：shots（比素材多就轮着用）；不要漏光：leak:false（效果条上也能调漏光强度）；整体慢一倍：bpm 给一半'
  }).then((res) => {
    previewLog.info('agent', '小窗卡点', { materials: n, budget, moves: movesArg || 'default', roles: used.size })
    return res
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runPipBeatTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!PIP_BEAT_TOOL_NAMES.has(name)) return null
  try {
    return await makeTool(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '小窗卡点失败', { tool: name, message })
    return fail(`小窗卡点没做成：${message}`)
  }
}
