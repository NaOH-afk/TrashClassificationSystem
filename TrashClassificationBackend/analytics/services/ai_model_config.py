"""管理端可选的 Ollama 分析模型预设与当前选用。"""

from django.conf import settings

from analytics.models import AiAnalysisSetting
from analytics.services.ollama_client import OllamaClient


def get_analysis_presets():
    """返回可选分析模型列表（deepseek / qwen 等）。"""
    return list(getattr(settings, "OLLAMA_ANALYSIS_PRESETS", []))


def get_preset_by_id(model_id: str):
    for preset in get_analysis_presets():
        if preset["id"] == model_id:
            return preset
    return None


def get_active_model_id() -> str:
    return AiAnalysisSetting.get_singleton().active_model_id


def get_active_preset():
    preset = get_preset_by_id(get_active_model_id())
    if preset:
        return preset
    presets = get_analysis_presets()
    return presets[0] if presets else None


def get_active_ollama_model_name() -> str:
    preset = get_active_preset()
    if preset:
        return preset["model"]
    return settings.OLLAMA_MODEL


def set_active_model_id(model_id: str) -> dict:
    preset = get_preset_by_id(model_id)
    if not preset:
        allowed = ", ".join(p["id"] for p in get_analysis_presets())
        raise ValueError(f"无效的 model_id，可选: {allowed}")

    obj = AiAnalysisSetting.get_singleton()
    obj.active_model_id = model_id
    obj.save(update_fields=["active_model_id", "updated_at"])
    return preset


def get_analysis_client() -> OllamaClient:
    return OllamaClient(model=get_active_ollama_model_name())


def build_analysis_models_payload():
    """供列表接口：预设 + 当前选中 + 各模型是否在 ollama list 中。"""
    installed = []
    try:
        installed = OllamaClient()._list_model_names()
    except Exception:
        installed = []

    active_id = get_active_model_id()
    items = []
    for preset in get_analysis_presets():
        model_name = preset["model"]
        resolved = OllamaClient(model=model_name).resolve_model_name()
        items.append(
            {
                "id": preset["id"],
                "label": preset.get("label", preset["id"]),
                "model": model_name,
                "resolved_model": resolved,
                "description": preset.get("description", ""),
                "is_active": preset["id"] == active_id,
                "installed": resolved in installed if installed else None,
            }
        )

    return {
        "active_model_id": active_id,
        "active_model": get_active_ollama_model_name(),
        "presets": items,
        "default_model_id": getattr(
            settings, "OLLAMA_DEFAULT_ANALYSIS_MODEL_ID", "qwen"
        ),
    }
