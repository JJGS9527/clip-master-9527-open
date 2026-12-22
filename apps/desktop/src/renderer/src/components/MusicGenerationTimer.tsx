import { useEffect, useState } from 'react'
import { formatClock } from '../lib/musicLyrics'
import { useMusic } from '../store/musicStore'

/** 本地与云端都不返回实时百分比。用请求的起始时间计时，跨页面保留并包含排队时间。 */
export function MusicGenerationTimer({ sfx = false }: { sfx?: boolean }) {
  const since = useMusic((s) => sfx ? s.sfxStartedAt : s.musicStartedAt)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return <span title="已用时间，含排队与加载。可切换到其他页面等待">生成中… {formatClock(Math.max(0, now - since) / 1000)}</span>
}
