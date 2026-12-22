import { QWEN_CUSTOM, QWEN_CUSTOM_FILES } from './qwenCustomVoice'
import type { ApiProviderId } from './apiSettings'
import { LLAMA_CATALOG, llamaMmprojName, llamaPartName } from './llamaCatalog'

export type LocalModelProviderId = 'whisper' | 'sherpa' | 'matting' | 'sd' | 'yue' | 'llama' | 'lipsync' | 'audiounderstand'

export type LocalModelFile = {
  fileName: string
  urls: string[]
  /** true = 放在模型目录根（和主文件同一个目录，分卷模型的后几卷），否则放 components/ */
  root?: boolean
}

export type LocalModelPack = {
  providerId: LocalModelProviderId
  id: string
  fileName: string
  urls: string[]
  extract?: boolean
  extraFiles?: LocalModelFile[]
}

export type LocalModelDownloadProgress = {
  providerId: LocalModelProviderId
  modelId: string
  received: number
  total: number
  percent: number
  phase: 'download' | 'extract' | 'done' | 'error'
  message: string
}

export type LocalModelDownloadResult = {
  ok: boolean
  message: string
}

function whisperPack(id: string): LocalModelPack {
  const fileName = `ggml-${id}.bin`
  return {
    providerId: 'whisper',
    id,
    fileName,
    urls: [
      `https://hf-mirror.com/ggerganov/whisper.cpp/resolve/main/${fileName}`,
      `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/${fileName}`
    ]
  }
}

function sherpaPack(id: string, group: 'asr-models' | 'tts-models', archive = `${id}.tar.bz2`): LocalModelPack {
  const github = `https://github.com/k2-fsa/sherpa-onnx/releases/download/${group}/${archive}`
  return {
    providerId: 'sherpa',
    id,
    fileName: archive,
    extract: true,
    urls: [github, `https://ghfast.top/${github}`]
  }
}

const SHERPA_EXTRA_ASR = [
  'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17',
  'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2025-09-09',
  'sherpa-onnx-paraformer-zh-2025-10-07',
  'sherpa-onnx-paraformer-zh-int8-2025-10-07',
  'sherpa-onnx-paraformer-en-2024-03-09',
  'sherpa-onnx-paraformer-trilingual-zh-cantonese-en',
  'sherpa-onnx-streaming-paraformer-trilingual-zh-cantonese-en',
  'sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30',
  'sherpa-onnx-streaming-zipformer-en-2023-06-26',
  'sherpa-onnx-streaming-zipformer-multi-zh-hans-int8-2023-12-13',
  'sherpa-onnx-streaming-zipformer-ctc-zh-int8-2025-06-30',
  'sherpa-onnx-fire-red-asr2-ctc-zh_en-int8-2026-02-25',
  'sherpa-onnx-fire-red-asr2-zh_en-int8-2026-02-26',
  'sherpa-onnx-whisper-turbo',
  'sherpa-onnx-whisper-distil-large-v3.5',
  'sherpa-onnx-whisper-distil-large-v3',
  'sherpa-onnx-moonshine-base-zh-quantized-2026-02-27',
  'sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8',
  'sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8',
  'sherpa-onnx-zipformer-ja-reazonspeech-2024-08-01',
  'sherpa-onnx-zipformer-korean-2024-06-24',
  'sherpa-onnx-zipformer-cantonese-2024-03-13',
  'sherpa-onnx-wenetspeech-yue-u2pp-conformer-ctc-zh-en-cantonese-int8-2025-09-10',
  'sherpa-onnx-zipformer-ctc-small-zh-int8-2025-07-16',
  'sherpa-onnx-dolphin-base-ctc-multi-lang-int8-2025-04-02',
  'sherpa-onnx-zipformer-ru-int8-2025-04-20',
  'sherpa-onnx-zipformer-vi-int8-2025-04-20',
  'sherpa-onnx-zipformer-thai-2024-06-20'
]

const SHERPA_EXTRA_TTS = [
  'kokoro-multi-lang-v1_1',
  'kokoro-int8-multi-lang-v1_1',
  'matcha-icefall-zh-en',
  'matcha-icefall-en_US-ljspeech',
  'vits-zh-hf-fanchen-C',
  'vits-zh-hf-fanchen-unity',
  'vits-zh-hf-theresa',
  'vits-zh-hf-keqing',
  'vits-zh-hf-echo',
  'vits-zh-hf-eula',
  'vits-piper-zh_CN-huayan-medium',
  'vits-piper-zh_CN-chaowen-medium',
  'vits-piper-zh_CN-xiao_ya-medium-int8',
  'sherpa-onnx-vits-zh-ll',
  'sherpa-onnx-zipvoice-distill-fp32-zh-en-emilia'
]

function sherpaExtraPacks(): LocalModelPack[] {
  return [
    ...SHERPA_EXTRA_ASR.map((id) => sherpaPack(id, 'asr-models')),
    ...SHERPA_EXTRA_TTS.map((id) => sherpaPack(id, 'tts-models'))
  ]
}

const FLUX_AE = sdComponentMulti('ae_flux1.safetensors', [
  ['camenduru/FLUX.1-dev', 'ae.safetensors'],
  ['black-forest-labs/FLUX.1-schnell', 'ae.safetensors']
])
const FLUX_CLIP_L = sdComponent('clip_l.safetensors', 'comfyanonymous/flux_text_encoders')
const FLUX_T5XXL = sdComponent('t5xxl_fp8_e4m3fn_scaled.safetensors', 'comfyanonymous/flux_text_encoders')
const QWEN_VL = sdComponentMulti('qwen2.5-vl-7b-instruct-q4_k_m.gguf', [
  ['mradermacher/Qwen2.5-VL-7B-Instruct-GGUF', 'Qwen2.5-VL-7B-Instruct.Q4_K_M.gguf'],
  ['unsloth/Qwen2.5-VL-7B-Instruct-GGUF', 'Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf']
])
const QWEN_VL_MMPROJ = sdComponent(
  'qwen2.5-vl-7b-mmproj-f16.gguf',
  'mradermacher/Qwen2.5-VL-7B-Instruct-GGUF',
  'Qwen2.5-VL-7B-Instruct.mmproj-f16.gguf'
)
const QWEN_IMAGE_VAE = sdComponentMulti('qwen_image_vae.safetensors', [
  ['QuantStack/Qwen-Image-GGUF', 'VAE/Qwen_Image-VAE.safetensors'],
  ['Comfy-Org/Qwen-Image_ComfyUI', 'split_files/vae/qwen_image_vae.safetensors']
])
const FLUX2_AE = sdComponentMulti('flux2_ae.safetensors', [
  ['Comfy-Org/flux2-dev', 'split_files/vae/flux2-vae.safetensors']
])
const MISTRAL_SMALL = sdComponentMulti('mistral_3_small_flux2_fp8.safetensors', [
  ['Comfy-Org/flux2-dev', 'split_files/text_encoders/mistral_3_small_flux2_fp8.safetensors']
])
const QWEN3_8B = sdComponentMulti('qwen3-8b-q4_k_m.gguf', [
  ['unsloth/Qwen3-8B-GGUF', 'Qwen3-8B-Q4_K_M.gguf']
])
const CLIP_VISION_H = sdComponentMulti('clip_vision_h.safetensors', [
  ['Comfy-Org/Wan_2.1_ComfyUI_repackaged', 'split_files/clip_vision/clip_vision_h.safetensors']
])
const WAN22_VAE = sdComponentMulti('wan2.2_vae.safetensors', [
  ['QuantStack/Wan2.2-TI2V-5B-GGUF', 'VAE/Wan2.2_VAE.safetensors']
])
const UMT5 = sdComponent('umt5-xxl-encoder-q8_0.gguf', 'city96/umt5-xxl-encoder-gguf', 'umt5-xxl-encoder-Q8_0.gguf')
const ZIMAGE_AE = sdComponent('ae_z_image.safetensors', 'Comfy-Org/z_image', 'split_files/vae/ae.safetensors')
const QWEN3_4B = sdComponent(
  'qwen3-4b-instruct-2507-q4_k_m.gguf',
  'unsloth/Qwen3-4B-Instruct-2507-GGUF',
  'Qwen3-4B-Instruct-2507-Q4_K_M.gguf'
)
const MINIMAX_VIDEO_VAE = sdComponent(
  'minimax_h3_video_vae_fp16.safetensors',
  'Comfy-Org/MiniMax-H3',
  'vae/minimax_h3_video_vae_fp16.safetensors'
)
const MINIMAX_AUDIO_VAE = sdComponent(
  'minimax_h3_audio_vae_fp32.safetensors',
  'Comfy-Org/MiniMax-H3',
  'vae/minimax_h3_audio_vae_fp32.safetensors'
)
const WAN21_VAE = sdComponent(
  'wan_2.1_vae.safetensors',
  'Comfy-Org/Wan_2.1_ComfyUI_repackaged',
  'split_files/vae/wan_2.1_vae.safetensors'
)
/** HunyuanVideo 1.5 的 VAE（2.35GB）和 byt5 glyph 文本编码器（0.41GB），docs/hunyuan_video.md */
const HY15_VAE = sdComponent(
  'hunyuanvideo15_vae_fp16.safetensors',
  'Comfy-Org/HunyuanVideo_1.5_repackaged',
  'split_files/vae/hunyuanvideo15_vae_fp16.safetensors'
)
const HY15_BYT5 = sdComponent(
  'byt5_small_glyphxl_fp16.safetensors',
  'Comfy-Org/HunyuanVideo_1.5_repackaged',
  'split_files/text_encoders/byt5_small_glyphxl_fp16.safetensors'
)
/**
 * Qwen-Image 2.1 的配套。和老 Qwen-Image（Qwen2.5-VL + qwen_image_vae）**一个都不通用**（docs/qwen_image_2.1.md）。
 *
 * 每个文件**只挂一个仓库**（sdSources 会给它配 hf-mirror + huggingface.co 两个地址，那是同一份字节）。
 * 不同组织上传的「同一个文件」字节数并不一样（VAE：Comfy-Org 675,509,688 / unsloth 675,508,656），
 * 而下载器断线后会拿 .part 去下一个地址续传 —— 两份内容拼在一起就是个坏文件，还不报错。
 *
 * 文本编码器和「组件·Qwen3-VL 8B」用同一个文件名，下过的不会再下一遍。
 * 2026-10 实测这几个地址在 hf-mirror 上都是 200。
 */
const QWEN3VL_8B = sdComponent(
  'qwen3-vl-8b-q4_k_m.gguf',
  'unsloth/Qwen3-VL-8B-Instruct-GGUF',
  'Qwen3-VL-8B-Instruct-Q4_K_M.gguf'
)
const QWEN21_VAE = sdComponent(
  'qwen_image_2.1_vae_bf16.safetensors',
  'Comfy-Org/Qwen-Image-2.1',
  'vae/qwen_image_2.1_vae_bf16.safetensors'
)
/**
 * LTX-2.5 的配套（docs/ltx2.md）：LTX 微调的 Gemma 4 12B（投影打包在内，不要 connectors）+ conv 版视频 VAE + 音频 VAE。
 *
 * 官方仓库 Lightricks/LTX-2.5 是 gated 的（hf-mirror 实测 403），只能走它的公开镜像 comfyicu/LTX-2.5：
 * 两个 VAE 和官方逐字节一样大；文本编码器用 INT8 convrot 版（15.4GB，引擎能直接加载，见 docs/int8_convrot.md），
 * bf16 原版要 26GB。社区的 GGUF 版编码器（elix3r/…）是给 ComfyUI-GGUF 打的补丁格式，也是 gated，不用。
 */
const LTX25_GEMMA4 = sdComponent(
  'gemma4-12b-with-proj-ltx-2.5-comfy-int8-convrot.safetensors',
  'comfyicu/LTX-2.5',
  'text_encoders/gemma4-12b-with-proj-ltx-2.5-comfy-int8-convrot.safetensors'
)
const LTX25_VIDEO_VAE = sdComponent(
  'ltx-2.5-video-vae-conv-bf16.safetensors',
  'comfyicu/LTX-2.5',
  'vae/ltx-2.5-video-vae-conv-bf16.safetensors'
)
const LTX25_AUDIO_VAE = sdComponent(
  'ltx-2.5-audio-vae-bf16.safetensors',
  'comfyicu/LTX-2.5',
  'vae/ltx-2.5-audio-vae-bf16.safetensors'
)

/**
 * 2026-11 补的几个新家族的配套（stable-diffusion.cpp docs/*.md 的官方命令行，HuggingFace 文件表核对过）。
 * 和 llama.cpp 对话模型同名的 GGUF（Ministral-3-3B、Qwen3-VL-4B）文件名一致，一边下过另一边直接硬链接过去。
 */
const ANIMA_LLM = sdComponent('qwen_3_06b_base.safetensors', 'circlestone-labs/Anima', 'split_files/text_encoders/qwen_3_06b_base.safetensors')
const MINISTRAL3_3B = sdComponent('ministral-3-3b-instruct-2512-q4_k_m.gguf', 'unsloth/Ministral-3-3B-Instruct-2512-GGUF', 'Ministral-3-3B-Instruct-2512-Q4_K_M.gguf')
const QWEN3VL_4B = sdComponent('qwen3-vl-4b-q4_k_m.gguf', 'unsloth/Qwen3-VL-4B-Instruct-GGUF', 'Qwen3-VL-4B-Instruct-Q4_K_M.gguf')
const QWEN3VL_8B_MMPROJ = sdComponent('mmproj-qwen3-vl-8b-f16.gguf', 'unsloth/Qwen3-VL-8B-Instruct-GGUF', 'mmproj-F16.gguf')
const FLAN_T5_LARGE = sdComponent('flan-t5-large.safetensors', 'google/flan-t5-large', 'model.safetensors')
const OVIS_LLM = sdComponent('ovis_2.5.safetensors', 'Comfy-Org/Ovis-Image', 'split_files/text_encoders/ovis_2.5.safetensors')
const SD35_ENCODERS = [
  sdComponent('clip_l.safetensors', 'Comfy-Org/stable-diffusion-3.5-fp8', 'text_encoders/clip_l.safetensors'),
  sdComponent('clip_g.safetensors', 'Comfy-Org/stable-diffusion-3.5-fp8', 'text_encoders/clip_g.safetensors'),
  sdComponent('t5xxl_fp8_e4m3fn_scaled.safetensors', 'Comfy-Org/stable-diffusion-3.5-fp8', 'text_encoders/t5xxl_fp8_e4m3fn_scaled.safetensors')
]

/**
 * 2026-11 补的下载地址：目录里原来只有说明、没有下载按钮的模型，加上一批给大显存机器的高精度（Q8_0 / BF16）版本。
 * 每个文件都在 HuggingFace API 上核对过存在（仓库、路径、大小）。
 * 没加的：Mage-Flow（microsoft 仓库要登录）、SeFi-Image（gated）、SenseNova-U1.5 / Ideogram 4（要自己转格式）、
 * Lens（还要单独的分词器）、PiD（是超分模型）、Qwen-Image-Layered（要按分层编辑的方式调用，本软件还没接）。
 */
function sdPacksMore(): LocalModelPack[] {
  const FLUX1 = [FLUX_CLIP_L, FLUX_T5XXL, FLUX_AE]
  return [
    // ---- 原来只在目录里、没有下载地址的 ----
    sdPack('sd35-medium', 'city96/stable-diffusion-3.5-medium-gguf', 'sd3.5_medium-Q8_0.gguf', 'gguf', SD35_ENCODERS),
    sdPack('flux2-klein-base-4b', 'leejet/FLUX.2-klein-base-4B-GGUF', 'flux-2-klein-base-4b-Q4_0.gguf', 'gguf', [FLUX2_AE, QWEN3_4B]),
    sdPack('flux2-klein-base-9b', 'leejet/FLUX.2-klein-base-9B-GGUF', 'flux-2-klein-base-9b-Q4_0.gguf', 'gguf', [FLUX2_AE, QWEN3_8B]),
    sdPack('chroma1-radiance', 'silveroxides/Chroma1-Radiance-GGUF', 'Chroma1-Radiance-v0.4/Chroma1-Radiance-v0.4-Q8_0.gguf', 'gguf', [FLUX_T5XXL]),
    sdPack('hidream-o1', 'Comfy-Org/HiDream-O1-Image', 'checkpoints/hidream_o1_image_dev_bf16.safetensors', 'safetensors'),
    sdPack('boogu-image', 'Comfy-Org/Boogu-Image', 'diffusion_models/boogu_image_base_bf16.safetensors', 'safetensors', [ZIMAGE_AE, QWEN3VL_8B]),
    sdPack('boogu-image-turbo', 'Comfy-Org/Boogu-Image', 'diffusion_models/boogu_image_turbo_bf16.safetensors', 'safetensors', [ZIMAGE_AE, QWEN3VL_8B]),
    sdPack('boogu-image-edit', 'Comfy-Org/Boogu-Image', 'diffusion_models/boogu_image_edit_bf16.safetensors', 'safetensors', [ZIMAGE_AE, QWEN3VL_8B, QWEN3VL_8B_MMPROJ]),
    sdPack('anima', 'Bedovyy/Anima-GGUF', 'anima-preview-Q8_0.gguf', 'gguf', [QWEN_IMAGE_VAE, ANIMA_LLM]),
    sdPack('anima2', 'Bedovyy/Anima-GGUF', 'anima-preview2-Q8_0.gguf', 'gguf', [QWEN_IMAGE_VAE, ANIMA_LLM]),
    sdPack('ernie-image', 'unsloth/ERNIE-Image-GGUF', 'ernie-image-UD-Q4_K_M.gguf', 'gguf', [FLUX2_AE, MINISTRAL3_3B]),
    sdPack('ernie-image-turbo', 'unsloth/ERNIE-Image-Turbo-GGUF', 'ernie-image-turbo-UD-Q4_K_M.gguf', 'gguf', [FLUX2_AE, MINISTRAL3_3B]),
    sdPack('krea2', 'realrebelai/KREA-2_GGUFs', 'BASE/Krea-2-Base-Q4_K_M.gguf', 'gguf', [WAN21_VAE, QWEN3VL_4B]),
    sdPack('krea2-turbo', 'realrebelai/KREA-2_GGUFs', 'TURBO/Krea-2-Turbo-Q4_K_M.gguf', 'gguf', [WAN21_VAE, QWEN3VL_4B]),
    sdPack('longcat-image', 'vantagewithai/LongCat-Image-GGUF', 'comfy/LongCat-Image-Q4_K_M.gguf', 'gguf', [ZIMAGE_AE, QWEN_VL]),
    sdPack('longcat-image-edit', 'vantagewithai/LongCat-Image-Edit-GGUF', 'LongCat-Image-Edit-Q4_K_M.gguf', 'gguf', [ZIMAGE_AE, QWEN_VL, QWEN_VL_MMPROJ]),
    sdPack('minit2i', 'MiniT2I/MiniT2I', 'minit2i-l-16/transformer/diffusion_pytorch_model.safetensors', 'safetensors', [FLAN_T5_LARGE]),
    sdPack('wan21-vace-14b', 'QuantStack/Wan2.1_14B_VACE-GGUF', 'Wan2.1_14B_VACE-Q4_K_M.gguf', 'gguf', [WAN21_VAE, UMT5]),
    sdPack('wan21-t2v-1.3b', 'calcuis/wan-1.3b-gguf', 'wan2.1_t2v_1.3b-q8_0.gguf', 'gguf', [WAN21_VAE, UMT5]),
    // ---- 新增：FLUX.1 Krea ----
    sdPack('flux1-krea-dev', 'QuantStack/FLUX.1-Krea-dev-GGUF', 'flux1-krea-dev-Q4_K_M.gguf', 'gguf', FLUX1),
    // ---- 高精度版（Q8_0，画质更接近原版；要 16GB 以上显存，FLUX.2 dev Q8 要 40GB 级）----
    sdPack('flux1-dev-q8', 'city96/FLUX.1-dev-gguf', 'flux1-dev-Q8_0.gguf', 'gguf', FLUX1),
    sdPack('flux1-krea-dev-q8', 'QuantStack/FLUX.1-Krea-dev-GGUF', 'flux1-krea-dev-Q8_0.gguf', 'gguf', FLUX1),
    sdPack('flux1-kontext-q8', 'QuantStack/FLUX.1-Kontext-dev-GGUF', 'flux1-kontext-dev-Q8_0.gguf', 'gguf', FLUX1),
    sdPack('flux2-dev-q8', 'city96/FLUX.2-dev-gguf', 'flux2-dev-Q8_0.gguf', 'gguf', [MISTRAL_SMALL, FLUX2_AE]),
    sdPack('flux2-klein-4b-q8', 'leejet/FLUX.2-klein-4B-GGUF', 'flux-2-klein-4b-Q8_0.gguf', 'gguf', [FLUX2_AE, QWEN3_4B]),
    sdPack('flux2-klein-9b-q8', 'leejet/FLUX.2-klein-9B-GGUF', 'flux-2-klein-9b-Q8_0.gguf', 'gguf', [FLUX2_AE, QWEN3_8B]),
    sdPack('qwen-image-q8', 'QuantStack/Qwen-Image-GGUF', 'Qwen_Image-Q8_0.gguf', 'gguf', [QWEN_IMAGE_VAE, QWEN_VL, QWEN_VL_MMPROJ]),
    sdPack('qwen-image-2512-q8', 'unsloth/Qwen-Image-2512-GGUF', 'qwen-image-2512-Q8_0.gguf', 'gguf', [QWEN_IMAGE_VAE, QWEN_VL, QWEN_VL_MMPROJ]),
    sdPack('qwen-image-edit-2511-q8', 'unsloth/Qwen-Image-Edit-2511-GGUF', 'qwen-image-edit-2511-Q8_0.gguf', 'gguf', [QWEN_IMAGE_VAE, QWEN_VL, QWEN_VL_MMPROJ]),
    sdPack('qwen-image-2.1-q8', 'unsloth/Qwen-Image-2.1-GGUF', 'qwen-image-2.1-Q8_0.gguf', 'gguf', [QWEN21_VAE, QWEN3VL_8B]),
    sdPack('qwen-image-2.1-turbo-q8', 'unsloth/Qwen-Image-2.1-Turbo-GGUF', 'qwen-image-2.1-turbo-Q8_0.gguf', 'gguf', [QWEN21_VAE, QWEN3VL_8B]),
    sdPack('z-image-turbo-q8', 'unsloth/Z-Image-Turbo-GGUF', 'z-image-turbo-Q8_0.gguf', 'gguf', [QWEN3_4B, ZIMAGE_AE]),
    sdPack('z-image-q8', 'unsloth/Z-Image-GGUF', 'z-image-Q8_0.gguf', 'gguf', [QWEN3_4B, ZIMAGE_AE]),
    sdPack('chroma1-hd-q8', 'silveroxides/Chroma-GGUF', 'Chroma1-HD/Chroma1-HD-Q8_0.gguf', 'gguf', [FLUX_T5XXL, FLUX_AE]),
    sdPack('ovis-image-q8', 'leejet/Ovis-Image-7B-GGUF', 'ovis_image-Q8_0.gguf', 'gguf', [OVIS_LLM, ZIMAGE_AE])
  ]
}

/**
 * llama.cpp 对话模型（GGUF）。文件名和出图那边的文本编码器（sd 的 components/）一致：
 * 那边下过的，下载时直接硬链接过来（同盘、不占第二份空间），不重下。
 * 视觉模型的 mmproj 跟着主模型一起下（落在模型目录的 components/）。
 */
function llamaPack(id: string, entries: Array<[string, string]>, extraFiles?: LocalModelFile[]): LocalModelPack {
  return { providerId: 'llama', id, fileName: `${id}.gguf`, urls: sdSources(entries), extraFiles }
}
const LLAMA_PACKS: LocalModelPack[] = [
  llamaPack('qwen3-8b-q4_k_m', [['unsloth/Qwen3-8B-GGUF', 'Qwen3-8B-Q4_K_M.gguf'], ['Qwen/Qwen3-8B-GGUF', 'Qwen3-8B-Q4_K_M.gguf']]),
  llamaPack('qwen3-4b-instruct-2507-q4_k_m', [['unsloth/Qwen3-4B-Instruct-2507-GGUF', 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf']]),
  llamaPack('qwen3-14b-q4_k_m', [['unsloth/Qwen3-14B-GGUF', 'Qwen3-14B-Q4_K_M.gguf'], ['Qwen/Qwen3-14B-GGUF', 'Qwen3-14B-Q4_K_M.gguf']]),
  llamaPack('qwen3-vl-8b-q4_k_m', [['unsloth/Qwen3-VL-8B-Instruct-GGUF', 'Qwen3-VL-8B-Instruct-Q4_K_M.gguf']], [
    { fileName: 'mmproj-qwen3-vl-8b-f16.gguf', urls: sdSources([['unsloth/Qwen3-VL-8B-Instruct-GGUF', 'mmproj-F16.gguf']]) }
  ]),
  /**
   * 目录里的其余对话模型（shared/llamaCatalog.ts，HuggingFace 上核对过文件名）。
   * 分卷模型：第一卷是主文件，其余几卷放模型目录根（root），本地统一改名成 <id>-0000k-of-0000N.gguf；mmproj 放 components/。
   */
  ...LLAMA_CATALOG.filter((e) => !['qwen3-8b-q4_k_m', 'qwen3-4b-instruct-2507-q4_k_m', 'qwen3-14b-q4_k_m', 'qwen3-vl-8b-q4_k_m'].includes(e.id)).map(
    (e): LocalModelPack => ({
      providerId: 'llama',
      id: e.id,
      fileName: llamaPartName(e.id, 0, e.parts.length),
      urls: sdSources([[e.repo, e.parts[0]]]),
      extraFiles: [
        ...e.parts.slice(1).map((p, i) => ({ fileName: llamaPartName(e.id, i + 1, e.parts.length), urls: sdSources([[e.repo, p]]), root: true })),
        ...(e.mmproj ? [{ fileName: llamaMmprojName(e.id), urls: sdSources([[e.repo, e.mmproj]]) }] : [])
      ]
    })
  )
]
export const LOCAL_MODEL_PACKS: LocalModelPack[] = [
  ...LLAMA_PACKS,
  whisperPack('tiny'),
  whisperPack('tiny.en'),
  whisperPack('base'),
  whisperPack('base.en'),
  whisperPack('small'),
  whisperPack('small.en'),
  whisperPack('medium'),
  whisperPack('medium.en'),
  whisperPack('large-v2'),
  whisperPack('large-v3'),
  whisperPack('large-v3-turbo'),
  whisperPack('large-v3-turbo-q5_0'),
  whisperPack('large-v3-turbo-q8_0'),

  sherpaPack('sherpa-onnx-paraformer-zh-2024-03-09', 'asr-models'),
  sherpaPack('sherpa-onnx-paraformer-zh-small-2024-03-09', 'asr-models'),
  sherpaPack('sherpa-onnx-funasr-nano-int8-2025-12-30', 'asr-models'),
  sherpaPack('sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17', 'asr-models'),
  sherpaPack('sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25', 'asr-models'),
  sherpaPack('sherpa-onnx-whisper-tiny', 'asr-models'),
  sherpaPack('sherpa-onnx-whisper-base', 'asr-models'),
  sherpaPack('sherpa-onnx-whisper-small', 'asr-models'),
  sherpaPack('sherpa-onnx-whisper-medium', 'asr-models'),
  sherpaPack('sherpa-onnx-whisper-large-v3', 'asr-models'),
  sherpaPack('sherpa-onnx-streaming-paraformer-bilingual-zh-en', 'asr-models'),
  sherpaPack('sherpa-onnx-streaming-zipformer-bilingual-zh-en-2023-02-20', 'asr-models'),
  sherpaPack('sherpa-onnx-zipformer-ctc-zh-int8-2025-07-03', 'asr-models'),
  sherpaPack('sherpa-onnx-fire-red-asr-large-zh_en-2025-02-16', 'asr-models'),
  sherpaPack('sherpa-onnx-telespeech-ctc-int8-zh-2024-06-04', 'asr-models'),
  sherpaPack('sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8', 'asr-models'),
  sherpaPack('sherpa-onnx-moonshine-tiny-en-int8', 'asr-models'),
  sherpaPack('sherpa-onnx-moonshine-base-en-int8', 'asr-models'),
  sherpaPack('kokoro-multi-lang-v1_0', 'tts-models'),
  sherpaPack('vits-zh-aishell3', 'tts-models'),
  sherpaPack('matcha-icefall-zh-baker', 'tts-models'),
  sherpaPack('sherpa-onnx-zipvoice-distill-int8-zh-en-emilia', 'tts-models'),

  ...sherpaExtraPacks(),

  ...mattingPacks(),

  ...sdPacks(),
  ...sdPacksMore(),

  ...yuePacks()
]

function hfOnnx(id: string, repo: string, file: string, fileName: string): LocalModelPack {
  return {
    providerId: 'matting',
    id,
    fileName,
    urls: [
      `https://hf-mirror.com/${repo}/resolve/main/${file}`,
      `https://huggingface.co/${repo}/resolve/main/${file}`
    ]
  }
}

function githubOnnx(id: string, repo: string, tag: string, file: string, fileName: string): LocalModelPack {
  const github = `https://github.com/${repo}/releases/download/${tag}/${file}`
  return {
    providerId: 'matting',
    id,
    fileName,
    urls: [github, `https://ghfast.top/${github}`]
  }
}

function mattingPacks(): LocalModelPack[] {
  return [
    hfOnnx('modnet-preview', 'Xenova/modnet', 'onnx/model.onnx', 'modnet-preview.onnx'),
    hfOnnx('modnet-preview-fp16', 'Xenova/modnet', 'onnx/model_fp16.onnx', 'modnet-preview-fp16.onnx'),
    githubOnnx('modnet-webcam', 'yakhyo/modnet', 'weights', 'modnet_webcam.onnx', 'modnet-webcam.onnx'),
    hfOnnx(
      'birefnet-portrait-fp16',
      'onnx-community/BiRefNet-portrait-ONNX',
      'onnx/model_fp16.onnx',
      'birefnet-portrait-fp16.onnx'
    ),
    hfOnnx(
      'birefnet-portrait',
      'onnx-community/BiRefNet-portrait-ONNX',
      'onnx/model.onnx',
      'birefnet-portrait.onnx'
    ),
    githubOnnx(
      'birefnet-matting',
      'ZhengPeng7/BiRefNet',
      'v1',
      'BiRefNet-matting-epoch_100.onnx',
      'birefnet-matting.onnx'
    ),
    hfOnnx(
      'birefnet-general-fp16',
      'onnx-community/BiRefNet-ONNX',
      'onnx/model_fp16.onnx',
      'birefnet-general-fp16.onnx'
    ),
    githubOnnx(
      'birefnet-lite',
      'ZhengPeng7/BiRefNet',
      'v1',
      'BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx',
      'birefnet-lite.onnx'
    ),
    hfOnnx(
      'isnet-general',
      'SacredNoir/isnet-general-use-onnx',
      'isnet-general-use.onnx',
      'isnet-general.onnx'
    ),
    hfOnnx(
      'isnet-general-q8',
      'SacredNoir/isnet-general-use-onnx',
      'isnet-general-use-q8.onnx',
      'isnet-general-q8.onnx'
    ),
    // 照片深度图（不是抠像）：万物生长按远近把照片拆成一块块景物（main/depthService.ts）。量化版 26 MB，Apache-2.0
    hfOnnx('depth-anything-v2-small', 'onnx-community/depth-anything-v2-small', 'onnx/model_quantized.onnx', 'depth-anything-v2-small.onnx'),
    githubOnnx('u2net-human', 'danielgatis/rembg', 'v0.0.0', 'u2net_human_seg.onnx', 'u2net-human.onnx'),
    githubOnnx('u2netp', 'danielgatis/rembg', 'v0.0.0', 'u2netp.onnx', 'u2netp.onnx'),
    hfOnnx('ben2-fp16', 'onnx-community/BEN2-ONNX', 'onnx/model_fp16.onnx', 'ben2-fp16.onnx'),
    hfOnnx('birefnet-lite-fp16', 'onnx-community/BiRefNet_lite-ONNX', 'onnx/model_fp16.onnx', 'birefnet-lite-fp16.onnx'),
    githubOnnx(
      'birefnet-hr-matting',
      'ZhengPeng7/BiRefNet',
      'v1',
      'BiRefNet_HR-matting-epoch_135.onnx',
      'birefnet-hr-matting.onnx'
    ),
    githubOnnx(
      'birefnet-hr-general',
      'ZhengPeng7/BiRefNet',
      'v1',
      'BiRefNet_HR-general-epoch_130.onnx',
      'birefnet-hr-general.onnx'
    ),
    githubOnnx(
      'birefnet-general-244',
      'ZhengPeng7/BiRefNet',
      'v1',
      'BiRefNet-general-epoch_244.onnx',
      'birefnet-general-244.onnx'
    ),
    githubOnnx('birefnet-dis', 'ZhengPeng7/BiRefNet', 'v1', 'BiRefNet-DIS-epoch_590.onnx', 'birefnet-dis.onnx'),
    hfOnnx('rmbg-2.0-fp16', 'yamura4/RMBG-2.0-ONNX', 'onnx/model_fp16.onnx', 'rmbg-2.0-fp16.onnx'),
    hfOnnx('rmbg-1.4', 'briaai/RMBG-1.4', 'onnx/model.onnx', 'rmbg-1.4.onnx')
  ]
}

function hfUrls(repo: string, file: string): string[] {
  return [
    `https://hf-mirror.com/${repo}/resolve/main/${file}`,
    `https://huggingface.co/${repo}/resolve/main/${file}`
  ]
}

function sdPack(id: string, repo: string, file: string, ext: string, extraFiles?: LocalModelFile[]): LocalModelPack {
  return { providerId: 'sd', id, fileName: `${id}.${ext}`, urls: hfUrls(repo, file), extraFiles }
}

function sdComponent(fileName: string, repo: string, file?: string): LocalModelFile {
  return { fileName, urls: hfUrls(repo, file ?? fileName) }
}

/** 同一份权重在多个来源（官方 HF / 镜像 org）都放一份，官方仓库受限时自动换源。 */
function sdSources(entries: Array<[string, string]>): string[] {
  const urls: string[] = []
  for (const [repo, file] of entries) {
    urls.push(`https://hf-mirror.com/${repo}/resolve/main/${file}`)
    urls.push(`https://huggingface.co/${repo}/resolve/main/${file}`)
  }
  return urls
}

function sdComponentMulti(fileName: string, entries: Array<[string, string]>): LocalModelFile {
  return { fileName, urls: sdSources(entries) }
}

function sdPackMulti(
  id: string,
  entries: Array<[string, string]>,
  ext: string,
  extraFiles?: LocalModelFile[]
): LocalModelPack {
  return { providerId: 'sd', id, fileName: `${id}.${ext}`, urls: sdSources(entries), extraFiles }
}

/**
 * 单独的「组件」下载项：文本编码器 / VAE / connectors 等。
 * 名称统一以「组件·」开头，便于在主模型之外单独补齐依赖。
 */
function sdComponentPacks(): LocalModelPack[] {
  const list: Array<[string, string, string, Array<[string, string]>]> = [
    ['comp-flux-clip-l', '组件·FLUX clip_l', 'clip_l.safetensors', [['comfyanonymous/flux_text_encoders', 'clip_l.safetensors']]],
    ['comp-flux-t5xxl-fp16', '组件·FLUX T5XXL FP16', 't5xxl_fp16.safetensors', [['comfyanonymous/flux_text_encoders', 't5xxl_fp16.safetensors']]],
    ['comp-flux-t5xxl-fp8', '组件·FLUX T5XXL FP8', 't5xxl_fp8_e4m3fn_scaled.safetensors', [['comfyanonymous/flux_text_encoders', 't5xxl_fp8_e4m3fn_scaled.safetensors']]],
    ['comp-flux-ae', '组件·FLUX VAE', 'ae_flux1.safetensors', [['camenduru/FLUX.1-dev', 'ae.safetensors'], ['black-forest-labs/FLUX.1-schnell', 'ae.safetensors']]],
    ['comp-flux2-ae', '组件·FLUX.2 VAE', 'flux2_ae.safetensors', [['Comfy-Org/flux2-dev', 'split_files/vae/flux2-vae.safetensors']]],
    ['comp-mistral-small3.2', '组件·FLUX.2 Mistral 编码器', 'mistral_3_small_flux2_fp8.safetensors', [['Comfy-Org/flux2-dev', 'split_files/text_encoders/mistral_3_small_flux2_fp8.safetensors']]],
    ['comp-qwen25vl-7b', '组件·Qwen2.5-VL 7B', 'qwen2.5-vl-7b-instruct-q4_k_m.gguf', [['mradermacher/Qwen2.5-VL-7B-Instruct-GGUF', 'Qwen2.5-VL-7B-Instruct.Q4_K_M.gguf'], ['unsloth/Qwen2.5-VL-7B-Instruct-GGUF', 'Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf']]],
    ['comp-qwen25vl-mmproj', '组件·Qwen2.5-VL mmproj', 'qwen2.5-vl-7b-mmproj-f16.gguf', [['mradermacher/Qwen2.5-VL-7B-Instruct-GGUF', 'Qwen2.5-VL-7B-Instruct.mmproj-f16.gguf']]],
    ['comp-qwen3vl-4b', '组件·Qwen3-VL 4B', 'qwen3-vl-4b-q4_k_m.gguf', [['unsloth/Qwen3-VL-4B-Instruct-GGUF', 'Qwen3-VL-4B-Instruct-Q4_K_M.gguf']]],
    ['comp-qwen3vl-8b', '组件·Qwen3-VL 8B', 'qwen3-vl-8b-q4_k_m.gguf', [['unsloth/Qwen3-VL-8B-Instruct-GGUF', 'Qwen3-VL-8B-Instruct-Q4_K_M.gguf']]],
    // Qwen-Image 2.1 拿参考图编辑时才要（--llm_vision）；和上面的编码器同一个仓库，配对转换的
    // 文件名 mmproj 打头：存成 qwen3-vl-8b-mmproj… 的话，按字母序会排在 qwen3-vl-8b-q4_k_m 前面，被当成文本编码器挑走（见 sdFolders 的 QWEN21_ROLES）
    ['comp-qwen3vl-8b-mmproj', '组件·Qwen3-VL 8B mmproj', 'mmproj-qwen3-vl-8b-f16.gguf', [['unsloth/Qwen3-VL-8B-Instruct-GGUF', 'mmproj-F16.gguf']]],
    ['comp-qwen-image-2.1-vae', '组件·Qwen-Image 2.1 VAE', 'qwen_image_2.1_vae_bf16.safetensors', [['Comfy-Org/Qwen-Image-2.1', 'vae/qwen_image_2.1_vae_bf16.safetensors']]],
    ['comp-qwen3-4b', '组件·Qwen3 4B', 'qwen3-4b-instruct-2507-q4_k_m.gguf', [['unsloth/Qwen3-4B-Instruct-2507-GGUF', 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf']]],
    ['comp-qwen3-8b', '组件·Qwen3 8B', 'qwen3-8b-q4_k_m.gguf', [['unsloth/Qwen3-8B-GGUF', 'Qwen3-8B-Q4_K_M.gguf']]],
    ['comp-qwen3-06b-base', '组件·Qwen3 0.6B Base（Anima 编码器）', 'qwen_3_06b_base.safetensors', [['circlestone-labs/Anima', 'split_files/text_encoders/qwen_3_06b_base.safetensors']]],
    ['comp-ministral3-3b', '组件·Ministral 3 3B（ERNIE-Image 编码器）', 'ministral-3-3b-instruct-2512-q4_k_m.gguf', [['unsloth/Ministral-3-3B-Instruct-2512-GGUF', 'Ministral-3-3B-Instruct-2512-Q4_K_M.gguf']]],
    ['comp-flan-t5-large', '组件·flan-t5-large（MiniT2I 编码器）', 'flan-t5-large.safetensors', [['google/flan-t5-large', 'model.safetensors']]],
    ['comp-ovis-2.5', '组件·Ovis 2.5 编码器', 'ovis_2.5.safetensors', [['Comfy-Org/Ovis-Image', 'split_files/text_encoders/ovis_2.5.safetensors']]],
    ['comp-qwen-image-vae', '组件·Qwen-Image VAE', 'qwen_image_vae.safetensors', [['QuantStack/Qwen-Image-GGUF', 'VAE/Qwen_Image-VAE.safetensors'], ['Comfy-Org/Qwen-Image_ComfyUI', 'split_files/vae/qwen_image_vae.safetensors']]],
    ['comp-ae-z-image', '组件·Z-Image / FLUX VAE(ae)', 'ae_z_image.safetensors', [['Comfy-Org/z_image', 'split_files/vae/ae.safetensors']]],
    ['comp-wan21-vae', '组件·Wan 2.1 VAE', 'wan_2.1_vae.safetensors', [['Comfy-Org/Wan_2.1_ComfyUI_repackaged', 'split_files/vae/wan_2.1_vae.safetensors']]],
    ['comp-wan22-vae', '组件·Wan 2.2 VAE', 'wan2.2_vae.safetensors', [['QuantStack/Wan2.2-TI2V-5B-GGUF', 'VAE/Wan2.2_VAE.safetensors']]],
    ['comp-umt5-xxl', '组件·umt5-xxl 编码器', 'umt5-xxl-encoder-q8_0.gguf', [['city96/umt5-xxl-encoder-gguf', 'umt5-xxl-encoder-Q8_0.gguf']]],
    ['comp-clip-vision-h', '组件·CLIP Vision H', 'clip_vision_h.safetensors', [['Comfy-Org/Wan_2.1_ComfyUI_repackaged', 'split_files/clip_vision/clip_vision_h.safetensors']]],
    ['comp-hunyuanvideo15-vae', '组件·HunyuanVideo 1.5 VAE', 'hunyuanvideo15_vae_fp16.safetensors', [['Comfy-Org/HunyuanVideo_1.5_repackaged', 'split_files/vae/hunyuanvideo15_vae_fp16.safetensors']]],
    ['comp-byt5-glyph', '组件·byt5 glyph 编码器（HunyuanVideo 1.5）', 'byt5_small_glyphxl_fp16.safetensors', [['Comfy-Org/HunyuanVideo_1.5_repackaged', 'split_files/text_encoders/byt5_small_glyphxl_fp16.safetensors']]],
    ['comp-gemma3-12b', '组件·Gemma-3 12B', 'gemma-3-12b-it-q4_k_m.gguf', [['unsloth/gemma-3-12b-it-GGUF', 'gemma-3-12b-it-Q4_K_M.gguf']]],
    ['comp-ltx-connectors', '组件·LTX connectors', 'ltx-2.3-22b-distilled_embeddings_connectors.safetensors', [['unsloth/LTX-2.3-GGUF', 'text_encoders/ltx-2.3-22b-distilled_embeddings_connectors.safetensors']]],
    ['comp-ltx-video-vae', '组件·LTX 视频 VAE', 'ltx-2.3-22b-distilled_video_vae.safetensors', [['unsloth/LTX-2.3-GGUF', 'vae/ltx-2.3-22b-distilled_video_vae.safetensors']]],
    ['comp-ltx-audio-vae', '组件·LTX 音频 VAE', 'ltx-2.3-22b-distilled_audio_vae.safetensors', [['unsloth/LTX-2.3-GGUF', 'vae/ltx-2.3-22b-distilled_audio_vae.safetensors']]],
    ['comp-ltx25-gemma4', '组件·LTX-2.5 Gemma 4 12B 编码器（INT8）', 'gemma4-12b-with-proj-ltx-2.5-comfy-int8-convrot.safetensors', [['comfyicu/LTX-2.5', 'text_encoders/gemma4-12b-with-proj-ltx-2.5-comfy-int8-convrot.safetensors']]],
    ['comp-ltx25-video-vae', '组件·LTX-2.5 视频 VAE（conv）', 'ltx-2.5-video-vae-conv-bf16.safetensors', [['comfyicu/LTX-2.5', 'vae/ltx-2.5-video-vae-conv-bf16.safetensors']]],
    ['comp-ltx25-audio-vae', '组件·LTX-2.5 音频 VAE', 'ltx-2.5-audio-vae-bf16.safetensors', [['comfyicu/LTX-2.5', 'vae/ltx-2.5-audio-vae-bf16.safetensors']]],
    ['comp-minimax-video-vae', '组件·MiniMax 视频 VAE', 'minimax_h3_video_vae_fp16.safetensors', [['Comfy-Org/MiniMax-H3', 'vae/minimax_h3_video_vae_fp16.safetensors']]],
    ['comp-minimax-audio-vae', '组件·MiniMax 音频 VAE', 'minimax_h3_audio_vae_fp32.safetensors', [['Comfy-Org/MiniMax-H3', 'vae/minimax_h3_audio_vae_fp32.safetensors']]],
    ['comp-minimax-llm', '组件·MiniMax Qwen3-VL 32B', 'qwen3vl_32b_minimax_h3-q4_k_m.gguf', [['leejet/MiniMax-H3-GGUF', 'qwen3vl_32b_minimax_h3-Q4_K_M.gguf']]],
    // 风格一致（同风格故事生成）用：IP-Adapter + CLIP Vision
    ['comp-ip-adapter-sd15', '组件·IP-Adapter SD1.5', 'ip-adapter_sd15.safetensors', [['h94/IP-Adapter', 'models/ip-adapter_sd15.safetensors']]],
    ['comp-ip-adapter-plus-sd15', '组件·IP-Adapter Plus SD1.5', 'ip-adapter-plus_sd15.safetensors', [['h94/IP-Adapter', 'models/ip-adapter-plus_sd15.safetensors']]],
    ['comp-ip-adapter-sdxl', '组件·IP-Adapter SDXL', 'ip-adapter_sdxl.safetensors', [['h94/IP-Adapter', 'sdxl_models/ip-adapter_sdxl.safetensors']]],
    ['comp-ip-adapter-plus-sdxl', '组件·IP-Adapter Plus SDXL', 'ip-adapter-plus_sdxl.safetensors', [['h94/IP-Adapter', 'sdxl_models/ip-adapter-plus_sdxl_vit-h.safetensors']]],
    ['comp-clip-vision-ipa', '组件·CLIP Vision（IP-Adapter 用）', 'clip_vision.safetensors', [['h94/IP-Adapter', 'models/image_encoder/model.safetensors']]],
    // 构图控制（ControlNet v1.1，SD1.5 专用；引擎的 ControlNet 只支持 SD1.5）。和画布「线稿 / 边缘」节点的四种提取方式一一对应（shared/canvasImage.ts 的 CONTROLNET_PACKS）
    ['comp-controlnet-sd15-canny', '组件·ControlNet SD1.5 线稿（canny）', 'control_v11p_sd15_canny_fp16.safetensors', [['comfyanonymous/ControlNet-v1-1_fp16_safetensors', 'control_v11p_sd15_canny_fp16.safetensors']]],
    ['comp-controlnet-sd15-softedge', '组件·ControlNet SD1.5 软边缘（softedge）', 'control_v11p_sd15_softedge_fp16.safetensors', [['comfyanonymous/ControlNet-v1-1_fp16_safetensors', 'control_v11p_sd15_softedge_fp16.safetensors']]],
    ['comp-controlnet-sd15-lineart', '组件·ControlNet SD1.5 线框（lineart）', 'control_v11p_sd15_lineart_fp16.safetensors', [['comfyanonymous/ControlNet-v1-1_fp16_safetensors', 'control_v11p_sd15_lineart_fp16.safetensors']]],
    ['comp-controlnet-sd15-depth', '组件·ControlNet SD1.5 深度（depth）', 'control_v11f1p_sd15_depth_fp16.safetensors', [['comfyanonymous/ControlNet-v1-1_fp16_safetensors', 'control_v11f1p_sd15_depth_fp16.safetensors']]]
  ]
  return list.map(([id, , fileName, entries]) => ({
    providerId: 'sd',
    id,
    fileName,
    urls: sdSources(entries)
  }))
}

function sdPacks(): LocalModelPack[] {
  return [
    // ---- SD 1.x / 2.x / XL 与社区微调（单文件）----
    sdPack('sd15', 'stable-diffusion-v1-5/stable-diffusion-v1-5', 'v1-5-pruned-emaonly.safetensors', 'safetensors'),
    sdPack('sdxl-base', 'stabilityai/stable-diffusion-xl-base-1.0', 'sd_xl_base_1.0.safetensors', 'safetensors'),
    sdPack('sdxl-turbo', 'stabilityai/sdxl-turbo', 'sd_xl_turbo_1.0_fp16.safetensors', 'safetensors'),
    sdPack('sd-turbo', 'stabilityai/sd-turbo', 'sd_turbo.safetensors', 'safetensors'),
    sdPack(
      'realistic-vision-51',
      'SG161222/Realistic_Vision_V5.1_noVAE',
      'Realistic_Vision_V5.1_fp16-no-ema.safetensors',
      'safetensors'
    ),
    sdPack('openjourney-v4', 'prompthero/openjourney', 'mdjrny-v4.safetensors', 'safetensors'),
    sdPack('analog-diffusion', 'wavymulder/Analog-Diffusion', 'analog-diffusion-1.0.ckpt', 'ckpt'),
    sdPack(
      'juggernaut-xl-v9',
      'RunDiffusion/Juggernaut-XL-v9',
      'Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors',
      'safetensors'
    ),
    // ---- 蒸馏 / 极小 UNet（单文件）----
    sdPack('ssd-1b', 'segmind/SSD-1B', 'SSD-1B-A1111.safetensors', 'safetensors'),
    sdPack('segmind-vega', 'segmind/Segmind-Vega', 'segmind-vega.safetensors', 'safetensors'),
    sdPack('sdxs-512', 'akleine/sdxs-512', 'sdxs.safetensors', 'safetensors'),
    sdPack('sdxs-09', 'akleine/sdxs-09', 'sdxs09.safetensors', 'safetensors'),
    // ---- SD 3.5（需要 clip_l + clip_g + t5xxl）----
    sdPack('sd35-large', 'Comfy-Org/stable-diffusion-3.5-fp8', 'sd3.5_large_fp8_scaled.safetensors', 'safetensors', [
      sdComponent('clip_l.safetensors', 'Comfy-Org/stable-diffusion-3.5-fp8', 'text_encoders/clip_l.safetensors'),
      sdComponent('clip_g.safetensors', 'Comfy-Org/stable-diffusion-3.5-fp8', 'text_encoders/clip_g.safetensors'),
      sdComponent(
        't5xxl_fp8_e4m3fn_scaled.safetensors',
        'Comfy-Org/stable-diffusion-3.5-fp8',
        'text_encoders/t5xxl_fp8_e4m3fn_scaled.safetensors'
      )
    ]),
    // ---- FLUX.1 家族（需要 clip_l + t5xxl + ae）----
    sdPack('flux1-schnell', 'leejet/FLUX.1-schnell-gguf', 'flux1-schnell-q4_k.gguf', 'gguf', [
      FLUX_CLIP_L,
      FLUX_T5XXL,
      FLUX_AE
    ]),
    sdPack('flux1-dev', 'leejet/FLUX.1-dev-gguf', 'flux1-dev-q4_k.gguf', 'gguf', [FLUX_CLIP_L, FLUX_T5XXL, FLUX_AE]),
    sdPack(
      'flux1-kontext',
      'QuantStack/FLUX.1-Kontext-dev-GGUF',
      'flux1-kontext-dev-Q4_K_S.gguf',
      'gguf',
      [FLUX_CLIP_L, FLUX_T5XXL, FLUX_AE]
    ),
    // ---- FLUX.2（需要 mistral-small3.2 + flux2 vae）----
    sdPack('flux2-dev', 'city96/FLUX.2-dev-gguf', 'flux2-dev-Q4_K_S.gguf', 'gguf', [
      MISTRAL_SMALL,
      FLUX2_AE
    ]),
    sdPackMulti('flux2-klein-4b', [['leejet/FLUX.2-klein-4B-GGUF', 'flux-2-klein-4b-Q4_0.gguf']], 'gguf', [
      FLUX2_AE,
      QWEN3_4B
    ]),
    sdPackMulti('flux2-klein-9b', [['leejet/FLUX.2-klein-9B-GGUF', 'flux-2-klein-9b-Q4_0.gguf']], 'gguf', [
      FLUX2_AE,
      QWEN3_8B
    ]),
    // ---- Qwen-Image / Edit（需要 Qwen2.5-VL + VAE）----
    sdPack('qwen-image', 'QuantStack/Qwen-Image-GGUF', 'Qwen_Image-Q4_K_S.gguf', 'gguf', [
      QWEN_IMAGE_VAE,
      QWEN_VL,
      QWEN_VL_MMPROJ
    ]),
    sdPack('qwen-image-edit', 'QuantStack/Qwen-Image-Edit-GGUF', 'Qwen_Image_Edit-Q4_K_S.gguf', 'gguf', [
      QWEN_IMAGE_VAE,
      QWEN_VL,
      QWEN_VL_MMPROJ
    ]),
    /**
     * unsloth 合集里新出的两版（和 Qwen-Image / Edit 同一套结构，组件通用：qwen_image_vae + Qwen2.5-VL 7B + mmproj）：
     * 2512 是文生图（字和排版更准），Edit 2511 是指令改图（可以给几张参考图）。都用 Q4_K_S（11.8GB，12GB 卡 sd.cpp 会自动把放不下的层挪到内存）。
     */
    sdPack('qwen-image-2512', 'unsloth/Qwen-Image-2512-GGUF', 'qwen-image-2512-Q4_K_S.gguf', 'gguf', [QWEN_IMAGE_VAE, QWEN_VL, QWEN_VL_MMPROJ]),
    sdPack('qwen-image-edit-2511', 'unsloth/Qwen-Image-Edit-2511-GGUF', 'qwen-image-edit-2511-Q4_K_S.gguf', 'gguf', [QWEN_IMAGE_VAE, QWEN_VL, QWEN_VL_MMPROJ]),
    /**
     * ---- Qwen-Image 2.1 / Turbo（Qwen3-VL-8B + 2.1 自己的 VAE；能出透明 PNG）----
     * 主模型都用 unsloth 的 Q4_K_M（4.2GB，它家实测 sd.cpp 能跑，Turbo 和 base 的分层量化方案一致）。
     * 整包约 9.9GB。编辑要的 mmproj 不默认带（多 1.2GB，只有拿参考图改图才用得上），单列在组件里。
     */
    sdPack('qwen-image-2.1-turbo', 'unsloth/Qwen-Image-2.1-Turbo-GGUF', 'qwen-image-2.1-turbo-Q4_K_M.gguf', 'gguf', [
      QWEN21_VAE,
      QWEN3VL_8B
    ]),
    sdPack('qwen-image-2.1', 'unsloth/Qwen-Image-2.1-GGUF', 'qwen-image-2.1-Q4_K_M.gguf', 'gguf', [QWEN21_VAE, QWEN3VL_8B]),
    // ---- Chroma（需要 t5xxl + FLUX VAE）----
    sdPack('chroma1-hd', 'silveroxides/Chroma-GGUF', 'Chroma1-HD/Chroma1-HD-Q4_0.gguf', 'gguf', [
      FLUX_T5XXL,
      FLUX_AE
    ]),
    // ---- Z-Image / Turbo（需要 Qwen3-4B + ae）----
    sdPack('z-image', 'unsloth/Z-Image-GGUF', 'z-image-Q4_K_S.gguf', 'gguf', [QWEN3_4B, ZIMAGE_AE]),
    sdPack('z-image-turbo', 'leejet/Z-Image-Turbo-GGUF', 'z_image_turbo-Q4_0.gguf', 'gguf', [QWEN3_4B, ZIMAGE_AE]),
    // ---- Ovis-Image（需要 ovis text encoder + ae）----
    sdPack('ovis-image', 'leejet/Ovis-Image-7B-GGUF', 'ovis_image-Q4_0.gguf', 'gguf', [
      sdComponent('ovis_2.5.safetensors', 'Comfy-Org/Ovis-Image', 'split_files/text_encoders/ovis_2.5.safetensors'),
      ZIMAGE_AE
    ]),
    /**
     * ---- 视频：Wan 2.1 / 2.2（本机生视频，规格表 shared/localVideo.ts）----
     * VAE 两代不能混用：只有 TI2V 5B（含 Turbo）用 wan2.2_vae，Wan2.1 全系和 Wan2.2 A14B 都用 wan_2.1_vae（docs/wan.md）。
     * CLIP Vision H 只有 Wan2.1 的图生 / 首尾帧要（Wan2.2 A14B 不要）。
     * Wan2.2 A14B 是两个专家：低噪专家当主文件，高噪专家放 components/<id>-high-noise.gguf（main/sdVideo.ts 按这个名字找）。
     * 2026-12 在 HuggingFace API 上核对过每个文件都在、没有 gated。
     */
    sdPack('wan21-t2v-14b', 'city96/Wan2.1-T2V-14B-gguf', 'wan2.1-t2v-14b-Q4_K_S.gguf', 'gguf', [WAN21_VAE, UMT5]),
    sdPackMulti('wan21-i2v-14b', [['city96/Wan2.1-I2V-14B-480P-gguf', 'wan2.1-i2v-14b-480p-Q4_K_S.gguf']], 'gguf', [
      WAN21_VAE,
      UMT5,
      CLIP_VISION_H
    ]),
    sdPackMulti('wan21-flf2v-14b', [['city96/Wan2.1-FLF2V-14B-720P-gguf', 'wan2.1-flf2v-14b-720p-Q4_K_S.gguf']], 'gguf', [
      WAN21_VAE,
      UMT5,
      CLIP_VISION_H
    ]),
    sdPack('wan22-t2v-a14b', 'QuantStack/Wan2.2-T2V-A14B-GGUF', 'LowNoise/Wan2.2-T2V-A14B-LowNoise-Q4_K_S.gguf', 'gguf', [
      sdComponent('wan22-t2v-a14b-high-noise.gguf', 'QuantStack/Wan2.2-T2V-A14B-GGUF', 'HighNoise/Wan2.2-T2V-A14B-HighNoise-Q4_K_S.gguf'),
      WAN21_VAE,
      UMT5
    ]),
    sdPack('wan22-i2v-a14b', 'QuantStack/Wan2.2-I2V-A14B-GGUF', 'LowNoise/Wan2.2-I2V-A14B-LowNoise-Q4_K_S.gguf', 'gguf', [
      sdComponent('wan22-i2v-a14b-high-noise.gguf', 'QuantStack/Wan2.2-I2V-A14B-GGUF', 'HighNoise/Wan2.2-I2V-A14B-HighNoise-Q4_K_S.gguf'),
      WAN21_VAE,
      UMT5
    ]),
    // lightx2v 4 步蒸馏（2026-04-12 的 720p 版，已经把蒸馏权重合进模型，不用另挂 LoRA）：12GB 卡图生视频首选
    sdPack(
      'wan22-i2v-a14b-4step',
      'jayn7/WAN2.2-I2V_A14B-DISTILL-LIGHTX2V-4STEP-GGUF',
      'low_noise_260412/wan2.2_i2v_A14b_low_noise_lightx2v_4step_720p_260412-Q4_K_S.gguf',
      'gguf',
      [
        sdComponent(
          'wan22-i2v-a14b-4step-high-noise.gguf',
          'jayn7/WAN2.2-I2V_A14B-DISTILL-LIGHTX2V-4STEP-GGUF',
          'high_noise_260412/wan2.2_i2v_A14b_high_noise_lightx2v_4step_720p_260412-Q4_K_S.gguf'
        ),
        WAN21_VAE,
        UMT5
      ]
    ),
    sdPack('wan22-ti2v-5b', 'QuantStack/Wan2.2-TI2V-5B-GGUF', 'Wan2.2-TI2V-5B-Q4_K_S.gguf', 'gguf', [
      WAN22_VAE,
      UMT5
    ]),
    // 5B Turbo（quanhaol 的 4 步蒸馏，hum-ma 转的 GGUF，Apache-2.0）：8GB 卡首选，6GB 用 480P 也行
    sdPack('wan22-ti2v-5b-turbo', 'hum-ma/Wan2.2-TI2V-5B-Turbo-GGUF', 'Wan2_2-TI2V-5B-Turbo-Q4_K_M.gguf', 'gguf', [
      WAN22_VAE,
      UMT5
    ]),
    sdPack('wan21-vace-1.3b', 'samuelchristlie/Wan2.1-VACE-1.3B-GGUF', 'Wan2.1-VACE-1.3B-Q8_0.gguf', 'gguf', [WAN21_VAE, UMT5]),
    /**
     * ---- 视频：HunyuanVideo 1.5 480P（docs/hunyuan_video.md：VAE + Qwen2.5-VL 7B（--llm）+ byt5 glyph（--t5xxl））----
     * 主模型是 jayn7 的 cfg 蒸馏 GGUF（ComfyUI-GGUF 格式，张量名同 Comfy-Org 的 safetensors）；VAE / byt5 用 Comfy-Org 的。
     * Qwen2.5-VL 7B 和 Qwen-Image 用的是同一个文件（下过就不再下）。
     */
    sdPack(
      'hunyuan-video-15-480p-t2v',
      'jayn7/HunyuanVideo-1.5_T2V_480p-GGUF',
      '480p_distilled/hunyuanvideo1.5_480p_t2v_cfg_distilled-Q4_K_M.gguf',
      'gguf',
      [HY15_VAE, QWEN_VL, HY15_BYT5]
    ),
    sdPack(
      'hunyuan-video-15-480p-i2v',
      'jayn7/HunyuanVideo-1.5_I2V_480p-GGUF',
      '480p_distilled/hunyuanvideo1.5_480p_i2v_cfg_distilled-Q4_K_M.gguf',
      'gguf',
      [HY15_VAE, QWEN_VL, HY15_BYT5]
    ),
    // ---- 视频：LTX-2.3（需要 gemma-3-12b + connectors + video/audio vae）----
    sdPack(
      'ltx23-distilled',
      'unsloth/LTX-2.3-GGUF',
      'distilled/ltx-2.3-22b-distilled-Q4_K_M.gguf',
      'gguf',
      [
        sdComponent('gemma-3-12b-it-q4_k_m.gguf', 'unsloth/gemma-3-12b-it-GGUF', 'gemma-3-12b-it-Q4_K_M.gguf'),
        sdComponent(
          'ltx-2.3-22b-distilled_embeddings_connectors.safetensors',
          'unsloth/LTX-2.3-GGUF',
          'text_encoders/ltx-2.3-22b-distilled_embeddings_connectors.safetensors'
        ),
        sdComponent(
          'ltx-2.3-22b-distilled_video_vae.safetensors',
          'unsloth/LTX-2.3-GGUF',
          'vae/ltx-2.3-22b-distilled_video_vae.safetensors'
        ),
        sdComponent(
          'ltx-2.3-22b-distilled_audio_vae.safetensors',
          'unsloth/LTX-2.3-GGUF',
          'vae/ltx-2.3-22b-distilled_audio_vae.safetensors'
        )
      ]
    ),
    /**
     * ---- 视频：LTX-2.5（LTX 版 Gemma 4 12B + conv 视频 VAE + 音频 VAE，和 2.3 不通用）----
     * 主模型用 unsloth 的 UD-Q4_K_XL（14.0GB，它家推荐档）；整包约 31GB。
     * 本软件还没有视频生成入口，这两个包只是先能下载、目录里有正确的组件清单。
     */
    sdPack('ltx25-distilled', 'unsloth/LTX-2.5-GGUF', 'distilled/ltx-2.5-22b-distilled-UD-Q4_K_XL.gguf', 'gguf', [
      LTX25_GEMMA4,
      LTX25_VIDEO_VAE,
      LTX25_AUDIO_VAE
    ]),
    sdPack('ltx25-dev', 'unsloth/LTX-2.5-GGUF', 'ltx-2.5-22b-dev-UD-Q4_K_XL.gguf', 'gguf', [
      LTX25_GEMMA4,
      LTX25_VIDEO_VAE,
      LTX25_AUDIO_VAE
    ]),
    // ---- 视频 + 音频：MiniMax-H3（需要 qwen3vl-32b + video/audio vae）----
    sdPack('minimax-h3', 'leejet/MiniMax-H3-GGUF', 'minimax_h3_fl2va-Q4_K_M.gguf', 'gguf', [
      sdComponent(
        'qwen3vl_32b_minimax_h3-q4_k_m.gguf',
        'leejet/MiniMax-H3-GGUF',
        'qwen3vl_32b_minimax_h3-Q4_K_M.gguf'
      ),
      MINIMAX_VIDEO_VAE,
      MINIMAX_AUDIO_VAE
    ]),

    // ---- 单列组件：文本编码器 / VAE / connectors，可单独补齐 ----
    ...sdComponentPacks()
  ]
}

function yueSources(file: string): string[] {
  return sdSources([['audio-cpp/Yue2-3B-GGUF', file]])
}

/** audio.cpp 官方综合 GGUF 包（153 个 / 约 60 个家族） */
function acpp(path: string): string[] {
  return sdSources([['audio-cpp/audio.cpp-gguf', path]])
}

type AcppItem = [string, string]

/** 引擎已支持、且官方综合包里有现成 GGUF 的热门模型（TTS / ASR / 分离 / 音乐 / 音效 / VC） */
function acppItems(): AcppItem[] {
  return [
    // 音乐 / 音效
    ['ace-step-1.5-turbo', 'ACE-Step1.5-GGUF/turbo/ace-step-1.5-turbo-q8_0.gguf'],
    ['heartmula-3b-q8_0', 'HeartMuLa-GGUF/heartmula-q8_0.gguf'],
    ['stable-audio-sfx', 'Stable-Audio-3-Small-SFX-GGUF/stable-audio-3-small-sfx-q8_0.gguf'],
    ['stable-audio-music', 'Stable-Audio-3-Small-Music-GGUF/stable-audio-3-small-music-q8_0.gguf'],
    ['stable-audio-medium', 'Stable-Audio-3-Medium-GGUF/stable-audio-3-medium-q8_0.gguf'],
    ['controlfoley', 'ControlFoley-GGUF/controlfoley-large-44k-q8_0.gguf'],
    ['midashenglm-gen', 'MiDashengLM-Gen-GGUF/midashenglm-gen-q8_0.gguf'],
    ['audiosr', 'AudioSR-GGUF/audiosr-basic-f32.gguf'],
    // TTS
    ['kokoro-tts', 'Kokoro-82M-GGUF/kokoro-82m-q8_0.gguf'],
    ['qwen3-tts-1.7b', 'Qwen3-TTS-12Hz-1.7B-Base-GGUF/qwen3-tts-12hz-1.7b-base-q8_0_v2.gguf'],
    ['chatterbox-tts', 'Chatterbox-GGUF/chatterbox-q8_0.gguf'],
    ['chatterbox-turbo', 'Chatterbox-Turbo-GGUF/chatterbox-turbo-q8_0.gguf'],
    ['voxcpm2', 'VoxCPM2-GGUF/voxcpm2-q8_0.gguf'],
    ['voxcpm1', 'VoxCPM1-GGUF/voxcpm-0.5b-q8_0-audiovae-f16.gguf'],
    ['moss-tts-nano', 'MOSS-TTS-Nano-100M-GGUF/moss-tts-nano-100m-q8_0.gguf'],
    ['moss-tts-local-v1.5', 'MOSS-TTS-Local-v1.5-GGUF/moss-tts-local-v1.5-q8_0.gguf'],
    ['index-tts2', 'IndexTTS2-GGUF/index-tts2-q8_0.gguf'],
    ['supertonic-3', 'Supertonic-3-GGUF/supertonic-3-q8_0.gguf'],
    ['higgs-audio-v3-tts', 'Higgs-Audio-v3-TTS-4B-GGUF/higgs-audio-v3-tts-4b-q8_0.gguf'],
    ['moss-voicegen', 'MOSS-VoiceGenerator-GGUF/moss_voicegen_bf16_codec_f16_decode.gguf'],
    // 中文/多语言更强的 TTS 家族（同样在 audio-cpp/audio.cpp-gguf 里）
    ['cosyvoice3', 'CosyVoice3-GGUF/cosyvoice3-q8_0.gguf'],
    ['glm-tts', 'Text to audio (TTS)/GLM-TTS_Q8.gguf'],
    ['outetts-1.0-1b', 'Text to audio (TTS)/Llama-OuteTTS-1.0-1B_Q8.gguf'],
    ['fish-audio-s2-pro', 'Fish-Audio-S2-Pro-GGUF/fish-audio-s2-pro-q8_0.gguf'],
    ['confucius4-tts', 'Confucius4-TTS-GGUF/confucius4-tts-orig.gguf'],
    ['dots-tts-soar', 'DotTTS-SOAR-GGUF/dots-tts-soar-q8_0.gguf'],
    ['fireredtts3-instruct', 'FireRedTTS3-Instruct-GGUF/fireredtts3-instruct-q8_0.gguf'],
    ['fireredtts3-base', 'FireRedTTS3-Base-GGUF/fireredtts3-base-q8_0.gguf'],
    ['magpie-tts-multilingual', 'MagpieTTS-Multilingual-357M-GGUF/magpie-tts-multilingual-357m-q8_0.gguf'],
    ['neutts-2e', 'NeuTTS-2E-GGUF/neutts-2e-orig.gguf'],
    ['breeze-tts-2', 'Breeze-TTS-2-GGUF/breeze-tts-2-q8_0.gguf'],
    ['pocket-tts-english', 'PocketTTS-GGUF/english/pocket-tts-english-q8_0.gguf'],
    ['irodori-tts-v4-small', 'Irodori-TTS-v4-Small-GGUF/irodori-tts-v4-small-q8_0.gguf'],
    ['sanotts-heart', 'gguf/heart/heart-f32.gguf'],
    ['soprano-1.1-80m', 'Soprano-1.1-80M-GGUF/soprano-1.1-80m-q8_0.gguf'],
    ['echo-tts', 'echo-tts-q8_0.gguf'],
    ['audio8-tts-0.6b', 'audio8-tts-preview-0.6b-q8_0.gguf'],
    ['sopro-v2-turbo', 'sopro-v2-turbo-GGUF/sopro-v2-turbo-f16.gguf'],
    ['miotts-1.7b', 'MioTTS-1.7B-GGUF/miotts-1.7b-q8_0.gguf'],
    // OmniVoice（k2-fsa，600+ 语种，1.3GB）：2026-11-30 多语言配音时加的
    ['omnivoice', 'OmniVoice-GGUF/omnivoice-q8_0.gguf'],
    // ASR
    ['qwen3-asr-0.6b', 'Qwen3-ASR-0.6B-GGUF/qwen3-asr-0.6b-q8_0.gguf'],
    // 强制对齐（歌词逐字对齐用，不是识别）
    [
      'qwen3-forced-aligner-0.6b',
      'Qwen3-ForcedAligner-0.6B-GGUF/qwen3-forced-aligner-0.6b-q8_0.gguf'
    ],
    ['parakeet-tdt-v3', 'Parakeet-TDT-0.6B-v3-GGUF/parakeet-tdt-0.6b-v3-q8_0.gguf'],
    ['nemotron-asr-streaming', 'Nemotron-3.5-ASR-Streaming-0.6B-GGUF/nemotron-3.5-asr-streaming-0.6b-q8_0.gguf'],
    // 人声/伴奏分离（剪辑很实用）
    ['htdemucs', 'HTDemucs-GGUF/htdemucs-f16.gguf'],
    ['bs-roformer', 'BS-RoFormer-ep368-GGUF/bs-roformer-ep368-q8_0.gguf'],
    ['mel-band-roformer', 'Mel-Band-RoFormer-GGUF/mel-band-roformer-q8_0.gguf'],
    // 音色转换
    ['seed-vc', 'SeedVC-MLX-GGUF/seed-vc-mlx-q8_0.gguf'],
    ['rvc', 'RVC-GGUF/rvc-f16.gguf'],
    ['vevo2', 'Vevo2-GGUF/vevo2-q8_0.gguf']
  ]
}

function audioCppPacks(): LocalModelPack[] {
  return acppItems().map(([id, path]) => ({
    providerId: 'yue',
    id,
    fileName: `${id}.gguf`,
    urls: acpp(path)
  }))
}

/**
 * 引擎 family → 模型 kind（用于列表归类）。
 *
 * **必须和 `shared/apiSettings.ts` 里那张静态模型表的 kind 对上。**
 * 两边不一致的后果很具体：模型没下载时按静态表归类、下载之后按这里归类，
 * 于是同一个模型会「从声音组跳到音乐组」，还会混进不该出现的生成页下拉里。
 * stable-audio-sfx 和 controlfoley 之前就是这么分叉的。
 */
export function audioCppKindOf(id: string): 'asr' | 'tts' | 'music' | 'sfx' | 'voice' {
  if (/^(qwen3-asr|qwen3-forced-aligner|parakeet|nemotron-asr|vibevoice-asr)/.test(id)) return 'asr'
  if (
    /^(kokoro|omnivoice|qwen3-tts|chatterbox|voxcpm|moss-tts|moss-voicegen|index-tts|supertonic|higgs-audio-v3-tts|cosyvoice|glm-tts|fish-audio|outetts|magpie-tts|dots-tts|soprano|confucius4-tts|fireredtts3|breeze-tts|neutts|pocket-tts|irodori-tts|sanotts|echo-tts|audio8-tts|sopro-|miotts)/.test(
      id
    )
  )
    return 'tts'
  // 音效三件套要排在 stable-audio 之前：stable-audio-sfx 也匹配下一行的 ^stable-audio
  if (/^(stable-audio-sfx|stable-audio-open-small|controlfoley|midashenglm)/.test(id)) return 'sfx'
  if (/^(ace-step|heartmula|stable-audio|minimax-music)/.test(id)) return 'music'
  if (/^(audiosr|htdemucs|bs-roformer|mel-band-roformer|seed-vc|rvc|vevo2)/.test(id)) return 'voice'
  return 'music'
}

/**
 * 这是个**人声分离**（stem separation）模型吗。
 *
 * ## 为什么光靠 kind 判不出来
 *
 * 上面那行把 `htdemucs` / `bs-roformer` / `seed-vc` / `audiosr` 一起归进了 `'voice'`——
 * 那个 kind 实际是「和人声有关的处理」的大杂烩：分离、变声、超分、音色复刻全在里面。
 * 归类展示够用，但**选模型时不够**：
 *
 * - 「配音」这项能力会取 tts + voice 两类（云端的音色复刻确实能用来合成语音），
 *   不排掉分离模型的话，一台只装了 htdemucs 的机器上「自动挑配音模型」会挑中它 ——
 *   拿一个分离模型去合成语音，必然失败。这个 bug 在核对脚本里被抓到过。
 * - 反过来「人声分离」这项能力要的就是这几个，而它们的 kind 不是 `music`，
 *   按 kind 找会找到 YuE2（音乐生成模型），同样是错的。
 *
 * 所以按 id 明确判一次。正则和上面那行同源，改的时候两处一起改。
 */
export function audioCppSeparatesStems(id: string): boolean {
  return /^(htdemucs|bs-roformer|mel-band-roformer)/.test(id)
}

/** 变声 / 音色转换（不是合成语音，也不是分离）。选「配音」时同样要排掉。 */
export function audioCppConvertsVoice(id: string): boolean {
  return /^(seed-vc|rvc|vevo2)/.test(id)
}

/** 音频超分（把低采样率音频修好）。既不合成也不分离，任何生成类能力都不该选它。 */
export function audioCppUpscalesAudio(id: string): boolean {
  return /^audiosr/.test(id)
}

/** YuE2-3B（audio.cpp）：主模型 + VAE + sidecars 一起下，免 Python。 */
function yuePacks(): LocalModelPack[] {
  const customFiles = QWEN_CUSTOM_FILES.map((path) => {
    const remote = `Qwen/Qwen3-TTS-12Hz-0.6B-CustomVoice/resolve/85e237c12c027371202489a0ec509ded67b5e4b5/${path}`
    return {
      fileName: `${QWEN_CUSTOM}/${path}`, root: true,
      urls: [`https://huggingface.co/${remote}`, `https://hf-mirror.com/${remote}`]
    }
  })
  const sidecarsF16: LocalModelFile[] = [
    { fileName: 'yue2-vae-f16.gguf', urls: yueSources('yue2-vae-f16.gguf') },
    { fileName: 'yue2-model-config.json', urls: yueSources('sidecars/yue2-model-config.json') },
    { fileName: 'yue2-generation-config.json', urls: yueSources('sidecars/yue2-generation-config.json') },
    { fileName: 'yue2-vae-config.json', urls: yueSources('sidecars/yue2-vae-config.json') },
    { fileName: 'yue2-qwen.tiktoken', urls: yueSources('sidecars/yue2-qwen.tiktoken') }
  ]
  const sidecarsF32 = sidecarsF16.map((file) =>
    file.fileName === 'yue2-vae-f16.gguf'
      ? { fileName: 'yue2-vae-f32.gguf', urls: yueSources('yue2-vae-f32.gguf') }
      : file
  )
  return [
    {
      providerId: 'yue',
      id: 'yue2-3b-q4_0',
      fileName: 'yue2-3b-q4_0.gguf',
      urls: yueSources('yue2-3b-q4_0.gguf'),
      extraFiles: sidecarsF16
    },
    {
      providerId: 'yue',
      id: 'yue2-3b-q8_0',
      fileName: 'yue2-3b-q8_0.gguf',
      urls: yueSources('yue2-3b-q8_0.gguf'),
      extraFiles: sidecarsF16
    },
    {
      providerId: 'yue',
      id: 'yue2-3b-bf16',
      fileName: 'yue2-3b-bf16.gguf',
      urls: yueSources('yue2-3b-bf16.gguf'),
      extraFiles: sidecarsF32
    },
    {
      providerId: 'yue',
      id: 'vibevoice-asr-streaming-7b',
      fileName: 'vibevoice-asr-streaming-7b-q4_k.gguf',
      urls: sdSources([['audio-cpp/VibeVoice-ASR-Streaming-7B-GGUF', 'vibevoice-asr-streaming-7b-q4_k.gguf']])
    },
    {
      providerId: 'yue',
      id: 'yue2-vae-f16',
      fileName: 'yue2-vae-f16.gguf',
      urls: yueSources('yue2-vae-f16.gguf')
    },
    {
      providerId: 'yue',
      id: 'yue2-vae-f32',
      fileName: 'yue2-vae-f32.gguf',
      urls: yueSources('yue2-vae-f32.gguf')
    },

    // ---- audio.cpp 官方综合包里的热门模型 ----
    ...audioCppPacks(),
    // 原生模型的分词器必须保留在 speech_tokenizer 子目录。
    { providerId: 'yue', id: QWEN_CUSTOM, fileName: customFiles[0].fileName,
      urls: customFiles[0].urls, extraFiles: customFiles.slice(1) },

    // MiniMax-H3（audio.cpp）：音视频生成，多文件组合包
    {
      providerId: 'yue',
      id: 'minimax-h3-audiocpp',
      fileName: 'minimax-h3-dit.gguf',
      urls: acpp('MiniMax-H3-Q4-GGUF/dit.gguf'),
      extraFiles: [
        { fileName: 'minimax-h3-video-vae.gguf', urls: acpp('MiniMax-H3-Q4-GGUF/video_vae.gguf') },
        { fileName: 'minimax-h3-audio-vae.gguf', urls: acpp('MiniMax-H3-Q4-GGUF/audio_vae.gguf') },
        { fileName: 'minimax-h3-text-encoder.gguf', urls: acpp('MiniMax-H3-Q4-GGUF/text_encoder_q4_k.gguf') }
      ]
    }
  ]
}

const PACK_MAP = new Map(LOCAL_MODEL_PACKS.map((pack) => [`${pack.providerId}:${pack.id}`, pack]))

export function getLocalModelPack(providerId: ApiProviderId, modelId: string): LocalModelPack | undefined {
  return PACK_MAP.get(`${providerId}:${modelId}`)
}

export function isDownloadableLocalModel(providerId: ApiProviderId, modelId: string): boolean {
  return Boolean(getLocalModelPack(providerId, modelId))
}

export function formatDownloadBytes(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let size = value
  let index = 0
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024
    index += 1
  }
  return `${size >= 10 || index === 0 ? size.toFixed(0) : size.toFixed(1)} ${units[index]}`
}
