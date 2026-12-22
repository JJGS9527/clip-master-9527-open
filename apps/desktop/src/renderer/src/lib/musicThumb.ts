import { uiFail } from './uiLog'

/**
 * 音乐列表用的 16:9 封面池。
 *
 * 图来自「多轨视频效果」的素材目录（主进程 effectImagePool 扫的），
 * 生成一首歌就从里面随机挑一张。和效果面板那 8 张固定预览不是同一份数据 ——
 * 那份要稳定，这份要够杂。
 *
 * 整个会话只扫一次：目录里几十张图，重复扫没意义。
 */
let poolPromise: Promise<string[]> | null = null

function loadPool(): Promise<string[]> {
  if (!poolPromise) {
    poolPromise = window.desktop.effectImagePool().catch((error: unknown) => {
      uiFail('music', '取 16:9 封面素材失败', error)
      return [] as string[]
    })
  }
  return poolPromise
}

/**
 * 随机取一张封面，返回**本地路径**（渲染时再转 kb-media url）。
 *
 * `avoid` 是上一次用过的那张：池子里有别的图时不会连着给同一张，
 * 否则连生成三首会得到三张一样的封面，看着像没生效。
 * 池子是空的（素材目录不存在）就返回空串，调用方自己决定显示什么。
 */
export async function randomMusicThumb(avoid?: string): Promise<string> {
  const pool = await loadPool()
  if (!pool.length) return ''
  const candidates = avoid ? pool.filter((item) => item !== avoid) : pool
  const list = candidates.length ? candidates : pool
  return list[Math.floor(Math.random() * list.length)]
}

/** 封面路径 → 可直接塞进 <img src> 的地址。空路径返回空串，让调用方走占位分支 */
export function musicThumbUrl(path: string): string {
  return path ? window.desktop.toMediaUrl(path) : ''
}
