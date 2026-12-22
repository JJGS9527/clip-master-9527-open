/** 一个音色库的许可（下载目录里的音色库带这个；用户自己导入的没有 = 许可未知） */
export type SoundFontLicense = {
    /** 许可标识：MIT / GeneralUser-GS-2.0 / builtin … */
    id: string
    /** 给人看的名字 */
    name: string
    /** 用它做出的音乐能不能商用 */
    commercial: boolean
    /** 一两句话：能做什么、要注意什么 */
    summary: string
    author?: string
    /** 许可原文的地址 */
    url?: string
    /**
     * 要求署名的许可（CC BY 等）：用它做出的作品发布时要写上的那句话（视频简介 / 片尾）。
     * 没有 = 不用署名（MIT、CC0、自研）。
     */
    attribution?: string
}

/** 资产目录「音色库」里的一个 SoundFont 文件 */
export type SoundFontFile = {
    path: string
    name: string
    size: number
    mtime: number
    ext: 'sf2' | 'sf3'
    /** 从下载目录下的：许可信息（旁边的 .license.json） */
    license?: SoundFontLicense
    catalogId?: string
    /**
     * 单件乐器的音色库（只有一个预设、放在 0:0）实际是哪个 GM 音色：加载后把那个预设挪到这个 program 上，
     * 乐器族、按描述找音色、导出 MIDI 的音色号才对得上（FreePats 的单件乐器都放在 0:0）。
     */
    gmProgram?: number
}

export type SoundFontImportResult = { ok: boolean; items: SoundFontFile[]; message: string }
