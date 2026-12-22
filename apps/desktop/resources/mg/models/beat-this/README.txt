beat_this_final_int8.onnx — AI 节拍 / 强拍检测（配乐分析、节拍检测弹窗、卡点技能用）

来源
  Beat This!（Francesco Foscarin, Jan Schlüter, Gerhard Widmer，ISMIR 2024，
  "Beat This! Accurate Beat Tracking Without DBN Postprocessing"）的官方 PyTorch 权重 final0.ckpt
  （约 20M 参数，用全部训练数据训练的主模型），奥地利林茨大学计算感知研究所（CPJKU）发布。
  https://github.com/CPJKU/beat_this
  https://arxiv.org/abs/2407.21658
  权重下载：https://cloud.cp.jku.at/public.php/dav/files/7ik4RrBKTS273gp/final0.ckpt
  （SHA-256 8c328b45f59d8dd3dff219253ff6a8d6482be57d0133a29140e2febbf8eb8331）

许可
  MIT（代码和权重都是），Copyright (c) 2024 Institute of Computational Perception, JKU Linz, Austria。
  许可全文见同目录 LICENSE。官方流程里可选的 madmom DBN 后处理是非商用许可，这里没有用。

怎么转出来的（脚本在源码仓库 tmp-audit/beat-ai/）
  1. export_onnx.py：torch 2.6.0 + beat_this 1.1.0 + rotary-embedding-torch 0.9.1，torch.onnx.export，opset 17，
     时间轴动态长度。导出前把旋转位置编码的缓存关掉（cache_if_possible=False）：开着缓存导出时，
     缓存里只填到 trace 用的长度，导出图把它当常量烧进去，比 trace 长的位置都错（HF 上
     ashudesai/songbird-models 的导出就是这样，和官方权重对不上）。
     逐长度核对（37 / 100 / 400 / 1000 / 1500 / 1501 / 3000 帧）：和 PyTorch 的 logits 最大差 6e-5。
  2. quant_eval.py：onnxruntime 1.21.0 quantize_dynamic，只量化 MatMul / Gemm 的权重（int8，按张量），
     82 MB → 22.7 MB，CPU 上快约 20%。6 首测试曲和 fp32 比：拍点 F 值 0.99–1.00，强拍 F 值 0.98–1.00。

校验
  SHA-256 494a54e54feedc2485ed3783b74a9c38dbfa75fe35fee6b8c48200b649c796fc（22,722,990 字节）

输入 / 输出
  输入 spectrogram：float32 [批, 帧数, 128]，22050 Hz 单声道的对数梅尔频谱（50 帧/秒，见 main/beat/beatDsp.ts）
  输出 beat / downbeat：float32 [批, 帧数]，每帧是不是拍点 / 强拍的 logit（> 0 即概率 > 0.5）

用法见 apps/desktop/src/main/beatService.ts 和 main/beat/。
