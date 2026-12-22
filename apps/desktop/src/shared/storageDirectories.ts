/** 软件原有的目录选项和首次保存工程的根目录。未指定的选项始终沿用当前值。 */
export const DIRECTORY_LABELS = {
  exportDir: '导出目录',
  projectDir: '新工程保存目录',
  cacheRoot: '总缓存目录',
  assetRoot: '资产目录',
  freeMusicDir: '无版权音乐库',
  freeSfxDir: '无版权音效库'
} as const

export type DirectoryKey = keyof typeof DIRECTORY_LABELS
export const DIRECTORY_KEYS = Object.keys(DIRECTORY_LABELS) as DirectoryKey[]
export type DirectoryConfig = Partial<Record<DirectoryKey, string>>
