"""根据当前启用的 ModelVersion 解析推理服务 URL。"""

from django.conf import settings

from model_mgr.models import ModelVersion


def get_active_model_version() -> ModelVersion | None:
    return ModelVersion.objects.filter(is_active=True).first()


def resolve_inference_url(active_model: ModelVersion | None = None) -> tuple[str, ModelVersion | None]:
    """
    返回 (inference_url, active_model)。
    优先使用 model.config_json.inference_url，否则回退 settings.INFERENCE_SERVICE_URL。
    """
    model = active_model if active_model is not None else get_active_model_version()
    if model and isinstance(model.config_json, dict):
        url = (model.config_json.get("inference_url") or "").strip()
        if url:
            return url, model
    return settings.INFERENCE_SERVICE_URL, model


def get_inference_backend(active_model: ModelVersion | None = None) -> str:
    model = active_model if active_model is not None else get_active_model_version()
    if model and isinstance(model.config_json, dict):
        backend = (model.config_json.get("backend") or "").strip()
        if backend:
            return backend
    return "hierarchical"
