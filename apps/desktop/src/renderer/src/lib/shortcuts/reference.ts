/**
 * 「快捷键」弹窗里的只读参考：面板自带的按键、鼠标操作、系统固定按键。
 *
 * 这些不进命令目录（不能改键）：面板内的按键只在焦点在那个窗口里时生效，由各面板自己处理
 * （AnimStudioPanel / PianoRollView / CoverPanel 的 onKeyDown），和全局命令互不干扰；
 * 鼠标操作和系统按键本来就不是「命令」。列在这里是为了让用户在一个地方查全。
 * 改了那几个面板的按键，记得同步这里。
 */
export type ReferenceItem = { keys: string; desc: string }
export type ReferenceSection = { title: string; note?: string; items: ReferenceItem[] }
export type ReferenceGroup = { id: 'local' | 'mouse' | 'system'; label: string; note: string; sections: ReferenceSection[] }

const item = (keys: string, desc: string): ReferenceItem => ({ keys, desc })

export const REFERENCE: readonly ReferenceGroup[] = [
  {
    id: 'local',
    label: '面板内快捷键',
    note: '焦点在这些窗口里时生效（点一下窗口里的空白处），这时剪辑类快捷键让开；固定键位，不能改',
    sections: [
      {
        title: '手绘动画',
        items: [
          item('B / E / G', '画笔 / 橡皮 / 填充'),
          item('V / H / I', '选择 / 抓手 / 吸管'),
          item('[ / ]', '笔刷（橡皮）变小 / 变大'),
          item(', / .', '上一帧 / 下一帧'),
          item('O', '洋葱皮 开 / 关'),
          item('Space', '按住拖动画布；单击 = 播放 / 暂停'),
          item('Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y', '撤销 / 重做'),
          item('Ctrl+S', '保存这份动画'),
          item('Del / Backspace', '删除选区里的笔画'),
          item('Esc', '取消选区')
        ]
      },
      {
        title: 'AI 音乐 · 钢琴卷帘',
        items: [
          item('Space', '播放 / 停止'),
          item('Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y', '撤销 / 重做'),
          item('Ctrl+A / Ctrl+C / Ctrl+X / Ctrl+V', '全选 / 复制 / 剪切 / 粘贴音符'),
          item('Ctrl+D', '复制一份选中的音符'),
          item('Del / Backspace', '删除选中的音符'),
          item('↑ / ↓', '移调半音（Shift = 一个八度）'),
          item('← / →', '按网格挪动（Shift = 一小节）'),
          item('Q', '量化到网格'),
          item('B / P', '画笔工具'),
          item('V', '选择工具'),
          item('Esc', '关掉音色库 / 取消选择'),
          item('Home', '光标回到开头')
        ]
      },
      {
        title: '封面（图像编辑模式）',
        items: [
          item('V / B / T', '选择 / 画笔 / 文字'),
          item('R / E / L / A', '矩形 / 椭圆 / 直线 / 箭头'),
          item('I', '吸管取色'),
          item('Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y', '撤销 / 重做'),
          item('Ctrl+D', '复制选中的图层'),
          item('Del / Backspace', '删除选中的图层'),
          item('方向键', '微移图层 1px（Shift = 10px）'),
          item('Esc', '取消选择、回到选择工具')
        ]
      }
    ]
  },
  {
    id: 'mouse',
    label: '鼠标操作',
    note: '时间线和预览上的鼠标手势',
    sections: [
      {
        title: '时间线',
        items: [
          item('点击片段', '选中'),
          item('Ctrl+点击', '加选 / 减选'),
          item('Shift+点击', '同一条轨道上从已选的连选到这一段'),
          item('空白处拖动', '框选'),
          item('拖动片段 / 拖片段两端', '移动 / 裁剪'),
          item('双击复合片段', '进入复合片段'),
          item('Alt+点击音频片段', '在点击位置加一个音量关键帧'),
          item('剃刀工具：点击片段', '在光标处切开；Shift+点击 = 所有轨道一起切'),
          item('整体推动工具：拖动', '推开 / 拉回后面的所有片段；Ctrl+拖动 = 只推这一条轨道'),
          item('缩放条上滚动滚轮', '缩放时间线'),
          item('右键片段 / 空白处', '片段菜单（复制粘贴、定格、标记、复合片段…）')
        ]
      }
    ]
  },
  {
    id: 'system',
    label: '固定按键',
    note: '系统和输入框自带的按键，不能分配给命令',
    sections: [
      {
        title: '输入框里',
        note: '打字时剪辑类快捷键一律不生效，只有 Ctrl+S 保存、F1 / Ctrl+/ 帮助这几个照常',
        items: [
          item('Ctrl+A', '全选输入框里的文字'),
          item('Ctrl+C / Ctrl+X / Ctrl+V', '复制 / 剪切 / 粘贴文字'),
          item('Ctrl+Shift+V', '粘贴为纯文本（去掉网页、Word 带来的格式）'),
          item('Ctrl+Z / Ctrl+Y', '撤销 / 重做打字')
        ]
      },
      {
        title: '界面',
        items: [
          item('Tab / Shift+Tab', '在按钮、输入框之间移动焦点；用 Tab 走到按钮上时 Space / Enter = 按下按钮'),
          item('Ctrl+= / Ctrl+- / Ctrl+0', '界面放大 / 缩小 / 复位'),
          item('F11', '全屏'),
          item('Ctrl+Shift+I', '开发者工具'),
          item('Alt+F4', '关闭窗口'),
          item('Esc', '关闭弹窗 / 菜单；录制快捷键时 = 取消录制')
        ]
      }
    ]
  }
]
