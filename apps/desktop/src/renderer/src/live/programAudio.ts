import type { LiveAudio } from './director'

// One post-fader stream from the active timeline or the replay engine.
// Never request microphone, desktop audio or audio from the agent window.
const audioWorklet = `
class ProgramTap extends AudioWorkletProcessor {
  constructor(){
    super()
    this.rate = sampleRate === 44100 ? 44100 : 48000
    this.phase = 0
    this.index = 0
    this.samples = new Int16Array(this.rate / 25)
  }
  process(inputs){
    const l=inputs[0][0], r=inputs[0][1] || l
    if(!l) return true
    for(let i=0;i<l.length;i++){
      this.phase += this.rate
      while(this.phase >= sampleRate){
        this.phase -= sampleRate
        this.samples[this.index++]=Math.round(Math.max(-1,Math.min(1,l[i]))*32767)
        this.samples[this.index++]=Math.round(Math.max(-1,Math.min(1,r[i]))*32767)
        if(this.index===this.samples.length){
          const buf=this.samples.buffer
          this.port.postMessage({rate:this.rate,buffer:buf,time:currentTime},[buf])
          this.samples=new Int16Array(this.rate/25)
          this.index=0
        }
      }
    }
    return true
  }
}
registerProcessor("kb-program-tap",ProgramTap)
`
const installed = new WeakMap<BaseAudioContext, Promise<void>>()
async function register(context: BaseAudioContext) {
  const url = URL.createObjectURL(new Blob([audioWorklet], { type: 'text/javascript' }))
  try {
    await context.audioWorklet.addModule(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export class ProgramAudio {
  private source?: AudioNode
  private tap?: AudioWorkletNode
  private generation = 0
  constructor(
    private send: (message: LiveAudio) => void,
    private failed: () => void
  ) {}
  set(source?: AudioNode | null) {
    if ((source ?? undefined) === this.source) return
    const version = ++this.generation
    if (this.tap) {
      this.tap.port.close()
      this.tap.disconnect()
      try {
        this.source?.disconnect(this.tap)
      } catch {
        /* context disposed */
      }
      this.tap = undefined
    }
    this.source = source ?? undefined
    if (!source) return
    const ctx = source.context
    if (!installed.has(ctx)) installed.set(ctx, register(ctx))
    void installed
      .get(ctx)!
      .then(() => {
        if (version !== this.generation) return
        const tap = (this.tap = new AudioWorkletNode(ctx, 'kb-program-tap', { numberOfInputs: 1, numberOfOutputs: 0 }))
        tap.port.onmessage = ({ data }) => {
          if (version !== this.generation || ctx.currentTime - data.time > 0.18) return
          this.send({ kind: 'pcm', rate: data.rate, bytes: new Uint8Array(data.buffer), at: Date.now() })
        }
        source.connect(tap)
      })
      .catch(() => {
        if (version === this.generation) this.failed()
      })
  }
}
