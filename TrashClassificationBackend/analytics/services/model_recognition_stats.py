"""按模型汇总历史识别记录，供模型对比 AI 分析。"""

from django.db.models import Avg, Count, F, Q

from analytics.db_funcs import recognition_period_annotation
from analytics.filters import apply_recognition_date_filter
from recognition.models import RecognitionRecord

_TOP_CATEGORY_LIMIT = 10
_TREND_DAY_LIMIT = 14
_CORRECTION_PAIR_LIMIT = 10


def _distinct_days(qs) -> int:
    rows = (
        qs.annotate(period=recognition_period_annotation("day"))
        .values("period")
        .distinct()
    )
    return rows.count()


def _major_class_distribution(qs, total: int) -> list[dict]:
    rows = (
        qs.exclude(major_class_id=None)
        .values("major_class__name", "major_class__code")
        .annotate(count=Count("id"))
        .order_by("-count")
    )
    return [
        {
            "name": row["major_class__name"],
            "code": row["major_class__code"],
            "count": row["count"],
            "ratio": round(row["count"] / total, 4) if total else 0.0,
        }
        for row in rows
    ]


def _top_categories(qs, total: int) -> list[dict]:
    rows = (
        qs.exclude(predicted_category_id=None)
        .values(
            "predicted_category__name",
            "predicted_category__code",
            "major_class__name",
        )
        .annotate(count=Count("id"))
        .order_by("-count")[:_TOP_CATEGORY_LIMIT]
    )
    return [
        {
            "name": row["predicted_category__name"],
            "code": row["predicted_category__code"],
            "major_class": row["major_class__name"],
            "count": row["count"],
            "ratio": round(row["count"] / total, 4) if total else 0.0,
        }
        for row in rows
    ]


def _confidence_buckets(qs, total: int) -> dict:
    high = qs.filter(confidence__gte=0.8).count()
    medium = qs.filter(confidence__gte=0.5, confidence__lt=0.8).count()
    low = qs.filter(confidence__lt=0.5).count()

    def _ratio(n: int) -> float:
        return round(n / total, 4) if total else 0.0

    return {
        "high_gte_0_8": {"count": high, "ratio": _ratio(high)},
        "medium_0_5_to_0_8": {"count": medium, "ratio": _ratio(medium)},
        "low_lt_0_5": {"count": low, "ratio": _ratio(low)},
    }


def _correction_block(qs, total: int) -> dict:
    corrected_qs = qs.filter(corrected_category_id__isnull=False)
    corrected_count = corrected_qs.count()
    misclassified_count = corrected_qs.filter(
        Q(predicted_category_id__isnull=True)
        | ~Q(predicted_category_id=F("corrected_category_id"))
    ).count()

    pairs = list(
        corrected_qs.exclude(predicted_category_id=None)
        .values(
            "predicted_category__name",
            "corrected_category__name",
        )
        .annotate(count=Count("id"))
        .order_by("-count")[:_CORRECTION_PAIR_LIMIT]
    )

    return {
        "corrected_count": corrected_count,
        "misclassified_count": misclassified_count,
        "correction_rate": round(corrected_count / total, 4) if total else 0.0,
        "misclassification_rate": round(misclassified_count / total, 4) if total else 0.0,
        "correction_pairs": [
            {
                "from_name": row["predicted_category__name"],
                "to_name": row["corrected_category__name"],
                "count": row["count"],
            }
            for row in pairs
        ],
    }


def _trend_by_day(qs) -> list[dict]:
    rows = (
        qs.annotate(period=recognition_period_annotation("day"))
        .values("period")
        .annotate(count=Count("id"))
        .order_by("period")
    )
    trend = [
        {
            "date": row["period"].strftime("%Y-%m-%d") if row["period"] else None,
            "count": row["count"],
        }
        for row in rows
    ]
    if len(trend) > _TREND_DAY_LIMIT:
        trend = trend[-_TREND_DAY_LIMIT:]
    return trend


def build_model_recognition_stats(model_id: int, start=None, end=None) -> dict:
    """汇总指定模型的线上识别历史（含用户修正）。"""
    qs = apply_recognition_date_filter(
        RecognitionRecord.objects.filter(model_id=model_id),
        start=start,
        end=end,
    )
    total = qs.count()

    if total == 0:
        return {
            "model_id": model_id,
            "total_recognitions": 0,
            "distinct_days": 0,
            "avg_confidence": None,
            "avg_inference_ms": None,
            "date_range": None,
            "major_class_distribution": [],
            "top_categories": [],
            "confidence_buckets": _confidence_buckets(qs, 0),
            "correction": _correction_block(qs, 0),
            "trend_by_day": [],
            "has_history": False,
        }

    agg = qs.aggregate(
        avg_confidence=Avg("confidence"),
        avg_inference_ms=Avg("inference_ms"),
    )
    first = qs.order_by("created_at").values_list("created_at", flat=True).first()
    last = qs.order_by("-created_at").values_list("created_at", flat=True).first()

    return {
        "model_id": model_id,
        "total_recognitions": total,
        "distinct_days": _distinct_days(qs),
        "avg_confidence": round(float(agg["avg_confidence"] or 0.0), 4),
        "avg_inference_ms": (
            round(float(agg["avg_inference_ms"]), 1)
            if agg["avg_inference_ms"] is not None
            else None
        ),
        "date_range": {
            "first": first.isoformat() if first else None,
            "last": last.isoformat() if last else None,
        },
        "major_class_distribution": _major_class_distribution(qs, total),
        "top_categories": _top_categories(qs, total),
        "confidence_buckets": _confidence_buckets(qs, total),
        "correction": _correction_block(qs, total),
        "trend_by_day": _trend_by_day(qs),
        "has_history": True,
    }


def build_model_compare_hints(stats_a: dict, stats_b: dict) -> dict:
    """预计算双模型线上对比事实，供 LLM 引用。"""
    total_a = stats_a.get("total_recognitions") or 0
    total_b = stats_b.get("total_recognitions") or 0
    corr_a = (stats_a.get("correction") or {}).get("correction_rate")
    corr_b = (stats_b.get("correction") or {}).get("correction_rate")
    conf_a = stats_a.get("avg_confidence")
    conf_b = stats_b.get("avg_confidence")

    hints = {
        "primary_data_source": "recognition_history",
        "offline_evaluation_is_secondary": True,
        "model_a_total": total_a,
        "model_b_total": total_b,
        "model_a_has_history": stats_a.get("has_history", False),
        "model_b_has_history": stats_b.get("has_history", False),
        "model_a_sufficient_history": total_a >= 10,
        "model_b_sufficient_history": total_b >= 10,
        "model_a_avg_confidence": conf_a,
        "model_b_avg_confidence": conf_b,
        "model_a_correction_rate": corr_a,
        "model_b_correction_rate": corr_b,
        "lower_correction_rate_is_better": True,
        "higher_avg_confidence_is_better": True,
    }

    if total_a >= 10 and total_b >= 10 and corr_a is not None and corr_b is not None:
        if corr_a < corr_b:
            hints["better_correction_rate"] = "model_a"
        elif corr_b < corr_a:
            hints["better_correction_rate"] = "model_b"
        else:
            hints["better_correction_rate"] = "tie"

    if (
        total_a >= 10
        and total_b >= 10
        and conf_a is not None
        and conf_b is not None
    ):
        if conf_a > conf_b:
            hints["better_avg_confidence"] = "model_a"
        elif conf_b > conf_a:
            hints["better_avg_confidence"] = "model_b"
        else:
            hints["better_avg_confidence"] = "tie"

    if total_a == 0 and total_b == 0:
        hints["warning"] = "两模型均无历史识别记录，仅能依据离线 evaluation 作参考对比"
    elif total_a == 0 or total_b == 0:
        hints["warning"] = "其中一模型无历史识别记录，线上效果对比不完整"

    return hints
