/**
 * 水果助手挂件（实验功能「水果助手」）：六只 3D合成里的水果角色蹲在各个窗口的角落里，AI 剪辑的每一步由它们真的去做。
 *
 * 一步工具的顺序（见 lib/agentToolBus.ts 的 stager）：
 * 1. 工具开始：接活的那只说要干什么；需要的话先去素材库把素材举起来（或者先抓起要挪的那段），
 *    时间线卷到落点，落点先用虚线框 / 刀口线标出来，它跳过去、摆好架势 —— 这期间工程一点没动；
 * 2. 它到位了，工具才真的执行：新片段出现在它脚下、刀口落在它指着的地方；
 * 3. 改完：框亮真正改到的地方，做成了举手蹦、没做成流汗，AI 接着下一步。
 *
 * 一批一批地干（{@link Batch}）：AI 对话的一轮、一次组合工具、MCP / 脚本连着发来的一串调用都算一批。
 * - 一批之内做完一步不回角落：原地等（站在时间线上的退到轨道下面的空地，不挡片段），下一步从这儿直接去；
 *   整批做完才一起回角落。AI 在一批中间想太久（40 秒没轮到它）才先回去。
 * - 越干越快：这一批的步数（做过的 + 已经知道还没做的）越多，走路、停顿、打字都越快（1 步原速，8 步约 1.9 倍，最快 3 倍）。
 * - 提前就位：知道接下来几步是什么（AI 这一轮排好的调用、batch_edit 里的操作）时，空着的角色先过去 ——
 *   苹果先去素材库把下一步要的素材拿在手上、西红柿先站到下一句字幕那一格，轮到它时几乎不用等。
 * - 一批里角色最多让 AI 多等「25 秒或这一批总时长的 35%」，超了以后的步骤不再等，角色原地把结果框亮。
 *
 * 关掉「水果助手」时这一层不挂、stager 不在，工具一步都不多等。
 *
 * - 谁管哪个窗口、工具交给谁、说什么：lib/fruitBuddyMap.ts；每个工具去哪下手：lib/fruitBuddyPlan.ts；
 * - 角色的样子：lib/fruitBuddySprites.ts 用 3D 渲染器拍好的精灵条，这里按帧播；
 * - 整层 pointer-events: none，不挡任何点击；鼠标靠近时自己变淡。
 *
 * 动画全在一个 requestAnimationFrame 循环里直接改 DOM（不走 React 重渲染）。
 */
import { useEffect, useRef } from 'react'
import { getTimeline } from '@kb/project-schema'
import { useEditor } from '../store'
import { useAgent, type AgentRunState } from '../store/agentStore'
import { onAgentTool, setAgentToolStager, type AgentToolEvent } from '../lib/agentToolBus'
import { BUDDIES, BUDDY_OF, REST_LABEL, REST_POSES, STATION_PANEL, briefOf, isLookTool, sayFor, stationOfTool, type BuddyDef, type BuddyPose, type BuddyStation } from '../lib/fruitBuddyMap'
import {
  onTimelineLanes,
  planFor,
  revealOnTimeline,
  standAt,
  standbySpot,
  targetBox,
  targetEl,
  type BuddyPlan,
  type Box,
  type PlanTarget,
  type Pt
} from '../lib/fruitBuddyPlan'
import { SPRITE_H, SPRITE_W, spriteDebugList, spriteSheet, spritesBroken, warmSprites } from '../lib/fruitBuddySprites'

/** 屏幕上显示多大（精灵条是两倍大小拍的） */
const W = SPRITE_W / 2
const H = SPRITE_H / 2
const GREETED_KEY = 'kb.fruitBuddy.greeted.v1'
/** 多久没有 AI 动静就开始「闲着」：打瞌睡、刷手机、看书、打麻将、拳击、打架、泡澡轮着来（原来 4 分钟后只会睡觉） */
const SLEEP_AFTER_MS = 90_000
/** 每个小动作做多久（毫秒），到点换下一个 */
const REST_MIN_MS = 18_000
const REST_MAX_MS = 34_000

/**
 * 挑下一个小动作：不和上一个一样；同一个窗口里并排的两只（时间线上的橘子、西红柿）错开起点，
 * 不会两只一直做同一件事。
 */
function pickRest(prev: BuddyPose, slot: number): BuddyPose {
  const list = REST_POSES.filter((p) => p !== prev)
  const i = Math.floor((Math.random() + slot * 0.37) * list.length) % list.length
  return list[i] ?? 'sleepy'
}
/** 赶路：原速一跳多久、最快一跳多久（毫秒），一跳大约挪多远（像素），最多跳几下 */
const HOP_MS = 360
const HOP_MS_MIN = 150
const HOP_PX = 140
const HOP_MAX = 5
/** 一跳里蹲下、落地缓冲各占多少（和 3D 角色 character.ts 的 CROUCH / LAND 一样，空中那段才挪） */
const HOP_CROUCH = 0.16
const HOP_LAND = 0.2
/** 改完以后停多久再让 AI 接着走（原速；看得见「落定」的那一下） */
const IMPACT_MS = 320
/** 越干越快：快慢 = 1 + K·ln(这一批的步数)，1 步 1×、3 步 ≈1.5×、8 步 ≈1.9×、20 步 ≈2.35×，最快 3× */
const TEMPO_K = 0.45
const TEMPO_MAX = 3
/** 快到这个程度，字幕不再逐字打 */
const TEMPO_NO_TYPING = 2.2
/** 一批里角色最多让 AI 多等多久：至少 25 秒；这一批干得久了按总时长的 35% 算。超了以后的步骤不再等 */
const BATCH_ALLOW_MIN_MS = 25_000
const BATCH_ALLOW_RATIO = 0.35
/** MCP / 脚本连着发来的调用：隔多久没有新动静算这一批做完 */
const BATCH_GAP_MS = 8000
/** AI 对话这一轮结束以后多久收工 */
const RUN_END_GAP_MS = 700
/** 一批还没完、某只角色在外面闲太久（AI 在长时间思考）：先回角落 */
const FIELD_IDLE_MS = 40_000
/** 往后看几步，让空着的角色提前就位 */
const LOOKAHEAD = 3

type Tone = 'info' | 'ok' | 'fail'

const now = (): number => performance.now()
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const targetKey = (t: PlanTarget): string => `${t.kind}:${t.id}`

/** 一个元素在屏幕上看得见的框（被卷走 / 隐藏的页签 / 太小 → null） */
function visibleRect(el: Element | null): DOMRect | null {
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width < 4 || r.height < 4) return null
  if (r.bottom < 0 || r.right < 0 || r.top > window.innerHeight || r.left > window.innerWidth) return null
  return r
}

/** 窗口（面板）里看得见、最大的那个元素（同一种面板开了几个，比如几条时间线页签） */
function stationEl(station: BuddyStation): Element | null {
  const panel = STATION_PANEL[station]
  let best: Element | null = null
  let area = 0
  for (const el of document.querySelectorAll(`[data-fruit-station="${panel}"]`)) {
    const r = visibleRect(el)
    if (r && r.width * r.height > area) {
      best = el
      area = r.width * r.height
    }
  }
  return best
}

/** 窗口在屏幕上的框（角色蹲的地方） */
function stationRect(station: BuddyStation): DOMRect | null {
  const el = stationEl(station)
  let best = visibleRect(el)
  // AI 对话弹出成浮窗时
  if (!best && station === 'chat') best = visibleRect(document.querySelector('.agent-float'))
  if (!best || best.width < 150 || best.height < 120) return null
  // 预览窗口：站在画面区的下沿（播放控件那一条上面），不挡时间码和按钮
  if (station === 'preview') return visibleRect(el?.querySelector('.monitor-stage') ?? null) ?? best
  return best
}

// ── 时间线 / 素材库的前后对比（找出这一步真正动了哪些片段、多了哪些素材） ──

type Snap = { clips: Map<string, string>; assets: Set<string> }

function snapshot(): Snap {
  const st = useEditor.getState()
  const clips = new Map<string, string>()
  try {
    const tl = getTimeline(st.project)
    for (const c of tl.clips) {
      const hidden = (c as { hidden?: boolean }).hidden ? 1 : 0
      clips.set(c.id, `${c.trackId}|${c.startFrame}|${c.inFrame}|${c.outFrame}|${c.opacity ?? ''}|${c.volume ?? ''}|${hidden}`)
    }
  } catch {
    // 没有时间线
  }
  return { clips, assets: new Set(st.project.assets.map((a) => a.id)) }
}

type Changes = { added: string[]; changed: string[]; assets: string[] }

function diff(before: Snap): Changes {
  const after = snapshot()
  const added: string[] = []
  const changed: string[] = []
  for (const [id, sig] of after.clips) {
    const was = before.clips.get(id)
    if (was === undefined) added.push(id)
    else if (was !== sig) changed.push(id)
  }
  const assets = [...after.assets].filter((id) => !before.assets.has(id))
  return { added, changed, assets }
}

/** 改动 → 要框亮的东西：新放上来的片段 → 改过的片段 → 新进素材库的素材 */
function changedTargets(changes: Changes): PlanTarget[] {
  const clips = (ids: string[]): PlanTarget[] => ids.map((id) => ({ kind: 'clip' as const, id })).filter((t) => targetBox(t))
  let out = clips(changes.added)
  if (!out.length) out = clips(changes.changed)
  if (!out.length) out = changes.assets.map((id) => ({ kind: 'asset' as const, id })).filter((t) => targetBox(t))
  return out
}

/** 超了等待预算的步骤：不走路、不标落点、不停顿，原地干完把结果框亮 */
function sprintPlan(plan: BuddyPlan): BuddyPlan {
  return { ...plan, grab: undefined, carry: undefined, mark: undefined, spot: null, reveal: undefined, typing: undefined, focus: [], hold: 0 }
}

function safePlan(name: string, args: Record<string, unknown>): BuddyPlan {
  try {
    return planFor(name, args)
  } catch {
    return { say: sayFor(name, false), look: isLookTool(name), spot: null, focus: [], windup: 'work', hold: 300 }
  }
}

// ── 一只角色 ──

class Actor {
  readonly def: BuddyDef
  readonly root: HTMLDivElement
  private readonly body: HTMLDivElement
  private readonly sprite: HTMLDivElement
  private readonly bubble: HTMLDivElement
  private readonly carryEl: HTMLDivElement
  pos: Pt | null = null
  private pose: BuddyPose = 'idle'
  private poseAt = now()
  private bubbleText = ''
  private bubbleUntil = 0
  /** 正在走的这一段路 */
  private trip: { from: Pt; to: () => Pt | null; t0: number; dur: number; hops: number; done: () => void } | null = null
  /** 正在演的那段（新的一段来了，旧的停掉） */
  private script = 0
  /** 离开了自己的窗口（演完要跳回去） */
  away = false
  busy = false
  /** 正在替哪一步干活（这一步落定、交还以后清掉） */
  owner: Job | null = null
  /** 一批中间在外面等下一步（不回角落） */
  parked = false
  parkedAt = 0
  /** 提前就位：正在为接下来的哪一步做准备 */
  prewalkFor: AheadStep | null = null
  /** 手里举着的是哪个东西（素材 / 片段；提前拿好了，轮到时就不用再跑一趟） */
  carryKey: string | null = null
  /** 动作播放的快慢（跟着这一批的快慢走） */
  rate = 1
  /** 回了几次角落（自检用） */
  homeTrips = 0
  /** 正在赶去的地方（别的角色找等候位置时躲开它） */
  dest: Pt | null = null
  lastActive = now()
  private opacity = 0
  /** 该显示（窗口在、或者正在外面干活）；鼠标靠近变淡不算不在 */
  private present = false
  private lean = 0
  private sheetUrl = ''
  /** 闲着时正在做的小动作、做到什么时候换下一个 */
  private restPose: BuddyPose = 'sleepy'
  private restUntil = 0

  constructor(def: BuddyDef, host: HTMLElement) {
    this.def = def
    const root = document.createElement('div')
    root.className = 'fruit-buddy'
    root.dataset.fruit = def.fruit
    root.style.setProperty('--fb-color', def.color)
    root.style.width = `${W}px`
    root.style.height = `${H}px`
    const shadow = document.createElement('div')
    shadow.className = 'fruit-buddy__shadow'
    const body = document.createElement('div')
    body.className = 'fruit-buddy__body'
    const sprite = document.createElement('div')
    sprite.className = 'fruit-buddy__sprite'
    body.appendChild(sprite)
    const carry = document.createElement('div')
    carry.className = 'fruit-buddy__carry'
    const bubble = document.createElement('div')
    bubble.className = 'fruit-buddy__bubble'
    root.append(shadow, body, carry, bubble)
    host.appendChild(root)
    this.root = root
    this.body = body
    this.sprite = sprite
    this.bubble = bubble
    this.carryEl = carry
  }

  home(): Pt | null {
    const r = stationRect(this.def.station)
    if (!r) return null
    const s = this.def.station
    const inset = s === 'timeline' || s === 'audio' ? 18 : s === 'preview' ? 2 : 10
    // 格子两边留着伸手的空：身子比格子窄，并排的两只挨近一点
    return { x: r.right - 4 - W / 2 - this.def.slot * Math.round(W * 0.72), y: r.bottom - inset }
  }

  /** 现在看得见（精灵拍好了、在屏幕上）：只有看得见的角色才接活、才让 AI 等它 */
  shown(): boolean {
    return this.present && this.sheetUrl !== '' && this.opacity > 0.1
  }

  currentPose(): BuddyPose {
    return this.pose
  }

  setPose(pose: BuddyPose): void {
    if (pose === this.pose) return
    this.pose = pose
    this.poseAt = now()
  }

  say(text: string, tone: Tone = 'info', ms = 2600): void {
    this.bubbleText = text
    this.bubbleUntil = ms < 0 ? Infinity : now() + ms
    this.bubble.textContent = text
    this.bubble.dataset.tone = tone
  }

  carry(thumb: HTMLCanvasElement | null, label: string, key: string | null): void {
    this.carryEl.replaceChildren()
    if (thumb) this.carryEl.appendChild(thumb)
    const span = document.createElement('span')
    span.textContent = label
    this.carryEl.appendChild(span)
    this.carryEl.dataset.on = '1'
    this.carryKey = key
  }

  drop(): void {
    this.carryEl.dataset.on = ''
    this.carryKey = null
  }

  /** 开始一段新的表演（之前那段作废） */
  begin(): number {
    this.script += 1
    this.busy = true
    this.lastActive = now()
    this.trip?.done()
    this.trip = null
    return this.script
  }

  alive(token: number): boolean {
    return token === this.script
  }

  /** 正在赶路 */
  moving(): boolean {
    return this.trip !== null
  }

  finish(token: number): void {
    if (token !== this.script) return
    this.busy = false
  }

  /** 一跳一跳赶到某个点（目标在动就跟着它）；tempo 越大跳得越快、一跳越远 */
  goTo(to: () => Pt | null, tempo = 1): Promise<void> {
    const start = this.pos ?? this.home()
    const first = to()
    if (!start || !first) return Promise.resolve()
    this.dest = first
    const d = Math.hypot(first.x - start.x, first.y - start.y)
    if (d < 6) return Promise.resolve()
    const hops = clamp(Math.round(d / (HOP_PX * (1 + 0.4 * (tempo - 1)))), 1, HOP_MAX)
    const dur = hops * Math.max(HOP_MS_MIN, HOP_MS / tempo)
    this.setPose('hop')
    this.away = true
    // 上一段路没走完就改道：先让等着它的那头放行（不然那边永远等下去）
    this.trip?.done()
    return new Promise((resolve) => {
      this.trip = { from: { ...start }, to, t0: now(), dur, hops, done: resolve }
    })
  }

  async goHome(token: number, tempo = 1): Promise<void> {
    if (!this.alive(token)) return
    const home = this.home()
    if (home && this.pos && Math.hypot(home.x - this.pos.x, home.y - this.pos.y) >= 6) this.homeTrips += 1
    await this.goTo(() => this.home(), tempo)
    if (!this.alive(token)) return
    this.away = false
    this.parked = false
    this.setPose('idle')
  }

  /** 每帧：位置、帧号、气泡、透明度 */
  tick(t: number, cursor: Pt | null, sleepy: boolean): void {
    const home = this.home()
    /** 赶路时这一跳走到哪了（0 蹲下 → 起跳 → 落地 → 1）；精灵条的帧跟着它走，脚离地的那几帧正好是在挪 */
    let hopU: number | null = null
    if (this.trip) {
      const m = this.trip
      const to = m.to() ?? home
      const k = clamp((t - m.t0) / m.dur, 0, 1)
      const hopK = k * m.hops
      const i = Math.min(m.hops - 1, Math.floor(hopK))
      hopU = k >= 1 ? 0 : hopK - i
      if (to) {
        // 蹲下、落地缓冲的时候不挪，空中匀速走（和 3D 角色跳的抛物线对上）
        const f = clamp((hopU - HOP_CROUCH) / (1 - HOP_CROUCH - HOP_LAND), 0, 1)
        const along = k >= 1 ? 1 : (i + f) / m.hops
        const x = m.from.x + (to.x - m.from.x) * along
        const y = m.from.y + (to.y - m.from.y) * along
        this.lean = clamp((to.x - m.from.x) / 40, -8, 8) * Math.sin(Math.PI * hopU)
        this.pos = { x, y }
      }
      if (k >= 1) {
        this.trip = null
        this.lean = 0
        m.done()
      }
    } else if (!this.away) {
      if (home) {
        // 窗口拖动、缩放：跟过去（不跳，直接滑）
        this.pos = this.pos ? { x: this.pos.x + (home.x - this.pos.x) * 0.35, y: this.pos.y + (home.y - this.pos.y) * 0.35 } : home
      } else this.pos = null
    }
    if (!this.busy && !this.away) {
      if (sleepy) {
        // 闲着：睡觉、刷手机、看书、打麻将、拳击、打架、泡澡轮着来，每样做二三十秒
        if (t >= this.restUntil || !REST_POSES.includes(this.restPose)) {
          this.restPose = pickRest(this.restPose, this.def.slot)
          this.restUntil = t + REST_MIN_MS + Math.random() * (REST_MAX_MS - REST_MIN_MS)
          const label = REST_LABEL[this.restPose]
          if (label && this.pose !== this.restPose) this.say(label, 'info', 1800)
        }
        // 动作还没拍好就先打盹（马上就能拍好）
        this.setPose(spriteSheet(this.def.fruit, this.restPose) ? this.restPose : 'sleepy')
      } else {
        this.restUntil = 0
        if (REST_POSES.includes(this.pose)) this.setPose('idle')
      }
    }
    // 透明度：窗口不在（页签没选中）就藏起来；鼠标靠近变淡（没在干活时）
    this.present = Boolean(this.pos && (home || this.away))
    let want = this.present ? 1 : 0
    if (want && cursor && this.pos && !this.busy) {
      const dx = Math.abs(cursor.x - this.pos.x)
      const dy = cursor.y - (this.pos.y - H / 2)
      if (dx < W * 0.8 && Math.abs(dy) < H * 0.8) want = 0.16
    }
    this.opacity += (want - this.opacity) * 0.25
    const pos = this.pos
    if (!pos || this.opacity < 0.01) {
      this.root.style.opacity = '0'
      this.root.style.visibility = 'hidden'
      return
    }
    this.root.style.visibility = 'visible'
    this.root.style.opacity = this.opacity.toFixed(3)
    this.root.style.transform = `translate(${(pos.x - W / 2).toFixed(1)}px, ${(pos.y - H).toFixed(1)}px)`
    this.body.style.transform = this.lean ? `rotate(${this.lean.toFixed(1)}deg)` : ''
    // 帧：没拍好的动作先用站着的
    const sheet = spriteSheet(this.def.fruit, this.pose) ?? spriteSheet(this.def.fruit, 'idle')
    if (sheet) {
      if (sheet.url !== this.sheetUrl) {
        this.sheetUrl = sheet.url
        this.sprite.style.backgroundImage = `url("${sheet.url}")`
        this.sprite.style.backgroundSize = `${sheet.frames * W}px ${H}px`
        // 气泡、举着的素材贴着头顶放（格子上面可能还空着一截，留给举手、跳起来）
        this.root.style.setProperty('--fb-head', `${(sheet.head * H).toFixed(1)}px`)
      }
      const synced = hopU !== null && this.pose === 'hop' && sheet === spriteSheet(this.def.fruit, 'hop')
      const frame = synced
        ? Math.min(sheet.frames - 1, Math.floor((hopU as number) * sheet.frames))
        : Math.floor(((t - this.poseAt) / 1000) * sheet.fps * this.rate) % sheet.frames
      this.sprite.style.backgroundPosition = `${-frame * W}px 0`
    }
    // 气泡：角色都蹲在窗口右下角，往左长（贴着屏幕左边时才往右）
    const showBubble = this.bubbleText && t < this.bubbleUntil && this.opacity > 0.5
    this.bubble.dataset.on = showBubble ? '1' : ''
    if (showBubble) this.bubble.dataset.side = pos.x < 250 ? 'right' : 'left'
  }

  dispose(): void {
    this.trip?.done()
    this.root.remove()
  }
}

/** 素材库那一格 / 时间线上那段的缩略图拍一张小的（「搬」的时候举在头顶） */
function thumbOf(el: Element | null): HTMLCanvasElement | null {
  const src = el?.querySelector('img, canvas, video') as HTMLImageElement | HTMLCanvasElement | HTMLVideoElement | null
  if (!src) return null
  try {
    const cv = document.createElement('canvas')
    cv.width = 48
    cv.height = 27
    const g = cv.getContext('2d')
    if (!g) return null
    const sw = src instanceof HTMLVideoElement ? src.videoWidth : src instanceof HTMLImageElement ? src.naturalWidth : src.width
    const sh = src instanceof HTMLVideoElement ? src.videoHeight : src instanceof HTMLImageElement ? src.naturalHeight : src.height
    if (!sw || !sh) return null
    const s = Math.max(48 / sw, 27 / sh)
    g.drawImage(src, (48 - sw * s) / 2, (27 - sh * s) / 2, sw * s, sh * s)
    return cv
  } catch {
    return null
  }
}

/** 盖在屏幕上、跟着某个框走的小元素（片段框亮、落点虚线框、刀口线） */
class Marks {
  private readonly items: Array<{ el: HTMLDivElement; box: () => Box | null; until: number; pad: number }> = []
  constructor(private readonly host: HTMLElement) { }

  /** 片段 / 素材上闪一下的框 */
  flash(target: PlanTarget, color: string, ms = 1500): void {
    this.add('fruit-buddy__flash', () => targetBox(target), color, ms, 3)
  }

  /** 落点预告（虚线框 / 刀口线）：一直跟着，直到 remove */
  ghost(box: () => Box | null, kind: 'slot' | 'cut', color: string): () => void {
    const el = this.add('fruit-buddy__ghost', box, color, Infinity, kind === 'cut' ? 0 : 1)
    el.dataset.kind = kind
    return () => {
      const at = this.items.findIndex((it) => it.el === el)
      if (at >= 0) this.items.splice(at, 1)
      el.remove()
    }
  }

  private add(className: string, box: () => Box | null, color: string, ms: number, pad: number): HTMLDivElement {
    const el = document.createElement('div')
    el.className = className
    el.style.setProperty('--fb-color', color)
    el.style.visibility = 'hidden'
    this.host.appendChild(el)
    this.items.push({ el, box, until: now() + ms, pad })
    return el
  }

  tick(t: number): void {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const it = this.items[i] as (typeof this.items)[number]
      if (t > it.until) {
        it.el.remove()
        this.items.splice(i, 1)
        continue
      }
      const r = it.box()
      if (!r) {
        it.el.style.visibility = 'hidden'
        continue
      }
      const p = it.pad
      Object.assign(it.el.style, {
        visibility: 'visible',
        left: `${r.left - p}px`,
        top: `${r.top - p}px`,
        width: `${r.width + p * 2}px`,
        height: `${r.height + p * 2}px`,
        opacity: Number.isFinite(it.until) ? String(clamp((it.until - t) / 400, 0, 1)) : ''
      })
    }
  }

  dispose(): void {
    for (const it of this.items) it.el.remove()
    this.items.length = 0
  }
}

/** 抓帧：预览画面上「咔嚓」白闪一下 */
function shutter(host: HTMLElement): void {
  const frame = stationEl('preview')?.querySelector('.preview-frame') ?? null
  const r = visibleRect(frame)
  if (!r) return
  const el = document.createElement('div')
  el.className = 'fruit-buddy__shutter'
  Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
  host.appendChild(el)
  setTimeout(() => el.remove(), 600)
}

// ── 导演 ──

/** 已经知道、还没开始的一步（AI 这一轮排好的调用 ownerId = null；batch_edit 里的操作 ownerId = 那次 batch_edit 的 id） */
type AheadStep = { name: string; args: Record<string, unknown>; ownerId: number | null }

/** 一批：AI 对话的一轮 / 一次组合工具 / MCP、脚本连着发来的一串调用。一批做完才一起回角落 */
type Batch = {
  startedAt: number
  /** 已经开工的步数（外层工具 + 组合工具里的子步骤） */
  started: number
  /** 其中外层工具几个（「第 N 步」） */
  outerCount: number
  fails: number
  /** 角色一共让 AI 多等了多久（毫秒） */
  waited: number
  /** 已经知道、还没开始的步骤 */
  ahead: AheadStep[]
  /** 正在执行的外层工具数 */
  inFlight: number
  lastActivity: number
  /** 最后一次动静之后多久收工 */
  closeAfter: number
  /** AI 对话驱动的（收工时火龙果自己会说总结） */
  chat: boolean
  /** 最后干活的那只（不是 AI 对话的一批，收工时由它说总结） */
  last: Actor | null
}

/** 一步工具（外层工具、组合工具里的子步骤都是） */
type Job = {
  id: number
  name: string
  nested: boolean
  /** 子步骤所在的那个外层工具 */
  parent: Job | null
  batch: Batch
  actor: Actor
  token: number
  plan: BuddyPlan
  /** 气泡里说的（带步数、替谁干） */
  say: string
  /** 这一步的快慢 */
  tempo: number
  /** 超了等待预算：原地干，不让 AI 等 */
  sprint: boolean
  snap: Snap | null
  carrying: boolean
  /** 落点预告（虚线框 / 刀口线）的拆除函数 */
  unmark: (() => void) | null
  /** 走到位、摆好架势（resolve 后工具才真的执行） */
  ready: Promise<void>
  /** 那一段已经演完了（没演完工具就执行了 = 超时 / 超预算，落定时要另起一段） */
  readyDone: boolean
  /** 改完、落定的那一下（resolve 后工具才返回给 AI） */
  landed: Promise<void> | null
  /** 工具已经执行完了 */
  ended: boolean
  /** 改完以后还在演（举手、跳过去、退到一边） */
  landing: boolean
}

const settled = Promise.resolve()

class Director {
  readonly actors = new Map<BuddyStation, Actor>()
  private readonly marks: Marks
  private readonly jobs = new Map<number, Job>()
  private batch: Batch | null = null
  /** 正在执行的外层工具（事件 id；子步骤挂在最里面那个上）和它们子步骤的计数 */
  private readonly outerIds: number[] = []
  private readonly outerInfo = new Map<number, { children: number; total: number }>()
  private cursor: Pt | null = null
  private lastAi = now()
  private raf = 0
  private nextLife = now() + 30_000
  private nextCheck = 0
  private readonly offs: Array<() => void> = []

  constructor(private readonly host: HTMLElement) {
    for (const def of BUDDIES) this.actors.set(def.station, new Actor(def, host))
    this.marks = new Marks(host)
    warmSprites(BUDDIES.map((b) => b.fruit))
    this.offs.push(onAgentTool((event) => this.onTool(event)))
    this.offs.push(setAgentToolStager({ before: (id) => this.before(id), after: (id) => this.after(id) }))
    const move = (e: PointerEvent): void => {
      this.cursor = { x: e.clientX, y: e.clientY }
    }
    const leave = (): void => {
      this.cursor = null
    }
    window.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerleave', leave)
    this.offs.push(() => window.removeEventListener('pointermove', move))
    this.offs.push(() => document.removeEventListener('pointerleave', leave))
    this.offs.push(useAgent.subscribe((state, prev) => this.onRun(state.run, prev.run)))
    const loop = (): void => {
      this.tick()
      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
    void this.greet()
  }

  /** 自检用：当作已经很久没有 AI 动静 */
  idleNow(): void {
    this.lastAi = now() - SLEEP_AFTER_MS - 1
  }

  private tick(): void {
    const t = now()
    const sleepy = t - this.lastAi > SLEEP_AFTER_MS
    for (const actor of this.actors.values()) actor.tick(t, this.cursor, sleepy)
    this.marks.tick(t)
    if (t > this.nextCheck) {
      this.nextCheck = t + 300
      this.checkBatch(t)
    }
    // 平时偶尔有一只挥挥手 / 想想事情（看得出来是活的）
    if (t > this.nextLife) {
      this.nextLife = t + 25_000 + Math.random() * 25_000
      if (!sleepy && !this.batch) {
        const idle = [...this.actors.values()].filter((a) => !a.busy && !a.away && !a.owner && a.home())
        const pick = idle[Math.floor(Math.random() * idle.length)]
        if (pick) void this.fidget(pick)
      }
    }
  }

  private async fidget(actor: Actor): Promise<void> {
    const token = actor.begin()
    actor.setPose(Math.random() < 0.5 ? 'wave' : 'think')
    await sleep(1600)
    if (!actor.alive(token)) return
    actor.setPose('idle')
    actor.finish(token)
  }

  /** 第一次打开：挨个打个招呼、说自己管什么 */
  private async greet(): Promise<void> {
    let greeted = false
    try {
      greeted = localStorage.getItem(GREETED_KEY) === '1'
    } catch {
      // 读不了就当没打过招呼
    }
    if (greeted) return
    await sleep(2500)
    let shown = 0
    for (const actor of this.actors.values()) {
      if (!actor.home() || actor.owner || actor.away) continue
      shown += 1
      const token = actor.begin()
      actor.setPose('wave')
      actor.say(`我是${actor.def.name}，${actor.def.duty}`, 'info', 3200)
      void sleep(3200).then(() => {
        if (!actor.alive(token)) return
        actor.setPose('idle')
        actor.finish(token)
      })
      await sleep(700)
    }
    if (shown) {
      try {
        localStorage.setItem(GREETED_KEY, '1')
      } catch {
        // 存不了下次再打一次招呼
      }
    }
  }

  // ── 一批 ──

  private ensureBatch(): Batch {
    if (!this.batch) {
      this.batch = {
        startedAt: now(),
        started: 0,
        outerCount: 0,
        fails: 0,
        waited: 0,
        ahead: [],
        inFlight: 0,
        lastActivity: now(),
        closeAfter: BATCH_GAP_MS,
        chat: useAgent.getState().run.running,
        last: null
      }
    }
    return this.batch
  }

  /** 这一批现在的快慢：步数（做过的 + 已经知道还没做的）越多越快 */
  private tempoOf(batch: Batch): number {
    const load = batch.started + batch.ahead.length
    return Math.min(TEMPO_MAX, 1 + TEMPO_K * Math.log(Math.max(1, load)))
  }

  /** 角色让 AI 多等的时间用完了没 */
  private overBudget(batch: Batch): boolean {
    const allow = Math.max(BATCH_ALLOW_MIN_MS, BATCH_ALLOW_RATIO * (now() - batch.startedAt))
    return batch.waited > allow
  }

  /** 还在为某一步干活（工具没执行完，或者执行完还在演） */
  private engaged(actor: Actor): boolean {
    const job = actor.owner
    return job !== null && (!job.ended || job.landing)
  }

  /** 定时看一眼：一批收工了没；在外面闲太久的先回去 */
  private checkBatch(t: number): void {
    const b = this.batch
    if (b && b.inFlight === 0 && !useAgent.getState().run.running && t - b.lastActivity > b.closeAfter) this.closeBatch()
    for (const actor of this.actors.values()) {
      if (actor.parked && !this.engaged(actor) && t - actor.parkedAt > FIELD_IDLE_MS) this.sendHome(actor, 0)
    }
  }

  /** 收工：在外面的都回角落（一只接一只，别一起跳） */
  private closeBatch(): void {
    const b = this.batch
    if (!b) return
    this.batch = null
    // 不是 AI 对话的一批（MCP、组合工具、脚本）：最后干活的那只说一句总结（对话的由火龙果说）
    if (!b.chat && b.outerCount >= 3 && b.last?.shown()) {
      b.last.say(`这一批做完啦（${b.outerCount} 步${b.fails ? `，${b.fails} 步没成` : ''}）`, b.fails ? 'fail' : 'ok', 3200)
    }
    let delay = 0
    for (const actor of this.actors.values()) {
      if (!actor.away || this.engaged(actor)) continue
      this.sendHome(actor, delay)
      delay += 140
    }
  }

  private sendHome(actor: Actor, delay: number): void {
    const token = actor.begin()
    actor.owner = null
    actor.parked = false
    actor.prewalkFor = null
    actor.rate = 1
    actor.drop()
    void sleep(delay).then(async () => {
      await actor.goHome(token)
      if (actor.alive(token)) actor.finish(token)
    })
  }

  // ── stager：runAgentTool 来要「就位了没」「落定了没」 ──

  /** 让 AI 等的时间记到这一批上（超了预算的步骤 sprint，不等） */
  private budgeted(job: Job, wait: Promise<void>): Promise<void> {
    if (job.sprint) return settled
    const t0 = now()
    return wait.then(() => {
      job.batch.waited += now() - t0
    })
  }

  private before(id: number): Promise<void> {
    const job = this.jobs.get(id)
    return job ? this.budgeted(job, job.ready) : settled
  }

  private after(id: number): Promise<void> {
    const job = this.jobs.get(id)
    return job?.landed ? this.budgeted(job, job.landed) : settled
  }

  // ── 工具事件 ──

  private onTool(e: AgentToolEvent): void {
    this.lastAi = now()
    const batch = this.ensureBatch()
    batch.lastActivity = now()
    if (e.phase === 'queue') {
      // 这一轮新排的调用接在 batch_edit 剩下的操作后面
      batch.ahead.push(...e.calls.map((call) => ({ name: call.name, args: call.args, ownerId: null })))
      return
    }
    if (e.phase === 'start') {
      const parentId = e.nested ? (this.outerIds[this.outerIds.length - 1] ?? null) : null
      if (!e.nested) {
        batch.inFlight += 1
        batch.outerCount += 1
        this.outerIds.push(e.id)
        this.outerInfo.set(e.id, { children: 0, total: 0 })
      } else if (parentId !== null) {
        const info = this.outerInfo.get(parentId)
        if (info) info.children += 1
      }
      batch.started += 1
      this.consumeAhead(batch, e.name, parentId)
      if (!e.nested && e.name === 'batch_edit') this.queueOps(batch, e.id, e.args)
      this.start(e.id, e.name, e.args, parentId, batch)
      return
    }
    if (!e.nested) {
      batch.inFlight = Math.max(0, batch.inFlight - 1)
      const at = this.outerIds.lastIndexOf(e.id)
      if (at >= 0) this.outerIds.splice(at, 1)
      this.outerInfo.delete(e.id)
      // 这次组合工具里没轮到的操作（遇错停下了）不会再来
      batch.ahead = batch.ahead.filter((s) => s.ownerId !== e.id)
    }
    if (!e.ok) batch.fails += 1
    this.end(e.id, e.ok, e.message)
  }

  /** 开始的这一步从「已知还没做」里划掉（前面没执行的 —— 被拦下、截断、校验没过的 —— 一起划掉） */
  private consumeAhead(batch: Batch, name: string, parentId: number | null): void {
    const mine: number[] = []
    batch.ahead.forEach((s, i) => {
      if (s.ownerId === parentId) mine.push(i)
    })
    // 子步骤只在排在最前的几条里找（不同名 = 操作里面再调的子工具，不算）
    const look = parentId === null ? mine : mine.slice(0, 3)
    const hit = look.find((i) => batch.ahead[i]?.name === name)
    if (hit === undefined) return
    const drop = new Set(mine.filter((i) => i <= hit))
    batch.ahead = batch.ahead.filter((_, i) => !drop.has(i))
  }

  /** batch_edit：它的操作就是接下来的几步（排在这一轮剩下的调用前面） */
  private queueOps(batch: Batch, outerId: number, args: Record<string, unknown>): void {
    const ops = Array.isArray(args.ops) ? args.ops : []
    const steps: AheadStep[] = []
    for (const op of ops) {
      if (!op || typeof op !== 'object') continue
      const { op: name, ...rest } = op as Record<string, unknown>
      if (typeof name === 'string' && name) steps.push({ name, args: rest, ownerId: outerId })
    }
    const info = this.outerInfo.get(outerId)
    if (info) info.total = steps.length
    batch.ahead = [...steps, ...batch.ahead]
  }

  /** 接活的角色：这一行的那只；它的窗口看不见 → 外层工具那只 → AI 对话里的火龙果 */
  private performer(station: BuddyStation, parent: Job | null): Actor | null {
    const own = this.actors.get(station)
    if (own?.shown()) return own
    if (parent?.actor.shown()) return parent.actor
    const chat = this.actors.get('chat')
    return chat?.shown() ? chat : null
  }

  private pickActor(name: string, parent: Job | null): { actor: Actor; station: BuddyStation } | null {
    let station = stationOfTool(name)
    // 把素材搬上时间线：素材库开着就让苹果从素材库里拿起来送过去（看得见「从哪搬到哪」），不然橘子在时间线上接
    if (name === 'place_asset' && this.actors.get('assets')?.shown()) station = 'assets'
    const actor = this.performer(station, parent)
    return actor ? { actor, station } : null
  }

  private start(id: number, name: string, args: Record<string, unknown>, parentId: number | null, batch: Batch): void {
    const parent = parentId !== null ? (this.jobs.get(parentId) ?? null) : null
    const pick = this.pickActor(name, parent)
    if (!pick) return
    const { actor, station } = pick
    const tempo = this.tempoOf(batch)
    const sprint = this.overBudget(batch)
    const plan = sprint ? sprintPlan(safePlan(name, args)) : safePlan(name, args)
    // 步数：组合工具里「3/12」，一批里的外层工具「第 N 步」
    let label = ''
    if (parentId !== null) {
      const info = this.outerInfo.get(parentId)
      if (info?.total) label = `${Math.min(info.children, info.total)}/${info.total}`
    } else if (batch.outerCount >= 2 || batch.ahead.some((s) => s.ownerId === null)) label = `第 ${batch.outerCount} 步`
    let say = plan.say
    if (actor.def.station !== station) say = `${BUDDY_OF[station].name}的活：${say}`
    if (label) say = `${label} · ${say}`
    // 外层那只自己做子步骤：气泡里带上外层在干什么
    if (parent && parent.actor === actor) say = `${parent.say}…\n${say}`
    // 手里举着别的步骤的东西：先放下
    const grabKey = plan.grab ? targetKey(plan.grab.target) : null
    if (actor.carryKey && actor.carryKey !== grabKey) actor.drop()
    const job: Job = {
      id,
      name,
      nested: parentId !== null,
      parent,
      batch,
      actor,
      token: actor.begin(),
      plan,
      say,
      tempo,
      sprint,
      snap: plan.look ? null : snapshot(),
      carrying: false,
      unmark: null,
      ready: settled,
      readyDone: false,
      landed: null,
      ended: false,
      landing: false
    }
    actor.owner = job
    actor.parked = false
    actor.prewalkFor = null
    actor.rate = Math.sqrt(tempo)
    batch.last = actor
    this.jobs.set(id, job)
    job.ready = this.windup(job)
      .catch(() => undefined)
      .then(() => {
        job.readyDone = true
      })
    this.lookAhead(batch, actor)
  }

  /**
   * 提前就位：往后看几步，那几步要用的角色（每只只看它的下一步）现在空着就先过去 ——
   * 要搬素材的先去素材库拿在手上，然后站到落点旁边等着；轮到它时就不用再跑。
   */
  private lookAhead(batch: Batch, busy: Actor): void {
    if (this.overBudget(batch)) return
    const claimed = new Set<Actor>([busy])
    for (const step of batch.ahead.slice(0, LOOKAHEAD)) {
      const parent = step.ownerId !== null ? (this.jobs.get(step.ownerId) ?? null) : null
      const pick = this.pickActor(step.name, parent)
      if (!pick || claimed.has(pick.actor)) continue
      const actor = pick.actor
      claimed.add(actor)
      if (this.engaged(actor) || actor.prewalkFor === step) continue
      const plan = safePlan(step.name, step.args)
      if (plan.look || (!plan.spot && !plan.grab)) continue
      void this.prewalk(actor, step, plan, batch)
    }
  }

  private async prewalk(actor: Actor, step: AheadStep, plan: BuddyPlan, batch: Batch): Promise<void> {
    const token = actor.begin()
    const alive = (): boolean => actor.alive(token)
    const tempo = this.tempoOf(batch)
    actor.owner = null
    actor.parked = false
    actor.prewalkFor = step
    actor.rate = Math.sqrt(tempo)
    const grab = plan.grab
    const grabKey = grab ? targetKey(grab.target) : null
    if (actor.carryKey && actor.carryKey !== grabKey) actor.drop()
    // 提示一下就好（正在干活的那只的气泡才是主角）
    actor.say('下一个我来', 'info', 1100)
    if (grab && grabKey && actor.carryKey !== grabKey && standAt(grab.target)) {
      await actor.goTo(() => standAt(grab.target), tempo)
      if (!alive()) return
      actor.setPose('point')
      this.marks.flash(grab.target, actor.def.color, 600)
      actor.carry(thumbOf(targetEl(grab.target)), grab.label, grabKey)
      await sleep(Math.max(100, 300 / tempo))
      if (!alive()) return
    }
    const spot = plan.spot?.()
    if (plan.spot && spot) {
      // 落点旁边有人（正在干活的那只、别的等着的）：站到旁边等，轮到了再跨一步过去
      await actor.goTo(this.shifted(plan.spot, this.besideFree(actor, spot)), tempo)
      if (!alive()) return
    }
    actor.setPose('idle')
    actor.parked = true
    actor.parkedAt = now()
    actor.finish(token)
  }

  /** 一只角色占着的地方：站的位置、正赶去的地方、正在干的那一步的下手点（还没走过去也算） */
  private spotsOf(o: Actor): Pt[] {
    const out: Pt[] = []
    if (o.pos) out.push(o.pos)
    if (o.moving() && o.dest) out.push(o.dest)
    const job = o.owner
    if (job && this.engaged(o) && !job.ended && job.plan.spot) {
      const p = job.plan.spot()
      if (p) out.push(p)
    }
    return out
  }

  /** 这个点附近有别的角色 */
  private taken(actor: Actor, p: Pt): boolean {
    return [...this.actors.values()].some((o) => o !== actor && o.shown() && this.spotsOf(o).some((q) => Math.abs(q.x - p.x) < W * 0.75 && Math.abs(q.y - p.y) < H * 0.6))
  }

  /** 某个点附近被占着：往左右挪开几个身位（返回挪了几个身位，0 = 就站这儿） */
  private besideFree(actor: Actor, spot: Pt): number {
    for (const k of [0, -1, 1, -2, 2, -3, 3]) {
      const p = { x: clamp(spot.x + k * W * 0.8, 20, window.innerWidth - 20), y: spot.y }
      if (!this.taken(actor, p)) return k
    }
    return 0
  }

  /** 落点 spot 往旁边挪 k 个身位（每帧现算，时间线卷动了也跟得上） */
  private shifted(spot: () => Pt | null, k: number): () => Pt | null {
    return () => {
      const p = spot()
      return p && k ? { x: clamp(p.x + k * W * 0.8, 20, window.innerWidth - 20), y: p.y } : p
    }
  }

  /** 干活的那只要去 spot：站在那儿等着的（没在干活、没在走的）往旁边让一让 */
  private makeWay(worker: Actor, spot: Pt, tempo: number): void {
    for (const o of this.actors.values()) {
      if (o === worker || !o.shown() || !o.away || o.moving() || this.engaged(o) || !o.pos) continue
      if (Math.abs(o.pos.x - spot.x) >= W * 0.75 || Math.abs(o.pos.y - spot.y) >= H * 0.6) continue
      const from = { ...o.pos }
      const k = this.besideFree(o, from) || 1
      const to = { x: clamp(from.x + k * W * 0.8, 20, window.innerWidth - 20), y: from.y }
      const token = o.begin()
      void o.goTo(() => to, tempo).then(() => {
        if (!o.alive(token)) return
        o.setPose('idle')
        o.parkedAt = now()
        o.finish(token)
      })
    }
  }

  /** 动手前：拿东西 → 标落点 → 跳过去 → 摆架势（这期间工程一点没动）；快慢跟着这一批走 */
  private async windup(job: Job): Promise<void> {
    const { actor, token, plan, tempo } = job
    const alive = (): boolean => actor.alive(token)
    const ms = (base: number, min = 0): number => Math.max(min, base / tempo)
    const color = actor.def.color
    actor.say(`${job.say}…`, 'info', -1)
    actor.setPose(plan.look ? 'think' : 'work')
    if (plan.reveal) revealOnTimeline(plan.reveal.trackId, plan.reveal.frame)
    if (plan.grab) {
      const target = plan.grab.target
      const key = targetKey(target)
      if (actor.carryKey === key) {
        // 提前拿好了
        job.carrying = true
      } else if (standAt(target)) {
        await actor.goTo(() => standAt(target), tempo)
        if (!alive()) return
        actor.setPose('point')
        this.marks.flash(target, color, 700)
        actor.carry(thumbOf(targetEl(target)), plan.grab.label, key)
        job.carrying = true
        await sleep(ms(380, 100))
        if (!alive()) return
      } else {
        actor.carry(null, plan.grab.label, key)
        job.carrying = true
      }
    } else if (plan.carry) {
      actor.carry(null, plan.carry, null)
      job.carrying = true
    }
    if (plan.mark) job.unmark = this.marks.ghost(plan.mark.box, plan.mark.kind, color)
    if (plan.spot) {
      // 时间线可能正在卷过去：先等一下再算落点
      if (plan.reveal) await sleep(ms(120, 40))
      const spot = plan.spot()
      if (spot) this.makeWay(actor, spot, tempo)
      await actor.goTo(plan.spot, tempo)
      if (!alive()) return
    }
    for (const target of plan.focus) this.marks.flash(target, color, 1300)
    actor.setPose(plan.windup)
    if (plan.typing) await this.typeOut(job, plan.typing)
    if (!alive()) return
    await sleep(ms(plan.hold))
  }

  /** 字幕：气泡里一个字一个字打出来（原速最多一秒；快起来以后直接整句） */
  private async typeOut(job: Job, text: string): Promise<void> {
    const { actor, token, tempo } = job
    if (tempo >= TEMPO_NO_TYPING) {
      actor.say(`${job.say}：「${text}」`, 'info', -1)
      await sleep(Math.max(120, 300 / tempo))
      return
    }
    const step = Math.max(1, Math.ceil(text.length / 18))
    for (let i = step; i < text.length + step; i += step) {
      if (!actor.alive(token)) return
      const shown = text.slice(0, Math.min(i, text.length))
      actor.say(`${job.say}：「${shown}${i < text.length ? '▍' : '」'}`, 'info', -1)
      await sleep(55 / tempo)
    }
  }

  private end(id: number, ok: boolean, message: string): void {
    const job = this.jobs.get(id)
    if (!job) return
    job.ended = true
    job.landing = true
    let impact: () => void = () => undefined
    job.landed = new Promise<void>((resolve) => {
      impact = resolve
    })
    void this.land(job, ok, message, () => impact())
      .catch(() => undefined)
      .finally(() => {
        impact()
        job.landing = false
        this.jobs.delete(job.id)
      })
  }

  /** 改完：拆掉落点预告，框亮真正改到的地方，举手 / 流汗；impact() 之后 AI 接着走，角色原地等下一步（或回角落） */
  private async land(job: Job, ok: boolean, message: string, impact: () => void): Promise<void> {
    const { actor, plan, tempo } = job
    const ms = (base: number, min = 0): number => Math.max(min, base / tempo)
    job.unmark?.()
    job.unmark = null
    const color = actor.def.color
    const changes = ok && job.snap ? diff(job.snap) : { added: [], changed: [], assets: [] }
    const targets = ok ? changedTargets(changes) : []
    // 这只已经被下一步接走了（还在干）：结果框亮一下就好，不抢它
    if (actor.owner && actor.owner !== job && this.engaged(actor)) {
      for (const target of targets.slice(0, 16)) this.marks.flash(target, color, 1400)
      return
    }
    // 动手前那一段演完了 → 接着同一段演；没演完（超时 / 超预算，工具没等它）→ 另起一段，免得两头抢着指挥
    const token = actor.owner === job && actor.alive(job.token) && job.readyDone ? job.token : actor.begin()
    actor.owner = job
    const brief = briefOf(message)
    if (job.carrying) {
      actor.drop()
      job.carrying = false
    }
    if (!ok) {
      const stopped = message.startsWith('已停止')
      actor.setPose(stopped ? 'idle' : 'sweat')
      actor.say(stopped ? '停下了，这一步没做' : brief ? `没成：${brief}` : '这一步没做成…', stopped ? 'info' : 'fail', Math.max(2000, 3400 / tempo))
      impact()
      await sleep(ms(stopped ? 800 : 1700, 500))
      await this.wrapUp(job, token)
      return
    }
    for (const target of targets.slice(0, 16)) this.marks.flash(target, color, 1600)
    if (job.name === 'capture_preview' || job.name === 'export_cover' || job.name === 'render_cover') shutter(this.host)
    const count = changes.added.length + changes.changed.length
    const tail = count > 1 && !brief ? `（动了 ${count} 处）` : ''
    actor.say(brief ? `${brief}${tail}` : plan.look ? '看好了' : `搞定！${tail}`, 'ok', Math.max(1300, (plan.look ? 2400 : 2800) / tempo))
    actor.setPose(plan.look ? 'idle' : 'cheer')
    await sleep(ms(plan.look ? 120 : IMPACT_MS, 100))
    impact()
    if (!actor.alive(token)) return
    // 落点预估偏了（工具把新片段放到了别的轨 / 别处），或者这一步没走路（超预算）：跳到真正改到的那个上面
    const first = targets[0]
    const there = first ? standAt(first) : null
    if ((plan.spot || job.sprint) && there && actor.pos && Math.hypot(there.x - actor.pos.x, there.y - actor.pos.y) > 90) {
      await actor.goTo(() => standAt(first as PlanTarget), tempo)
      if (!actor.alive(token)) return
      actor.setPose('cheer')
    }
    await sleep(ms(plan.look ? 600 : 1000, 250))
    await this.wrapUp(job, token)
  }

  /** 一步做完以后：外层工具还在用这只 → 回去接着干外层的活；这一批没完 → 原地等下一步；收工了 → 回角落 */
  private async wrapUp(job: Job, token: number): Promise<void> {
    const { actor } = job
    if (!actor.alive(token)) return
    const parent = job.parent
    if (parent && !parent.ended && parent.actor === actor) {
      actor.owner = parent
      actor.setPose('work')
      actor.say(`${parent.say}…`, 'info', -1)
      return
    }
    if (actor.owner === job) actor.owner = null
    if (this.batch && this.batch === job.batch) {
      await this.park(actor, token, job.tempo)
      return
    }
    await actor.goHome(token)
    if (actor.alive(token)) actor.finish(token)
  }

  /** 一批中间等下一步：站在时间线轨道上的退到轨道下面的空地（不挡片段），别的地方原地等 */
  private async park(actor: Actor, token: number, tempo: number): Promise<void> {
    actor.setPose('idle')
    const p = actor.pos
    if (p && onTimelineLanes(p)) {
      const spot = this.freeStandby(actor, p.x)
      if (spot) await actor.goTo(() => spot, tempo)
      if (!actor.alive(token)) return
      actor.setPose('idle')
    }
    actor.parked = true
    actor.parkedAt = now()
    actor.finish(token)
  }

  /** 轨道下面的空地上找个不跟别的角色挤在一起的位置 */
  private freeStandby(actor: Actor, x: number): Pt | null {
    for (const k of [0, -1, 1, -2, 2, -3, 3]) {
      const spot = standbySpot(x + k * W * 0.8)
      if (spot && !this.taken(actor, spot)) return spot
    }
    return standbySpot(x)
  }

  /** AI 对话的状态：一轮的开始 / 结束就是一批的开始 / 收工；火龙果想事情 / 说话；要调哪个工具，那只先举手 */
  private onRun(run: AgentRunState, prev: AgentRunState): void {
    if (run.running && !prev.running) {
      const b = this.ensureBatch()
      b.chat = true
      b.lastActivity = now()
    }
    if (!run.running && prev.running && this.batch) {
      // 这一轮排了没执行的调用不会再来了；稍等一下就收工
      this.batch.ahead = this.batch.ahead.filter((s) => s.ownerId !== null)
      this.batch.closeAfter = RUN_END_GAP_MS
      this.batch.lastActivity = now()
    }
    if (run.liveTool?.name && run.liveTool.name !== prev.liveTool?.name) this.anticipate(run.liveTool.name)
    const actor = this.actors.get('chat')
    if (!actor) return
    if (run.running) this.lastAi = now()
    // 火龙果在替别的角色干活：不抢
    if (this.engaged(actor)) return
    if (run.running) {
      // 在外面等下一步：不回来想事情
      if (actor.away) return
      if (!actor.busy) actor.begin()
      if (run.liveTool) {
        actor.setPose('point')
        actor.say(`准备：${sayFor(run.liveTool.name, false)}`, 'info', -1)
      } else if (run.answering) {
        actor.setPose('work')
        if (!prev.answering) actor.say('正在回答…', 'info', -1)
      } else {
        actor.setPose('think')
        if (prev.liveTool || !prev.running || prev.answering) actor.say('想一想…', 'info', -1)
      }
      return
    }
    if (prev.running && !run.running) {
      actor.say(run.toolRuns ? `这一轮做完啦（${run.toolRuns} 步${run.toolFails ? `，${run.toolFails} 步没成` : ''}）` : '说完啦', run.toolFails ? 'fail' : 'ok', 3000)
      // 在外面的话马上就收工回来了，不在原地挥手
      if (actor.away) return
      const token = actor.begin()
      actor.setPose('wave')
      void sleep(1600).then(() => {
        if (!actor.alive(token)) return
        actor.setPose('idle')
        actor.finish(token)
      })
    }
  }

  /** AI 正在写某个工具的参数：要干这个活的那只先举手（还不知道参数，不跑） */
  private anticipate(name: string): void {
    const pick = this.pickActor(name, null)
    if (!pick) return
    const { actor } = pick
    if (actor.def.station === 'chat' || this.engaged(actor) || actor.prewalkFor) return
    actor.say(`马上轮到我：${sayFor(name, false)}`, 'info', 2200)
    if (actor.away) return
    const token = actor.begin()
    actor.setPose('wave')
    void sleep(1100).then(() => {
      if (!actor.alive(token)) return
      actor.setPose('idle')
      actor.finish(token)
    })
  }

  /** 自检用：这一批的步数、快慢、等了多久；每只角色在哪、回过几次角落 */
  debugState(): unknown {
    const b = this.batch
    return {
      batch: b
        ? { started: b.started, outer: b.outerCount, ahead: b.ahead.length, tempo: Math.round(this.tempoOf(b) * 100) / 100, waited: Math.round(b.waited), chat: b.chat }
        : null,
      actors: [...this.actors.values()].map((a) => ({
        fruit: a.def.fruit,
        away: a.away,
        parked: a.parked,
        engaged: this.engaged(a),
        carrying: a.carryKey,
        homeTrips: a.homeTrips,
        pose: a.currentPose(),
        x: a.pos ? Math.round(a.pos.x) : null,
        y: a.pos ? Math.round(a.pos.y) : null
      }))
    }
  }

  /** 自检用：不等空档，马上收工 */
  closeBatchNow(): void {
    this.closeBatch()
  }

  dispose(): void {
    cancelAnimationFrame(this.raf)
    for (const off of this.offs) off()
    for (const actor of this.actors.values()) actor.dispose()
    this.marks.dispose()
  }
}

export function FruitBuddyLayer() {
  const hostRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const director = new Director(host)
    const check = window.setInterval(() => {
      if (spritesBroken()) host.dataset.broken = '1'
    }, 3000)
    // 自检脚本用：精灵条（拼联系表看有没有出框）、这一批的状态、马上收工
    const debug = window as unknown as { __kbFruitBuddy?: { sheets: typeof spriteDebugList; state: () => unknown; endBatch: () => void; idleNow: () => void } }
    // idleNow：自检用，当作已经很久没有 AI 动静（马上开始闲着时的小动作）
    debug.__kbFruitBuddy = { sheets: spriteDebugList, state: () => director.debugState(), endBatch: () => director.closeBatchNow(), idleNow: () => director.idleNow() }
    return () => {
      window.clearInterval(check)
      delete debug.__kbFruitBuddy
      director.dispose()
    }
  }, [])
  return <div className="fruit-buddy-layer" ref={hostRef} aria-hidden="true" />
}
