/**
 * 打包前挑出安装包要带的无版权音乐（packaging/free-music-bundled.json 清单里的曲子），暂存到 out/free-music，
 * electron-builder 再带进 resources\素材\无版权音乐。做法和为什么只带一部分见 packaging/free-library.mjs。
 *
 * 环境变量：
 * - KB_FREE_MUSIC_SRC：曲库目录，默认工程里的 素材\无版权音乐；
 * - KB_FREE_MUSIC_LIST：随包清单，默认 packaging/free-music-bundled.json；
 * - KB_FREE_MUSIC_BUDGET_MB：随包曲子总大小上限（MB），默认 900，超了打包失败（安装包要留在 2 GB 以内）。
 */
import { stageFreeLibrary } from './free-library.mjs'

stageFreeLibrary('music')
