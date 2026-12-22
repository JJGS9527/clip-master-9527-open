import { Menu, MenuItem, clipboard, shell, type BrowserWindow, type ContextMenuParams } from 'electron'
import { mainCount, mainLog, registerDiagnosticsSection } from './fileLog'
import { IS_HARDENED_BUILD } from './security/buildFlags'

/**
 * 复制粘贴与右键菜单。
 *
 * ## 为什么需要这个文件
 *
 * 原来主进程启动时执行的是 `Menu.setApplicationMenu(null)`。意图可以理解
 * （界面自己有一套 HTML 菜单栏，不想要原生菜单），但在 Electron 里**应用菜单同时
 * 承载着 Ctrl+C / Ctrl+V / Ctrl+X / Ctrl+A 的键盘加速器** —— 菜单一置空，
 * 这些快捷键在**整个应用**里全部失效，连 `<input>` 和 `<textarea>` 里都不能复制粘贴。
 *
 * 症状就是用户报的：AI 对话窗口里选中了 AI 的回复却复制不出来、
 * 想往输入框粘贴一段文案也粘不进去。而且它不会报任何错 —— 按键根本没有接收者。
 *
 * 正确做法是「挂菜单、但不显示菜单栏」：
 * - `Menu.setApplicationMenu(buildEditMenu())` 让加速器有归属
 * - 窗口侧 `autoHideMenuBar: true` + `setMenuBarVisibility(false)` 让它不出现在界面上
 *
 * 另外补一个右键菜单：桌面应用里「选中文字 → 右键 → 复制」是肌肉记忆，
 * 而这个程序之前完全没有 `context-menu` 处理，右键什么都不弹。
 */

/** 统计右键菜单用得多不多、复制过什么类型的内容，进诊断报告。 */
const menuStats = {
  contextMenus: 0,
  copyText: 0,
  copyImage: 0,
  paste: 0
}

/**
 * 只含「编辑」与「视图」两组的最小菜单。
 *
 * 刻意不做完整菜单树：文件 / 工程那一套已经在界面里了，原生菜单只负责两件事 ——
 * 让剪贴板快捷键生效，以及留一个开发者工具的入口（排查渲染进程问题时要用）。
 */
export function buildEditMenu(): Menu {
  return Menu.buildFromTemplate([
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        /**
         * 纯文本粘贴单独给一条。
         *
         * 从网页或 Word 复制来的文案带着样式与富文本，粘进字幕 / 文案输入框
         * 会连带样式一起进去。Ctrl+Shift+V 是通用习惯。
         */
        { role: 'pasteAndMatchStyle', label: '粘贴为纯文本', accelerator: 'CmdOrCtrl+Shift+V' },
        { role: 'delete', label: '删除' },
        /**
         * 全选：**不注册系统加速器**，Ctrl+A 交给渲染进程自己分流。
         *
         * `role: 'selectAll'` 执行的是 `webContents.selectAll()` —— 一个**文档级**
         * 编辑命令，不看用户点的是哪个面板。而这个程序里所有面板（时间线、AI 对话、
         * 素材库）都在同一个 document 里，body 又是 `user-select: none`、只有对话区
         * 放行，于是「在时间线上按 Ctrl+A」的结果是**对话区的文字被整片选中** ——
         * 那正是用户报的 bug。
         *
         * 光在渲染进程里 `preventDefault()` 挡不住：Electron 的菜单加速器在浏览器进程
         * 里处理，优先级高于渲染进程的 keydown。所以必须把加速器注销掉。
         * `registerAccelerator: false` 只停掉按键绑定，菜单项本身（以及右键菜单里的
         * 那几条 `selectAll`）点击照样有效。
         *
         * 代价：输入框 / 文本域里的全选要在渲染进程补回来（快捷键分发器 lib/shortcuts/dispatcher.ts 里做了）。
         * 剪切 / 复制 / 粘贴不能这么处理 —— 它们在 Electron 里确实依赖菜单加速器。
         */
        { role: 'selectAll', label: '全选', registerAccelerator: false }
      ]
    },
    {
      label: '视图',
      submenu: [
        /**
         * 重新加载：**不注册加速器**（Ctrl+R / Ctrl+Shift+R）。
         *
         * 渲染进程没把这两个键当快捷键处理掉的时候（光标在输入框里、用户把「全轨分割」改到了别的键上），
         * 加速器就会生效 —— 整个界面当场重载，没保存的剪辑跟着没了，连「有未保存的修改」都来不及问。
         * Ctrl+Shift+R 还是「全轨分割」的默认键位（沿用 kdenlive）。
         * 菜单项本身保留，开发者工具里照样能用。
         */
        { role: 'reload', label: '重新加载', registerAccelerator: false },
        { role: 'forceReload', label: '强制重新加载', registerAccelerator: false },
        // 正式构建不给开发者工具（Ctrl+Shift+I 也跟着没了），见 security/hardening.ts
        ...(IS_HARDENED_BUILD ? [] : [{ role: 'toggleDevTools' as const, label: '开发者工具' }]),
        { type: 'separator' },
        { role: 'resetZoom', label: '实际大小' },
        { role: 'zoomIn', label: '放大' },
        { role: 'zoomOut', label: '缩小' },
        /**
         * 界面缩放的补充键位：菜单项不显示，只为了让加速器生效（Windows 上隐藏项的加速器照样注册）。
         *
         * Electron 的 zoomIn 默认是 CommandOrControl+Plus，而「Plus」隐含 Shift —— 美式键盘上得按
         * Ctrl+Shift+= 才放大，浏览器习惯的 Ctrl+= 反而没反应；小键盘的 + / - 也都不认。
         * 渲染进程的快捷键系统把这几个列为保留键（lib/shortcuts/keys.ts 的 RESERVED_CHORDS，
         * 「帮助 → 快捷键」里也写着），这里让它们名副其实。
         */
        { role: 'zoomIn', label: '放大', accelerator: 'CommandOrControl+=', visible: false },
        { role: 'zoomIn', label: '放大', accelerator: 'CommandOrControl+numadd', visible: false },
        { role: 'zoomOut', label: '缩小', accelerator: 'CommandOrControl+numsub', visible: false },
        { type: 'separator' },
        { role: 'togglefullscreen', label: '全屏' }
      ]
    }
  ])
}

/**
 * 把编辑菜单挂上，并确保菜单栏不出现在界面里。
 *
 * 两步都不能省：不挂菜单就没有剪贴板快捷键；不隐藏菜单栏，界面顶部会多出
 * 一条和 HTML 菜单栏重复的原生菜单。
 */
export function installEditMenu(): void {
  Menu.setApplicationMenu(buildEditMenu())
  mainLog('menu', 'info', '已挂载编辑菜单（剪贴板快捷键靠它生效，菜单栏不显示）')
}

/**
 * 逐窗口隐藏菜单栏，并让单按 Alt 不再把它叫出来。
 *
 * `setMenuBarVisibility(false)` 只管「平时不显示」。窗口是 `autoHideMenuBar: true`，
 * 按 Electron 的规则，自动隐藏的菜单栏在**单独按下再松开 Alt** 时照样会弹出来并抢走焦点
 * （RootView 在 Alt 抬起时切换菜单栏），内容区被往下推一截、再弹回去 ——
 * 用户在时间线上「按住 Alt 点音频片段加音量点」时看到的整个界面抖一下就是它：
 * 按下 Alt → 点击 → 松开 Alt，正好是一次「单独的 Alt」。
 *
 * 做法：在按键进入渲染进程之前，把 **Alt 键本身** 的按下 / 抬起吞掉
 * （`before-input-event` 里 preventDefault 后，这两个事件既不进页面、也不进菜单栏逻辑）。
 * - Alt+点击 不受影响：鼠标事件的 `altKey` 取自系统当下的按键状态，不依赖 Alt 的 keydown 到达页面；
 * - Alt+方向键等组合键不受影响：只吞 `key === 'Alt'` 的事件，组合键的主键照常送达，且带着 altKey；
 * - 剪贴板快捷键不受影响：应用菜单仍然挂着，只是菜单栏永远不出现。
 */
export function hideMenuBar(window: BrowserWindow): void {
  window.setMenuBarVisibility(false)
  window.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'Alt') event.preventDefault()
  })
}

/**
 * 右键上下文菜单。
 *
 * 按右键点到的东西给不同的项：
 * - 可编辑区域（输入框 / 文本域）：剪切 / 复制 / 粘贴 / 纯文本粘贴 / 全选
 * - 选中了文字：复制 + 全选
 * - 图片（AI 抓的帧、缩略图）：复制图片 / 复制图片地址
 * - 链接：复制链接 / 在浏览器打开
 * - 什么都没点到：也给一个全选，免得右键完全没反应显得像卡住
 */
export function installContextMenu(window: BrowserWindow): void {
  window.webContents.on('context-menu', (_event, params: ContextMenuParams) => {
    const menu = new Menu()
    const hasSelection = params.selectionText.trim().length > 0

    if (params.isEditable) {
      menu.append(new MenuItem({ role: 'cut', label: '剪切', enabled: params.editFlags.canCut }))
      menu.append(new MenuItem({ role: 'copy', label: '复制', enabled: params.editFlags.canCopy }))
      menu.append(new MenuItem({ role: 'paste', label: '粘贴', enabled: params.editFlags.canPaste }))
      menu.append(
        new MenuItem({
          role: 'pasteAndMatchStyle',
          label: '粘贴为纯文本',
          enabled: params.editFlags.canPaste
        })
      )
      menu.append(new MenuItem({ type: 'separator' }))
      menu.append(new MenuItem({ role: 'selectAll', label: '全选' }))
    } else if (hasSelection) {
      menu.append(new MenuItem({ role: 'copy', label: '复制' }))
      menu.append(new MenuItem({ type: 'separator' }))
      menu.append(new MenuItem({ role: 'selectAll', label: '全选' }))
    }

    if (params.mediaType === 'image') {
      if (menu.items.length) menu.append(new MenuItem({ type: 'separator' }))
      menu.append(
        new MenuItem({
          label: '复制图片',
          click: () => {
            window.webContents.copyImageAt(params.x, params.y)
            menuStats.copyImage += 1
            mainCount('menu.copyImage')
          }
        })
      )
      if (params.srcURL) {
        menu.append(
          new MenuItem({
            label: '复制图片地址',
            click: () => clipboard.writeText(params.srcURL)
          })
        )
      }
    }

    if (params.linkURL) {
      if (menu.items.length) menu.append(new MenuItem({ type: 'separator' }))
      menu.append(
        new MenuItem({ label: '复制链接', click: () => clipboard.writeText(params.linkURL) })
      )
      // 只放行 http(s)：其它协议（file: 之类）交给外部程序打开有风险
      if (/^https?:\/\//.test(params.linkURL)) {
        menu.append(
          new MenuItem({
            label: '在浏览器打开',
            click: () => void shell.openExternal(params.linkURL)
          })
        )
      }
    }

    // 什么都没点到时也给一条，right-click 完全没反应会让人以为界面卡了
    if (!menu.items.length) {
      menu.append(new MenuItem({ role: 'selectAll', label: '全选' }))
    }

    menuStats.contextMenus += 1
    if (hasSelection) menuStats.copyText += 1
    menu.popup({ window })
  })
}

registerDiagnosticsSection('剪贴板 / 右键菜单', () => {
  const lines = [
    `应用菜单已挂载=${Menu.getApplicationMenu() !== null}`,
    '（为 false 时 Ctrl+C / Ctrl+V 在整个应用里都不工作，包括输入框）',
    `右键菜单弹出次数 ${menuStats.contextMenus}`,
    `其中带选中文字 ${menuStats.copyText}，复制图片 ${menuStats.copyImage}`
  ]
  return lines.join('\n')
})
