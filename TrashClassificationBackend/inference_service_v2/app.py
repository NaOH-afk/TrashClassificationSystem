"""
垃圾分类分层推理 HTTP 服务 — 供 Django 调用。

POST /predict  multipart 字段 image
GET  /health
"""
import json
import sys
import tempfile
import time
from pathlib import Path

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse

ALGO_DIR = Path(__file__).parent / "algorithm"
sys.path.insert(0, str(ALGO_DIR))

from inference_hierarchical import load_models, predict  # noqa: E402

MAP_PATH = Path(__file__).parent / "category_map.json"
ALLOWED_IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}

app = FastAPI(title="Trash Classification Inference", version="2.0.0")

_category_map: dict = {}
_aliases: dict = {}
_major_fallback: dict = {}


def _load_category_map():
    global _category_map, _aliases, _major_fallback
    with MAP_PATH.open(encoding="utf-8") as f:
        data = json.load(f)
    _category_map = data.get("categories", {})
    _aliases = data.get("aliases", {})
    _major_fallback = data.get("major_fallback", {})


def _resolve_sub_class(sub_class: str, big_class: str | None = None) -> dict | None:
    name = _aliases.get(sub_class, sub_class)
    if name in _category_map:
        return _category_map[name]
    return None


def _to_django_payload(result: dict, inference_ms: int) -> dict:
    sub_class = result.get("sub_class") or ""
    big_class = result.get("big_class")
    mapped = _resolve_sub_class(sub_class, big_class)

    confidence = float(result.get("sub_confidence") or result.get("big_confidence") or 0.0)

    top3 = []
    for item in result.get("top3") or []:
        sc = item.get("sub_class") or ""
        bc = item.get("big_class")
        m = _resolve_sub_class(sc, bc)
        entry = {
            "class": sc,
            "confidence": float(item.get("confidence", 0.0)),
        }
        if m:
            entry["class_id"] = m["fine_class_id"]
            entry["code"] = m["code"]
        top3.append(entry)

    payload = {
        "confidence": confidence,
        "top3": top3[:3],
        "inference_ms": inference_ms,
        "big_class": big_class,
        "sub_class": sub_class,
    }

    if mapped:
        payload["fine_class_id"] = mapped["fine_class_id"]
        payload["fine_class"] = mapped["code"]
        payload["fine_class_name"] = mapped["name"]
    else:
        # 未在映射表：返回模型原始中文类名，由 Django 按 name 查库
        payload["fine_class"] = sub_class
        payload["fine_class_name"] = sub_class

    return payload


@app.on_event("startup")
def startup():
    _load_category_map()
    load_models()


@app.get("/health")
def health():
    return {"status": "ok", "service": "trash-inference-v2"}


@app.post("/predict")
async def predict_image(image: UploadFile = File(...)):
    suffix = Path(image.filename or "upload.jpg").suffix.lower() or ".jpg"
    content_type = (image.content_type or "").lower()

    is_image_type = content_type.startswith("image/")
    is_octet_with_ext = content_type in ("", "application/octet-stream") and suffix in ALLOWED_IMAGE_SUFFIXES

    if not is_image_type and not is_octet_with_ext:
        raise HTTPException(
            status_code=400,
            detail=f"请上传图片文件（收到 content-type={content_type or '空'}）",
        )
    started = time.perf_counter()
    tmp_path = None

    try:
        content = await image.read()
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        result = predict(tmp_path)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"推理失败: {exc}") from exc
    finally:
        if tmp_path:
            try:
                Path(tmp_path).unlink(missing_ok=True)
            except OSError:
                pass

    inference_ms = int((time.perf_counter() - started) * 1000)
    return JSONResponse(_to_django_payload(result, inference_ms))
