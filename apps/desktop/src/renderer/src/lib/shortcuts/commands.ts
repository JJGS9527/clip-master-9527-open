/**
 * 快捷键命令目录：所有能绑键的命令、默认键位、生效范围。纯数据，自检直接读。
 *
 * 菜单栏的快捷键提示、「帮助 → 快捷键」弹窗、按钮的 title 都从这里取，改键之后一处生效、处处一致
 * （原来菜单上的快捷键文字是手抄的，和 App.tsx 里真正的按键分支对不上好几处）。
 *
 * 默认键位：保留了原来所有的按键习惯（S 分割、V/C/B/N/Y/U/M 换工具、Ctrl+G 复合片段…），
 * 新增的取 Premiere / 达芬奇的通用键位（Ctrl+K 分割、Home/End、↑/↓ 跳剪辑点、= / - 缩放）。
 *
 * ## 生效范围
 *
 * - `app`：在哪都生效（保存、打开、撤销、帮助…），输入框和弹窗里除外；
 * - `editor`：剪辑操作（分割、删除、播放、换工具…）。焦点在 AI 对话 / 画布 / 音乐 / 故事板 /
 *   动效设计 / 手绘动画 / 封面这些自带按键的窗口里时不生效 —— 在 AI 画布里按 Delete 不该删掉时间线上的片段。
 */

export type CommandCategory = 'file' | 'edit' | 'playback' | 'tools' | 'timeline' | 'source' | 'view' | 'help'

export const CATEGORIES: ReadonlyArray<{ id: CommandCategory; label: string }> = [
  { id: 'file', label: '文件' },
  { id: 'edit', label: '编辑' },
  { id: 'playback', label: '播放与定位' },
  { id: 'tools', label: '时间线工具' },
  { id: 'timeline', label: '时间线视图' },
  { id: 'source', label: '素材预览' },
  { id: 'view', label: '窗口' },
  { id: 'help', label: '帮助' }
]

export type CommandScope = 'app' | 'editor'

export type CommandDef = {
  id: string
  label: string
  category: CommandCategory
  /** 默认键位（规范串，见 keys.ts） */
  defaults: readonly string[]
  scope: CommandScope
  /** 光标在输入框里也生效（保存、帮助）。默认输入框里一律不触发 */
  inInput?: boolean
  /** 按住不放时连续触发（逐帧步进、缩放）。默认长按只算一次 */
  repeat?: boolean
  /** 弹窗里的补充说明 */
  hint?: string
}

const app = (
  id: string,
  label: string,
  category: CommandCategory,
  defaults: string[],
  extra: Partial<CommandDef> = {}
): CommandDef => ({ id, label, category, defaults, scope: 'app', ...extra })

const ed = (
  id: string,
  label: string,
  category: CommandCategory,
  defaults: string[],
  extra: Partial<CommandDef> = {}
): CommandDef => ({ id, label, category, defaults, scope: 'editor', ...extra })

export const COMMANDS: readonly CommandDef[] = [
  // ── 文件 ──
  app('file.new', '新建工程', 'file', ['Ctrl+N'], { hint: '有未保存的修改会先问' }),
  app('file.open', '打开工程…', 'file', ['Ctrl+O']),
  app('file.save', '保存工程', 'file', ['Ctrl+S'], { inInput: true, hint: '有路径就直接写回，没有就弹另存为' }),
  app('file.saveAs', '另存为…', 'file', ['Ctrl+Shift+S'], { inInput: true }),
  app('file.import', '导入素材…', 'file', ['Ctrl+I']),
  app('file.export', '导出…', 'file', ['Ctrl+E']),
  app('file.startPage', '开始页…', 'file', []),
  app('file.autosave', '立即自动保存草稿', 'file', []),

  // ── 编辑 ──
  app('edit.undo', '撤销', 'edit', ['Ctrl+Z']),
  app('edit.redo', '重做', 'edit', ['Ctrl+Shift+Z', 'Ctrl+Y']),
  ed('edit.cut', '剪切片段', 'edit', ['Ctrl+X'], { hint: '复制到片段剪贴板后删除；焦点不在时间线上、又选中了文字时照常剪切文字' }),
  ed('edit.copy', '复制片段', 'edit', ['Ctrl+C'], { hint: '焦点不在时间线上、又选中了文字时照常复制文字' }),
  ed('edit.paste', '粘贴片段（播放头处）', 'edit', ['Ctrl+V'], { hint: '播放头处被占时自动叠到上层轨道' }),
  ed('edit.delete', '删除选中', 'edit', ['Delete', 'Backspace'], { hint: '选中的是转场时删转场；选中的是空隙时删空隙（后面的片段前移）' }),
  /**
   * 全选是 app 级：它自己按焦点分流（时间线 → 片段；对话这类文字区 → 只选这一块的文字；别处 → 拦掉），
   * 在 AI 对话里按也得经过它 —— 放过去就落到浏览器的「整页全选」上，整个界面的字被选成一片。
   */
  app('edit.selectAll', '全选', 'edit', ['Ctrl+A'], { hint: '焦点在时间线上 = 全选这条时间线的片段；在对话等文字区 = 只选这一块的文字' }),
  ed('edit.deselect', '取消选择', 'edit', ['Ctrl+Shift+A']),
  ed('edit.split', '分割选中片段（播放头处）', 'edit', ['S', 'Ctrl+K', 'Shift+R']),
  ed('edit.splitAll', '全轨分割（播放头处）', 'edit', ['Ctrl+Shift+R', 'Ctrl+Shift+K'], { hint: '锁定轨跳过；动效 / 效果 / 贴纸不切' }),
  ed('edit.joinPrev', '移除分割（选中片段和前一段连回一条）', 'edit', ['Alt+S'], {
    hint: '只认同一条片段切出来、时间线上紧挨着、中间一帧没删的两段；分离出去的音频跟着连'
  }),
  ed('edit.joinNext', '移除分割（选中片段和后一段连回一条）', 'edit', ['Alt+Shift+S']),
  ed('edit.unlinkAudio', '分离音频', 'edit', ['Ctrl+U']),
  ed('edit.relinkAudio', '恢复音频', 'edit', ['Ctrl+Shift+U']),
  ed('edit.toggleHidden', '隐藏 / 显示效果', 'edit', ['Ctrl+H']),
  ed('edit.freeze', '画面定格（播放头处）', 'edit', ['Shift+F'], { hint: '在播放头处切开并插入一段定格画面' }),
  ed('edit.addMarker', '添加标记（选中片段，播放头处）', 'edit', ['Shift+M'], { hint: '用时间线工具栏上选的标记颜色' }),
  ed('compound.create', '建立复合片段', 'edit', ['Ctrl+G']),
  ed('compound.enter', '进入复合片段', 'edit', []),
  ed('compound.exit', '返回上级时间线', 'edit', ['Ctrl+Shift+G']),
  ed('compound.dissolve', '解散复合片段', 'edit', []),

  // ── 播放与定位 ──
  ed('play.toggle', '播放 / 暂停', 'playback', ['Space']),
  ed('play.prevFrame', '后退一帧', 'playback', ['Left'], { repeat: true, hint: '播放中按会先停下；按住不放连续步进' }),
  ed('play.nextFrame', '前进一帧', 'playback', ['Right'], { repeat: true }),
  ed('play.back10', '后退 10 帧', 'playback', ['Shift+Left'], { repeat: true }),
  ed('play.forward10', '前进 10 帧', 'playback', ['Shift+Right'], { repeat: true }),
  ed('play.prevEdit', '跳到上一个剪辑点', 'playback', ['Up'], { repeat: true, hint: '画面 / 声音片段的头尾都算剪辑点（字幕不算）' }),
  ed('play.nextEdit', '跳到下一个剪辑点', 'playback', ['Down'], { repeat: true }),
  ed('play.start', '跳到开头', 'playback', ['Home']),
  ed('play.end', '跳到结尾', 'playback', ['End'], { hint: '停在最后一个片段的最后一帧' }),

  // ── 时间线工具 ──
  ed('tool.select', '选择工具', 'tools', ['V']),
  ed('tool.razor', '剃刀工具', 'tools', ['C'], { hint: '点片段切开；Shift+点 = 全轨切' }),
  ed('tool.ripple', '涟漪剪辑工具', 'tools', ['B'], { hint: '拖边缘改长度，后面的片段跟着走' }),
  ed('tool.roll', '滚动剪辑工具', 'tools', ['N'], { hint: '拖两段之间的剪切点，总长不变' }),
  ed('tool.slip', '滑移工具', 'tools', ['Y'], { hint: '位置不动，换露出素材的哪一段' }),
  ed('tool.slide', '滑动工具', 'tools', ['U'], { hint: '挪片段位置，前后邻居伸缩补偿' }),
  ed('tool.spacer', '整体推动工具', 'tools', ['M'], { hint: '推动之后的所有片段；Ctrl+拖 = 只推本轨' }),
  ed('tool.reset', '回到选择工具', 'tools', ['Esc']),

  // ── 时间线视图 ──
  ed('timeline.zoomIn', '放大时间线', 'timeline', ['='], { repeat: true }),
  ed('timeline.zoomOut', '缩小时间线', 'timeline', ['-'], { repeat: true }),
  ed('timeline.zoomFit', '适应时间线（全部铺满）', 'timeline', ['\\']),
  ed('timeline.snap', '吸附 开 / 关', 'timeline', ['Shift+S']),

  // ── 素材预览 ──
  // 播放 / 步进 / 跳转 / 加标记（Shift+M）/ 删除（Delete）不另设键：最后点的是素材预览时，那几条命令本来就作用在素材上
  ed('source.toggleWaveform', '素材预览：波形 显示 / 隐藏', 'source', ['Alt+W'], {
    hint: '波形条在画面和播放控件之间，占 50 像素高'
  }),
  ed('source.addMarker', '素材预览：在播放头打标记', 'source', ['Alt+M'], {
    hint: '第 1、2 个标记自动连成一段「标记片段」，第 3、4 个又是一段……；焦点在素材预览里时 Shift+M 也行'
  }),
  ed('source.clearMarkers', '素材预览：删除全部标记', 'source', ['Alt+Shift+M']),
  ed('source.insertSegment', '素材预览：把标记片段放进时间线（播放头处）', 'source', ['Alt+I'], {
    hint: '选中的标记片段；没选就用播放头所在的那一段。也可以直接把标记片段拖到时间线上'
  }),

  // ── 窗口 ──
  app('view.chat', '打开 AI 对话', 'view', []),
  app('view.canvas', '打开 AI 画布', 'view', []),
  app('view.music', '打开 AI 音乐', 'view', []),
  // 「AI 视频」「AI 故事板」并进了 AI 画布（视频节点 / 故事板节点），原来的两条命令撤掉了
  app('view.motionDesign', '打开动效设计', 'view', []),
  app('view.handAnim', '打开手绘动画（实验功能）', 'view', []),
  app('view.settings', '设置', 'view', ['Ctrl+,']),
  app('view.apiSettings', 'API 配置', 'view', []),
  app('view.resetLayout', '重置布局', 'view', []),

  // ── 帮助 ──
  app('help.shortcuts', '快捷键（查看 / 自定义）', 'help', ['F1', 'Ctrl+/'], { inInput: true })
]

const BY_ID = new Map(COMMANDS.map((command) => [command.id, command]))

export function commandById(id: string): CommandDef | undefined {
  return BY_ID.get(id)
}

/** 用户改过的键位：命令 id → 键位列表（[] = 清空了，不绑键）。没改过的不出现 */
export type KeyOverrides = Readonly<Record<string, readonly string[]>>

/** 一条命令现在生效的键位 */
export function bindingsOf(id: string, overrides: KeyOverrides): readonly string[] {
  return overrides[id] ?? commandById(id)?.defaults ?? []
}

/**
 * 键位 → 命令。一个键位只能属于一条命令：改键时冲突已经由界面解决（替换 / 取消），
 * 这里万一碰到存档里手改出来的重复，先到先得（目录顺序靠前的赢），并且记进 conflicts。
 */
export function buildKeymap(overrides: KeyOverrides): { map: Map<string, string>; conflicts: Array<{ chord: string; ids: string[] }> } {
  const map = new Map<string, string>()
  const clash = new Map<string, string[]>()
  for (const command of COMMANDS) {
    for (const chord of bindingsOf(command.id, overrides)) {
      const owner = map.get(chord)
      if (owner) {
        clash.set(chord, [...(clash.get(chord) ?? [owner]), command.id])
        continue
      }
      map.set(chord, command.id)
    }
  }
  return { map, conflicts: [...clash].map(([chord, ids]) => ({ chord, ids })) }
}

/** 这个键位现在被哪条命令占着（排除 self） */
export function ownerOf(chord: string, overrides: KeyOverrides, self?: string): string | null {
  for (const command of COMMANDS) {
    if (command.id === self) continue
    if (bindingsOf(command.id, overrides).includes(chord)) return command.id
  }
  return null
}
