/** 老版本保存的账号和发布权限不自动继承。用户在新版本主动选择后才恢复这两个开关。 */
export function readExperimentalFlags(saved: Record<string, unknown> | null): Record<string, boolean> {
  if (!saved || typeof saved !== 'object') return {}
  const data = { ...saved }
  if ('blockLive' in data && !('aiLive' in data)) data.aiLive = data.blockLive
  delete data.blockLive
  if (data.manualUploadVersion !== 1) {
    delete data.accountDesk
    delete data.autoPublish
  }
  delete data.manualUploadVersion
  return Object.fromEntries(Object.entries(data).filter((row): row is [string, boolean] => typeof row[1] === 'boolean'))
}
