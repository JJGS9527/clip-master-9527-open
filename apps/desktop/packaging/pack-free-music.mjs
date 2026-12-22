/**
 * 打无版权音乐的完整曲库包（安装包只带清单里的一部分，见 stage-free-music.mjs）。做法见 packaging/free-library.mjs 的 packFreeLibrary。
 *
 * 用法（在 apps/desktop 下）：node packaging/pack-free-music.mjs
 * 环境变量：
 * - KB_FREE_MUSIC_SRC：曲库目录，默认工程里的 素材\无版权音乐；
 * - KB_FREE_MUSIC_PACK_OUT：曲库包放哪个文件夹，默认 apps/desktop/release；
 * - KB_FREE_MUSIC_PACK_STAGE：暂存目录，默认 apps/desktop/out/free-music-full（要和曲库同盘，打完删掉）；
 * - KB_7ZA：7-Zip 命令行程序（7za.exe / 7z.exe）。不设就找 electron-builder 下载的那份、7zip-bin、
 *   %ProgramFiles%\7-Zip\7z.exe、PATH 里的 7z。
 */
import { packFreeLibrary } from './free-library.mjs'

packFreeLibrary('music')
