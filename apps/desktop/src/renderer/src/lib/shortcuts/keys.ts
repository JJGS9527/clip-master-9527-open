/**
 * 快捷键的按键表示：规范串（存储、比较用）和显示文字。纯函数，自检在 Node 里直接跑。
 *
 * ## 规范串
 *
 * 修饰键固定按 Ctrl → Alt → Shift 的顺序排在前面，后面跟**一个**主键名，用 + 连接：
 * `Ctrl+Shift+S`、`Space`、`Shift+Left`、`=`、`\`。
 *
 * ## 主键按物理键位取（KeyboardEvent.code），不按 key
 *
 * - 按住 Shift 时 key 会变（`=` 变 `+`、`1` 变 `!`），code 不变；
 * - 中文输入法开着时 key 可能是 `Process`，code 照样是 `KeyS`；
 * - code 拿不到（合成事件）才退回按 key 推。
 *
 * Mac 的 Cmd 当成 Ctrl：软件只在 Windows 上发，但旧代码里 Z / Y / C / V 都认 metaKey，保持一致。
 */

export const MODIFIERS = ['Ctrl', 'Alt', 'Shift'] as const
export type Modifier = (typeof MODIFIERS)[number]

/** code → 主键名（字母、数字、F 键在函数里按规律转） */
const CODE_KEYS: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Escape: 'Esc',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Equal: '=',
  Minus: '-',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
  IntlBackslash: '\\',
  Backquote: '`',
  NumpadAdd: 'NumAdd',
  NumpadSubtract: 'NumSub',
  NumpadMultiply: 'NumMul',
  NumpadDivide: 'NumDiv',
  NumpadDecimal: 'NumDot'
}

/** 只按了修饰键 / 锁定键：不是一个完整的快捷键 */
const MODIFIER_NAMES = new Set([
  'Control',
  'Shift',
  'Alt',
  'AltGraph',
  'Meta',
  'OS',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Fn',
  'FnLock',
  'Hyper',
  'Super'
])

/** key 退路：Shift 之后的符号换回本键（`+` 是 `=` 那颗键） */
const SHIFTED: Record<string, string> = {
  '+': '=',
  _: '-',
  '{': '[',
  '}': ']',
  ':': ';',
  '"': "'",
  '<': ',',
  '>': '.',
  '?': '/',
  '|': '\\',
  '~': '`',
  '!': '1',
  '@': '2',
  '#': '3',
  $: '4',
  '%': '5',
  '^': '6',
  '&': '7',
  '*': '8',
  '(': '9',
  ')': '0'
}

const KEY_NAMES: Record<string, string> = {
  ' ': 'Space',
  Spacebar: 'Space',
  Escape: 'Esc',
  Esc: 'Esc',
  Del: 'Delete',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Up: 'Up',
  Down: 'Down',
  Left: 'Left',
  Right: 'Right'
}

const PUNCT = new Set(['=', '-', '[', ']', ';', "'", ',', '.', '/', '\\', '`'])

/** 规范串里允许出现的主键名（录制、读存档都按它校验） */
function isKeyName(name: string): boolean {
  if (/^[A-Z]$/.test(name) || /^[0-9]$/.test(name)) return true
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(name)) return true
  if (/^Num[0-9]$/.test(name)) return true
  if (PUNCT.has(name)) return true
  return Object.values(CODE_KEYS).includes(name)
}

function keyFromCode(code: string): string | null {
  if (!code) return null
  let m = /^Key([A-Z])$/.exec(code)
  if (m) return m[1]
  m = /^Digit([0-9])$/.exec(code)
  if (m) return m[1]
  m = /^Numpad([0-9])$/.exec(code)
  if (m) return `Num${m[1]}`
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(code)) return code
  return CODE_KEYS[code] ?? null
}

function keyFromKey(key: string): string | null {
  if (!key || MODIFIER_NAMES.has(key)) return null
  if (KEY_NAMES[key]) return KEY_NAMES[key]
  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(key)) return key
  if (key.length === 1) {
    const upper = key.toUpperCase()
    if (/^[A-Z]$/.test(upper) || /^[0-9]$/.test(key)) return /^[0-9]$/.test(key) ? key : upper
    if (PUNCT.has(key)) return key
    if (SHIFTED[key]) return SHIFTED[key]
    return null
  }
  if (isKeyName(key)) return key
  return null
}

export type KeyLike = {
  code?: string
  key?: string
  ctrlKey?: boolean
  altKey?: boolean
  shiftKey?: boolean
  metaKey?: boolean
}

/** 键盘事件 → 规范串。只按了修饰键、或者认不出的键（输入法 Process / Dead）返回 null。 */
export function chordFromEvent(event: KeyLike): string | null {
  if (event.key && MODIFIER_NAMES.has(event.key)) return null
  const key = keyFromCode(event.code ?? '') ?? keyFromKey(event.key ?? '')
  if (!key) return null
  const mods: string[] = []
  if (event.ctrlKey || event.metaKey) mods.push('Ctrl')
  if (event.altKey) mods.push('Alt')
  if (event.shiftKey) mods.push('Shift')
  return [...mods, key].join('+')
}

const MOD_ALIASES: Record<string, Modifier> = {
  ctrl: 'Ctrl',
  control: 'Ctrl',
  cmd: 'Ctrl',
  command: 'Ctrl',
  meta: 'Ctrl',
  cmdorctrl: 'Ctrl',
  commandorcontrol: 'Ctrl',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift'
}

const KEY_ALIASES: Record<string, string> = {
  space: 'Space',
  spacebar: 'Space',
  esc: 'Esc',
  escape: 'Esc',
  del: 'Delete',
  delete: 'Delete',
  backspace: 'Backspace',
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  insert: 'Insert',
  ins: 'Insert',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pgup: 'PageUp',
  pagedown: 'PageDown',
  pgdn: 'PageDown',
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  arrowup: 'Up',
  arrowdown: 'Down',
  arrowleft: 'Left',
  arrowright: 'Right',
  '↑': 'Up',
  '↓': 'Down',
  '←': 'Left',
  '→': 'Right',
  numadd: 'NumAdd',
  numsub: 'NumSub',
  nummul: 'NumMul',
  numdiv: 'NumDiv',
  numdot: 'NumDot'
}

/**
 * 任意写法 → 规范串（读存档、旧格式兼容用）。格式不对返回 null。
 * 例：`shift+ctrl+s` → `Ctrl+Shift+S`；`Ctrl + ←` → `Ctrl+Left`。
 */
export function normalizeChord(text: unknown): string | null {
  if (typeof text !== 'string') return null
  const raw = text.trim()
  if (!raw || raw.length > 40) return null
  const parts = raw.split('+').map((part) => part.trim())
  if (parts.some((part) => !part)) return null
  const mods = new Set<Modifier>()
  let key: string | null = null
  for (const part of parts) {
    const lower = part.toLowerCase()
    const mod = MOD_ALIASES[lower]
    if (mod) {
      mods.add(mod)
      continue
    }
    if (key) return null
    let name = KEY_ALIASES[lower] ?? null
    if (!name) {
      if (/^[a-z]$/i.test(part)) name = part.toUpperCase()
      else if (/^f([1-9]|1[0-9]|2[0-4])$/i.test(part)) name = part.toUpperCase()
      else if (/^num[0-9]$/i.test(part)) name = `Num${part.slice(3)}`
      else if (part.length === 1 && SHIFTED[part]) name = SHIFTED[part]
      else name = part
    }
    if (!isKeyName(name)) return null
    key = name
  }
  if (!key) return null
  return [...MODIFIERS.filter((mod) => mods.has(mod)), key].join('+')
}

const DISPLAY: Record<string, string> = {
  Up: '↑',
  Down: '↓',
  Left: '←',
  Right: '→',
  Delete: 'Del',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  NumAdd: 'Num +',
  NumSub: 'Num -',
  NumMul: 'Num *',
  NumDiv: 'Num /',
  NumDot: 'Num .'
}

/** 规范串 → 菜单 / 按钮提示里显示的文字：`Ctrl+Shift+←`、`Del` */
export function formatChord(chord: string): string {
  const parts = chord.split('+')
  const key = parts.pop() ?? ''
  return [...parts, DISPLAY[key] ?? key].join('+')
}

/** 只有主键、没有修饰键（单字母、方向键、Del…）：这类在输入框里一律不触发 */
export function isBareKey(chord: string): boolean {
  return !chord.includes('+')
}

/**
 * 不能分配给命令的键：要么是系统 / 原生菜单在用（按了会抢先执行），要么是焦点切换这类基本操作。
 * 录制时按到这些直接提示原因，不让绑。
 */
export const RESERVED_CHORDS: ReadonlyMap<string, string> = new Map([
  ['Tab', '切换焦点'],
  ['Shift+Tab', '切换焦点'],
  ['Alt+F4', '关闭窗口'],
  ['F11', '全屏（系统菜单）'],
  ['Ctrl+Shift+I', '开发者工具'],
  ['Ctrl+0', '界面缩放复位'],
  ['Ctrl+=', '界面放大'],
  ['Ctrl+Shift+=', '界面放大'],
  ['Ctrl+-', '界面缩小'],
  ['Ctrl+NumAdd', '界面放大'],
  ['Ctrl+NumSub', '界面缩小']
])
