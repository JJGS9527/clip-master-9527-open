/**
 * 实验功能「鼠标键盘操控（AI 对话）」：AI 工具 desktop_control 的定义和请求格式。
 * 主进程实现在 main/aiEval/desktopControl.ts（落到测评采集器的 Windows 小助手上），渲染进程入口在 renderer/src/lib/desktopControlTool.ts。
 */
export const DESKTOP_CONTROL_TOOL = 'desktop_control'

export type DesktopControlAction = 'windows' | 'shot' | 'controls' | 'front' | 'click' | 'type' | 'key' | 'record_start' | 'record_stop'

export type DesktopControlRequest = {
  action: DesktopControlAction
  hwnd?: number
  /** windows：按标题 / 进程名筛 */
  title?: string
  process?: string
  /** shot：图最宽多少像素（默认 1280） */
  maxW?: number
  /** controls：控件类型，不给读常用的几类 */
  types?: string[]
  /** click / type：按名字找控件（name 是名字开头，exact 是完整名字） */
  name?: string
  exact?: string
  /** click：按 shot 那张图上的位置点（图上的像素） */
  x?: number
  y?: number
  /** type：要输入的文字（剪贴板粘贴，用完还原剪贴板里的文字） */
  text?: string
  /** key：「enter」「ctrl+n」「ctrl+shift+k」 */
  keys?: string
  /** record_start：每秒几帧（默认 4） */
  fps?: number
}

export type DesktopControlResult = { ok: boolean; message: string; [key: string]: unknown }

export const DESKTOP_CONTROL_TOOL_DEF = {
  name: DESKTOP_CONTROL_TOOL,
  description:
    '**鼠标键盘操控**（实验功能，要用户在「设置 → 实验功能」里打开「鼠标键盘操控（AI 对话）」；只在 Windows 上）：操作电脑上别的程序的窗口。' +
    '先 windows 找窗口（拿 hwnd）→ shot 截一张看界面 → controls 读按钮 / 输入框的名字 → click 点（按名字最稳；按位置就写截图上的像素）→ type 往输入框里粘贴文字 → key 按键（enter、ctrl+n…）。' +
    'record_start / record_stop 录一个窗口的屏（逐帧截图编成 MP4，返回路径，可以 import_media）。' +
    '每次点、输入、按键都会抢键盘鼠标：先跟用户说清要操作哪个程序、做什么；自动审批关着时，会改东西的操作（发送、提交、删除、付款、安装、关窗口）先问用户。' +
    '不要操作密码框、支付页面、系统设置；不按 Win 键、不按 Alt+F4。点完再 shot 一张确认结果。',
  parameters: {
    type: 'object',
    properties: {
      action: { type: 'string', enum: ['windows', 'shot', 'controls', 'front', 'click', 'type', 'key', 'record_start', 'record_stop'] },
      hwnd: { type: 'number', description: '窗口句柄（windows 返回的 hwnd）；windows 不用给' },
      title: { type: 'string', description: 'windows：标题里包含这几个字的' },
      process: { type: 'string', description: 'windows：进程名（不带 .exe，如 Doubao、chrome）' },
      maxW: { type: 'number', description: 'shot：图最宽多少像素（默认 1280）' },
      types: { type: 'array', items: { type: 'string' }, description: 'controls：控件类型 Button / Edit / Text / MenuItem / CheckBox / ComboBox / ListItem / TabItem / Hyperlink，不给读常用的几类' },
      name: { type: 'string', description: 'click / type：控件名字的开头' },
      exact: { type: 'string', description: 'click / type：控件的完整名字（有几个名字开头一样时用）' },
      x: { type: 'number', description: 'click：上一张截图上的横坐标（像素）' },
      y: { type: 'number', description: 'click：上一张截图上的纵坐标（像素）' },
      text: { type: 'string', description: 'type：要输入的文字' },
      keys: { type: 'string', description: 'key：enter / tab / esc / backspace / delete / space / up / down / left / right / home / end / pageup / pagedown / f1–f12 / 字母数字，前面可加 ctrl+ shift+ alt+' },
      fps: { type: 'number', description: 'record_start：每秒几帧（1–10，默认 4）' }
    },
    required: ['action']
  }
}
