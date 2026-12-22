/**
 * 抖音官方组件的安装 + 扫码登录框（抖音助手的「账号」页、自动发布窗口的抖音扫码共用）。
 *
 * 扫码：auth login --begin 拿二维码 → 显示二维码、官方提示语和《CLI 使用说明》链接 →
 * 按官方给的 retry_after_seconds **串行**检查一次（主进程那边同一时间只查一次）→ 成功 / 过期就停。
 * 二维码只在这个窗口里显示，不外传。
 */
import { useEffect, useRef, useState, type ReactElement } from 'react'
import {
  DOUYIN_CLI_USAGE_URL,
  DOUYIN_LOGIN_NOTICE,
  DOUYIN_SCOPE_NOTICE,
  type DouyinCliState,
  type DouyinInstallProgress,
  type DouyinLoginStep
} from '../../../shared/douyinCli'
import './loginBox.css'

/** CLI 给的时间字符串 → 本地时间；解析不了就原样显示 */
const localTime = (text: string): string => {
  const t = Date.parse(text)
  return Number.isFinite(t) ? new Date(t).toLocaleString() : text
}

export function useDouyinCli(): DouyinCliState | null {
  const [state, setState] = useState<DouyinCliState | null>(null)
  useEffect(() => {
    void window.desktop.douyinCliState().then(setState)
    return window.desktop.onDouyinCliState(setState)
  }, [])
  return state
}

const SOURCE: Record<string, string> = { managed: '本软件从抖音官方下载的', official: '官方安装脚本装的', custom: '设置里指定的' }

export function LoginBox({ autoStart, compact }: { autoStart?: boolean; compact?: boolean }): ReactElement {
  const cli = useDouyinCli()
  const [progress, setProgress] = useState<DouyinInstallProgress | null>(null)
  const [step, setStep] = useState<DouyinLoginStep | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const started = useRef(false)

  useEffect(() => window.desktop.onDouyinCliProgress(setProgress), [])
  useEffect(
    () => () => {
      if (pollTimer.current) clearTimeout(pollTimer.current)
    },
    []
  )

  const expired = (s: DouyinLoginStep | null): boolean => Boolean(s?.expiresAt && Date.parse(s.expiresAt) > 0 && Date.parse(s.expiresAt) < Date.now())

  const poll = (s: DouyinLoginStep): void => {
    if (pollTimer.current) clearTimeout(pollTimer.current)
    pollTimer.current = setTimeout(
      () => {
        if (expired(s)) {
          setStep({ ...s, status: 'failed', message: '二维码过期了：点「重新出二维码」' })
          return
        }
        void window.desktop.douyinCliLoginComplete().then((next) => {
          if (next.status === 'pending') {
            const merged = { ...s, ...next, qrPath: next.qrPath ?? s.qrPath }
            setStep(merged)
            poll(merged)
          } else setStep(next.status === 'success' ? { status: 'success', message: '登录成功' } : next)
        })
      },
      Math.max(3, s.retryAfterSec ?? 3) * 1000
    )
  }

  const install = async (): Promise<boolean> => {
    setBusy(true)
    setNote('')
    try {
      const r = await window.desktop.douyinCliInstall()
      setNote(r.message)
      return r.ok
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const begin = async (force = false): Promise<void> => {
    if (!cli) return
    if (!cli.install.installed && !(await install())) return
    setBusy(true)
    setNote('')
    try {
      const s = await window.desktop.douyinCliLoginBegin(force)
      setStep(s)
      if (s.status === 'pending') poll(s)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (autoStart && cli && !started.current && cli.account.loggedIn !== true) {
      started.current = true
      void begin(false)
    }
    // begin 只在第一次拿到状态时自动跑一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, cli])

  if (!cli) return <p className="da-muted">正在读官方组件状态…</p>
  const { install: inst, account } = cli
  const showQr = step?.status === 'pending' && account.loggedIn !== true

  return (
    <div className="da-login">
      {!compact ? (
        <div className="da-card">
          <div className="da-row">
            <strong>抖音官方组件</strong>
            <span className="da-muted">
              {inst.installed
                ? `${inst.version ? `版本 ${inst.version}` : '已安装'}${inst.source ? ` · ${SOURCE[inst.source] ?? ''}` : ''}${inst.updateAvailable ? ` · 有新版 ${inst.latest}` : ''}`
                : '还没装'}
            </span>
          </div>
          {inst.message ? <div className="da-muted">{inst.message}</div> : null}
          {progress && progress.stage !== 'done' && progress.stage !== 'error' ? (
            <>
              <div className="da-muted">{progress.message}</div>
              {progress.total ? (
                <div className="da-progress">
                  <div style={{ width: `${Math.min(100, ((progress.received ?? 0) / progress.total) * 100)}%` }} />
                </div>
              ) : null}
            </>
          ) : null}
          <div className="da-row" style={{ marginTop: 6 }}>
            {!inst.installed || inst.updateAvailable ? (
              <button type="button" className="da-btn da-btn--primary" disabled={busy || inst.installing} onClick={() => void install()}>
                {inst.installed ? `更新到 ${inst.latest}` : '从抖音官方下载安装（约 20 MB）'}
              </button>
            ) : (
              <button type="button" className="da-btn" disabled={busy} onClick={() => void window.desktop.douyinCliCheckUpdate()}>
                检查新版本
              </button>
            )}
            <button type="button" className="da-btn" disabled={busy} title="已经用官方安装脚本装过、或者放在别处的 douyin-open-cli.exe" onClick={() => void window.desktop.douyinCliPickExe()}>
              指定已有的…
            </button>
            {inst.source === 'custom' ? (
              <button type="button" className="da-btn" onClick={() => void window.desktop.douyinCliClearExe()}>
                不用指定的
              </button>
            ) : null}
          </div>
          <div className="da-muted" style={{ marginTop: 4 }}>
            只从抖音官方渠道下载（版本号问 open.douyin.com，安装包从官方 CDN 下，校验 SHA-256）。Windows 版官方组件不会自己升级，有新版时这里提示。
          </div>
        </div>
      ) : null}

      <div className="da-card">
        <div className="da-row">
          <strong>抖音账号</strong>
          {account.loggedIn === true ? (
            <>
              {account.avatar ? <img src={account.avatar} alt="" referrerPolicy="no-referrer" onError={(event) => (event.currentTarget.style.display = 'none')} style={{ width: 28, height: 28, borderRadius: '50%' }} /> : null}
              <span>{account.nickname ?? '已登录（没取到昵称）'}</span>
              {account.expiresAt ? <span className="da-muted">票据到 {localTime(account.expiresAt)}（过期后会自动续期，续不上再扫码）</span> : null}
            </>
          ) : (
            <span className="da-muted">{account.reason ?? '没登录'}</span>
          )}
        </div>
        {account.missingScopes?.length ? <div className="da-warn">这次登录缺少本软件要用的权限：{account.missingScopes.join('、')}。点「重新扫码」</div> : null}
        <div className="da-row" style={{ marginTop: 6 }}>
          {account.loggedIn === true ? (
            <>
              <button type="button" className="da-btn" disabled={busy} onClick={() => void window.desktop.douyinCliRefresh()}>
                刷新
              </button>
              <button type="button" className="da-btn" disabled={busy} onClick={() => void begin(true)}>
                重新扫码
              </button>
              <button type="button" className="da-btn da-btn--danger" disabled={busy} onClick={() => void window.desktop.douyinCliLogout().then((r) => setNote(r.message))}>
                退出登录
              </button>
            </>
          ) : (
            <button type="button" className="da-btn da-btn--primary" disabled={busy || inst.installing} onClick={() => void begin(step?.status === 'failed')}>
              {inst.installed ? (step?.status === 'failed' ? '重新出二维码' : '扫码登录') : '安装并扫码登录'}
            </button>
          )}
        </div>
        {showQr ? (
          <div className="da-qr">
            {step.qrPath ? <img src={window.desktop.toMediaUrl(step.qrPath)} alt="抖音登录二维码" /> : null}
            <div>
              <p style={{ margin: '0 0 6px' }}>
                {DOUYIN_LOGIN_NOTICE.split('CLI 使用说明')[0]}
                <a
                  href={DOUYIN_CLI_USAGE_URL}
                  onClick={(event) => {
                    event.preventDefault()
                    void window.desktop.openExternal(DOUYIN_CLI_USAGE_URL)
                  }}
                >
                  《CLI 使用说明》
                </a>
                {DOUYIN_LOGIN_NOTICE.split('CLI 使用说明')[1] ?? ''}
              </p>
              {!step.qrPath && step.verificationUrl ? (
                <p>
                  二维码图片没能显示，打开这个链接授权：
                  <a
                    href={step.verificationUrl}
                    onClick={(event) => {
                      event.preventDefault()
                      void window.desktop.openExternal(step.verificationUrl as string)
                    }}
                  >
                    {step.verificationUrl}
                  </a>
                </p>
              ) : null}
              {step.expiresAt ? <p className="da-muted">二维码到 {localTime(step.expiresAt)} 过期；扫好后会自动核对</p> : null}
              <button type="button" className="da-btn" onClick={() => void window.desktop.douyinCliLoginComplete().then((next) => setStep(next.status === 'pending' ? { ...step, ...next, qrPath: next.qrPath ?? step.qrPath } : next))}>
                我已扫码确认
              </button>
            </div>
          </div>
        ) : null}
        {step && step.status !== 'pending' && account.loggedIn !== true ? <div className="da-muted">{step.message}</div> : null}
        {note ? <div className="da-muted">{note}</div> : null}
        <div className="da-muted" style={{ marginTop: 6 }}>
          {DOUYIN_SCOPE_NOTICE} 登录凭据由官方组件存在这台电脑的系统里（自动发布和抖音助手共用），本软件不读、不记 token。
        </div>
      </div>
    </div>
  )
}
