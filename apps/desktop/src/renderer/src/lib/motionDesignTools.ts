/**
 * 动效设计场景的工具实现。
 *
 * ## 为什么要有 `DocHost` 这层间接
 *
 * 工具需要读写编辑区里的文档，而文档存在 store 里；store 又要把场景传给
 * `runAgentTurn`。直接互相 import 就是一个循环依赖 —— ESM 能跑，但一旦有人
 * 在模块顶层求值对方的绑定就会拿到 undefined，而且报错完全指不到病因。
 *
 * 所以这里不认识 store：读写能力由调用方以 `DocHost` 的形式注入，
 * 依赖方向变成单向的 `store → tools`。附带的好处是这一层可以被验证脚本
 * 喂一个假 host 直接跑，不用起 zustand、不用起 React。
 */

import { lintMotionDoc, motionReference, paintMotionDoc, previewLog, type MotionDoc } from '@kb/preview-engine'
import type { AgentImagePart } from '../../../shared/agentChat'
import { MOTION_DESIGN_PROMPT, MOTION_DESIGN_TOOLS, MOTION_DOC_GUIDE } from '../../../shared/motionDesign'
import type { AgentScene } from './agentRun'
import type { AgentToolResult } from './agentTools'
import { formatDoc, inspectDocText, type DocStatus } from './motionDocText'

/** 保存选项（和 motionDesignStore.saveDoc 一致；这里再声明一份是为了不反向 import store） */
export type DocSaveOptions = {
  mode?: 'new' | 'update'
  target?: 'motion' | 'sticker'
  name?: string
  asAsset?: boolean
}

/** 工具赖以读写「当前文档」的宿主。 */
export type DocHost = {
  /** 编辑区里的原文 */
  read: () => string
  /** 覆盖编辑区。实现方负责同步更新校验状态 */
  write: (text: string) => void
  /** 存进面板并落盘。返回给模型看的结果 */
  save: (options?: DocSaveOptions) => Promise<{ ok: boolean; message: string; id?: string }>
  /** 上一次存档的状态（给模型判断该「更新」还是「保存为新的」） */
  saved: () => { id: string | null; scope: 'cache' | 'asset' | null; target: 'motion' | 'sticker'; asAsset: boolean }
  /** 当前工程的画幅，render 的默认比例用它 */
  projectSize: () => { width: number; height: number }
}

/** 渲染截图的短边像素。够看清布局，又不至于让 base64 撑爆上下文预算。 */
const SHOT_SHORT_SIDE = 320
/** 一次最多抓几张。四张（首/中前/中后/末）已经能判断动画，更多只是烧 token。 */
const MAX_SHOTS = 6
const DEFAULT_PROGRESSES = [0, 0.35, 0.7, 1]

function ok(message: string, extra?: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify({ ok: true, message, ...extra }) }
}

function fail(message: string, extra?: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify({ ok: false, message, ...extra }) }
}

/** 把 DocStatus 翻成给模型看的失败原因。 */
function statusFail(status: Exclude<DocStatus, { kind: 'ok' }>): AgentToolResult {
  if (status.kind === 'empty') return fail('编辑区是空的，先用 write_motion_doc 写一份')
  if (status.kind === 'syntax') {
    return fail(`JSON 语法错误${status.line ? `（第 ${status.line} 行）` : ''}：${status.message}`)
  }
  return fail(status.message, { issues: status.issues })
}

function aspectSize(
  aspect: string | undefined,
  project: { width: number; height: number }
): { width: number; height: number } {
  if (aspect === 'landscape') return { width: 1920, height: 1080 }
  if (aspect === 'portrait') return { width: 1080, height: 1920 }
  if (aspect === 'square') return { width: 1080, height: 1080 }
  return project
}

/**
 * 把一份文档在若干进度点上渲染成 JPEG。
 *
 * 用 alpha 棋盘垫底而不是纯黑：自定义元件几乎都是透明叠层，
 * 纯黑背景下「黑色图形」和「什么都没画」在图上长得一模一样，
 * 模型会把画崩了的文档当成正常的。
 */
function shootDoc(
  doc: MotionDoc,
  progresses: number[],
  size: { width: number; height: number },
  background: 'checker' | 'video' = 'checker'
): { images: AgentImagePart[]; inked: number[] } {
  const scale = SHOT_SHORT_SIDE / Math.max(1, Math.min(size.width, size.height))
  const w = Math.max(2, Math.round(size.width * scale))
  const h = Math.max(2, Math.round(size.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const images: AgentImagePart[] = []
  const inked: number[] = []
  if (!ctx) return { images, inked }
  const cell = Math.max(6, Math.round(Math.min(w, h) / 12))
  for (const progress of progresses) {
    ctx.clearRect(0, 0, w, h)
    if (background === 'video') {
      /**
       * 模拟口播画面：中灰偏暖的渐变 + 画面中央一个人像轮廓。
       * 用来核对「压在真实视频上看不看得清、有没有挡脸」—— 棋盘底上看着对比很足的配色，
       * 放到灰扑扑的实拍画面上经常就糊了。
       */
      const g = ctx.createLinearGradient(0, 0, w, h)
      g.addColorStop(0, '#8a8f96')
      g.addColorStop(1, '#3b4048')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(232,196,170,0.55)'
      ctx.beginPath()
      ctx.ellipse(w * 0.5, h * 0.4, Math.min(w, h) * 0.13, Math.min(w, h) * 0.17, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(40,44,52,0.6)'
      ctx.beginPath()
      ctx.ellipse(w * 0.5, h * 0.95, Math.min(w, h) * 0.3, Math.min(w, h) * 0.3, 0, Math.PI, 0)
      ctx.fill()
    } else {
      // 棋盘底：让「透明」和「黑色」在图上能分辨
      ctx.fillStyle = '#20232a'
      ctx.fillRect(0, 0, w, h)
      ctx.fillStyle = '#2b2f37'
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          if ((((x / cell) | 0) + ((y / cell) | 0)) & 1) ctx.fillRect(x, y, cell, cell)
        }
      }
    }
    const before = ctx.getImageData(0, 0, w, h).data
    paintMotionDoc(ctx, doc, progress, w, h)
    const after = ctx.getImageData(0, 0, w, h).data
    // 数一下这一帧到底改了多少像素：模型光看图判断不了「几乎没画东西」，
    // 而这个数字能让它发现「p=0 时是空的，说明入场关键帧写反了」
    let changed = 0
    for (let i = 0; i < after.length; i += 4) {
      if (after[i] !== before[i] || after[i + 1] !== before[i + 1] || after[i + 2] !== before[i + 2]) changed += 1
    }
    inked.push(Math.round((changed / (w * h)) * 1000) / 10)
    images.push({ mime: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.8).split(',')[1] ?? '' })
  }
  return { images, inked }
}

/** 按 id 在图层树里找一层，找到就用 patch 覆盖它的 props。 */
function patchLayer(
  layers: MotionDoc['layers'],
  layerId: string,
  patch: Record<string, unknown>,
  extra: Record<string, unknown> = {}
): { hit: boolean; layers: MotionDoc['layers'] } {
  let hit = false
  const next = layers.map((layer) => {
    if (layer.id === layerId) {
      hit = true
      const props: Record<string, unknown> = { ...(layer.props ?? {}) }
      for (const [key, value] of Object.entries(patch)) {
        // null 的语义是「删掉这个属性、回到默认值」。用 undefined 表达删除的话，
        // JSON 里根本写不出来（JSON.stringify 会把 undefined 的键整个丢掉）
        if (value === null) delete props[key]
        else props[key] = value
      }
      const merged: Record<string, unknown> = { ...layer, props }
      // enter / exit / stagger / effects / loop … 是图层结构字段，不在 props 里；null 同样表示删掉
      for (const [key, value] of Object.entries(extra)) {
        if (value === null) delete merged[key]
        else merged[key] = value
      }
      return merged as MotionDoc['layers'][number]
    }
    if (layer.children?.length) {
      const deeper = patchLayer(layer.children, layerId, patch, extra)
      if (deeper.hit) {
        hit = true
        return { ...layer, children: deeper.layers }
      }
    }
    return layer
  })
  return { hit, layers: next }
}

/** 设计窗口里按 30fps 换算秒 ↔ 进度（durationFrames 的说明就是按 30fps 写的） */
const DESIGN_FPS = 30

/**
 * 参数覆盖面的软提醒（写入照常成功，不拒收）。
 *
 * 用户反馈「设计的动效都没什么参数」：模型常常把文案、颜色全写成常量，放上时间线后什么都改不了。
 * 位置 / 缩放 / 旋转和带 id 图层的元件参数软件会自动给，这里只提醒软件给不了的那部分：
 * 文案绑参数、主色可调、图层起 id。
 */
const OUTER_KEYS: Record<string, string[]> = {
  motion: ['x', 'y', 'scale', 'rotate', 'intensity', 'speed'],
  sticker: []
}

function paramCoverageHints(doc: MotionDoc): string[] {
  const hints: string[] = []
  const bound = (value: unknown): boolean => Boolean(value && typeof value === 'object' && 'param' in (value as object))
  let literalTexts = 0
  let textLayers = 0
  let withId = 0
  let total = 0
  const walk = (layers: MotionDoc['layers']): void => {
    for (const layer of layers) {
      total += 1
      if (layer.id) withId += 1
      if (layer.type === 'text') {
        textLayers += 1
        if (!bound(layer.props?.text)) literalTexts += 1
      }
      if (layer.children?.length) walk(layer.children)
    }
  }
  walk(doc.layers)
  if (!doc.params.length) hints.push('文档一个参数都没声明：至少把主文案（text）和主色（color）声明成参数并绑定，用户才调得了')
  else if (!doc.params.some((item) => item.type === 'color')) hints.push('没有颜色参数：主色 / 强调色声明成 color 参数并绑定')
  if (literalTexts && textLayers) hints.push(`${literalTexts} 个文字图层的文案写死了：上屏文案都声明成 text 参数并绑定（{ "param": "title" }）`)
  if (total > 1 && withId < Math.min(total, 2)) hints.push('图层大多没有 id：给用户可能想单独调的图层起有意义的 id（属性面板会按 id 给每个元件一节位移 / 缩放 / 旋转 / 显示）')
  const reserved = OUTER_KEYS[doc.kind === 'sticker' ? 'sticker' : 'motion'] ?? []
  const clash = doc.params.map((item) => item.key).filter((key) => reserved.includes(key) || key.startsWith('m_'))
  if (clash.length) hints.push(`这些参数名是软件自动提供的外层 / 元件控制，换个名字：${clash.join('、')}`)
  return hints
}

/**
 * 文档声明的声音 → 给模型看的检查结果：音效 id 找不找得到、有没有超出元件、太密；
 * withTimeline 时再列出每个音效落在哪个进度点（和 render_motion_doc 的截图对照着核对时机）。
 *
 * 音效目录和按名字找音效在渲染层（lib/mgSound.ts）：动态 import，这一层照旧不在模块顶层依赖 store。
 */
async function soundReport(doc: MotionDoc, withTimeline: boolean): Promise<unknown> {
  if (!doc.sounds?.length) {
    return '还没配声音：顶层 sounds 给关键动作（入场到位 / 砸下 / 出场）各配一个音效，见写法说明「声音」；音效 id 用 motion_reference topic=sounds 查'
  }
  return motionDocSoundReport(doc, withTimeline)
}

/**
 * 文档 sounds 的检查报告（设计窗口的 write / render_motion_doc、剪辑对话的 design_motion 共用）。
 * lookupHint = 找不到音效时告诉模型去哪查（两个窗口的工具不一样）。
 */
export async function motionDocSoundReport(
  doc: MotionDoc,
  withTimeline: boolean,
  lookupHint = 'motion_reference topic=sounds 查常用的音效 id'
): Promise<Record<string, unknown>> {
  const cues = doc.sounds ?? []
  const { checkSound, resolveSfx, sfxLeadSec } = await import('./mgSound')
  const duration = doc.durationFrames / DESIGN_FPS
  const r2 = (v: number): number => Math.round(v * 100) / 100
  const atOf = (at: number): number => r2(at < 0 ? Math.max(0, duration + at) : at)
  const check = checkSound(
    { cues: cues.map((cue) => ({ id: cue.sfx, at: atOf(cue.at), gain: cue.gain })), music: null },
    duration,
    lookupHint
  )
  /**
   * 前面带铺垫的音效（气流、上升）要提前起声，最响处才对得上 at；元件从片段起点才有声音，
   * at 比铺垫短的话开头那截会被截掉 —— MG 场景的渲染报告会说，这里放上时间线之前就得说。
   */
  const leads = await Promise.all(cues.map((cue) => sfxLeadSec(cue.sfx, cue.align, cue.pitch ?? 0)))
  const cut: string[] = []
  cues.forEach((cue, index) => {
    const at = atOf(cue.at)
    const lead = leads[index]
    if (lead > at + 0.02) {
      const name = resolveSfx(cue.sfx)?.entry.name ?? cue.sfx
      cut.push(
        `「${name}」前面有 ${r2(lead)}s 铺垫（最响处对在 at），at=${at}s 放不下，前 ${r2(lead - at)}s 会被截掉：` +
        `at 挪到 ${r2(lead)}s 以后，或换一个一下就响的（pop / swipe-text / punch），或写 align:"start" 从 at 开始响`
      )
    }
  })
  const problems = [...(check?.问题 ?? []), ...cut]
  return {
    音效点: cues.length,
    ...(withTimeline
      ? {
        时间: cues.map((cue, index) => {
          const at = atOf(cue.at)
          const hit = resolveSfx(cue.sfx)
          const lead = leads[index]
          return `${at}s（进度 ${(at / duration).toFixed(2)}）${hit ? `${hit.entry.name}(${hit.entry.id})` : `${cue.sfx}（找不到）`}${cue.gain ? ` ${cue.gain}dB` : ''}${lead >= 0.03 ? `，提前 ${r2(lead)}s 起声` : ''}`
        }),
        说明: '放上时间线时按片段实际长度合成；at 是重音点（气流 / 上升这类会自动提前起声，最响处落在 at），负数 at 跟着结尾走'
      }
      : {}),
    问题: problems.length ? problems : undefined,
    提醒: check?.提醒
  }
}

/** motion_reference topic=sounds：常用音效 id（按用途分组，名字从音效目录取）+ 写法要点 */
async function soundsTopic(): Promise<string> {
  const [{ MG_SFX_GROUPS }, { SFX_ASSETS }] = await Promise.all([import('./mgSfxGroups'), import('./sfxCatalog')])
  const known = new Map(SFX_ASSETS.map((item) => [item.id, item.name]))
  const groups = MG_SFX_GROUPS.map((group) => {
    const items = group.ids.filter((id) => known.has(id)).map((id) => `${id}（${known.get(id)}）`)
    return items.length ? `- ${group.label}：${items.join('、')}${group.note ? `\n  ${group.note}` : ''}` : ''
  })
    .filter(Boolean)
    .join('\n')
  return `# 元件的声音（顶层 sounds）

"sounds": [{ "at": 0.35, "sfx": "pop", "gain": -4 }, { "at": -0.25, "sfx": "swipe", "gain": -12 }]

- at 秒 = 重音点（弹到位、砸下、划过最快的那一刻）；负数 = 距结尾（出场）。前面带铺垫的声音自动提前起声，最响处落在 at；align: "start" 强制从 at 开始。
- 什么动作配什么：弹出 / 缩放入场 → pop、bubble；滑入 / 飞入 → whoosh-soft、swipe、swipe-text；砸下 / 盖章 → punch、stamp、title-hit；
  打勾 / 正确 → correct、ding；点赞 / 互动 → like、bubble；数字滚动 → number-roll；闪光 / 高亮 → sparkle、bling；出场 → swipe（压低）。
- 音量：压在口播上的元件 -6 ~ -14 dB（主音效 -4 左右，出场 -12 以下）；一个元件 1–3 个，贴纸 1 个；循环的装饰动作不配声音。
- 同一个音效连用程序会自动加一点变化；id 写中文名 / 关键词也能找到最接近的，但最好写准确的 id。

## 常用音效 id（全部 370+ 条：剪辑窗口里的音效面板）
${groups}`
}

/** 收集图层树里所有的 id，报错时列给模型看。 */
function layerIds(layers: MotionDoc['layers']): string[] {
  const out: string[] = []
  for (const layer of layers) {
    if (layer.id) out.push(layer.id)
    if (layer.children?.length) out.push(...layerIds(layer.children))
  }
  return out
}

/**
 * 执行动效设计窗口的一个工具（窗口里的 AI 走 motionDesignScene；外部 Agent 经 MCP 的 motion_design 也走这里，
 * 见 lib/mcpMotionDesign.ts —— 两边读写的是同一份编辑区文档，用户在窗口里看得到）。
 */
export function runMotionDesignTool(host: DocHost, name: string, rawArgs: string): Promise<AgentToolResult> {
  return runTool(host, name, rawArgs)
}

async function runTool(host: DocHost, name: string, rawArgs: string): Promise<AgentToolResult> {
  let args: Record<string, unknown> = {}
  try {
    args = rawArgs ? (JSON.parse(rawArgs) as Record<string, unknown>) : {}
  } catch {
    return fail('工具入参不是合法 JSON')
  }

  if (name === 'motion_reference') {
    // 只读查询：清单直接来自引擎里的预设目录，和渲染器永远一致
    const topic = typeof args.topic === 'string' ? args.topic : ''
    const item = typeof args.name === 'string' ? args.name : ''
    // 声音不在引擎的参考手册里：音效目录在渲染层（lib/sfx），这里单独答
    if (topic === 'sounds' || topic === 'sound' || topic === 'sfx') return { content: JSON.stringify({ ok: true, topic: 'sounds', reference: await soundsTopic() }) }
    return { content: JSON.stringify({ ok: true, topic: topic || '目录', reference: motionReference(topic, item) }) }
  }

  if (name === 'get_motion_doc') {
    const text = host.read()
    const status = inspectDocText(text)
    return {
      content: JSON.stringify({
        ok: true,
        message:
          status.kind === 'ok'
            ? '这是编辑区当前的文档'
            : status.kind === 'empty'
              ? '编辑区是空的'
              : `编辑区里的文档目前不合法：${status.message}`,
        状态: status.kind,
        问题: status.kind === 'invalid' ? status.issues : undefined,
        doc: text
      })
    }
  }

  if (name === 'write_motion_doc') {
    const raw = args.doc
    if (!raw || typeof raw !== 'object') return fail('缺少 doc（要写入的完整 MotionDoc 对象）')
    const text = formatDoc(raw)
    const status = inspectDocText(text)
    if (status.kind !== 'ok') {
      // 校验不过就不写进编辑区：写进去之后预览会空白，用户以为程序坏了。
      // 原样保留 + 把原因交回模型，让它自己改对再写。
      return statusFail(status)
    }
    // 自动修正过（ease 别名、图层类型别名）就写修正后的版本，编辑区里不留模型的错名字
    host.write(status.fixes?.length ? formatDoc(status.doc) : text)
    const lint = lintMotionDoc(status.doc)
    const paramHints = paramCoverageHints(status.doc)
    return ok(`已写入「${status.doc.name}」（${status.doc.kind === 'sticker' ? '贴纸' : '动效'}）。用 render_motion_doc 看一眼画面。`, {
      id: status.doc.id,
      图层数: status.doc.layers.length,
      参数数: status.doc.params.length,
      声音: await soundReport(status.doc, false),
      ...(status.fixes?.length ? { 自动修正: status.fixes } : {}),
      ...(paramHints.length ? { 参数提醒: paramHints } : {}),
      ...(lint.length
        ? { 设计规范提醒: lint, 说明: '这些是专业度问题（不影响渲染）。除非是有意为之，否则逐条改掉再给用户看' }
        : {})
    })
  }

  if (name === 'patch_motion_layer') {
    const layerId = typeof args.layerId === 'string' ? args.layerId : ''
    const patch = (args.props ?? {}) as Record<string, unknown>
    const extra: Record<string, unknown> = {}
    for (const key of ['enter', 'exit', 'stagger'] as const) if (key in args) extra[key] = args[key]
    const fields = args.fields
    if (fields !== undefined && (!fields || typeof fields !== 'object' || Array.isArray(fields))) {
      return fail('fields 要是对象，例如 { "effects": [{ "type": "glow" }] }')
    }
    for (const [key, value] of Object.entries((fields ?? {}) as Record<string, unknown>)) {
      // id 用来定位、children 是结构（整份重写更不容易错）、props 有自己的参数
      if (key === 'id' || key === 'children' || key === 'props') {
        return fail(`fields 里不能改 ${key}：${key === 'props' ? '属性用 props 参数改' : '要动图层结构就用 write_motion_doc 重写'}`)
      }
      extra[key] = value
    }
    if (!layerId) return fail('缺少 layerId')
    if (typeof patch !== 'object' || (!Object.keys(patch).length && !Object.keys(extra).length)) {
      return fail('缺少 props（要覆盖的属性），或 enter / exit / stagger / fields')
    }
    const status = inspectDocText(host.read())
    if (status.kind !== 'ok') return statusFail(status)
    const result = patchLayer(status.doc.layers, layerId, patch, extra)
    if (!result.hit) {
      const ids = layerIds(status.doc.layers)
      return fail(
        ids.length
          ? `找不到 id 为「${layerId}」的图层。现有的是：${ids.join('、')}`
          : `找不到 id 为「${layerId}」的图层，而且当前没有任何图层写了 id —— 先用 write_motion_doc 给要改的图层加上 id`
      )
    }
    const nextText = formatDoc({ ...status.doc, layers: result.layers })
    // 改完还得再过一遍校验：patch 进去的值本身可能不合法（绑定了不存在的参数之类）
    const after = inspectDocText(nextText)
    if (after.kind !== 'ok') return statusFail(after)
    host.write(nextText)
    const lint = lintMotionDoc(after.doc)
    return ok(`已改「${layerId}」的 ${Object.keys(patch).length + Object.keys(extra).length} 处。用 render_motion_doc 确认。`, {
      ...(lint.length ? { 设计规范提醒: lint } : {})
    })
  }

  if (name === 'render_motion_doc') {
    const status = inspectDocText(host.read())
    if (status.kind !== 'ok') return statusFail(status)
    const asked = Array.isArray(args.progresses) ? args.progresses : null
    const progresses = (asked ?? DEFAULT_PROGRESSES)
      /**
       * 只收真正的数字（或能整体转成数字的字符串）。
       *
       * 不能直接 `Number(item)`：`Number(null)` 是 **0**、`Number('')` 也是 0、
       * `Number([])` 还是 0 —— 模型传了个 `null` 进来会被静默当成「抓第一帧」，
       * 它以为自己要的进度点被采纳了，实际抓的是别的地方。宁可报错让它重传。
       */
      .map((item) => {
        if (typeof item === 'number') return item
        if (typeof item === 'string' && item.trim()) return Number(item)
        return Number.NaN
      })
      .filter((item) => Number.isFinite(item))
      .map((item) => Math.min(1, Math.max(0, item)))
      .slice(0, MAX_SHOTS)
    if (!progresses.length) return fail('progresses 里没有有效的进度值（要 0..1 之间的数）')
    const size = aspectSize(typeof args.aspect === 'string' ? args.aspect : undefined, host.projectSize())
    const started = performance.now()
    const shot = shootDoc(status.doc, progresses, size, args.background === 'video' ? 'video' : 'checker')
    if (!shot.images.length) return fail('取不到画布上下文，渲染失败')
    previewLog.log('agent', 'info', '动效设计：渲染预览', {
      id: status.doc.id,
      张数: shot.images.length,
      画幅: `${size.width}×${size.height}`,
      ms: Math.round(performance.now() - started)
    })
    return {
      content: JSON.stringify({
        ok: true,
        message: `在 ${progresses.map((p) => p.toFixed(2)).join(' / ')} 这几个进度点各抓了一张（${size.width}×${size.height} 比例）`,
        画面占比百分比: shot.inked,
        设计规范提醒: (() => {
          const lint = lintMotionDoc(status.doc)
          return lint.length ? lint : undefined
        })(),
        // 每个音效落在哪个进度点：和这几张截图对照，看声音是不是踩在动作上
        声音: await soundReport(status.doc, true),
        提示:
          shot.inked.every((item) => item === 0)
            ? '每一帧都没画出任何东西 —— 检查图层的 opacity/visible 关键帧，或者 fill 是不是空字符串'
            : shot.inked[0] === 0
              ? 'p=0 时画面是空的。如果这是有意的入场效果就没问题，否则检查第一个关键帧'
              : undefined
      }),
      images: shot.images
    }
  }

  if (name === 'save_motion_doc') {
    const status = inspectDocText(host.read())
    if (status.kind !== 'ok') return statusFail(status)
    /**
     * 没写 mode 一律按「保存为新的」。
     *
     * 模型改文档时通常保留原 id，要是按「id 没变就更新」去推断，用户说「再做一个」、
     * 模型忘了传 mode，上一个作品就被这一次顶掉 —— 正是用户反馈的那个问题。
     * 宁可多存一份，也不静默覆盖。
     */
    const mode = args.mode === 'update' ? 'update' : 'new'
    const target =
      args.target === 'sticker' || args.target === 'motion'
        ? args.target
        : status.doc.kind === 'sticker'
          ? 'sticker'
          : 'motion'
    const result = await host.save({
      mode,
      target,
      name: typeof args.name === 'string' && args.name.trim() ? args.name.trim() : undefined,
      asAsset: typeof args.asAsset === 'boolean' ? args.asAsset : undefined
    })
    return result.ok ? ok(result.message, { id: result.id, 面板: target === 'sticker' ? '贴纸动画 → 自定义' : '动效 → 自定义' }) : fail(result.message)
  }

  return fail(`未知工具：${name}`)
}

/** 组装动效设计场景。`host` 由 store 注入。 */
export function motionDesignScene(host: DocHost): AgentScene {
  return {
    name: '动效设计',
    systemMessages: () => {
      const text = host.read()
      const status = inspectDocText(text)
      const saved = host.saved()
      const savedLine = saved.id
        ? `上一次存档：id=${saved.id}，在${saved.target === 'sticker' ? '贴纸动画' : '动效'}面板「自定义」，存在${saved.scope === 'asset' ? '资产' : '工程缓存'}。` +
        '用户要「改这一个」就 save_motion_doc mode:"update"；要「再做一个 / 另存一份」就 mode:"new"。'
        : '这份设计还没存过：save_motion_doc 会存成一份**新的**，不会覆盖任何已有作品。'
      return [
        // 稳定段在前：这两段一个字都不变，能吃满厂商的前缀缓存
        { role: 'system', content: MOTION_DOC_GUIDE },
        { role: 'system', content: MOTION_DESIGN_PROMPT },
        /**
         * 当前文档放最后，和剪辑场景的 <editor_state> 同一个位置。
         *
         * 直接把全文注进来（而不是让模型每轮先调 get_motion_doc）：省一次往返，
         * 而且能防住一类真实的错误 —— 模型不读现状就重写，会把用户手动改的内容冲掉。
         */
        {
          role: 'system',
          content: `\n<save_state>${savedLine}保存目标默认是${saved.target === 'sticker' ? '贴纸动画' : '动效'}面板${saved.asAsset ? '，默认存成资产' : '，默认存工程缓存'}。</save_state>\n<current_doc status="${status.kind}">\n${text || '(空)'}\n</current_doc>${status.kind === 'invalid' || status.kind === 'syntax'
            ? `\n<doc_problem>${status.message}${status.kind === 'invalid' ? `\n${status.issues.join('\n')}` : ''
            }</doc_problem>`
            : ''
            }`
        }
      ]
    },
    tools: MOTION_DESIGN_TOOLS,
    runTool: (name, rawArgs) => runTool(host, name, rawArgs),
    visionPrompt:
      '逐张核对：形状和位置对不对、有没有超出画面、几个进度点之间的变化是不是你想要的节奏。不对就改，对了就告诉用户你看到了什么。',
    // 执行计划是剪辑窗口的东西，这里不碰
    usePlan: false
  }
}
