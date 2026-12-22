import { reportReactError } from '@kb/preview-engine'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { copyDiagnostics, uiAction } from '../lib/uiLog'

type Props = {
  children: ReactNode
  /** 出错时显示的区域名，方便用户描述「哪一块炸了」。 */
  label?: string
}

type State = {
  error: Error | null
  stack: string
  /** 复制结果提示：剪贴板可能被拒（无权限/无焦点），不给反馈用户会以为没复制上。 */
  copied: '' | 'ok' | 'console'
}

/**
 * React 渲染异常兜底。装之前，任何组件抛异常都会让整棵树卸载 ——
 * 用户看到的是纯白窗口，日志里一个字都没有。
 * 这里把异常连组件栈一起写进日志，并在原位显示可复制的错误信息。
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, stack: '', copied: '' }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.setState({ stack: info.componentStack ?? '' })
    reportReactError(error, info.componentStack ?? undefined)
  }

  private copy = async (): Promise<void> => {
    const { error, stack } = this.state
    // 走统一的诊断出口：除了这次的错误，还会带上主进程诊断、preload 调用统计、
    // 错误表、耗时排行、计数器和最近日志 —— 报障时一次就够。
    const ok = await copyDiagnostics(200, [
      '==== 界面崩溃报告 ====',
      `区域：${this.props.label ?? '未命名'}`,
      `错误：${error?.name}: ${error?.message}`,
      '',
      '--- 错误堆栈 ---',
      error?.stack ?? '(无)',
      '',
      '--- 组件栈 ---',
      stack || '(无)'
    ])
    this.setState({ copied: ok ? 'ok' : 'console' })
  }

  private reset = (): void => {
    uiAction('errorBoundary', '重试渲染', {
      区域: this.props.label ?? '未命名',
      错误: this.state.error?.message
    })
    this.setState({ error: null, stack: '', copied: '' })
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="error-boundary" role="alert">
        <div className="error-boundary__title">
          {this.props.label ? `${this.props.label} 出错了` : '这块界面出错了'}
        </div>
        <div className="error-boundary__msg">
          {error.name}: {error.message}
        </div>
        <div className="error-boundary__actions">
          <button type="button" className="btn" onClick={() => void this.copy()}>
            复制诊断报告
          </button>
          <button type="button" className="btn" onClick={this.reset}>
            重试渲染
          </button>
          <button type="button" className="btn" onClick={() => void window.desktop.openLogFolder()}>
            打开日志文件
          </button>
          {this.state.copied === 'ok' ? <span className="error-boundary__hint">已复制到剪贴板</span> : null}
          {this.state.copied === 'console' ? (
            <span className="error-boundary__hint">剪贴板不可用，已输出到开发者工具控制台</span>
          ) : null}
        </div>
        <pre className="error-boundary__stack">{error.stack ?? ''}</pre>
      </div>
    )
  }
}
