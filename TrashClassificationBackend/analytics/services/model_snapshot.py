"""汇总模型评估数据，供 LLM 分析或对比。"""

from copy import deepcopy

from django.shortcuts import get_object_or_404

from analytics.services.evaluation_summary import (
    pick_evaluation,
    summarize_confusion_matrix,
    summarize_report_json,
)
from analytics.services.model_recognition_stats import (
    build_model_compare_hints,
    build_model_recognition_stats,
)
from model_mgr.models import ModelVersion

_LLM_LIST_LIMIT = 5
_LLM_CONFUSION_LIMIT = 5
_LLM_TREND_LIMIT = 14


def _trim_report_summary(summary: dict | None) -> dict | None:
    if not summary:
        return None
    trimmed = dict(summary)
    for key in ("weakest_classes", "strongest_classes"):
        items = trimmed.get(key)
        if isinstance(items, list):
            trimmed[key] = items[:_LLM_LIST_LIMIT]
    return trimmed


def _trim_confusion_summary(summary: dict | None) -> dict | None:
    if not summary:
        return None
    trimmed = dict(summary)
    confusions = trimmed.get("top_confusions")
    if isinstance(confusions, list):
        trimmed["top_confusions"] = confusions[:_LLM_CONFUSION_LIMIT]
    return trimmed


def _lean_evaluation_block(evaluation: dict | None) -> dict | None:
    if not evaluation:
        return None
    return {
        "evaluated_at": evaluation.get("evaluated_at"),
        "has_confusion_matrix": evaluation.get("has_confusion_matrix"),
        "confusion_matrix_summary": _trim_confusion_summary(
            evaluation.get("confusion_matrix_summary")
        ),
        "report_json_summary": _trim_report_summary(
            evaluation.get("report_json_summary")
        ),
    }


def _trim_recognition_history(block: dict | None) -> dict | None:
    if not block:
        return None
    trimmed = dict(block)
    for key in ("top_categories",):
        items = trimmed.get(key)
        if isinstance(items, list):
            trimmed[key] = items[:_LLM_LIST_LIMIT]
    correction = trimmed.get("correction")
    if isinstance(correction, dict):
        correction = dict(correction)
        pairs = correction.get("correction_pairs")
        if isinstance(pairs, list):
            correction["correction_pairs"] = pairs[:_LLM_LIST_LIMIT]
        trimmed["correction"] = correction
    trend = trimmed.get("trend_by_day")
    if isinstance(trend, list) and len(trend) > _LLM_TREND_LIMIT:
        trimmed["trend_by_day"] = trend[-_LLM_TREND_LIMIT:]
    return trimmed


def build_llm_payload(snapshot: dict) -> dict:
    """发给 Ollama 的精简载荷：去掉完整矩阵/报告与冗余字段。"""
    data = deepcopy(snapshot)
    data.pop("meta", None)

    if "model" in data:
        model = data["model"]
        model.pop("config_json", None)
        model["evaluation"] = _lean_evaluation_block(model.get("evaluation"))
        if model.get("recognition_history"):
            model["recognition_history"] = _trim_recognition_history(
                model.get("recognition_history")
            )

    for key in ("model_a", "model_b"):
        if key not in data:
            continue
        block = data[key]
        block.pop("config_json", None)
        block["evaluation"] = _lean_evaluation_block(block.get("evaluation"))
        if block.get("recognition_history"):
            block["recognition_history"] = _trim_recognition_history(
                block.get("recognition_history")
            )

    if "active_model" in data and data["active_model"]:
        am = data["active_model"]
        am["confusion_matrix_summary"] = _trim_confusion_summary(
            am.get("confusion_matrix_summary")
        )
        am["report_json_summary"] = _trim_report_summary(am.get("report_json_summary"))

    if "recognition" in data and data["recognition"]:
        trend = data["recognition"].get("trend_by_day") or []
        if len(trend) > 14:
            data["recognition"]["trend_by_day"] = trend[-14:]

    return data


def _serialize_model(model: ModelVersion, start=None, end=None):
    evaluation = pick_evaluation(model)
    cm = (evaluation.confusion_matrix or {}) if evaluation else {}
    report = (evaluation.report_json or {}) if evaluation else {}
    return {
        "model_id": model.id,
        "name": model.name,
        "is_active": model.is_active,
        "train_acc": model.train_acc,
        "val_acc": model.val_acc,
        "test_acc": model.test_acc,
        "trained_at": model.trained_at.isoformat() if model.trained_at else None,
        "config_json": model.config_json or {},
        "recognition_history": build_model_recognition_stats(
            model.id, start=start, end=end
        ),
        "evaluation": (
            {
                "evaluated_at": evaluation.evaluated_at.isoformat(),
                "has_confusion_matrix": bool(cm.get("labels") and cm.get("matrix")),
                "confusion_matrix": cm,
                "confusion_matrix_summary": summarize_confusion_matrix(cm),
                "report_json": report,
                "report_json_summary": summarize_report_json(report),
            }
            if evaluation
            else None
        ),
    }


def _model_meta(serialized: dict) -> dict:
    cm = ((serialized.get("evaluation") or {}).get("confusion_matrix")) or {}
    level = cm.get("level")
    return {
        "snapshot_type": "model_single",
        "model_architecture": "hierarchical_mobilenet",
        "matrix_level": level or "unknown",
    }


def build_model_snapshot(model_id, start=None, end=None):
    model = get_object_or_404(ModelVersion, pk=model_id)
    serialized = _serialize_model(model, start=start, end=end)
    history = serialized.get("recognition_history") or {}
    return {
        "meta": _model_meta(serialized),
        "filter": {"start": start, "end": end},
        "computed_hints": {
            "primary_data_source": "recognition_history",
            "offline_evaluation_is_secondary": True,
            "model_total": history.get("total_recognitions", 0),
            "model_has_history": history.get("has_history", False),
            "model_sufficient_history": (history.get("total_recognitions") or 0) >= 10,
        },
        "model": serialized,
    }


def build_model_compare_snapshot(model_id_a, model_id_b, start=None, end=None):
    if model_id_a == model_id_b:
        raise ValueError("compare_model_id 不能与 model_id 相同")
    model_a = get_object_or_404(ModelVersion, pk=model_id_a)
    model_b = get_object_or_404(ModelVersion, pk=model_id_b)
    serialized_a = _serialize_model(model_a, start=start, end=end)
    serialized_b = _serialize_model(model_b, start=start, end=end)
    history_a = serialized_a.get("recognition_history") or {}
    history_b = serialized_b.get("recognition_history") or {}
    return {
        "meta": {
            "snapshot_type": "model_compare",
            "model_architecture": "hierarchical_mobilenet",
            "data_notes": {
                "recognition_history_is_online_usage": True,
                "evaluation_is_offline_test": True,
                "compare_priority": "recognition_history_first",
            },
        },
        "filter": {"start": start, "end": end},
        "computed_hints": build_model_compare_hints(history_a, history_b),
        "model_a": serialized_a,
        "model_b": serialized_b,
    }
