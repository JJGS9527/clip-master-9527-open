face_landmarks_478.onnx — 478 点人脸关键点（美颜 / 人脸变形用）

来源
  Google MediaPipe Face Landmarker（Face Mesh V2）里的关键点网络 face_landmarks_detector.tflite
  （face_landmarker.task，float16 bundle v1），由 Hugging Face 上的 senty-au/face_landmarks_detector-ONNX
  用 tf2onnx（opset 17）转成 ONNX。只改了文件格式，权重没有改动。
  https://huggingface.co/senty-au/face_landmarks_detector-ONNX
  https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker

许可
  Apache License 2.0（与原模型相同），模型与权重 © Google LLC。许可全文见同目录 LICENSE。

校验
  SHA-256 7d6e82dee82a1dca5fbddb282b3cc74571833a530de317fc22ae325c3358beeb（4,920,995 字节）

输入 / 输出
  输入 input_12：float32 [1, 256, 256, 3]，NHWC，RGB，0–1，人脸周围的方形裁剪图
  输出 Identity：[1, 1, 1, 1434] = 478 × (x, y, z)，裁剪图像素坐标（0–256）
  输出 Identity_1：[1, 1, 1, 1]，有没有脸的 logit（sigmoid 之后 ≥ 0.5 算有）

找脸用 ../yunet（YuNet，MIT）。用法见 apps/desktop/src/main/faceMesh/。
