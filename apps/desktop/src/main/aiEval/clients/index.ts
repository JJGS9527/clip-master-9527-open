/**
 * AI 客户端驱动的登记表（这一系列的说明见 ./types.ts、shared/aiClients.ts）。
 * 现在只有豆包电脑版；以后接 Trae、Cherry Studio … 时在这里加一行，并把 shared/aiClients.ts 里那一项改成 ready:true。
 */
import { aiClientInfo } from '../../../shared/aiClients'
import { doubaoDriver } from './doubao'
import type { AiClientDriver } from './types'

const DRIVERS: Record<string, AiClientDriver> = { [doubaoDriver.id]: doubaoDriver }

export function clientDriver(id: string | undefined): AiClientDriver | string {
  const key = id || 'doubao-desktop'
  const driver = DRIVERS[key]
  if (driver) return driver
  const info = aiClientInfo(key)
  return info ? `「${info.label}」还没接（${info.note}），现在只能用豆包电脑版` : `不认识的客户端「${key}」`
}
