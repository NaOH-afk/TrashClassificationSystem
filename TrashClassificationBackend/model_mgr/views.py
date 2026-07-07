from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.views import APIView

from common.pagination import StandardPagination
from common.permissions import IsAdminRole
from common.views import success_response
from model_mgr.models import ModelEvaluation, ModelVersion
from model_mgr.serializers import (
    ModelEvaluationSerializer,
    ModelVersionSerializer,
)


class AdminModelListView(APIView):
    """GET /api/v1/admin/models/  模型列表（只读；模型由管理命令预注册）"""

    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = ModelVersion.objects.all().order_by("-is_active", "-trained_at", "-id")
        is_active = request.query_params.get("is_active")
        if is_active is not None:
            qs = qs.filter(is_active=is_active.lower() == "true")

        paginator = StandardPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = ModelVersionSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class AdminModelDetailView(APIView):
    """GET /api/v1/admin/models/{id}/  模型详情（无 Body）"""

    permission_classes = [IsAdminRole]

    def get(self, request, pk):
        model = get_object_or_404(ModelVersion, pk=pk)
        data = ModelVersionSerializer(model).data
        latest = model.evaluations.order_by("-evaluated_at").first()
        data["latest_evaluation"] = (
            ModelEvaluationSerializer(latest).data if latest else None
        )
        return success_response(data)


class AdminModelActivateView(APIView):
    """
    POST /api/v1/admin/models/{id}/activate/  设为当前启用模型
    无 Body；将其它模型 is_active 置为 false。
    """

    permission_classes = [IsAdminRole]

    @transaction.atomic
    def post(self, request, pk):
        model = get_object_or_404(ModelVersion, pk=pk)
        ModelVersion.objects.exclude(pk=model.pk).update(is_active=False)
        model.is_active = True
        model.save(update_fields=["is_active"])
        return success_response(
            ModelVersionSerializer(model).data,
            message="已切换为当前启用模型",
        )


class AdminModelEvaluationView(APIView):
    """
    GET  /api/v1/admin/models/{id}/evaluation/  查看评估结果（无 Body）
    POST /api/v1/admin/models/{id}/evaluation/  新增一条评估记录

    POST Body 示例:
    {
      "confusion_matrix": {
        "labels": ["plastic_bottle", "cardboard"],
        "matrix": [[50, 2], [1, 48]]
      },
      "report_json": {
        "accuracy": 0.85,
        "macro_avg": { "precision": 0.84, "recall": 0.83 }
      }
    }
    """

    permission_classes = [IsAdminRole]

    def get(self, request, pk):
        model = get_object_or_404(ModelVersion, pk=pk)
        evaluation = model.evaluations.order_by("-evaluated_at").first()
        if not evaluation:
            return success_response(
                {
                    "model_id": model.id,
                    "model_name": model.name,
                    "evaluation": None,
                },
                message="该模型暂无评估记录",
            )
        return success_response(
            {
                "model_id": model.id,
                "model_name": model.name,
                "evaluation": ModelEvaluationSerializer(evaluation).data,
            }
        )

    def post(self, request, pk):
        model = get_object_or_404(ModelVersion, pk=pk)
        confusion_matrix = request.data.get("confusion_matrix", {})
        report_json = request.data.get("report_json", {})
        evaluation = ModelEvaluation.objects.create(
            model=model,
            confusion_matrix=confusion_matrix,
            report_json=report_json,
        )
        return success_response(
            ModelEvaluationSerializer(evaluation).data,
            message="评估记录已保存",
            status=status.HTTP_201_CREATED,
        )
