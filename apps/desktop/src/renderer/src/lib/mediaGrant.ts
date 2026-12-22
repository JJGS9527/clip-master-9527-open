/**
 * 放行用户拖进来的媒体文件给 kb-media 协议读。
 *
 * kb-media 只肯读白名单目录里的文件（见 main/paths.ts 的说明：否则注入的内容能读走本机任意文件）。
 * 导入素材、打开工程时会自动登记目录；但**对话框附图、封面拖图**这类不经过导入的入口，
 * 文件所在目录多半不在名单里，直接加载会被拒（界面上表现为「文件可能已移动或损坏」）。
 *
 * 主进程只放行文件本身（不放行目录）、只认图片 / 视频 / 音频。文件选择框挑的已经自动放行了，
 * 这里给拖放用。AI 工具传来的路径**不走这里** —— 只有用户亲手给的文件才放行。
 */

const granted = new Set<string>()

export async function grantMedia(paths: string[]): Promise<void> {
  const fresh = paths.filter((path) => path && !granted.has(path))
  if (!fresh.length) return
  try {
    await window.desktop.grantMediaFiles(fresh)
    for (const path of fresh) granted.add(path)
  } catch {
    // 放行失败就让后面的加载自己报「读不出来」，不在这里吞掉错误含义
  }
}
