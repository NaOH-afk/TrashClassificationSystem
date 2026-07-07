"""管理端误分类（用户修正）统计。"""

from django.db.models import Count, F, Q

from analytics.filters import filter_recognition_queryset
from recognition.models import RecognitionRecord


def build_correction_summary(request):
    qs = filter_recognition_queryset(RecognitionRecord.objects.all(), request)
    total = qs.count()
    corrected_qs = qs.filter(corrected_category_id__isnull=False)
    corrected_count = corrected_qs.count()

    misclassified_count = corrected_qs.filter(
        Q(predicted_category_id__isnull=True)
        | ~Q(predicted_category_id=F("corrected_category_id"))
    ).count()

    by_predicted = list(
        corrected_qs.exclude(predicted_category_id=None)
        .values(
            "predicted_category_id",
            "predicted_category__name",
            "predicted_category__code",
            "major_class__name",
        )
        .annotate(count=Count("id"))
        .order_by("-count")[:10]
    )

    by_corrected = list(
        corrected_qs.values(
            "corrected_category_id",
            "corrected_category__name",
            "corrected_category__code",
            "corrected_major_class__name",
        )
        .annotate(count=Count("id"))
        .order_by("-count")[:10]
    )

    pairs = list(
        corrected_qs.exclude(predicted_category_id=None)
        .values(
            "predicted_category__name",
            "predicted_category__code",
            "corrected_category__name",
            "corrected_category__code",
        )
        .annotate(count=Count("id"))
        .order_by("-count")[:15]
    )

    return {
        "total_recognitions": total,
        "corrected_count": corrected_count,
        "misclassified_count": misclassified_count,
        "correction_rate": round(corrected_count / total, 4) if total else 0.0,
        "top_mispredicted_categories": [
            {
                "category_id": row["predicted_category_id"],
                "name": row["predicted_category__name"],
                "code": row["predicted_category__code"],
                "major_class": row["major_class__name"],
                "count": row["count"],
            }
            for row in by_predicted
        ],
        "top_corrected_to_categories": [
            {
                "category_id": row["corrected_category_id"],
                "name": row["corrected_category__name"],
                "code": row["corrected_category__code"],
                "major_class": row["corrected_major_class__name"],
                "count": row["count"],
            }
            for row in by_corrected
        ],
        "correction_pairs": [
            {
                "from_name": row["predicted_category__name"],
                "from_code": row["predicted_category__code"],
                "to_name": row["corrected_category__name"],
                "to_code": row["corrected_category__code"],
                "count": row["count"],
            }
            for row in pairs
        ],
    }
