/**
 * 脚本插件的全局对象 `kb`。在插件的 TS 文件开头写：
 *   /// <reference types="@kb/plugin-sdk/kb" />
 * 或者在 tsconfig 的 compilerOptions.types 里加上 "@kb/plugin-sdk/kb"。
 */
import type { KbApi } from './src/api'

declare global {
  const kb: KbApi
}

export {}
