import { useMemo, type ReactElement } from 'react'
import { draftVoiceWindows, looksLikeVoiceWindows, planVoice, TIMED_EXAMPLE, type VoiceTiming } from '../../../shared/voiceTiming'

type Props = {
  timed: boolean
  busy: boolean
  plain: string
  script: string
  report?: VoiceTiming
  error?: string
  onMode: (timed: boolean) => void
  onText: (text: string) => void
}

export function TtsScriptEditor({ timed, busy, plain, script, report, error, onMode, onText }: Props): ReactElement {
  const result = useMemo(() => timed && script.trim() ? planVoice(script) : null, [timed, script])
  const plan = result?.ok ? result.plan : null
  const spoken = plan?.rows.filter((row) => row.text).length
  const hasTimes = looksLikeVoiceWindows(plain)
  return (
    <div className="tts-script">
      <div className="sub-topbar">
        <label><input type="checkbox" checked={timed} disabled={busy} onChange={(e) => onMode(e.target.checked)} /> 按时间配音</label>
        {timed && !script.trim() && <>
          {plain.trim() && <button type="button" className="sub-mini" onClick={() => onText(hasTimes ? plain : draftVoiceWindows(plain))}>{hasTimes ? '复制已有时间稿' : '用普通稿估时'}</button>}
          <button type="button" className="sub-mini" onClick={() => onText(TIMED_EXAMPLE)}>试用听球示例</button>
        </>}
      </div>
      {timed && <p className="asset-note">
        每行写 [开始秒-结束秒] 台词，从本条音频的零秒算起。只写时间或跳过一段时间，配音轨就留白。
        [14-17 +2] 只把这句升两个半音。普通稿单独保留。
      </p>}
      <textarea
        className="tts-editor"
        aria-label={timed ? '按时间配音稿' : '普通配音稿'}
        placeholder={timed ? TIMED_EXAMPLE : '在这里写要念的台词，去「音色」页试听并合成。短片需要给动作或音效留时间时，勾选「按时间配音」。'}
        value={timed ? script : plain}
        readOnly={busy}
        onChange={(event) => onText(event.target.value)}
      />
      <div aria-live="polite">
        {plan && <>
          <p className="asset-note">共 {plan.durationMs / 1000} 秒 · {spoken} 段台词 · 预留 {plan.quietMs / 1000} 秒无旁白。云端逐段请求，可能逐段计费。</p>
          {plan.tips.slice(0, 3).map((tip) => <p className="asset-note" key={tip}>{tip}</p>)}
        </>}
        {timed && (error || (result && !result.ok)) && <p className="tts-warn">{error || (result && !result.ok && result.message)}</p>}
        {!timed && (hasTimes
          ? <p className="tts-warn">识别到时间标记。勾选「按时间配音」后，可在空白稿中复制已有时间稿。</p>
          : <p className="asset-note">共 {plain.trim().length} 字。连续旁白用标点安排气口，整段交给同一个音色。</p>)}
      </div>
      {timed && report && <details open className="asset-note">
        <summary>上次合成的实测时间 · {report.durationMs / 1000} 秒</summary>
        {report.takes.map((take) => <div key={take.line}>
          第 {take.line} 行　{take.speechStartMs / 1000}–{take.speechEndMs / 1000} 秒
          {take.tempo > 1 && '　加速至 ' + take.tempo.toFixed(2) + ' 倍'}
          {!!take.pitch && '　' + (take.pitch > 0 ? '+' : '') + take.pitch + ' 半音'}
        </div>)}
      </details>}
      <details className="asset-note">
        <summary>短片配音怎么写、怎么听</summary>
        <p>开场只问一个问题。把「今天我们来测试一下听觉」改成「听声音，哪颗球最重？」。数字写成要念的读法，动作说明别放进台词。</p>
        <p>先在画面上找落地、转身、揭晓的时刻。观众要自己数、听、猜时让旁白停下。揭晓只解释变化，最后留一拍给角色反应。</p>
        <p>用同一个音色试听开场和结尾。普通话先按每秒四到五个字估时。超时先删套话，再调时间，避免吞掉句尾。</p>
        <p>先单听旁白，核对读音、漏字和气口。再开拟音与音乐，用手机小音量听一遍，确保第一句和揭晓都清楚。</p>
      </details>
    </div>
  )
}
