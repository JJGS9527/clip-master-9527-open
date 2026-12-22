/**
 * 水果助手的精灵条：每只水果、每个动作，用 3D合成里那只水果角色拍一串透明底的小图，横着拼成一张图（webp）。
 *
 * - 拍照走 preview-engine 的 renderFruitBuddyFrame（共用 3D合成的那个 WebGL 渲染器，不另开上下文）；
 * - 一张一张排队拍，每拍几帧让出一下主线程，不卡界面；拍好的转成 blob 地址，界面用 CSS 背景按帧播；
 * - 只在这次打开软件期间缓存（重开软件再拍，几秒钟的事）。
 */
import { disposeFruitBuddy, fruitBuddyAnchors, fruitBuddyFrame, previewLog, renderFruitBuddyFrame, type CharacterFruit, type FruitBuddyFrame } from '@kb/preview-engine'
import { POSES, REST_POSES, poseParamsAt, type BuddyPose } from './fruitBuddyMap'
import { paintProps, poseHasProps } from './fruitBuddyProps'

/**
 * 一帧多大（像素，显示的时候按一半大小显示，高分屏也清楚）。
 * 偏宽：指东西的那只手伸得最远（身子两边各一个身位），圆的苹果、西红柿按宽装；高的香蕉按高装。
 */
export const SPRITE_W = 176
export const SPRITE_H = 152

/** head：站着时头顶在格子里多高（从下沿往上占格子高度的比例），气泡、举着的素材贴着它放 */
export type SpriteSheet = { url: string; frames: number; fps: number; head: number }

/** 量取景时先用放大几倍的框拍、拍多大的图（和格子同样的长宽比） */
const PROBE_SCALE = 2.2
const PROBE_W = 232
const PROBE_H = 200
/** 量出来的范围外再留多少边（占画面的比例） */
const FIT_PAD = 0.035
/** 没量成时头顶按多高算 */
const HEAD_DEFAULT = 0.72

type Fit = { frame: FruitBuddyFrame; head: number }

const sheets = new Map<string, SpriteSheet>()
/** 每只水果量好的取景（九个动作共用一个，换动作时角色不会忽大忽小、跳位置） */
const fitted = new Map<CharacterFruit, Fit | null>()
const waiting = new Map<string, Promise<SpriteSheet | null>>()
const listeners = new Set<() => void>()
let broken = false
let queue: Promise<unknown> = Promise.resolve()
let busyFruits = 0
const touched = new Set<CharacterFruit>()

const keyOf = (fruit: CharacterFruit, pose: BuddyPose): string => `${fruit}:${pose}`

/** 拍好了的精灵条；还没拍返回 null（顺手排上队） */
export function spriteSheet(fruit: CharacterFruit, pose: BuddyPose): SpriteSheet | null {
  const hit = sheets.get(keyOf(fruit, pose))
  if (hit) return hit
  void ensureSprite(fruit, pose)
  return null
}

/** 3D 渲染用不了（没有 WebGL2 / 上下文用完）：挂件不显示 */
export function spritesBroken(): boolean {
  return broken
}

/** 有新的精灵条拍好了 */
export function onSpritesChanged(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const yieldFrame = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0))

/**
 * 量取景：用放大的框把九个动作隔一帧拍一张小图，找出所有不透明像素的范围（手伸出去指、举手蹦起来最高那下都算上），
 * 再把框收紧到正好装下（左右对称，角色站在格子正中；脚底贴下沿）。拍不出来返回 null（按粗估的框拍）。
 */
async function fitFrame(fruit: CharacterFruit): Promise<Fit | null> {
  const aspect = SPRITE_W / SPRITE_H
  const wide = fruitBuddyFrame(fruit, aspect, PROBE_SCALE)
  const cv = document.createElement('canvas')
  cv.width = PROBE_W
  cv.height = PROBE_H
  const ctx = cv.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  /** 站着时头顶（果柄 / 叶子尖）最高到哪 */
  let idleTop = Infinity
  let n = 0
  for (const pose of Object.keys(POSES) as BuddyPose[]) {
    const spec = POSES[pose]
    const frames = Math.max(1, Math.round(spec.seconds * spec.fps))
    for (let i = 0; i < frames; i += 2) {
      if (!renderFruitBuddyFrame(ctx, fruit, poseParamsAt(spec, i / frames), (i / frames) * spec.seconds, undefined, wide)) return null
      const { data } = ctx.getImageData(0, 0, PROBE_W, PROBE_H)
      for (let y = 0; y < PROBE_H; y += 1) {
        const row = y * PROBE_W * 4
        for (let x = 0; x < PROBE_W; x += 1) {
          if ((data[row + x * 4 + 3] as number) <= 16) continue
          if (x < x0) x0 = x
          if (x > x1) x1 = x
          if (y < y0) y0 = y
          if (y > y1) y1 = y
          if (pose === 'idle' && y < idleTop) idleTop = y
        }
      }
      n += 1
      if (n % 3 === 0) await yieldFrame()
    }
  }
  if (!Number.isFinite(x0)) return null
  // 碰到放大框的边：量不准，按粗估的来
  if (x0 <= 0 || y0 <= 0 || x1 >= PROBE_W - 1 || y1 >= PROBE_H - 1) {
    previewLog.warn('agent', '水果助手量取景时角色出了放大的框，按粗估的取景', { fruit })
    return null
  }
  // 像素 → 角色坐标（毫米，在摄像机对准的那个平面上）
  const mm = wide.h / PROBE_H
  const halfW = Math.max(PROBE_W / 2 - x0, x1 + 1 - PROBE_W / 2) * mm
  const top = wide.cy + (PROBE_H / 2 - y0) * mm
  const bottom = wide.cy + (PROBE_H / 2 - (y1 + 1)) * mm
  const h = Math.max((top - bottom) / (1 - 2 * FIT_PAD), (2 * halfW) / (1 - 2 * FIT_PAD) / aspect)
  // 脚底贴着下沿（只留那一点边），多出来的空都在头顶上
  const frameBottom = bottom - FIT_PAD * h
  const headMm = Number.isFinite(idleTop) ? wide.cy + (PROBE_H / 2 - idleTop) * mm : frameBottom + h * HEAD_DEFAULT
  return { frame: { w: h * aspect, h, cy: frameBottom + h / 2 }, head: Math.min(1, Math.max(0.3, (headMm - frameBottom) / h)) }
}

async function fitFor(fruit: CharacterFruit): Promise<Fit | null> {
  if (!fitted.has(fruit)) {
    const t0 = performance.now()
    const fit = await fitFrame(fruit)
    fitted.set(fruit, fit)
    previewLog.debug('agent', '水果助手取景量好了', { fruit, 取景: fit, 毫秒: Math.round(performance.now() - t0) })
  }
  return fitted.get(fruit) ?? null
}

async function shoot(fruit: CharacterFruit, pose: BuddyPose): Promise<SpriteSheet | null> {
  const fit = await fitFor(fruit)
  if (broken) return null
  const frame = fit?.frame
  const spec = POSES[pose]
  const frames = Math.max(1, Math.round(spec.seconds * spec.fps))
  const sheet = document.createElement('canvas')
  sheet.width = SPRITE_W * frames
  sheet.height = SPRITE_H
  const sctx = sheet.getContext('2d')
  const cell = document.createElement('canvas')
  cell.width = SPRITE_W
  cell.height = SPRITE_H
  const cctx = cell.getContext('2d')
  if (!sctx || !cctx) return null
  const t0 = performance.now()
  const props = poseHasProps(pose)
  for (let i = 0; i < frames; i += 1) {
    // 一圈正好 seconds 秒：首尾接得上（呼吸、跳一下都是循环的）
    const at = (i / frames) * spec.seconds
    // 闲着的小动作一圈里左右转一次身（道具跟着转）
    const params = poseParamsAt(spec, i / frames)
    const ok = renderFruitBuddyFrame(cctx, fruit, params, at, undefined, frame)
    if (!ok) {
      broken = true
      previewLog.warn('agent', '水果助手拍不出来（3D 渲染不可用），挂件不显示', { fruit, pose })
      return null
    }
    if (props) {
      // 闲着时的道具：按这一帧手、身体的位置画在角色前后（手机夹在两手中间、拳套套在手上…）
      const anchors = fruitBuddyAnchors(fruit, params, at, SPRITE_W, SPRITE_H, frame)
      sctx.save()
      sctx.translate(i * SPRITE_W, 0)
      sctx.beginPath()
      sctx.rect(0, 0, SPRITE_W, SPRITE_H)
      sctx.clip()
      paintProps(sctx, pose, 'back', anchors, i / frames)
      sctx.drawImage(cell, 0, 0)
      paintProps(sctx, pose, 'front', anchors, i / frames)
      sctx.restore()
    } else sctx.drawImage(cell, i * SPRITE_W, 0)
    if (i % 3 === 2) await yieldFrame()
  }
  const blob = await new Promise<Blob | null>((resolve) => sheet.toBlob(resolve, 'image/webp', 0.92))
  if (!blob) return null
  const out: SpriteSheet = { url: URL.createObjectURL(blob), frames, fps: spec.fps, head: fit?.head ?? HEAD_DEFAULT }
  previewLog.debug('agent', '水果助手动作拍好了', { fruit, pose, 帧: frames, 毫秒: Math.round(performance.now() - t0), 字节: blob.size })
  return out
}

/** 排队拍一条（同一条只拍一次；全部排成一列，不和别的抢渲染器） */
export function ensureSprite(fruit: CharacterFruit, pose: BuddyPose): Promise<SpriteSheet | null> {
  const key = keyOf(fruit, pose)
  const hit = sheets.get(key)
  if (hit) return Promise.resolve(hit)
  const pending = waiting.get(key)
  if (pending) return pending
  if (broken) return Promise.resolve(null)
  busyFruits += 1
  touched.add(fruit)
  const job = queue.then(async () => {
    if (broken) return null
    try {
      const made = await shoot(fruit, pose)
      if (made) {
        sheets.set(key, made)
        for (const listener of [...listeners]) listener()
      }
      return made
    } catch (error) {
      previewLog.error('agent', '水果助手动作没拍成', error, { fruit, pose })
      return null
    } finally {
      waiting.delete(key)
      busyFruits -= 1
      // 队排空了：3D 场景缓存放掉（精灵条已经在手里了）
      if (busyFruits === 0) {
        for (const f of touched) disposeFruitBuddy(f)
        touched.clear()
      }
    }
  })
  queue = job.catch(() => null)
  waiting.set(key, job)
  return job
}

/** 拍好了的全部精灵条（自检脚本拼联系表用） */
export function spriteDebugList(): Array<{ key: string; url: string; frames: number; head: number; frame: FruitBuddyFrame | null }> {
  return [...sheets].map(([key, s]) => ({ key, url: s.url, frames: s.frames, head: s.head, frame: fitted.get(key.split(':')[0] as CharacterFruit)?.frame ?? null }))
}

/** 先拍站着的样子（马上要显示），其余动作排在后面慢慢拍 */
export function warmSprites(fruits: readonly CharacterFruit[]): void {
  for (const fruit of fruits) void ensureSprite(fruit, 'idle')
  const rest: BuddyPose[] = ['work', 'hop', 'cheer', 'point', 'think', 'sweat', 'wave']
  for (const pose of rest) for (const fruit of fruits) void ensureSprite(fruit, pose)
  // 闲着时的小动作排在最后（要等好几分钟没事干才用得上）
  for (const pose of REST_POSES) for (const fruit of fruits) void ensureSprite(fruit, pose)
}
