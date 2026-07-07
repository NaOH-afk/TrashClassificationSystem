from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.views import APIView

from analytics.filters import apply_recognition_date_filter
from common.pagination import StandardPagination
from common.views import error_response, success_response
from garbage.models import GarbageCategory, Sample
from model_mgr.models import ModelVersion
from recognition.models import RecognitionRecord
from recognition.serializers import (
    RecognitionCorrectSerializer,
    RecognitionRecordSerializer,
    RecognizeResultSerializer,
)
from recognition.services.correction import can_correct_record, get_record_for_correction
from recognition.services.inference import InferenceError, run_inference
from recognition.utils import delete_record_image, save_upload_image, validate_image_file


class RecognizeView(APIView):
    """
    POST /api/v1/recognize/
    multipart: image (file), source=upload|camera
    未登录也可识别；登录后记录关联用户。
    """

    permission_classes = [AllowAny]

    def post(self, request):
        upload = request.FILES.get("image")
        if not upload:
            return error_response("请上传图片字段 image", code=400, status=400)

        validation_error = validate_image_file(upload)
        if validation_error:
            return validation_error

        source = request.data.get("source", RecognitionRecord.Source.UPLOAD)
        if source not in RecognitionRecord.Source.values:
            return error_response(
                "source 仅支持 upload 或 camera", code=400, status=400
            )

        from pathlib import Path

        from django.conf import settings

        image_path = save_upload_image(upload)
        local_path = Path(settings.MEDIA_ROOT) / image_path

        try:
            result = run_inference(local_path)
        except InferenceError as exc:
            return error_response(str(exc), code=503, status=503)

        category = get_object_or_404(GarbageCategory, pk=result["fine_class_id"])
        active_model = ModelVersion.objects.filter(is_active=True).first()

        record = RecognitionRecord.objects.create(
            user=request.user if request.user.is_authenticated else None,
            image_path=image_path,
            predicted_category=category,
            major_class=category.major_class,
            confidence=result["confidence"],
            top3_json=result["top3"],
            model=active_model,
            source=source,
            inference_ms=result.get("inference_ms"),
        )

        payload = {
            "record_id": record.id,
            "major_class": result["major_class"],
            "major_class_code": result["major_class_code"],
            "fine_class": result["fine_class"],
            "fine_class_code": result["fine_class_code"],
            "confidence": result["confidence"],
            "top3": result["top3"],
            "inference_ms": result.get("inference_ms"),
            "image_url": request.build_absolute_uri(f"/media/{image_path}"),
            "mock": result.get("mock", False),
            "inference_backend": result.get("inference_backend"),
            "model_name": result.get("model_name")
            or (active_model.name if active_model else None),
            "model_id": result.get("model_id")
            or (active_model.id if active_model else None),
        }
        serializer = RecognizeResultSerializer(payload)
        return success_response(serializer.data, message="识别成功")


class RecognitionRecordListView(ListAPIView):
    """GET /api/v1/records/ 当前用户的识别历史（分页）。"""

    permission_classes = [IsAuthenticated]
    serializer_class = RecognitionRecordSerializer
    pagination_class = StandardPagination

    def get_queryset(self):
        qs = (
            RecognitionRecord.objects.filter(user=self.request.user)
            .select_related(
                "predicted_category",
                "major_class",
                "corrected_category",
                "corrected_major_class",
                "corrected_by",
                "model",
            )
            .order_by("-created_at")
        )
        start = self.request.query_params.get("start")
        end = self.request.query_params.get("end")
        return apply_recognition_date_filter(qs, start, end)


class RecognitionRecordDetailView(APIView):
    """
    GET    /api/v1/records/{id}/  单条详情
    DELETE /api/v1/records/{id}/  删除单条（仅本人记录）
    """

    permission_classes = [IsAuthenticated]

    def _get_record(self, request, pk):
        return get_object_or_404(
            RecognitionRecord.objects.filter(user=request.user).select_related(
                "predicted_category",
                "major_class",
                "corrected_category",
                "corrected_major_class",
                "corrected_by",
                "model",
            ),
            pk=pk,
        )

    def get(self, request, pk):
        record = self._get_record(request, pk)
        return success_response(
            RecognitionRecordSerializer(record, context={"request": request}).data
        )

    def delete(self, request, pk):
        record = self._get_record(request, pk)
        image_path = record.image_path
        record_id = record.id
        record.delete()
        delete_record_image(image_path)
        return success_response(
            {"id": record_id},
            message="识别记录已删除",
        )


class RecognitionRecordBulkDeleteView(APIView):
    """
    POST /api/v1/records/bulk-delete/
    批量删除当前用户的识别记录。

    Body:
    { "ids": [1, 2, 3] }
    或清空全部：
    { "all": true }
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        delete_all = request.data.get("all") is True
        ids = request.data.get("ids")

        if delete_all and ids:
            return error_response("ids 与 all 不能同时使用", code=400, status=400)
        if not delete_all and not ids:
            return error_response("请提供 ids 或 all=true", code=400, status=400)

        qs = RecognitionRecord.objects.filter(user=request.user)
        if not delete_all:
            if not isinstance(ids, list) or not ids:
                return error_response("ids 必须为非空数组", code=400, status=400)
            try:
                id_list = [int(i) for i in ids]
            except (TypeError, ValueError):
                return error_response("ids 元素必须为整数", code=400, status=400)
            qs = qs.filter(id__in=id_list)

        records = list(qs.only("id", "image_path"))
        if not records:
            return success_response(
                {"deleted": 0, "ids": []},
                message="没有可删除的记录",
            )

        deleted_ids = [r.id for r in records]
        for record in records:
            delete_record_image(record.image_path)
        qs.delete()

        return success_response(
            {"deleted": len(deleted_ids), "ids": deleted_ids},
            message=f"已删除 {len(deleted_ids)} 条记录",
        )


class RecognitionRecordCorrectView(APIView):
    """
    POST /api/v1/records/{id}/correct/
    修正误分类别。普通用户可修正本人记录，管理员可修正任意记录。

    Body: { "category_id": 2 }
    """

    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        try:
            record = get_record_for_correction(pk)
        except RecognitionRecord.DoesNotExist:
            return error_response("识别记录不存在", code=404, status=404)

        if not can_correct_record(request.user, record):
            return error_response("无权修正该识别记录", code=403, status=403)

        serializer = RecognitionCorrectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        category = serializer.context["category"]

        now = timezone.now()
        record.corrected_category = category
        record.corrected_major_class = category.major_class
        record.corrected_at = now
        record.corrected_by = request.user
        record.save(
            update_fields=[
                "corrected_category",
                "corrected_major_class",
                "corrected_at",
                "corrected_by",
            ]
        )

        sample = Sample.objects.filter(file_path=record.image_path, is_deleted=False).first()
        if sample:
            sample.category = category
            sample.split = Sample.Split.TRAIN
            sample.source = sample.source or "recognition_correction"
            sample.save(update_fields=["category", "split", "source"])
        else:
            Sample.objects.create(
                category=category,
                file_path=record.image_path,
                split=Sample.Split.TRAIN,
                source="recognition_correction",
            )

        return success_response(
            RecognitionRecordSerializer(record, context={"request": request}).data,
            message="分类已修正，并已加入样本",
        )
