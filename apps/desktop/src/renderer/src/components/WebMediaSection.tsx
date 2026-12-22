import { useEffect, useState } from 'react'
import type { WebMediaSettings, WebMediaStatus } from '../../../shared/webMedia'
import { desktopCall, uiAction, uiFail } from '../lib/uiLog'

type Form = Pick<WebMediaSettings, 'proxy' | 'ytDlpPath' | 'pexelsKey' | 'pixabayKey' | 'ytDlpCookies'>

const EMPTY: Form = { proxy: '', ytDlpPath: '', pexelsKey: '', pixabayKey: '', ytDlpCookies: '' }

const pick = (value: WebMediaSettings): Form => ({
  proxy: value.proxy,
  ytDlpPath: value.ytDlpPath,
  pexelsKey: value.pexelsKey,
  pixabayKey: value.pixabayKey,
  ytDlpCookies: value.ytDlpCookies ?? ''
})

const COOKIE_TEXT: Record<string, string> = { file: 'cookies 文件', missing: 'cookies 文件不存在' }

/**
 * 设置 → AI 剪辑 → 联网素材：代理、yt-dlp、图库 API key。
 *
 * 这些设置存在主进程（userData/web-media-settings.json，key 用系统钥匙串加密），不在 useSettings 里：
 * 网络请求全在主进程发，渲染进程只负责改。
 */
export function WebMediaSection() {
  const [status, setStatus] = useState<WebMediaStatus | null>(null)
  const [saved, setSaved] = useState<Form>(EMPTY)
  const [form, setForm] = useState<Form>(EMPTY)
  const [busy, setBusy] = useState('')

  const refreshStatus = (): void => {
    void desktopCall('settings', 'webMediaStatus', () => window.desktop.webMediaStatus())
      .then(setStatus)
      .catch((error: unknown) => setBusy(uiFail('settings', '读取联网素材状态失败', error)))
  }

  useEffect(() => {
    let alive = true
    void desktopCall('settings', 'webMediaGetSettings', () => window.desktop.webMediaGetSettings(), {
      // 结果里有 key，日志只记有没有
      summarize: (value) => ({ pexels: Boolean(value.pexelsKey), pixabay: Boolean(value.pixabayKey), proxy: Boolean(value.proxy) })
    })
      .then((value) => {
        if (!alive) return
        const next = pick(value)
        setSaved(next)
        setForm(next)
      })
      .catch((error: unknown) => {
        if (alive) setBusy(uiFail('settings', '读取联网素材设置失败', error))
      })
    refreshStatus()
    return () => {
      alive = false
    }
  }, [])

  const dirty = (Object.keys(form) as Array<keyof Form>).filter((key) => form[key].trim() !== saved[key])
  const proxyBad = Boolean(form.proxy.trim()) && !/^(https?|socks5?):\/\/\S+$/i.test(form.proxy.trim())

  const save = (): void => {
    if (!dirty.length || proxyBad) return
    const patch: Partial<WebMediaSettings> = {}
    for (const key of dirty) patch[key] = form[key].trim()
    uiAction('settings', '保存联网素材设置', { fields: dirty })
    setBusy('正在保存…')
    void desktopCall('settings', 'webMediaSetSettings', () => window.desktop.webMediaSetSettings(patch), { summarize: () => ({ fields: dirty }) })
      .then((value) => {
        const next = pick(value)
        setSaved(next)
        setForm(next)
        setBusy('已保存')
        refreshStatus()
      })
      .catch((error: unknown) => setBusy(uiFail('settings', '保存联网素材设置失败', error)))
  }

  const install = (): void => {
    uiAction('settings', '安装 yt-dlp')
    setBusy('正在从 GitHub 下载 yt-dlp（十几 MB）…')
    void desktopCall('settings', 'webMediaInstallYtDlp', () => window.desktop.webMediaInstallYtDlp(), { slowMs: 300_000 })
      .then((out) => {
        setBusy(out.message)
        refreshStatus()
      })
      .catch((error: unknown) => setBusy(uiFail('settings', '安装 yt-dlp 失败', error)))
  }

  const field = (key: keyof Form, label: string, placeholder: string, secret = false) => (
    <label className="music-dialog__field">
      <span>{label}</span>
      <input
        type={secret ? 'password' : 'text'}
        value={form[key]}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => setForm({ ...form, [key]: event.target.value })}
      />
    </label>
  )

  return (
    <>
      <h4 className="settings-subtitle">联网素材</h4>
      <p className="hint">
        AI 讲到新闻、产品、人物时会联网找图片 / 新闻截图 / 视频片段配上去（search_web_media → fetch_web_media）。
        必应图片、Openverse、维基共享资源、Internet Archive、必应 / 谷歌新闻不用配置；Pexels / Pixabay 要填免费 API key；B 站下载要装 yt-dlp。
      </p>
      <p className="hint">
        YouTube（视频的主要来源）：用你电脑上已经登录的 Chrome —— AI 会开一个 Chrome 窗口，用鼠标键盘搜索，挑中的段落全屏播放并录屏（不带声音）。
        搜索约 10 秒、每段录屏约 20 秒，这期间请别动鼠标键盘；你开着的 YouTube 字幕录前会关掉、录完恢复。当前网络连不上 YouTube 时自动改用 B 站。
      </p>
      <p className="hint">
        状态：
        {status
          ? [
            status.youtubeReachable ? (status.chrome ? 'YouTube 可用（Chrome 录屏）' : 'YouTube 连得上但没找到 Chrome') : 'YouTube 连不上（改用 B 站）',
            status.ytDlp.found ? `yt-dlp ${status.ytDlp.version ?? ''}`.trim() : 'yt-dlp 未安装',
            status.proxy ? `代理 ${status.proxy}` : '直连（没检测到代理）',
            `Pexels ${status.keys.pexels ? '已填' : '未填'}`,
            `Pixabay ${status.keys.pixabay ? '已填' : '未填'}`,
            status.cookies ? `登录 cookies：${COOKIE_TEXT[status.cookies] ?? status.cookies}` : '未配登录 cookies'
          ].join(' · ')
          : '读取中…'}
      </p>
      {status?.youtubeBlocked ? <p className="hint hint--warn">{status.youtubeBlocked}</p> : null}
      <div className="story-grid">
        {field('proxy', '代理（留空跟随系统）', 'http://127.0.0.1:7890')}
        {field('ytDlpPath', 'yt-dlp 路径（留空自动找）', 'C:\\tools\\yt-dlp.exe')}
        {field('pexelsKey', 'Pexels API key', 'pexels.com/api 免费申请', true)}
        {field('pixabayKey', 'Pixabay API key', 'pixabay.com/api/docs 免费申请', true)}
        {field('ytDlpCookies', '视频下载登录 cookies（可选）', 'firefox / edge / chrome，或 cookies.txt 路径')}
      </div>
      {proxyBad ? <p className="hint hint--warn">代理要写成 http://127.0.0.1:7890 或 socks5://127.0.0.1:7890 这样。</p> : null}
      <p className="hint">
        登录 cookies：YouTube 把代理出口 IP 判成机器人（Sign in to confirm you’re not a bot）时才需要。填浏览器名就从那个浏览器读取已登录的
        cookies（Firefox 最稳；Chrome / Edge 新版加密读不了时用 cookies.txt），只在下载视频时交给 yt-dlp、只发给对应网站。
        这等于把浏览器的登录状态借给下载工具，用不到就留空；AI 改不了这一项。
      </p>
      <div className="error-boundary__actions">
        <button type="button" className="btn" disabled={!dirty.length || proxyBad} onClick={save}>
          保存
        </button>
        <button type="button" className="btn" disabled={Boolean(status?.ytDlp.found) || busy.startsWith('正在')} onClick={install}>
          {status?.ytDlp.found ? 'yt-dlp 已安装' : '安装 yt-dlp'}
        </button>
        <button type="button" className="btn" onClick={refreshStatus}>
          刷新状态
        </button>
        {busy ? <span className="error-boundary__hint">{busy}</span> : null}
      </div>
      <p className="hint">
        版权：网页图、新闻、YouTube、B 站、X 上的内容版权归原作者，只适合评论 / 报道性质的短引用并标明来源（AI 会自动加来源）；
        商用或当封面请用 Pexels / Pixabay / CC0 素材。下载的文件旁边有 .source.json 记着出处和授权。
      </p>
    </>
  )
}
