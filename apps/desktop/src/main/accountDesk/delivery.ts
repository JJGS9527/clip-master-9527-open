import { setTimeout as delay } from 'node:timers/promises'
import { withDesktopUi } from '../autoPublish/douyinUi'
import { fillDesktop, recoverReceipt, type DesktopTask } from '../autoPublish/desktopFlow'
import { openEdgeCreator } from '../autoPublish/session'

type Delivery = {
  dir: string
  signal: AbortSignal
  task: DesktopTask
  report: (label: string) => void
  progress: (label: string) => void
  beforeSubmit: () => void
  confirm?: (advice?: string) => Promise<boolean>
  active: () => boolean
}

function recoverable(error: unknown): boolean {
  if (/验证|频繁|请勿重复|发布失败|未登录|已取消|多个|遮挡|不一致|不符|稿件已改变|未处理的稿件/.test(String(error))) return false
  const e = error as { stale?: boolean; disconnected?: boolean }
  return !!e?.stale || !!e?.disconnected ||
    /读取抖音窗口超时|抖音窗口连接已断开|抖音窗口失去焦点|抖音正在切换页面|页面加载超时|控件已变化或不可用|未能确认「(?:核对作品发布入口|核对创作者首页账号|检查近期作品|进入视频上传页|返回作品列表|保存横竖两张封面|核对自主声明|核对合集和集数|查找合集|查找自主声明)/.test(String(error))
}

/** 唯一入口只读取账号与作品列表，不调用 fillDesktop。也供重启后的待核实记录使用。 */
export async function checkReceipt(dir: string, signal: AbortSignal, task: Pick<DesktopTask, 'account' | 'edge' | 'copy'>,
  report: (status: string) => void): Promise<boolean> {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted()
    try {
      return await withDesktopUi(dir, signal, ui => {
        ui.onRecovery?.(report)
        return recoverReceipt(ui, task, signal)
      })
    } catch (error) {
      if (attempt >= 1 || !recoverable(error)) throw error
      report('回执页加载中 · 仅重连核对作品记录')
      await delay(850, undefined, { signal })
    }
  }
}

/** 一条任务三个边界。只有选片前可以重新进入发布流程。选片后只恢复已核实的原稿。
 * 一旦将提交标记写入台账，此调用永久切换为只读核对，即使点击返回超时也不再提交。
 */
export async function deliver({dir, signal, task, report, progress, beforeSubmit, confirm, active}: Delivery): Promise<{
  submitted: boolean; message: string
}> {
  let selected = Boolean(task.resumeDraft)
  let checking = false
  let attempted = false
  let original = ''
  let continuing = false
  const check = (): void => {
    signal.throwIfAborted()
    if (!active()) throw new Error('账号管理已停止')
  }
  const step = (name: string): void => {
    if (name === '上传视频') selected = true
    progress(name)
  }
  const send = (): void => {
    check()
    if (attempted) throw new Error('该稿件已在提交，不能再次发布')
    // 先持久化，失败就中止。fillDesktop 仅在此回调正常返回后才点击一次。
    beforeSubmit()
    attempted = true
  }
  for (let retry = 0; ; retry++) {
    check()
    try {
      return await withDesktopUi(dir, signal, async ui => {
        ui.onRecovery?.(report)
        const initial = task.edge && !task.resumeDraft && !continuing
          ? await openEdgeCreator(ui, task.account!, false, { signal, step: report })
          : undefined
        check()
        return fillDesktop(ui, {
          ...task, resumeDraft: continuing || task.resumeDraft,
          originalDraft: continuing ? original : undefined,
          onDraft: key => { if (!original) original = key },
          onUploadStart: () => { selected = true; task.onUploadStart?.() }
        }, signal, step, send, confirm && (async advice => {
          checking = true
          return confirm(advice)
        }), initial)
      })
    } catch (error) {
      if (attempted) {
        if (active() && !signal.aborted && !/验证|频繁|请勿重复|发布失败|取消/.test(String(error))) {
          report('提交后连接中断 · 只核对账号和作品记录，不再投稿')
          try {
            if (await checkReceipt(dir, signal, task, report))
              return {submitted: true, message: '已恢复连接并核实账号、作品标题和文案'}
          } catch (e) {
            report('回执仍待核实 · ' + String(e).slice(0, 130))
          }
        }
        throw error
      }
      if (checking || retry >= 2 || !active() || signal.aborted || !recoverable(error)) throw error
      if (selected) {
        // 只有本次任务内已确认过标题和账号的原文档才可自动续填。不能靠标题猜测其他草稿。
        if (!original || continuing || task.resumeDraft || task.autoSubmit) throw error
        continuing = true
        report('原稿读取中断 · 仅重连已核对的稿件，不再选片')
      } else {
        report('上传前恢复连接 ' + (retry + 1) + '/2 · ' + String(error).slice(0, 100))
      }
      await delay(450 * (retry + 1), undefined, { signal })
    }
  }
}
