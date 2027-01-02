/** Editable, media-independent storyboard shared by the desktop and Blender.
 * Offsets are zero-based with an exclusive end. Blender markers add one. */
export const roles = {
  hook: '角色亮相', promise: '一句用途', proof: '实机证据', question: '提出问题',
  step: '操作', compare: '同帧对照', playback: '完整播放', outro: '回应开场'
}
const views = ['front', 'walk', 'clear'] as const
const formats = ['orange43', 'orange169', 'alpha'] as const
export type PresenterRole = keyof typeof roles
export type PresenterFormat = typeof formats[number]
export type PresenterPurpose = 'tutorial' | 'showcase'
export interface PresenterCoverage {
  features: string[]
  exampleFrames: number
  examplePercent: number
  proofShots: number
}
export interface PresenterShot {
  feature: string
  example: boolean
  walkAt?: number
  role: PresenterRole
  view: typeof views[number]
  title: string
  keyword: string
  script: string
  source: string
  focus: string
  frames: number
  start: number
  unitsPerSec: number
  cues: {frame: number; text: string}[]
}
export interface PresenterPlan {
  schema: 'dashan.storyboard/1'
  purpose: PresenterPurpose
  coverage: PresenterCoverage
  title: string
  fps: 24
  format: PresenterFormat
  frames: number
  shots: PresenterShot[]
  checks: string[]
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('请提供分镜对象')
  return value as Record<string, unknown>
}
function field(value: unknown, length: number): string {
  if (value === undefined) return ''
  if (typeof value !== 'string' || value.length > length || /[\x00-\x08\x0b-\x1f\x7f]/.test(value)) throw Error('分镜文字格式或长度有误，单项上限为 ' + length)
  return value.trim()
}
function own<T extends readonly string[]>(choices: T, value: unknown): T[number] {
  if (typeof value !== 'string' || !choices.includes(value)) throw Error('请选择 ' + choices.join(' / '))
  return value
}
function units(line: string) {
  return (line.match(/[\p{Script=Han}0-9]|[a-zA-Z]+|[\p{L}]/gu) ?? [])
    .reduce((sum, word) => sum + (/^[A-Z]{2,4}$/.test(word) ? word.length : 1), 0)
}
const framesPerSecond = 24
function guess(i: number, count: number): PresenterRole {
  if (!i) return 'hook'
  if (i === count - 1) return 'outro'
  if (i === 1) return 'promise'
  if (i === 2) return 'proof'
  if (i === 3) return 'question'
  if (count >= 7 && i === count - 2) return 'playback'
  if (count >= 8 && i === count - 3) return 'compare'
  return 'step'
}

export function presenterPlan(value: unknown): PresenterPlan {
  const input = record(value)
  const purpose = own(['tutorial','showcase'] as const, input.purpose ?? 'tutorial')
  if ((input.schema !== undefined && input.schema !== 'dashan.storyboard/1') || (input.fps !== undefined && input.fps !== 24))
    throw Error('需要 24 帧的猪大山分镜 v1')
  const format = own(formats, input.format ?? 'orange43')
  const lines = input.shots
  if (!Array.isArray(lines) || !lines.length || lines.length > 180) throw Error('请提供 1 到 180 个分镜')
  const checks: string[] = []
  let cursor = 0
  let proofSeen = false
  const shots: PresenterShot[] = lines.map((item, i) => {
    const row = record(item)
    const role = (row.role ?? guess(i,lines.length)) as PresenterRole
    if (typeof role !== 'string' || !Object.hasOwn(roles,role)) throw Error('第 ' + (i+1) + ' 镜的职责不明确')
    const view = own(views, row.view ?? (role === 'playback' ? 'clear' : role === 'question' || (role === 'step' && i % 3 === 0) ? 'walk' : 'front'))
    const script = field(row.script,1000)
    const keyword = field(row.keyword,36)
    const title = field(row.title,64) || keyword || script.slice(0,15) || roles[role]
    const source = field(row.source,160)
    const focus = field(row.focus,160)
    const feature = field(row.feature,40)
    if (row.example !== undefined && typeof row.example !== 'boolean')
      throw Error('第 ' + (i+1) + ' 镜的案例标记须为布尔值')
    const example = row.example === true
    const count = units(script)
    const rate = role === 'hook' ? 3.2 : role === 'promise' ? 5.4 : role === 'outro' ? 4 : 4.7
    const estimate = Math.round(Math.max(role === 'playback' ? 6 : 2, count / rate + .28) * framesPerSecond)
    const frames = row.frames ?? estimate
    if (typeof frames !== 'number' || !Number.isInteger(frames) || frames < 12 || frames > 14400)
      throw Error('第 ' + (i+1) + ' 镜时长须为 12 至 14400 的整数帧')
    const walkAt = row.walkAt
    if (walkAt !== undefined && (view !== 'front' || typeof walkAt !== 'number' || !Number.isInteger(walkAt) || walkAt < 1 || walkAt >= frames))
      throw Error('第 ' + (i+1) + ' 镜转向帧须在正面镜头内，用相对帧号')
    const start = cursor
    cursor += frames
    if (cursor > 14400) throw Error('总时长超过 10 分钟，请拆成两个工程')
    const unitsPerSec = Math.round(count * 240 / frames) / 10
    const flag = (s: string) => checks.push('第 ' + (i+1) + ' 镜 · ' + s)
    if (unitsPerSec > 6.3) flag('台词偏密，拆句或延长画面')
    if (role === 'proof' && !proofSeen && start > 24*18) flag('首次实证可前移到约第 11 秒')
    if (role === 'proof') proofSeen = true
    if (['proof','compare','playback'].includes(role) && !source) flag('补上实录来源和时间点')
    if (role === 'playback' && script) flag('回放时可暂时停讲，保留现场声')
    if (role === 'hook' && !keyword) flag('选一个开场关键词')
    const hints: Record<PresenterRole, string[]> = {
      hook: ['人物先动','关键词放在角色身后','留一拍再切换'],
      promise: ['短标签一','短标签二','转入真实界面'],
      proof: ['先展示全窗口','推近操作位置','停留给观众看清'],
      question: ['让观众先找问题','依次列出要点'],
      step: ['先框选目标','执行一次操作','回读变化'],
      compare: ['固定取景与帧号','同帧切换前后','核对其他轨道'],
      playback: ['让出画面，连续播放'],
      outro: ['回到开场的问题','给出可跟做的一步']
    }
    const beats = role === 'hook' ? [0,.74,.92] : role === 'promise' ? [0,.43,.91] : [0,.38,.79]
    const cues = hints[role].map((text,j) => ({ frame: start+Math.min(frames-1,Math.floor(beats[j]*frames)), text }))
    return { role, view, title, keyword, script, source, focus, feature, example, ...(walkAt !== undefined ? {walkAt} : {}), frames, start, unitsPerSec, cues }
  })
  const features = [...new Set(shots.filter(s=>!s.example && s.feature).map(s=>s.feature))]
  const exampleFrames = shots.reduce((n,s)=>n+(s.example?s.frames:0),0)
  const proofShots = shots.filter(s=>s.role==='proof' && s.source && !s.example).length
  const coverage = { features, exampleFrames, examplePercent: Math.round(exampleFrames*10000/cursor)/100, proofShots }
  if (purpose === 'showcase') {
    if (!proofShots) checks.push('补上案例以外的实机镜头和来源')
    if (features.length < 3) checks.push('为重点镜头标注功能名，建议讲清至少三个不同功能')
    if (exampleFrames*10 > cursor) checks.push('案例超过全片 10%，建议只保留一次操作和一次对照')
    if (shots.some(s=>!s.example && s.feature && /[0-9]/.test(s.keyword) && !s.source))
      checks.push('带数字的功能镜头请补上当前版本的目录或界面实测来源')
  } else {
    if (!shots.some(s => s.role === 'proof')) checks.push('补一段真实的项目页或软件演示')
    if (!shots.some(s => s.role === 'compare')) checks.push('补上可核验的前后对照')
    if (!shots.some(s => s.role === 'playback')) checks.push('留一段不插话的成品播放')
  }
  return { schema: 'dashan.storyboard/1', title: field(input.title,80) || '猪大山 · 实机演示',
    fps: framesPerSecond, format, purpose, coverage, frames: cursor, shots, checks }
}
