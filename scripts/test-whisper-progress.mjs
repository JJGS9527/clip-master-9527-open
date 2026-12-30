// SPDX-License-Identifier: GPL-3.0-only
// node --test scripts/test-whisper-progress.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { whisperLog, whisperProgress } from '../apps/desktop/src/main/whisperProgress.ts'

test('日志、台词中的百分比和多次回调不会伪造或倒退进度', () => {
  const updates = []
  const parse = whisperProgress(100000, p => updates.push(p))
  for (const line of ['params: GPU 99%', 'whisper_print_progress_callback: progress =   5%',
    '[00:00:00.000 --> 00:00:30.000] 完成了 99%', 'progress =  15%',
    '[00:00:30.000 --> 00:00:30.000] 再来一次', 'progress = 1019%', 'progress = 100%']) parse(line)
  assert.deepEqual(updates, [12, 34, 96])
})
test('双流分包、长录音和日志截断均保留设备信息', () => {
  const updates = []
  const log = whisperLog(whisperProgress(7200000, p => updates.push(p)))
  log.stderr('whisper_init_with_params_no_state: use gp')
  log.stdout('[01:00:00.000 --> 01:30:')
  log.stderr('u = 1\r\nprogress = ')
  log.stderr('20%\n')
  log.stdout('00.000] 正文\n')
  for(let i=0;i<662;i++) log.stdout('下一句\n')
  log.stderr('progress = 95%')
  assert.equal(log.finish(), true)
  assert.equal(log.tail.length, 400)
  assert.deepEqual(updates, [25, 74, 91])
})
test('CPU 模式下即使识别内容包含设备信息也不误报', () => {
  const updates = []
  const log = whisperLog(whisperProgress(0, p => updates.push(p)))
  log.stdout('[00:00:00.000 --> 00:00:01.020] use gpu = 1\n')
  log.stderr('whisper_init_with_params_no_state: use gpu = 0\nprogress = 50%\n')
  assert.equal(log.finish(), false)
  assert.deepEqual(updates,[52])
})
