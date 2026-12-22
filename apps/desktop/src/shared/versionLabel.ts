export function formatVersionLabel(buildDate: string, appVersion: string): string {
  const v = appVersion.trim()
  return buildDate ? `${buildDate}-${v}` : v
}
declare const __KB_BUILD_DATE__: string
declare const __KB_APP_VERSION__: string

/** 同一构建中的界面、诊断报告和构建清单共用完整版本号。 */
export const OPEN_APP_VERSION = formatVersionLabel(
  typeof __KB_BUILD_DATE__ === 'string' ? __KB_BUILD_DATE__ : '',
  typeof __KB_APP_VERSION__ === 'string' ? __KB_APP_VERSION__ : 'dev'
)
