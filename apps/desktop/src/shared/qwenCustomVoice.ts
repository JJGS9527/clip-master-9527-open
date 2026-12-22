// 与《长城》试配使用同一版本。Base GGUF 只能克隆，不能按预设编号代替它。
export const QWEN_CUSTOM = 'qwen3-tts-0.6b-customvoice'
export const RYAN_CODE = 'b-ryan'
export const RYAN_ID = 'ryan'
export const RYAN_SEED = 725
export const QWEN_CUSTOM_FILES = [
  'model.safetensors', 'config.json', 'generation_config.json', 'merges.txt',
  'tokenizer_config.json', 'vocab.json', 'preprocessor_config.json',
  'speech_tokenizer/config.json', 'speech_tokenizer/configuration.json',
  'speech_tokenizer/preprocessor_config.json', 'speech_tokenizer/model.safetensors'
] as const
