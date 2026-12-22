/**
 * 无版权音乐、无版权音效共用的「装没装完整库」数据形状（main/freeLibrary.ts 找库，两页的清单都带这几项）。
 *
 * 安装包只带一部分（packaging/free-library.mjs 按清单挑，随包的 catalog.json 带 `subset`），
 * 完整的另有曲库包 / 音效包：解压后在「完整曲库…」/「完整音效库…」里选文件夹，或者解压到默认位置，软件优先读完整的。
 */

/** 读到的只是安装包随带的部分时（随包 catalog.json 的 subset）：带了几个，完整的几个、多大 */
export type FreeLibrarySubset = { included: number; total: number; totalBytes?: number }

/** 清单里关于完整库的几项 */
export type FreeLibraryWhere = {
  /** 读的是安装包随带的部分（完整库还没装）时才有 */
  subset?: FreeLibrarySubset
  /** 完整库包的默认解压位置：解压到这里得到 `<这里>\素材\<目录>`，软件自己会找到（安装版 = %LOCALAPPDATA%\ClipMaster9527） */
  unpackDir?: string
  /** 用户在「完整曲库…」/「完整音效库…」里选的文件夹（没选过不写） */
  customDir?: string
}

/** 选文件夹 / 改回默认的结果 */
export type FreeLibraryDirResult = { ok: boolean; canceled?: boolean; message: string; dir?: string }
