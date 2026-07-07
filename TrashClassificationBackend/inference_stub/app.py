"""
固定类别 Stub 推理服务 — 用于验证 CV 模型切换链路。

POST /predict  接收任意图片，始终返回配置的垃圾细分类（默认纸箱）。
无神经网络，不读取像素内容。
"""
import os
import time

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse

STUB_FINE_CLASS_CODE = os.getenv("STUB_FINE_CLASS_CODE", "cardboard")
STUB_FINE_CLASS_NAME = os.getenv("STUB_FINE_CLASS_NAME", "纸箱")
STUB_CONFIDENCE = float(os.getenv("STUB_CONFIDENCE", "0.99"))

app = FastAPI(title="Trash Classification Inference (Stub)", version="1.0.0")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "trash-inference-stub",
        "stub_class_code": STUB_FINE_CLASS_CODE,
        "stub_class_name": STUB_FINE_CLASS_NAME,
    }


@app.post("/predict")
async def predict_image(image: UploadFile = File(...)):
    if not image.filename:
        raise HTTPException(status_code=400, detail="请上传图片字段 image")

    started = time.perf_counter()
    # 消费上传流，模拟真实服务行为，但不解析图像
    await image.read()
    inference_ms = max(1, int((time.perf_counter() - started) * 1000))

    confidence = round(STUB_CONFIDENCE, 4)
    secondary = round(max(0.001, (1.0 - confidence) / 2), 4)

    return JSONResponse(
        {
            "fine_class": STUB_FINE_CLASS_CODE,
            "fine_class_name": STUB_FINE_CLASS_NAME,
            "confidence": confidence,
            "top3": [
                {"class": STUB_FINE_CLASS_NAME, "confidence": confidence},
                {"class": "塑料瓶", "confidence": secondary},
                {"class": "果皮", "confidence": secondary},
            ],
            "inference_ms": inference_ms,
            "backend": "stub",
        }
    )
