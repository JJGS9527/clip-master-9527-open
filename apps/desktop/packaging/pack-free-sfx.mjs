/**
 * 打无版权音效的完整音效包（安装包只带清单里的一部分，见 stage-free-sfx.mjs）。做法见 packaging/free-library.mjs 的 packFreeLibrary。
 *
 * 用法（在 apps/desktop 下）：node packaging/pack-free-sfx.mjs
 * 环境变量：
 * - KB_FREE_SFX_SRC：音效库目录，默认工程里的 素材\无版权音效；
 * - KB_FREE_SFX_PACK_OUT：音效包放哪个文件夹，默认 apps/desktop/release；
 * - KB_FREE_SFX_PACK_STAGE：暂存目录，默认 apps/desktop/out/free-sfx-full（要和音效库同盘，打完删掉）；
 * - KB_7ZA：7-Zip 命令行程序，找法同 pack-free-music.mjs。
 */
import { packFreeLibrary } from './free-library.mjs'

packFreeLibrary('sfx')
