/**
 * 面板试听用的小合成器（WebAudio，振荡器 + 包络 + 一点混响）。只求听个旋律和和声的大概；
 * 好听的音色要导出 MusicXML 用 MuseScore（带 MuseScore Sounds / 采样音色）听。
 *
 * 按「提前 1.5 秒排程」的方式调度，几千个音也不会一次建几千个节点。
 */

const LOOKAHEAD = 1.5
const TICK_MS = 120

/** 每种发声方式：振荡器波形、谐波、滤波、包络、颤音 */
const PATCHES = {
  keys: { waves: [['triangle', 1, 1], ['sine', 2, 0.25]], attack: 0.004, decay: 1.6, sustain: 0, release: 0.25, cutoff: 5000 },
  organ: { waves: [['sine', 1, 0.8], ['sine', 2, 0.35], ['square', 1, 0.06]], attack: 0.02, sustain: 1, release: 0.08, cutoff: 4000 },
  pluck: { waves: [['triangle', 1, 1], ['sine', 3, 0.12]], attack: 0.003, decay: 0.9, sustain: 0, release: 0.12, cutoff: 3800 },
  bowed: { waves: [['sawtooth', 1, 0.55]], attack: 0.09, sustain: 1, release: 0.22, cutoff: 2600, vibrato: [5.5, 6] },
  flute: { waves: [['sine', 1, 1], ['triangle', 2, 0.08]], attack: 0.05, sustain: 1, release: 0.12, cutoff: 6000, vibrato: [5, 5] },
  reed: { waves: [['square', 1, 0.35], ['sine', 1, 0.4]], attack: 0.03, sustain: 1, release: 0.1, cutoff: 2000, vibrato: [5, 3] },
  brass: { waves: [['sawtooth', 1, 0.5]], attack: 0.04, sustain: 1, release: 0.12, cutoff: 1800, filterEnv: 2.2 },
  voice: { waves: [['triangle', 1, 0.9], ['sine', 2, 0.2]], attack: 0.08, sustain: 1, release: 0.2, cutoff: 2200, vibrato: [5.5, 8] }
}

const freq = (midi) => 440 * 2 ** ((midi - 69) / 12)

export class Synth {
  constructor() {
    this.ctx = null
    this.timer = 0
    this.nodes = new Set()
    this.onEnd = null
  }

  ensure() {
    if (this.ctx) return this.ctx
    const ctx = new AudioContext()
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -14
    comp.ratio.value = 4
    comp.connect(ctx.destination)
    const dry = ctx.createGain()
    dry.gain.value = 0.85
    dry.connect(comp)
    // 混响：衰减的噪声当脉冲响应
    const conv = ctx.createConvolver()
    const len = Math.floor(ctx.sampleRate * 1.8)
    const ir = ctx.createBuffer(2, len, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch += 1) {
      const data = ir.getChannelData(ch)
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2.6
    }
    conv.buffer = ir
    const wet = ctx.createGain()
    wet.gain.value = 0.22
    conv.connect(wet)
    wet.connect(comp)
    this.ctx = ctx
    this.input = ctx.createGain()
    this.input.gain.value = 0.9
    this.input.connect(dry)
    this.input.connect(conv)
    return ctx
  }

  /** 播放 notes（{ midi, t, d, vel, family }，t 从 0 起的秒），返回开始的 AudioContext 时间 */
  play(notes, { from = 0, onEnd } = {}) {
    this.stop()
    const ctx = this.ensure()
    if (ctx.state === 'suspended') void ctx.resume()
    const list = notes.filter((n) => n.t + n.d > from).sort((a, b) => a.t - b.t)
    const start = ctx.currentTime + 0.12 - from
    let i = 0
    const end = list.reduce((max, n) => Math.max(max, n.t + n.d), 0)
    this.onEnd = onEnd ?? null
    this.startedAt = start
    const pump = () => {
      const horizon = ctx.currentTime + LOOKAHEAD
      while (i < list.length && start + list[i].t < horizon) {
        const n = list[i]
        if (n.t >= from) this.voice(n, start + n.t)
        i += 1
      }
      if (i >= list.length && ctx.currentTime > start + end + 0.6) {
        this.stop()
        return
      }
      this.timer = setTimeout(pump, TICK_MS)
    }
    pump()
    return start
  }

  /** 现在播到第几秒（乐谱时间，开头有 0.12 秒的预备，所以刚开始是负数）；没在播返回 null */
  position() {
    if (!this.timer || !this.ctx) return null
    return this.ctx.currentTime - this.startedAt
  }

  voice(note, at) {
    const ctx = this.ctx
    const patch = PATCHES[note.family] ?? PATCHES.keys
    const peak = (note.vel / 127) ** 1.6 * 0.16
    const amp = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    const pitchFactor = Math.min(1.6, Math.max(0.7, freq(note.midi) / 440))
    filter.frequency.value = patch.cutoff * pitchFactor
    filter.Q.value = 0.7
    filter.connect(amp)
    amp.connect(this.input)
    const g = amp.gain
    const dur = Math.max(0.05, note.d)
    g.setValueAtTime(0, at)
    g.linearRampToValueAtTime(peak, at + patch.attack)
    let stopAt
    if (patch.sustain === 0) {
      // 拨弦 / 钢琴：自然衰减，松键时加快
      const decayEnd = at + patch.attack + patch.decay * (1.2 - Math.min(0.6, (note.midi - 48) / 80))
      g.setTargetAtTime(0.0001, at + patch.attack, (decayEnd - at) / 4)
      const release = at + dur
      g.cancelScheduledValues(release)
      g.setTargetAtTime(0, release, patch.release / 3)
      stopAt = release + patch.release * 2
    } else {
      g.setValueAtTime(peak, at + dur)
      g.linearRampToValueAtTime(0, at + dur + patch.release)
      stopAt = at + dur + patch.release + 0.05
    }
    if (patch.filterEnv) {
      filter.frequency.setValueAtTime(patch.cutoff * 0.4, at)
      filter.frequency.linearRampToValueAtTime(patch.cutoff * patch.filterEnv * pitchFactor, at + 0.08)
      filter.frequency.linearRampToValueAtTime(patch.cutoff * pitchFactor, at + 0.4)
    }
    const oscs = []
    for (const [type, mult, level] of patch.waves) {
      const osc = ctx.createOscillator()
      osc.type = type
      osc.frequency.value = freq(note.midi) * mult
      const mix = ctx.createGain()
      mix.gain.value = level
      osc.connect(mix)
      mix.connect(filter)
      if (patch.vibrato && dur > 0.35) {
        const lfo = ctx.createOscillator()
        lfo.frequency.value = patch.vibrato[0]
        const depth = ctx.createGain()
        depth.gain.setValueAtTime(0, at)
        depth.gain.linearRampToValueAtTime(freq(note.midi) * mult * (2 ** (patch.vibrato[1] / 1200) - 1), at + 0.35)
        lfo.connect(depth)
        depth.connect(osc.frequency)
        lfo.start(at)
        lfo.stop(stopAt)
        oscs.push(lfo)
      }
      osc.start(at)
      osc.stop(stopAt)
      oscs.push(osc)
    }
    const record = { oscs, amp }
    this.nodes.add(record)
    oscs[0].onended = () => {
      this.nodes.delete(record)
      try {
        amp.disconnect()
      } catch {
        // 已经断开
      }
    }
  }

  stop() {
    if (this.timer) clearTimeout(this.timer)
    const wasPlaying = Boolean(this.timer)
    this.timer = 0
    for (const { oscs, amp } of this.nodes) {
      try {
        amp.gain.cancelScheduledValues(0)
        amp.gain.setValueAtTime(0, this.ctx.currentTime)
        for (const osc of oscs) osc.stop()
      } catch {
        // 还没开始的振荡器 stop 会报错：忽略
      }
    }
    this.nodes.clear()
    if (wasPlaying && this.onEnd) {
      const cb = this.onEnd
      this.onEnd = null
      cb()
    }
  }
}
