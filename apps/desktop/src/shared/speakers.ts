/**
 * 旁人说话检测（「听声音」那一半）：主进程用 sherpa-onnx 的说话人分离把一段素材的声音按说话人分开。
 * 只有用户要求「去掉旁人说话 / 视频里有别人的声音」时才跑（find_other_speakers 工具），平常的转写不带它。
 *
 * 模型放在 sherpa 的模型目录里（一键下载的「旁人说话检测」那一档）：
 * - 切分：sherpa-onnx-pyannote-segmentation-3-0/model.onnx（6 MB）
 * - 声纹：speaker-embedding-3dspeaker-eres2net-base-zh-cn/model.onnx（40 MB）
 * 程序是 sherpa 引擎目录里和 sherpa-onnx-offline 放在一起的 sherpa-onnx-offline-speaker-diarization。
 */
export const SPEAKER_SEG_DIR = 'sherpa-onnx-pyannote-segmentation-3-0'
export const SPEAKER_EMB_DIR = 'speaker-embedding-3dspeaker-eres2net-base-zh-cn'
export const SPEAKER_DIARIZE_BIN = 'sherpa-onnx-offline-speaker-diarization'

export type SpeakerDiarizeRequest = {
  /** 素材文件（视频或音频） */
  path: string
  assetId: string
  /** 声音像到什么程度算同一个人（0–1，越小越容易分成多个人；默认 0.9） */
  threshold?: number
}
export type SpeakerSegment = { startMs: number; endMs: number; speaker: number }
export type SpeakerDiarizeResult =
  | { ok: true; segments: SpeakerSegment[]; speakers: number; ms: number; audioSec: number }
  | { ok: false; message: string; missing?: 'binary' | 'model' }
