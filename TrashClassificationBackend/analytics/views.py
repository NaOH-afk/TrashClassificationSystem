from django.db.models import Count
from django.shortcuts import get_object_or_404
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from analytics.db_funcs import recognition_period_annotation
from analytics.filters import filter_recognition_queryset
from analytics.services.correction_stats import build_correction_summary
from analytics.services.evaluation_summary import pick_evaluation
from common.permissions import IsAdminRole
from common.views import error_response, success_response
from garbage.models import GarbageMajorClass
from model_mgr.models import ModelEvaluation, ModelVersion
from recognition.models import RecognitionRecord


class AdminStatsBaseView(APIView):
    """管理端统计接口基类。"""

    permission_classes = [IsAuthenticated, IsAdminRole]


class ClassDistributionView(AdminStatsBaseView):
    """GET /api/v1/stats/class-distribution/ 四大类识别占比。"""

    def get(self, request):
        qs = filter_recognition_queryset(
            RecognitionRecord.objects.exclude(major_class_id=None),
            request,
        )
        count_map = {
            row["major_class_id"]: row["count"]
            for row in qs.values("major_class_id").annotate(count=Count("id"))
        }
        total = sum(count_map.values())

        items = []
        for major in GarbageMajorClass.objects.order_by("id"):
            count = count_map.get(major.id, 0)
            items.append(
                {
                    "major_class_id": major.id,
                    "name": major.name,
                    "code": major.code,
                    "count": count,
                    "ratio": round(count / total, 4) if total else 0.0,
                }
            )

        return success_response(
            {
                "total": total,
                "items": items,
            }
        )


class RecognitionTrendView(AdminStatsBaseView):
    """GET /api/v1/stats/recognition-trend/ 识别次数趋势。"""

    def get(self, request):
        granularity = request.query_params.get("granularity", "day")
        if granularity not in ("day", "week"):
            return error_response(
                "granularity 仅支持 day 或 week", code=400, status=400
            )

        qs = filter_recognition_queryset(RecognitionRecord.objects.all(), request)
        rows = (
            qs.annotate(period=recognition_period_annotation(granularity))
            .values("period")
            .annotate(count=Count("id"))
            .order_by("period")
        )

        items = [
            {
                "date": row["period"].strftime("%Y-%m-%d") if row["period"] else None,
                "count": row["count"],
            }
            for row in rows
        ]
        return success_response(
            {
                "granularity": granularity,
                "items": items,
            }
        )


class ModelAccuracyView(AdminStatsBaseView):
    """GET /api/v1/stats/model-accuracy/ 模型准确率。"""

    def get(self, request):
        model_id = request.query_params.get("model_id")
        if model_id:
            model = get_object_or_404(ModelVersion, pk=model_id)
        else:
            model = ModelVersion.objects.filter(is_active=True).first()
            if not model:
                return success_response(
                    {
                        "model_id": None,
                        "name": None,
                        "train_acc": None,
                        "val_acc": None,
                        "test_acc": None,
                        "is_active": False,
                    },
                    message="暂无启用模型",
                )

        return success_response(
            {
                "model_id": model.id,
                "name": model.name,
                "train_acc": model.train_acc,
                "val_acc": model.val_acc,
                "test_acc": model.test_acc,
                "is_active": model.is_active,
                "trained_at": model.trained_at,
            }
        )


class ConfusionMatrixView(AdminStatsBaseView):
    """GET /api/v1/stats/confusion-matrix/ 混淆矩阵。"""

    def get(self, request):
        model_id = request.query_params.get("model_id")
        if model_id:
            model = get_object_or_404(ModelVersion, pk=model_id)
        else:
            model = ModelVersion.objects.filter(is_active=True).first()
            if not model:
                return success_response(
                    {
                        "model_id": None,
                        "confusion_matrix": {},
                        "report_json": {},
                        "evaluated_at": None,
                    },
                    message="暂无启用模型",
                )

        evaluation = pick_evaluation(model)
        cm = (evaluation.confusion_matrix or {}) if evaluation else {}
        if not evaluation or not (cm.get("labels") and cm.get("matrix")):
            return success_response(
                {
                    "model_id": model.id,
                    "model_name": model.name,
                    "confusion_matrix": {},
                    "report_json": {},
                    "evaluated_at": None,
                },
                message="该模型暂无评估记录",
            )

        return success_response(
            {
                "model_id": model.id,
                "model_name": model.name,
                "evaluation_id": evaluation.id,
                "confusion_matrix": evaluation.confusion_matrix,
                "report_json": evaluation.report_json,
                "evaluated_at": evaluation.evaluated_at,
            }
        )


class TopClassesView(AdminStatsBaseView):
    """GET /api/v1/stats/top-classes/ 细分类识别次数 Top-N。"""

    def get(self, request):
        try:
            limit = int(request.query_params.get("n", 10))
        except ValueError:
            return error_response("n 必须为整数", code=400, status=400)
        limit = max(1, min(limit, 50))

        qs = filter_recognition_queryset(
            RecognitionRecord.objects.exclude(predicted_category_id=None),
            request,
        )
        rows = (
            qs.values(
                "predicted_category_id",
                "predicted_category__name",
                "predicted_category__code",
                "major_class__name",
                "major_class__code",
            )
            .annotate(count=Count("id"))
            .order_by("-count")[:limit]
        )

        items = [
            {
                "category_id": row["predicted_category_id"],
                "name": row["predicted_category__name"],
                "code": row["predicted_category__code"],
                "major_class": row["major_class__name"],
                "major_class_code": row["major_class__code"],
                "count": row["count"],
            }
            for row in rows
        ]
        return success_response(
            {
                "n": limit,
                "items": items,
            }
        )


class CorrectionSummaryView(AdminStatsBaseView):
    """GET /api/v1/stats/correction-summary/ 误分类修正统计。"""

    def get(self, request):
        return success_response(build_correction_summary(request))
