import { useEditor } from '../store'
import { useVoiceBank } from '../store/voiceBankStore'

/** 有明确频道时以它为准，否则识别工程名和所在目录。无关工程保持原默认。 */
export function isAfengProject(name: string, path: string | null): boolean {
  return /科普\s*旁白(?![a-z0-9])/i.test(name) || /(?:^|[\\/])科普\s*旁白(?:[\\/]|$)/i.test(path || '')
}

export function afengScope(channel?: unknown): boolean {
  if (typeof channel === 'string' && channel.trim()) return /^科普\s*旁白$/i.test(channel.trim())
  const { project, projectFilePath } = useEditor.getState()
  return isAfengProject(project.name, projectFilePath)
}

export function useVoiceProfile(): { afeng: boolean; defaultCode: string } {
  const afeng = useEditor((s) => isAfengProject(s.project.name, s.projectFilePath))
  const defaultCode = useVoiceBank((s) => afeng ? s.afengDefaultCode : s.defaultCode)
  return { afeng, defaultCode }
}
