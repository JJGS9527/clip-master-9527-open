/**
 * 打包前挑出安装包要带的无版权音效（packaging/free-sfx-bundled.json 清单里的，清单由 pick-free-sfx.mjs 生成），
 * 暂存到 out/free-sfx，electron-builder 再带进 resources\素材\无版权音效。做法和为什么只带一部分见 packaging/free-library.mjs。
 *
 * 环境变量：
 * - KB_FREE_SFX_SRC：音效库目录，默认工程里的 素材\无版权音效；
 * - KB_FREE_SFX_LIST：随包清单，默认 packaging/free-sfx-bundled.json；
 * - KB_FREE_SFX_BUDGET_MB：随包音效总大小上限（MB），默认 120，超了打包失败（安装包要留在 2 GB 以内）。
 */
import { stageFreeLibrary } from './free-library.mjs'

stageFreeLibrary('sfx')
