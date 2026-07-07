import mimetypes
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings
from django.db import transaction
from django.db.models import Count, Q
from django.http import FileResponse
from rest_framework import status
from rest_framework.views import APIView

from common.pagination import StandardPagination
from common.permissions import IsAdminRole
from common.views import error_response, success_response
from garbage.models import GarbageCategory, Sample
from garbage.sample_export import (
    MAX_EXPORT,
    backflow_queryset,
    build_export_zip,
    is_backflow_param,
    save_export_zip_to_dir,
)
from garbage.sample_files import resolve_sample_absolute_path
from garbage.sample_scan import scan_dataset_samples
from garbage.sample_upload import upload_dataset_samples
from garbage.serializers import (
    SampleBulkImportSerializer,
    SampleSerializer,
)


class AdminSampleListView(APIView):
    """GET /api/v1/admin/samples/ 样本列表（分页）。"""

    permission_classes = [IsAdminRole]
    pagination_class = StandardPagination

    def get(self, request):
        qs = Sample.objects.select_related("category", "category__major_class").order_by(
            "-created_at"
        )
        if request.query_params.get("is_deleted", "false").lower() != "true":
            qs = qs.filter(is_deleted=False)
        category_id = request.query_params.get("category_id")
        if category_id:
            qs = qs.filter(category_id=category_id)
        split = request.query_params.get("split")
        if split:
            qs = qs.filter(split=split)
        source = request.query_params.get("source")
        if source:
            qs = qs.filter(source=source)
        if is_backflow_param(request.query_params.get("backflow")):
            qs = backflow_queryset(qs)

        paginator = StandardPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = SampleSerializer(page, many=True, context={"request": request})
        return paginator.get_paginated_response(serializer.data)


class AdminSampleImportView(APIView):
    """POST /api/v1/admin/samples/import/ 批量导入样本元数据。"""

    permission_classes = [IsAdminRole]

    @transaction.atomic
    def post(self, request):
        serializer = SampleBulkImportSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        items = serializer.validated_data["samples"]

        category_ids = {item["category_id"] for item in items}
        valid_ids = set(
            GarbageCategory.objects.filter(
                id__in=category_ids, is_active=True
            ).values_list("id", flat=True)
        )
        invalid_ids = category_ids - valid_ids
        if invalid_ids:
            return error_response(
                f"无效的 category_id: {sorted(invalid_ids)}",
                code=400,
                status=400,
            )

        paths = [item["file_path"] for item in items]
        existing_paths = set(
            Sample.objects.filter(file_path__in=paths, is_deleted=False).values_list(
                "file_path", flat=True
            )
        )

        to_create = []
        skipped = 0
        for item in items:
            if item["file_path"] in existing_paths:
                skipped += 1
                continue
            to_create.append(
                Sample(
                    file_path=item["file_path"],
                    category_id=item["category_id"],
                    split=item["split"],
                    source=item.get("source") or "",
                    quality_score=item.get("quality_score"),
                )
            )
            existing_paths.add(item["file_path"])

        if to_create:
            Sample.objects.bulk_create(to_create, batch_size=500)

        return success_response(
            {
                "imported": len(to_create),
                "skipped": skipped,
                "total_submitted": len(items),
            },
            message="导入完成",
            status=status.HTTP_201_CREATED,
        )


class AdminSampleScanImportView(APIView):
    """POST /api/v1/admin/samples/scan-import/ 扫描 media/dataset/processed 导入样本。"""

    permission_classes = [IsAdminRole]

    def post(self, request):
        split = (request.data.get("split") or "all").strip()
        source = (request.data.get("source") or "algorithm_dataset").strip()
        dry_run = bool(request.data.get("dry_run", True))

        try:
            result = scan_dataset_samples(
                split=split,
                source=source,
                dry_run=dry_run,
            )
        except FileNotFoundError as exc:
            return error_response(str(exc), code=404, status=404)
        except ValueError as exc:
            return error_response(str(exc), code=400, status=400)

        payload = {
            "scanned": result.scanned,
            "to_import": result.to_import,
            "skipped_existing": result.skipped_existing,
            "skipped_unmapped": result.skipped_unmapped,
            "unmapped_folders": result.unmapped_folders,
            "imported": result.imported,
            "processed_dir": result.processed_dir,
            "dry_run": result.dry_run,
        }
        message = "预览完成" if dry_run else "导入完成"
        http_status = status.HTTP_200_OK if dry_run else status.HTTP_201_CREATED
        return success_response(payload, message=message, status=http_status)


class AdminSampleUploadView(APIView):
    """POST /api/v1/admin/samples/upload/ 上传图片到 dataset/processed 并登记样本。"""

    permission_classes = [IsAdminRole]

    def post(self, request):
        uploads = list(request.FILES.getlist("images"))
        single = request.FILES.get("image")
        if single and single not in uploads:
            uploads.insert(0, single)
        if not uploads:
            return error_response("请上传图片", code=400, status=400)

        category_id = request.data.get("category_id")
        split = (request.data.get("split") or "train").strip()

        try:
            category_id = int(category_id)
        except (TypeError, ValueError):
            return error_response("请选择类别", code=400, status=400)

        try:
            result = upload_dataset_samples(
                uploads,
                category_id=category_id,
                split=split,
            )
        except ValueError as exc:
            return error_response(str(exc), code=400, status=400)

        return success_response(
            result,
            message="上传完成",
            status=status.HTTP_201_CREATED,
        )


class AdminSampleDetailView(APIView):
    """GET/PATCH/DELETE /api/v1/admin/samples/{id}/"""

    permission_classes = [IsAdminRole]

    def get_object(self, pk):
        return Sample.objects.select_related(
            "category", "category__major_class"
        ).get(pk=pk)

    def get(self, request, pk):
        sample = self.get_object(pk)
        return success_response(
            SampleSerializer(sample, context={"request": request}).data
        )

    def patch(self, request, pk):
        sample = self.get_object(pk)
        if sample.is_deleted:
            return error_response("样本已删除，无法编辑", code=400, status=400)

        serializer = SampleSerializer(sample, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return success_response(
            SampleSerializer(sample, context={"request": request}).data,
            message="更新成功",
        )

    def delete(self, request, pk):
        sample = self.get_object(pk)
        sample.is_deleted = True
        sample.save(update_fields=["is_deleted"])
        return success_response(message="已逻辑删除")


class AdminSampleBulkDeleteView(APIView):
    """
    POST /api/v1/admin/samples/bulk-delete/
    批量逻辑删除样本（不删磁盘文件）。

    Body: { "ids": [8021, 8020] }
    """

    permission_classes = [IsAdminRole]

    @transaction.atomic
    def post(self, request):
        return self._bulk_delete(request)

    @transaction.atomic
    def delete(self, request):
        return self._bulk_delete(request)

    def _bulk_delete(self, request):
        ids = request.data.get("ids")
        if not isinstance(ids, list) or not ids:
            return error_response("ids 必须为非空数组", code=400, status=400)
        try:
            id_list = [int(i) for i in ids]
        except (TypeError, ValueError):
            return error_response("ids 元素必须为整数", code=400, status=400)

        qs = Sample.objects.filter(id__in=id_list, is_deleted=False)
        deleted_ids = list(qs.values_list("id", flat=True))
        if not deleted_ids:
            return success_response(
                {"deleted": 0, "ids": []},
                message="没有可删除的样本",
            )

        qs.update(is_deleted=True)
        return success_response(
            {"deleted": len(deleted_ids), "ids": deleted_ids},
            message=f"已删除 {len(deleted_ids)} 条样本",
        )


class AdminSampleStatsView(APIView):
    """GET /api/v1/admin/samples/stats/ 数据集统计。"""

    permission_classes = [IsAdminRole]

    def get(self, request):
        active_samples = Sample.objects.filter(is_deleted=False)
        split_rows = (
            active_samples.values("split")
            .annotate(count=Count("id"))
            .order_by("split")
        )
        split_counts = {row["split"]: row["count"] for row in split_rows}

        category_count = GarbageCategory.objects.filter(is_active=True).count()
        sample_total = active_samples.count()
        backflow_total = backflow_queryset(active_samples).count()

        return success_response(
            {
                "category_count": category_count,
                "sample_total": sample_total,
                "backflow_total": backflow_total,
                "split": {
                    "train": split_counts.get(Sample.Split.TRAIN, 0),
                    "val": split_counts.get(Sample.Split.VAL, 0),
                    "test": split_counts.get(Sample.Split.TEST, 0),
                },
                "requirements_hint": {
                    "min_categories": 50,
                    "min_samples": 1000,
                    "categories_met": category_count >= 50,
                    "samples_met": sample_total >= 1000,
                },
            }
        )


class AdminSampleImageView(APIView):
    """GET /api/v1/admin/samples/image/?path= 读取样本图片（管理员）。"""

    permission_classes = [IsAdminRole]

    def get(self, request):
        path = request.query_params.get("path", "").strip()
        if not path:
            return error_response("缺少 path 参数", code=400, status=400)

        abs_path = resolve_sample_absolute_path(path)
        if abs_path is None:
            return error_response("图片不存在", code=404, status=404)

        content_type = mimetypes.guess_type(str(abs_path))[0] or "application/octet-stream"
        return FileResponse(abs_path.open("rb"), content_type=content_type)


class AdminSampleExportView(APIView):
    """
    GET /api/v1/admin/samples/export/
    导出样本压缩包到 SAMPLE_EXPORT_DIR（images/ + labels.json）

    查询参数：
    - backflow=1  仅导出修正回流样本
    - ids=1,2,3   导出指定 id
    """

    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = Sample.objects.filter(is_deleted=False).select_related(
            "category", "category__major_class"
        )

        ids_param = (request.query_params.get("ids") or "").strip()
        if ids_param:
            try:
                id_list = [int(i) for i in ids_param.split(",") if i.strip()]
            except ValueError:
                return error_response("ids 格式无效", code=400, status=400)
            if not id_list:
                return error_response("ids 不能为空", code=400, status=400)
            qs = qs.filter(id__in=id_list)
        elif is_backflow_param(request.query_params.get("backflow")):
            qs = backflow_queryset(qs)
        else:
            return error_response(
                "请指定 backflow=1 或 ids=1,2,3",
                code=400,
                status=400,
            )

        samples = list(qs.order_by("id")[: MAX_EXPORT + 1])
        if not samples:
            return error_response("没有可导出的样本", code=404, status=404)
        if len(samples) > MAX_EXPORT:
            return error_response(
                f"单次最多导出 {MAX_EXPORT} 条，请缩小范围",
                code=400,
                status=400,
            )

        buffer, meta = build_export_zip(samples)
        if meta["exported"] == 0:
            return error_response("样本图片文件均不存在，无法导出", code=404, status=404)

        stamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        scope = "backflow" if is_backflow_param(request.query_params.get("backflow")) else "selected"
        filename = f"samples_{scope}_{stamp}.zip"
        export_dir = Path(settings.SAMPLE_EXPORT_DIR)
        saved_path = save_export_zip_to_dir(buffer, filename, export_dir)

        return success_response(
            {
                "filename": filename,
                "saved_path": str(saved_path),
                "export_dir": str(export_dir.resolve()),
                "exported": meta["exported"],
                "skipped": meta["skipped"],
                "size_bytes": saved_path.stat().st_size,
            },
            message=f"已导出至 {saved_path}",
        )
