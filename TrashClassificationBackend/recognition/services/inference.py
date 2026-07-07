import logging
import random
import time
from pathlib import Path

import requests
from django.conf import settings

from garbage.models import GarbageCategory
from recognition.services.inference_routing import (
    get_inference_backend,
    resolve_inference_url,
)

logger = logging.getLogger(__name__)

_IMAGE_MIME = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}


def _guess_image_mime(path: Path) -> str:
    return _IMAGE_MIME.get(path.suffix.lower(), "application/octet-stream")


class InferenceError(Exception):
    pass


def _build_top3(primary_category, primary_confidence):
    others = list(
        GarbageCategory.objects.filter(is_active=True)
        .exclude(pk=primary_category.pk)
        .select_related("major_class")[:10]
    )
    random.shuffle(others)
    top3 = [
        {
            "class": primary_category.name,
            "class_id": primary_category.id,
            "code": primary_category.code,
            "confidence": round(primary_confidence, 4),
        }
    ]
    conf = primary_confidence
    for cat in others[:2]:
        conf = max(conf - random.uniform(0.05, 0.2), 0.01)
        top3.append(
            {
                "class": cat.name,
                "class_id": cat.id,
                "code": cat.code,
                "confidence": round(conf, 4),
            }
        )
    return top3


def mock_predict():
    categories = list(
        GarbageCategory.objects.filter(is_active=True).select_related("major_class")
    )
    if not categories:
        raise InferenceError("数据库中无可用细分类，请先执行 load_garbage_seed")

    category = random.choice(categories)
    confidence = round(random.uniform(0.75, 0.99), 4)
    return {
        "major_class": category.major_class.name,
        "major_class_code": category.major_class.code,
        "major_class_id": category.major_class_id,
        "fine_class": category.name,
        "fine_class_id": category.id,
        "fine_class_code": category.code,
        "confidence": confidence,
        "top3": _build_top3(category, confidence),
        "inference_ms": random.randint(80, 200),
        "mock": True,
    }


def call_inference_service(image_path):
    """调用推理服务。URL 由当前启用的 ModelVersion.config_json 决定。"""
    url, active_model = resolve_inference_url()
    timeout = settings.INFERENCE_TIMEOUT_SECONDS
    backend = get_inference_backend(active_model)

    path = Path(image_path)
    mime = _guess_image_mime(path)

    logger.info(
        "调用推理服务 url=%s backend=%s model=%s",
        url,
        backend,
        active_model.name if active_model else None,
    )

    with path.open("rb") as image_file:
        response = requests.post(
            url,
            files={"image": (path.name, image_file, mime)},
            timeout=timeout,
        )
    try:
        response.raise_for_status()
    except requests.HTTPError as exc:
        detail = ""
        try:
            detail = response.json().get("detail", "")
        except Exception:
            detail = response.text[:200]
        raise InferenceError(
            f"推理服务错误 {response.status_code}: {detail or exc}"
        ) from exc
    payload = response.json()

    fine_class_id = payload.get("fine_class_id")
    lookup_name = payload.get("fine_class_name") or payload.get("fine_class")
    if fine_class_id is None and lookup_name:
        category = (
            GarbageCategory.objects.filter(code=payload.get("fine_class")).first()
            or GarbageCategory.objects.filter(name=lookup_name).first()
            or GarbageCategory.objects.filter(name=payload.get("fine_class")).first()
        )
        if category:
            fine_class_id = category.id

    if not fine_class_id:
        raise InferenceError("推理服务未返回可识别的 fine_class_id")

    category = GarbageCategory.objects.select_related("major_class").get(
        pk=fine_class_id
    )
    top3 = payload.get("top3") or _build_top3(
        category, float(payload.get("confidence", 0.9))
    )

    return {
        "major_class": category.major_class.name,
        "major_class_code": category.major_class.code,
        "major_class_id": category.major_class_id,
        "fine_class": category.name,
        "fine_class_id": category.id,
        "fine_class_code": category.code,
        "confidence": float(payload.get("confidence", 0.0)),
        "top3": top3,
        "inference_ms": int(payload.get("inference_ms", 0)),
        "mock": False,
        "inference_backend": payload.get("backend") or backend,
        "inference_url": url,
        "model_name": active_model.name if active_model else None,
        "model_id": active_model.id if active_model else None,
    }


def run_inference(image_path):
    if getattr(settings, "INFERENCE_USE_MOCK", True):
        time.sleep(0.05)
        return mock_predict()

    try:
        return call_inference_service(image_path)
    except Exception as exc:
        logger.warning("推理服务调用失败: %s", exc)
        raise InferenceError(f"推理服务不可用: {exc}") from exc
