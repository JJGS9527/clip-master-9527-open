/**
 * 音频波形数据。
 *
 * ## 为什么要两条曲线
 *
 * 原来只有一条「每桶绝对峰值」。峰值单独用的问题在长素材上很致命：桶时长一大，
 * 桶内几乎必然包含一次语音的最大振幅，于是所有桶的值都贴近文件最大值 ——
 * 画出来是一块近似实心的矩形，看不出任何气口和句读。
 *
 * RMS（均方根，能量）不会这样：它反映桶内的平均响度，安静段就是矮的。
 * 专业剪辑软件画的都是「RMS 实心主体 + 峰值浅色轮廓」，两条一起才既有轮廓又有层次。
 *
 * ## 时间域约定（很重要，两个消费方都依赖它）
 *
 * `peaks` / `rms` 均匀覆盖 `[0, durationSec)` **整条素材**，不是某个片段。
 * 所以第 i 桶对应的时间区间是 `[i, i+1) * durationSec / buckets`。
 * 要画某个片段的波形，调用方按片段的 in/out 自己求交切片
 * （`lib/machineCut.ts` 的静默判定、`components/AudioClipLayers.tsx` 的绘制都这么做）。
 */
export type WaveformData = {
  /** 每桶绝对峰值，0..1。静默判定用这条（门限是 maxPeak 的比例） */
  peaks: number[]
  /** 每桶 RMS，0..1。绘制主体用这条 */
  rms: number[]
  /**
   * 实际解码到的音频时长（秒）。
   *
   * 不要用素材探测出来的时长去反算每桶秒数：容器时长和实际音频流长度经常差几十毫秒，
   * 长素材上累积起来足以让波形和声音对不上。用这个值才是精确的。
   */
  durationSec: number
}

/** 空结果。取不到波形时返回它，调用方判 `peaks.length` 即可。 */
export const EMPTY_WAVEFORM: WaveformData = { peaks: [], rms: [], durationSec: 0 }
