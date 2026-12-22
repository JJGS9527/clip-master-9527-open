import type {LowerRig} from './lowerRig'
import type {LipPlan} from './fxLiveLips'
/** 只把小块纹理送到预览进程，不传原图或模型。所有时间以素材秒为单位。 */
export const ORAL_W = 96, ORAL_H = 40
export const PATCH_BYTES = ORAL_W * ORAL_H * 4 + 12, AI_BATCH = 8
export type LipWord = { word: string; startMs: number; endMs: number }
export type PhoneCue = { from: number; to: number; phone: string }
export type LipShot = {
  time: number; gap: number; yaw: number; pitch: number; width: number
  contour?: Float32Array; shot?: number
  // Normalized shifts of the two corners in the source mouth's tangent frame.
  travel?: Float32Array
  restored?: Uint8Array
  pixels: Uint8Array
}
export type LipMotion = { gap: number; width: number; lift: number; donor: number }
export type LipRequest =
  | { kind:'actor';person?:string;mesh:string;video:string;native?:boolean;depth?:boolean }
  | { kind:'stream';halo?:boolean;coarticulation?:boolean;quickCues?:boolean;detail?:{person:string;depth?:boolean;sequence?:boolean;parts?:number[];articulation?:boolean;temporal?:boolean;pixels?:boolean;reference?:boolean;closure:number;gateDb:number;response:number;maxGap:number};audio:string;block:number }
  | { kind:'portrait';video:string;mesh:string;rigFile:string }
  | { kind: 'motion'; video: string; mesh: string; audio: string; start: number; driver: string }
  | { kind: 'phones'; words: LipWord[] }
  | { kind:'lower';video:string;mesh:string; frames:{time:number;plan:LipPlan|null}[] }
  | { kind: 'atlas'; rigFile?:string; video: string; mesh: string; neural?: boolean; reference?: string }
  | { kind: 'ai'; video: string; mesh: string; neural?: boolean; times: { videoSec: number; audio: string; audioSec: number }[] }
export type NativeMouthBank = { keys:Float32Array;packed:Uint8Array }
export type LipReply = { gestureBands?:Float32Array; depthUsed?:boolean; nativeMouth?:NativeMouthBank; referenceUsed?:boolean; cavityRGB?:Uint8Array; oralLayers?:Uint8Array; articulation?:number[]; faceRGB?:Uint8Array; faceGaps?:number[]; detail?:Uint8Array; actor?:Float32Array; speech?:number[][]; speechHalo?:number[][]; rig?: LowerRig; lower?:Uint8Array[]; motion?: LipMotion[]; shots?: LipShot[]; guide?: LipShot[]; phones?: PhoneCue[]; patches?: Uint8Array[]; provider?: string; cached?: boolean; error?: string }
export type LipWork = { oralNet?: { path: string; id: string }; markDir?: string; meshModel?: string; id: number; request: LipRequest; ffmpeg: string; dir: string; lib: string; deviceId: number }
