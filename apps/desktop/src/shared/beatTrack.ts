/**
 * AI 节拍 / 强拍检测（主进程 main/beatService.ts 算，配乐分析 musicFit、节拍检测弹窗、卡点技能都用它）：
 * Beat This!（奥地利林茨大学 CPJKU，ISMIR 2024，代码和权重都是 MIT 许可，可商用）—— 不靠手调的起音阈值，
 * 直接从对数梅尔频谱里认出「拍」和「每小节第一拍」，流行、电子、说唱、古典都能跟。
 *
 * 模型随安装包带（resources/mg/models/beat-this，从官方 PyTorch 权重导出的 ONNX，见同目录 README.txt），不用下载；
 * 在 CPU 上跑（worker 线程），结果按「源文件 + 大小 + 修改时间 + 模型 + 算法版本」缓存在工程缓存「节拍」里。
 * 算不了（音频读不出来、模型文件被删）时调用方退回原来的 DSP 节拍跟踪。
 */

export const BEAT_MODEL_ID = 'beat-this-final-int8'
export const BEAT_MODEL_NAME = 'Beat This!（final 权重，int8 量化）'
/** 随包模型文件（resources/mg/models/beat-this/ 下，22.7 MB） */
export const BEAT_MODEL_FILE = 'beat_this_final_int8.onnx'

export type BeatTrackRequest = { path: string }

export type BeatTrackOk = {
  ok: true
  /** 拍点（秒，从文件开头算），整理过：挤在一起的去掉、中间漏掉的补上 */
  beats: number[]
  /** 强拍 = 每小节第一拍（秒），每个都在 beats 里 */
  downbeats: number[]
  /** 速度（拍距去掉离群值后的平均） */
  bpm: number
  /** 每小节几拍（模型强拍间隔的众数，2–7；测不出来按 4） */
  beatsPerBar: number
  /** 0–1：模型自己测到的拍点上的平均概率 × 不用补的拍占比。0.7 以上算稳 */
  confidence: number
  durationSec: number
  model: string
  /** 整理前：模型原始拍点 / 强拍个数；整理时去掉几个（挤在一起的、倍速段多出来的半拍）、补上几个漏掉的（其中几个吸附到了模型激活的局部峰上） */
  raw: { beats: number; downbeats: number; removed: number; added: number; snapped: number }
  /** 这次算了多少毫秒（命中缓存时没有） */
  ms?: number
  cached?: boolean
}

export type BeatTrackResult =
  | BeatTrackOk
  | {
    ok: false
    /** nomodel = 模型文件找不到；noaudio = 文件里没有音轨；error = 解码 / 推理失败 */
    reason: 'nomodel' | 'noaudio' | 'error'
    message: string
  }
