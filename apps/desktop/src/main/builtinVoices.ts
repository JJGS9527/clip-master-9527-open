import { existsSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { app } from 'electron'
import type { BuiltinVoice } from '../shared/voiceBank'
import { mainError, mainLog } from './fileLog'
import { registerMediaRoot } from './paths'

export function voicesResourceDir(): string | null {
  const parts = ['mg', 'voices']
  const dirs = [
    join(app.getAppPath(), 'resources', ...parts),
    join(__dirname, '..', '..', 'resources', ...parts),
    join(process.resourcesPath ?? '', ...parts)
  ]
  return dirs.find((dir) => existsSync(join(dir, 'catalog.json'))) ?? null
}

export function listBuiltinVoices(): BuiltinVoice[] {
  const dir = voicesResourceDir()
  if (!dir) {
    mainLog('voiceBank', 'warn', '找不到随包音色清单 resources/mg/voices/catalog.json')
    return []
  }
  try {
    const json = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')) as {
      voices?: Array<{ id?: string; name?: string; file?: string; voice?: string; text?: string; model?: string; tags?: string[]; detail?: string }>
    }
    registerMediaRoot(dir)
    const out: BuiltinVoice[] = []
    for (const item of json.voices ?? []) {
      if (!item.id || !item.file || !item.name) continue
      const path = join(dir, item.file)
      if (!existsSync(path)) {
        mainLog('voiceBank', 'warn', '随包音色的音频文件不见了', { id: item.id, path })
        continue
      }
      out.push({
        id: item.id,
        name: item.name,
        path,
        text: item.text ?? '',
        ...(item.voice ? { voice: item.voice } : {}),
        model: item.model || 'voxcpm2',
        tags: item.tags ?? [],
        detail: item.detail ?? ''
      })
    }
    return out
  } catch (error) {
    mainError('voiceBank', '随包音色清单读不了', error, { dir })
    return []
  }
}

/** 在参考音频转码前对照音色页的清单。外部同名录音不属于内置音色。 */
export function builtinVoiceId(referencePath: string): string | undefined {
  return listBuiltinVoices().find((voice) => !voice.voice && relative(voice.path, referencePath) === '')?.id
}
