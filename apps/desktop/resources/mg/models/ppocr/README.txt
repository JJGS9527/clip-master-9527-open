PP-OCRv4 中文文字检测 / 识别模型（直播评论识别用）

来源：PaddlePaddle/PaddleOCR（https://github.com/PaddlePaddle/PaddleOCR），ONNX 版取自 RapidOCR
（rapidocr_onnxruntime 1.4.4 随包的 models 目录，https://github.com/RapidAI/RapidOCR）。
许可：Apache License 2.0（全文见同目录 LICENSE）。

- ch_PP-OCRv4_det_infer.onnx  文字检测（DB），输入 1×3×H×W（BGR，(x/255-0.5)/0.5，H、W 取 32 的倍数）
- ch_PP-OCRv4_rec_infer.onnx  文字识别（CTC），输入 1×3×48×W（同样的归一化）
- ppocr_keys_v1.txt           字表 6623 个字，从识别模型的元数据 character 里原样导出（一行一个）

未做修改。剪辑高手9527 在 main/ppocr.ts 里用 onnxruntime-node 按 RapidOCR 的前后处理跑这两个模型。