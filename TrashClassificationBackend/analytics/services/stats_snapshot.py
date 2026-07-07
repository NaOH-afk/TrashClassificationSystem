"""汇总管理端仪表盘统计数据，供 LLM 分析。"""

from django.db.models import Count

from analytics.db_funcs import recognition_period_annotation
from analytics.filters import filter_recognition_queryset
from analytics.services.correction_stats import build_correction_summary
from analytics.services.evaluation_summary import (
    pick_evaluation,
    summarize_confusion_matrix,
    summarize_report_json,
)
from garbage.models import GarbageCategory, GarbageMajorClass, Sample
from model_mgr.models import ModelVersion
from recognition.models import RecognitionRecord


class _QueryParams:
    def __init__(self, start=None, end=None):
        self._data = {}
        if start:
            self._data["start"] = start
        if end:
            self._data["end"] = end

    def get(self, key, default=None):
        return self._data.get(key, default)


class _FakeRequest:
    def __init__(self, start=None, end=None):
        self.query_params = _QueryParams(start, end)


def _build_computed_hints(recognition: dict, dataset: dict, active_model: dict | None) -> dict:
    """预计算事实，减少小模型混淆 recognition 与 dataset。"""
    min_categories = dataset["requirements_hint"]["min_categories"]
    min_samples = dataset["requirements_hint"]["min_samples"]
    category_count = dataset["active_category_count"]
    sample_total = dataset["sample_total"]

    hints = {
        "dataset_categories": category_count,
        "dataset_samples": sample_total,
        "dataset_categories_met": category_count >= min_categories,
        "dataset_samples_met": sample_total >= min_samples,
        "recognition_total": recognition["total"],
        "recognition_distinct_days": recognition["distinct_days"],
        "recognition_is_low_volume": recognition["total"] < 30,
        "dimension_scope": {
            "reliability": "仅看 recognition（线上识别次数/分布/趋势）",
            "data_sufficiency": "仅看 dataset（样本库类别数与样本总量），勿用 recognition.total",
            "interpretability": "看 recognition 图表是否支撑结论",
            "model_performance": "仅看 active_model 的 summary 字段，勿用 recognition 推断模型好坏",
        },
    }

    if not active_model:
        hints["model_available"] = False
        return hints

    hints["model_available"] = True
    hints["train_acc_reported"] = active_model.get("train_acc") is not None
    hints["test_acc"] = active_model.get("test_acc")
    hints["val_acc"] = active_model.get("val_acc")

    cm_summary = active_model.get("confusion_matrix_summary") or {}
    per_major = cm_summary.get("per_class_accuracy") or {}
    if per_major:
        weakest = min(per_major.items(), key=lambda item: item[1])
        strongest = max(per_major.items(), key=lambda item: item[1])
        hints["model_major_class_accuracy"] = per_major
        hints["model_weakest_major_class"] = {
            "name": weakest[0],
            "accuracy": weakest[1],
        }
        hints["model_strongest_major_class"] = {
            "name": strongest[0],
            "accuracy": strongest[1],
        }

    report_summary = active_model.get("report_json_summary") or {}
    if report_summary.get("level2_branch_accuracy"):
        hints["model_level2_branch_accuracy"] = report_summary["level2_branch_accuracy"]

    return hints


def build_dashboard_snapshot(start=None, end=None):
    """收集类别分布、趋势、Top 类别、模型准确率、样本规模等。"""
    request = _FakeRequest(start, end)

    dist_qs = filter_recognition_queryset(
        RecognitionRecord.objects.exclude(major_class_id=None),
        request,
    )
    count_map = {
        row["major_class_id"]: row["count"]
        for row in dist_qs.values("major_class_id").annotate(count=Count("id"))
    }
    total_records = sum(count_map.values())

    distribution = []
    for major in GarbageMajorClass.objects.order_by("id"):
        count = count_map.get(major.id, 0)
        distribution.append(
            {
                "major_class_id": major.id,
                "name": major.name,
                "code": major.code,
                "count": count,
                "ratio": round(count / total_records, 4) if total_records else 0.0,
            }
        )

    trend_qs = filter_recognition_queryset(RecognitionRecord.objects.all(), request)
    trend_rows = (
        trend_qs.annotate(period=recognition_period_annotation("day"))
        .values("period")
        .annotate(count=Count("id"))
        .order_by("period")
    )
    trend_items = [
        {
            "date": row["period"].strftime("%Y-%m-%d") if row["period"] else None,
            "count": row["count"],
        }
        for row in trend_rows
    ]

    top_qs = filter_recognition_queryset(
        RecognitionRecord.objects.exclude(predicted_category_id=None),
        request,
    )
    top_items = list(
        top_qs.values(
            "predicted_category__name",
            "predicted_category__code",
            "major_class__name",
        )
        .annotate(count=Count("id"))
        .order_by("-count")[:10]
    )

    active_model = ModelVersion.objects.filter(is_active=True).first()
    model_info = None
    if active_model:
        evaluation = pick_evaluation(active_model)
        cm = (evaluation.confusion_matrix or {}) if evaluation else {}
        report = (evaluation.report_json or {}) if evaluation else {}
        model_info = {
            "model_id": active_model.id,
            "name": active_model.name,
            "train_acc": active_model.train_acc,
            "val_acc": active_model.val_acc,
            "test_acc": active_model.test_acc,
            "is_active": active_model.is_active,
            "trained_at": (
                active_model.trained_at.isoformat() if active_model.trained_at else None
            ),
            "has_evaluation": evaluation is not None,
            "has_confusion_matrix": bool(cm.get("labels") and cm.get("matrix")),
            "evaluated_at": (
                evaluation.evaluated_at.isoformat() if evaluation else None
            ),
            "confusion_matrix_summary": summarize_confusion_matrix(cm),
            "report_json_summary": summarize_report_json(report),
        }

    active_samples = Sample.objects.filter(is_deleted=False)
    split_counts = {
        row["split"]: row["count"]
        for row in active_samples.values("split").annotate(count=Count("id"))
    }

    dataset_block = {
        "active_category_count": GarbageCategory.objects.filter(
            is_active=True
        ).count(),
        "sample_total": active_samples.count(),
        "split": {
            "train": split_counts.get(Sample.Split.TRAIN, 0),
            "val": split_counts.get(Sample.Split.VAL, 0),
            "test": split_counts.get(Sample.Split.TEST, 0),
        },
        "requirements_hint": {
            "min_categories": 50,
            "min_samples": 1000,
        },
    }
    recognition_block = {
        "total": total_records,
        "distinct_days": len(trend_items),
        "class_distribution": distribution,
        "trend_by_day": trend_items,
        "top_categories": [
            {
                "name": row["predicted_category__name"],
                "code": row["predicted_category__code"],
                "major_class": row["major_class__name"],
                "count": row["count"],
            }
            for row in top_items
        ],
        "corrections": build_correction_summary(request),
    }

    return {
        "meta": {
            "snapshot_type": "dashboard",
            "model_architecture": "hierarchical_mobilenet",
            "data_notes": {
                "recognition_is_usage_not_offline_test": True,
                "dataset_is_sample_path_registry": True,
                "confusion_matrix_is_offline_evaluation": True,
            },
        },
        "computed_hints": _build_computed_hints(
            recognition_block, dataset_block, model_info
        ),
        "filter": {"start": start, "end": end},
        "recognition": recognition_block,
        "dataset": dataset_block,
        "active_model": model_info,
    }
