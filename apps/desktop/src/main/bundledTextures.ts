/**
 * 随包实拍纹理（resources/mg/textures，ambientCG CC0，来源见同目录 NOTICE.md）在主进程这一侧：
 * 找目录、登记进 kb-media 白名单、告诉渲染进程目录在哪。
 *
 * 卡片式口播（fx-split-talk-card）的纹理底直接读这个目录里的图：效果参数 texDir 记目录，
 * 预览引擎当静帧解码（导出的准备遍会等它解完）。
 * 不复制进工程：纹理是程序自带的只读资源，跟着安装包走；装到别的盘 / 换了机器，重做一次就对上，
 * 读不到时效果退回程序纸纹，不会黑。
 *
 * kb-mg:// 不能用：那个协议只在 MG 场景的渲染进程里有，编辑器的预览 / 导出读不到。
 */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import { mainLog } from './fileLog'
import { registerMediaRoot } from './paths'

/** 认目录用的文件（纸纹是卡片式口播的默认纹理） */
const PROBE = 'paper.jpg'

let found: string | null | undefined

/** 纹理目录：打包后在 resources/mg（extraResources 从 out/mg 拷过去），开发态在 apps/desktop/resources/mg */
export function bundledTexturesDir(): string | null {
  if (found !== undefined) return found
  const parts = ['mg', 'textures']
  const packaged = join(process.resourcesPath ?? '', ...parts)
  const dev = [join(app.getAppPath(), 'resources', ...parts), join(__dirname, '..', '..', 'resources', ...parts)]
  const candidates = app.isPackaged ? [packaged, ...dev] : [...dev, packaged]
  found = null
  for (const dir of candidates) {
    try {
      if (dir && existsSync(join(dir, PROBE))) {
        found = dir
        break
      }
    } catch {
      // 下一个候选
    }
  }
  return found
}

let planetsFound: string | null | undefined

/**
 * 天体贴图目录（resources/mg/assets/planets，Solar System Scope CC BY 4.0，见同目录 README.txt）：
 * 效果窗口「三维动效」的三维天体、3D 合成的内置天体模型都直接读这里的图（MG 场景走 kb-mg://lib/mg/assets/planets/）
 */
export function planetTexturesDir(): string | null {
  if (planetsFound !== undefined) return planetsFound
  const parts = ['mg', 'assets', 'planets']
  const packaged = join(process.resourcesPath ?? '', ...parts)
  const dev = [join(app.getAppPath(), 'resources', ...parts), join(__dirname, '..', '..', 'resources', ...parts)]
  planetsFound = null
  for (const dir of app.isPackaged ? [packaged, ...dev] : [...dev, packaged]) {
    try {
      if (dir && existsSync(join(dir, 'earth.jpg'))) {
        planetsFound = dir
        break
      }
    } catch {
      // 下一个候选
    }
  }
  return planetsFound
}

/** 内置骨骼角色只登记随包目录，工程保存逻辑标识，换盘后重新定位。 */
function bundledXiaoju(): string | null {
  const parts = ['mg', 'assets', 'characters']
  const packaged = join(process.resourcesPath ?? '', ...parts)
  const dev = [join(app.getAppPath(), 'resources', ...parts), join(__dirname, '..', '..', 'resources', ...parts)]
  for (const dir of app.isPackaged ? [packaged, ...dev] : [...dev, packaged]) {
    const file = join(dir, 'xiaoju.glb')
    if (existsSync(file)) {
      registerMediaRoot(dir)
      return file
    }
  }
  return null
}

/** 启动时登记：工程里存着的 texDir 在第一帧预览前就得读得到（和效果素材图目录一个道理） */
export function registerBundledTextures(): void {
  const planets = planetTexturesDir()
  if (planets) registerMediaRoot(planets)
  else mainLog('textures', 'warn', '找不到天体贴图目录（resources/mg/assets/planets），三维天体效果会画成纯色球')
  const dir = bundledTexturesDir()
  if (dir) {
    registerMediaRoot(dir)
    mainLog('textures', 'info', '随包纹理目录已进 kb-media 白名单', { 目录: dir })
    return
  }
  mainLog('textures', 'warn', '找不到随包纹理目录（resources/mg/textures），卡片式口播的实拍纹理会退回程序纸纹', {
    找过: [join(process.resourcesPath ?? '', 'mg', 'textures'), join(app.getAppPath(), 'resources', 'mg', 'textures')]
  })
}

/** 渲染进程问：目录（没有 = null）+ 里面的图片文件名 */
export function bundledTextures(): { dir: string | null; files: string[]; planets: string | null; xiaoju: string | null } {
  const xiaoju = bundledXiaoju()
  const planets = planetTexturesDir()
  if (planets) registerMediaRoot(planets)
  const dir = bundledTexturesDir()
  if (!dir) return { dir: null, files: [], planets, xiaoju }
  registerMediaRoot(dir)
  let files: string[] = []
  try {
    files = readdirSync(dir).filter((name) => /\.(jpe?g|png|webp)$/i.test(name))
  } catch {
    files = []
  }
  return { dir, files, planets, xiaoju }
}
